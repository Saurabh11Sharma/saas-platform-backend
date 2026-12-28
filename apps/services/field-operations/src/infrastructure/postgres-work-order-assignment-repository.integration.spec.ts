import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, it } from 'node:test';
import postgres = require('postgres');
import {
  ConfiguredSlaPolicy,
  ServiceRequest,
  TechnicianUseCases,
  WorkOrderAssignment,
  WorkOrderAssignmentUseCases,
  WorkOrderUseCases,
} from '@saas/field-operations-domain';
import { createFieldOperationsPostgresClient } from './postgres-client';
import { PostgresRegistryRepository } from './postgres-registry-repository';
import { PostgresServiceRequestRepository } from './postgres-service-request-repository';
import { PostgresWorkOrderRepository } from './postgres-work-order-repository';
import { PostgresTechnicianRepository } from './postgres-technician-repository';
import { PostgresWorkOrderAssignmentRepository } from './postgres-work-order-assignment-repository';

const sql: postgres.Sql = createFieldOperationsPostgresClient();
const registry = new PostgresRegistryRepository(sql);
const requests = new PostgresServiceRequestRepository(sql);
const orders = new PostgresWorkOrderRepository(sql);
const technicians = new PostgresTechnicianRepository(sql);
const assignments = new PostgresWorkOrderAssignmentRepository(sql);

after(async () => {
  await sql.end({ timeout: 5 });
});

