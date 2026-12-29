import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, it } from 'node:test';
import postgres = require('postgres');
import {
  Asset,
  ConfiguredSlaPolicy,
  Customer,
  Site,
  FieldExecutionUseCases,
  ServiceRequest,
  TechnicianUseCases,
  WorkOrderAssignmentUseCases,
  WorkOrderUseCases,
} from '@saas/field-operations-domain';
import { createFieldOperationsPostgresClient } from './postgres-client';
import { PostgresRegistryRepository } from './postgres-registry-repository';
import { PostgresServiceRequestRepository } from './postgres-service-request-repository';
import { PostgresWorkOrderRepository } from './postgres-work-order-repository';
import { PostgresTechnicianRepository } from './postgres-technician-repository';
import { PostgresWorkOrderAssignmentRepository } from './postgres-work-order-assignment-repository';
import { PostgresFieldExecutionRepository } from './postgres-field-execution-repository';

const sql: postgres.Sql = createFieldOperationsPostgresClient();
const registry = new PostgresRegistryRepository(sql);
const requests = new PostgresServiceRequestRepository(sql);
const orders = new PostgresWorkOrderRepository(sql);
const technicians = new PostgresTechnicianRepository(sql);
const assignments = new PostgresWorkOrderAssignmentRepository(sql);
const executionRepository = new PostgresFieldExecutionRepository(sql);

after(async () => {
  await sql.end({ timeout: 5 });
});