it('persists qualification-aware assignments, prevents schedule overlap and retains release history', async () => {
  const tenantId = randomUUID();
  const customerId = randomUUID();
  const siteId = randomUUID();
  const technicianId = randomUUID();
  const requestIds = [randomUUID(), randomUUID(), randomUUID()];
  const workOrderIds = [randomUUID(), randomUUID(), randomUUID()];
  const assignmentIds = [randomUUID(), randomUUID(), randomUUID()];
  const now = new Date('2026-12-28T08:00:00Z');
  const orderIds = [...workOrderIds];
  const assignmentIdQueue = [...assignmentIds];
  const sla = new ConfiguredSlaPolicy({
    low: { responseMinutes: 60, resolutionMinutes: 480 },
    normal: { responseMinutes: 60, resolutionMinutes: 480 },
    high: { responseMinutes: 60, resolutionMinutes: 480 },
    urgent: { responseMinutes: 30, resolutionMinutes: 240 },
  });

  try {
    await registry.createCustomer(tenantId, {
      id: customerId,
      tenantId,
      name: 'Assignment customer',
      createdAt: now,
    });
    await registry.createSite(tenantId, {
      id: siteId,
      tenantId,
      customerId,
      name: 'Plant',
      addressLine1: '1 Industrial Way',
      city: 'Pune',
      postalCode: '411001',
      createdAt: now,
    });

    for (const id of requestIds) {
      const request = ServiceRequest.submit({
        id,
        tenantId,
        customerId,
        siteId,
        title: 'Cooling repair',
        description: 'Repair the cooling system',
        createdAt: now,
      });
      await requests.create(request);
      const current = await requests.findById(tenantId, id);
      assert.ok(current);
      current.triage('high', 'Production impact confirmed');
      assert.equal(await requests.transition(current, 'submitted', current.version), true);
    }

    const workOrderCases = new WorkOrderUseCases(
      requests,
      orders,
      { generate: () => orderIds.shift()! },
      { now: () => new Date('2026-12-28T09:00:00Z') },
      sla,
    );
    const firstOrder = await workOrderCases.createFromServiceRequest(tenantId, requestIds[0], [
      'HVAC-L2',
    ]);
    const secondOrder = await workOrderCases.createFromServiceRequest(tenantId, requestIds[1], [
      'HVAC-L2',
    ]);
    const qualificationOrder = await workOrderCases.createFromServiceRequest(
      tenantId,
      requestIds[2],
      ['ELECTRICAL-L1'],
    );
    assert.deepEqual(firstOrder.requiredQualifications, ['HVAC-L2']);

    await new TechnicianUseCases(
      technicians,
      { generate: () => technicianId },
      { now: () => now },
    ).register({
      tenantId,
      name: 'Alex Technician',
      email: 'alex-assignment@example.com',
      qualifications: ['HVAC-L2'],
      availability: [
        {
          startAt: new Date('2026-12-29T08:00:00Z'),
          endAt: new Date('2026-12-29T12:00:00Z'),
        },
      ],
    });

    const assignmentCases = new WorkOrderAssignmentUseCases(
      orders,
      technicians,
      assignments,
      { generate: () => assignmentIdQueue.shift()! },
      { now: () => new Date('2026-12-28T10:00:00Z') },
    );
    const race = await Promise.allSettled([
      assignmentCases.assign({
        tenantId,
        workOrderId: firstOrder.id,
        technicianId,
        scheduledStartAt: new Date('2026-12-29T09:00:00Z'),
        scheduledEndAt: new Date('2026-12-29T10:00:00Z'),
      }),
      assignmentCases.assign({
        tenantId,
        workOrderId: secondOrder.id,
        technicianId,
        scheduledStartAt: new Date('2026-12-29T09:30:00Z'),
        scheduledEndAt: new Date('2026-12-29T10:30:00Z'),
      }),
    ]);
    const winnerIndex = race.findIndex((result) => result.status === 'fulfilled');
    assert.notEqual(winnerIndex, -1);
    assert.equal(race.filter((result) => result.status === 'fulfilled').length, 1);
    assert.equal(race.filter((result) => result.status === 'rejected').length, 1);
    const winner = (
      race[winnerIndex] as PromiseFulfilledResult<
        Awaited<ReturnType<typeof assignmentCases.assign>>
      >
    ).value;
    const winnerOrder = winnerIndex === 0 ? firstOrder : secondOrder;
    const otherOrder = winnerIndex === 0 ? secondOrder : firstOrder;

    const released = await assignmentCases.release(
      tenantId,
      winner.id,
      'Customer requested a new time',
    );
    assert.equal(released.status, 'released');
    const adjacent = await assignmentCases.assign({
      tenantId,
      workOrderId: otherOrder.id,
      technicianId,
      scheduledStartAt: new Date('2026-12-29T10:00:00Z'),
      scheduledEndAt: new Date('2026-12-29T11:00:00Z'),
    });
    assert.equal(adjacent.status, 'active');
    assert.equal(await assignments.findById(randomUUID(), winner.id), null);
    assert.equal((await assignmentCases.history(tenantId, winnerOrder.id)).length, 1);

    const outsideAvailability = WorkOrderAssignment.create({
      id: randomUUID(),
      tenantId,
      workOrderId: firstOrder.id,
      technicianId,
      scheduledStartAt: new Date('2026-12-29T07:00:00Z'),
      scheduledEndAt: new Date('2026-12-29T08:00:00Z'),
      createdAt: now,
    });
    await assert.rejects(
      assignments.create(outsideAvailability),
      /scheduled window is outside technician availability/,
    );

    const missingQualification = WorkOrderAssignment.create({
      id: randomUUID(),
      tenantId,
      workOrderId: qualificationOrder.id,
      technicianId,
      scheduledStartAt: new Date('2026-12-29T09:00:00Z'),
      scheduledEndAt: new Date('2026-12-29T10:00:00Z'),
      createdAt: now,
    });
    await assert.rejects(
      assignments.create(missingQualification),
      /technician does not hold all required qualifications/,
    );

    const currentSecondOrder = await orders.findById(tenantId, secondOrder.id);
    assert.ok(currentSecondOrder);
    currentSecondOrder.start();
    assert.equal(
      await orders.transition(currentSecondOrder, 'open', currentSecondOrder.version),
      true,
    );
    const closedWorkOrder = WorkOrderAssignment.create({
      id: randomUUID(),
      tenantId,
      workOrderId: secondOrder.id,
      technicianId,
      scheduledStartAt: new Date('2026-12-29T11:00:00Z'),
      scheduledEndAt: new Date('2026-12-29T12:00:00Z'),
      createdAt: now,
    });
    await assert.rejects(
      assignments.create(closedWorkOrder),
      /only open work orders can be assigned/,
    );

    const currentTechnician = await technicians.findById(tenantId, technicianId);
    assert.ok(currentTechnician);
    currentTechnician.deactivate();
    assert.equal(
      await technicians.save(currentTechnician, currentTechnician.version),
      true,
    );
    const inactiveTechnician = WorkOrderAssignment.create({
      id: randomUUID(),
      tenantId,
      workOrderId: qualificationOrder.id,
      technicianId,
      scheduledStartAt: new Date('2026-12-29T11:00:00Z'),
      scheduledEndAt: new Date('2026-12-29T12:00:00Z'),
      createdAt: now,
    });
    await assert.rejects(assignments.create(inactiveTechnician), /technician is not active/);
  } finally {
    await sql.begin(async (tx) => {
      await tx.unsafe("SELECT set_config('app.tenant_id', $1, true)", [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.work_order_assignments WHERE tenant_id = $1', [
        tenantId,
      ]);
      await tx.unsafe('DELETE FROM field_operations.work_orders WHERE tenant_id = $1', [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.technicians WHERE tenant_id = $1', [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.service_requests WHERE tenant_id = $1', [
        tenantId,
      ]);
      await tx.unsafe('DELETE FROM field_operations.sites WHERE tenant_id = $1', [tenantId]);
      await tx.unsafe('DELETE FROM field_operations.customers WHERE tenant_id = $1', [tenantId]);
    });
  }
});