it('records checklist, labour and evidence, handles rework, verifies completion and appends asset history', async () => {
  const tenantId = randomUUID();
  const customerId = randomUUID();
  const siteId = randomUUID();
  const assetId = randomUUID();
  const technicianId = randomUUID();
  const requestId = randomUUID();
  const workOrderId = randomUUID();
  const assignmentId = randomUUID();
  const now = new Date('2026-12-28T08:00:00Z');
  const sla = new ConfiguredSlaPolicy({
    low: { responseMinutes: 60, resolutionMinutes: 480 },
    normal: { responseMinutes: 60, resolutionMinutes: 480 },
    high: { responseMinutes: 60, resolutionMinutes: 480 },
    urgent: { responseMinutes: 30, resolutionMinutes: 240 },
  });

  await registry.createCustomer(
    tenantId,
    Customer.create({
      id: customerId,
      tenantId,
      name: 'Execution customer',
      createdAt: now,
    }),
  );
  await registry.createSite(
    tenantId,
    Site.create({
      id: siteId,
      tenantId,
      customerId,
      name: 'Assembly plant',
      addressLine1: '1 Industrial Way',
      city: 'Pune',
      postalCode: '411001',
      createdAt: now,
    }),
  );
  await registry.createAsset(
    tenantId,
    Asset.create({
      id: assetId,
      tenantId,
      siteId,
      name: 'Cooling unit A',
      serialNumber: 'COOL-A-100',
      createdAt: now,
    }),
  );

  const request = ServiceRequest.submit({
    id: requestId,
    tenantId,
    customerId,
    siteId,
    assetId,
    title: 'Cooling unit repair',
    description: 'Replace fan and complete operational verification',
    createdAt: now,
  });
  await requests.create(request);
  const currentRequest = await requests.findById(tenantId, requestId);
  assert.ok(currentRequest);
  currentRequest.triage('high', 'Production equipment requires service');
  assert.equal(
    await requests.transition(currentRequest, 'submitted', currentRequest.version),
    true,
  );

  const workOrderCases = new WorkOrderUseCases(
    requests,
    orders,
    { generate: () => workOrderId },
    { now: () => new Date('2026-12-28T08:30:00Z') },
    sla,
  );
  const workOrder = await workOrderCases.createFromServiceRequest(tenantId, requestId);

  await new TechnicianUseCases(
    technicians,
    { generate: () => technicianId },
    { now: () => now },
  ).register({
    tenantId,
    name: 'Alex Technician',
    email: 'alex-execution@example.com',
    qualifications: ['HVAC-L2'],
    availability: [
      {
        startAt: new Date('2026-12-28T09:00:00Z'),
        endAt: new Date('2026-12-28T18:00:00Z'),
      },
    ],
  });

  const assignmentCases = new WorkOrderAssignmentUseCases(
    orders,
    technicians,
    assignments,
    { generate: () => assignmentId },
    { now: () => new Date('2026-12-28T08:45:00Z') },
  );
  const assignment = await assignmentCases.assign({
    tenantId,
    workOrderId: workOrder.id,
    technicianId,
    scheduledStartAt: new Date('2026-12-28T09:00:00Z'),
    scheduledEndAt: new Date('2026-12-28T17:00:00Z'),
  });
  assert.equal(assignment.status, 'active');

  const workOrderInProgress = await workOrderCases.start(tenantId, workOrder.id);
  assert.equal(workOrderInProgress.status, 'in_progress');

  const execution = new FieldExecutionUseCases(
    orders,
    executionRepository,
    { generate: () => randomUUID() },
    { now: () => new Date('2026-12-28T12:00:00Z') },
  );

  const checklist = await execution.createChecklist({
    tenantId,
    workOrderId: workOrder.id,
    checklistCode: 'SAFETY-01',
    templateVersion: 3,
    title: 'Safety and operational checks',
    items: [
      { code: 'POWER', description: 'Electrical isolation verified', position: 1 },
      { code: 'TEST', description: 'Operational test passed', position: 2 },
    ],
  });
  assert.equal(checklist.status, 'open');
  await execution.answerChecklistItem(tenantId, workOrder.id, 'SAFETY-01', 'POWER', 'pass');
  await assert.rejects(
    execution.submitChecklist(tenantId, workOrder.id, 'SAFETY-01'),
    /All required checklist items must pass or be not applicable/,
  );
  await execution.answerChecklistItem(
    tenantId,
    workOrder.id,
    'SAFETY-01',
    'TEST',
    'fail',
    'Pressure dropped during the first test',
  );
  await assert.rejects(
    execution.submitChecklist(tenantId, workOrder.id, 'SAFETY-01'),
    /All required checklist items must pass or be not applicable/,
  );

  await execution.addLabour({
    tenantId,
    workOrderId: workOrder.id,
    technicianId,
    startedAt: new Date('2026-12-28T09:00:00Z'),
    endedAt: new Date('2026-12-28T10:00:00Z'),
    breakMinutes: 0,
    notes: 'Initial equipment inspection',
  });

  const labourRace = await Promise.allSettled([
    execution.addLabour({
      tenantId,
      workOrderId: workOrder.id,
      technicianId,
      startedAt: new Date('2026-12-28T10:00:00Z'),
      endedAt: new Date('2026-12-28T11:00:00Z'),
      notes: 'Fan replacement',
    }),
    execution.addLabour({
      tenantId,
      workOrderId: workOrder.id,
      technicianId,
      startedAt: new Date('2026-12-28T10:30:00Z'),
      endedAt: new Date('2026-12-28T11:30:00Z'),
      notes: 'Overlapping diagnostic task',
    }),
  ]);
  assert.equal(labourRace.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(labourRace.filter((result) => result.status === 'rejected').length, 1);

  await execution.addEvidence({
    tenantId,
    workOrderId: workOrder.id,
    technicianId,
    evidenceType: 'after_photo',
    storageKey: `${tenantId}/work-orders/${workOrder.id}/after.jpg`,
    mediaType: 'image/jpeg',
    byteSize: 4096,
    sha256: 'a'.repeat(64),
    capturedAt: new Date('2026-12-28T11:30:00Z'),
    uploadedAt: new Date('2026-12-28T11:31:00Z'),
  });

  const rework = await execution.requestRework(
    tenantId,
    workOrder.id,
    'quality-reviewer-1',
    'Repeat pressure test and record the final reading',
  );
  assert.equal(rework.decision, 'rework');
  const directCompletion = await orders.findById(tenantId, workOrder.id);
  assert.ok(directCompletion);
  directCompletion.complete(new Date('2026-12-28T12:05:00Z'));
  await assert.rejects(
    orders.transition(directCompletion, 'in_progress', directCompletion.version),
    /latest verification to be approved/,
  );
  const reopened = await execution.checklist(tenantId, workOrder.id, 'SAFETY-01');
  assert.equal(reopened.status, 'open');
  assert.equal(reopened.items[0].result, 'pass');

  await execution.answerChecklistItem(
    tenantId,
    workOrder.id,
    'SAFETY-01',
    'TEST',
    'pass',
    'Pressure test passed after seal adjustment',
  );
  const submitted = await execution.submitChecklist(tenantId, workOrder.id, 'SAFETY-01');
  assert.equal(submitted.status, 'submitted');
  await execution.addEvidence({
    tenantId,
    workOrderId: workOrder.id,
    technicianId,
    evidenceType: 'customer_signature',
    storageKey: `${tenantId}/work-orders/${workOrder.id}/handover.pdf`,
    mediaType: 'application/pdf',
    byteSize: 2048,
    sha256: 'b'.repeat(64),
    capturedAt: new Date('2026-12-28T11:45:00Z'),
    uploadedAt: new Date('2026-12-28T11:46:00Z'),
  });

  const approved = await execution.approveCompletion(
    tenantId,
    workOrder.id,
    'quality-reviewer-1',
    'Repair completed, all required checks passed and customer handover captured.',
  );
  assert.equal(approved.status, 'completed');
  assert.equal((await orders.findById(tenantId, workOrder.id))?.status, 'completed');

  const verificationHistory = await execution.verificationHistory(tenantId, workOrder.id);
  assert.deepEqual(
    verificationHistory.map((item) => item.decision),
    ['rework', 'approved'],
  );
  const assignmentHistory = await assignmentCases.history(tenantId, workOrder.id);
  assert.equal(assignmentHistory.length, 1);
  assert.equal(assignmentHistory[0].status, 'completed');
  const serviceHistory = await execution.assetServiceHistory(tenantId, assetId);
  assert.equal(serviceHistory.length, 1);
  assert.equal(serviceHistory[0].workOrderId, workOrder.id);
  assert.equal(
    serviceHistory[0].summary,
    'Repair completed, all required checks passed and customer handover captured.',
  );

  await assert.rejects(
    sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      await tx.unsafe(
        'UPDATE field_operations.work_order_verifications SET notes = $1 WHERE tenant_id = $2 AND id = $3::uuid',
        ['tampered', tenantId, verificationHistory[0].id],
      );
    }),
    /Field execution audit records are append-only/,
  );
});
