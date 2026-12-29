import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
  AssetServiceHistoryEntry,
  FieldExecutionValidationError,
  FieldExecutionNotFoundError,
  FieldExecutionReadinessError,
  FieldExecutionRepository,
  FieldExecutionUseCases,
  WorkOrder,
  WorkOrderChecklist,
  WorkOrderEvidence,
  WorkOrderLabourEntry,
  WorkOrderVerification,
} from '../index';

const at = (value: string) => new Date(value);
const tenantId = 'tenant-1';
const workOrderId = 'work-order-1';
const technicianId = 'technician-1';

function fixture() {
  const workOrder = WorkOrder.create({
    id: workOrderId,
    tenantId,
    serviceRequestId: 'request-1',
    customerId: 'customer-1',
    siteId: 'site-1',
    assetId: 'asset-1',
    title: 'Cooling unit repair',
    description: 'Replace damaged fan and test',
    priority: 'high',
    status: 'in_progress',
    createdAt: at('2026-12-28T08:00:00Z'),
    responseDueAt: at('2026-12-28T09:00:00Z'),
    resolutionDueAt: at('2026-12-28T16:00:00Z'),
  });
  const checklists = new Map<string, WorkOrderChecklist>();
  const labour: WorkOrderLabourEntry[] = [];
  const evidence: WorkOrderEvidence[] = [];
  const verifications: WorkOrderVerification[] = [];
  const history: AssetServiceHistoryEntry[] = [];
  let assigned = true;
  let nextId = 0;
  const repository: FieldExecutionRepository = {
    hasActiveAssignment: async (_tenant, _workOrder, technician) =>
      assigned && (technician === undefined || technician === technicianId),
    createChecklist: async (checklist) => {
      checklists.set(checklist.checklistCode, checklist);
    },
    findChecklist: async (_tenant, _workOrder, code) => checklists.get(code.toUpperCase()) ?? null,
    listChecklists: async () => [...checklists.values()],
    saveChecklist: async (checklist, expectedVersion) => {
      if (checklists.get(checklist.checklistCode)?.version !== expectedVersion) return false;
      checklists.set(checklist.checklistCode, checklist);
      return true;
    },
    addLabourEntry: async (entry) => {
      labour.push(entry);
    },
    listLabourEntries: async () => [...labour],
    addEvidence: async (item) => {
      evidence.push(item);
    },
    listEvidence: async () => [...evidence],
    recordRework: async (verification) => {
      verifications.push(verification);
      for (const checklist of checklists.values()) {
        if (checklist.status === 'submitted') {
          const expectedVersion = checklist.version;
          checklist.reopenForRework();
          checklist.advanceVersion(expectedVersion);
        }
      }
      return true;
    },
    approveAndComplete: async (_order, _status, _version, verification) => {
      verifications.push(verification);
      history.push(
        AssetServiceHistoryEntry.create({
          id: 'history-1',
          tenantId,
          assetId: 'asset-1',
          workOrderId,
          verificationId: verification.id,
          summary: verification.notes,
          completedAt: verification.verifiedAt,
        }),
      );
      return true;
    },
    listVerifications: async () => [...verifications],
    listAssetServiceHistory: async () => [...history],
  };

  const useCases = new FieldExecutionUseCases(
    {
      findById: async (scope, id) => (scope === tenantId && id === workOrderId ? workOrder : null),
    },
    repository,
    { generate: () => `generated-${++nextId}` },
    { now: () => at('2026-12-28T14:00:00Z') },
  );
  return {
    useCases,
    workOrder,
    checklist: (code: string) => checklists.get(code),
    labour: () => labour,
    evidence: () => evidence,
    verifications: () => verifications,
    history: () => history,
    setAssigned: (value: boolean) => {
      assigned = value;
    },
  };
}

it('records labour and evidence only for the assigned technician', async () => {
  const test = fixture();
  test.setAssigned(false);
  await assert.rejects(
    test.useCases.addLabour({
      tenantId,
      workOrderId,
      technicianId,
      startedAt: at('2026-12-28T09:00:00Z'),
      endedAt: at('2026-12-28T10:00:00Z'),
    }),
    FieldExecutionReadinessError,
  );
  test.setAssigned(true);
  const entry = await test.useCases.addLabour({
    tenantId,
    workOrderId,
    technicianId,
    startedAt: at('2026-12-28T09:00:00Z'),
    endedAt: at('2026-12-28T10:30:00Z'),
    breakMinutes: 15,
  });
  assert.equal(entry.durationMinutes, 75);
  await test.useCases.addEvidence({
    tenantId,
    workOrderId,
    technicianId,
    evidenceType: 'after_photo',
    storageKey: 'tenant-1/work-orders/work-order-1/after.jpg',
    mediaType: 'image/jpeg',
    byteSize: 4096,
    sha256: 'b'.repeat(64),
    capturedAt: at('2026-12-28T10:30:00Z'),
    uploadedAt: at('2026-12-28T10:31:00Z'),
  });
  assert.equal(test.labour().length, 1);
  assert.equal(test.evidence().length, 1);
});

it('runs versioned checklists, records rework and completes only after a final approval', async () => {
  const test = fixture();
  await test.useCases.createChecklist({
    tenantId,
    workOrderId,
    checklistCode: 'SAFETY-01',
    templateVersion: 3,
    title: 'Safety and operational checks',
    items: [
      { code: 'POWER', description: 'Electrical safety verified', position: 1 },
      { code: 'TEST', description: 'Operational test passed', position: 2 },
    ],
  });
  await test.useCases.answerChecklistItem(tenantId, workOrderId, 'SAFETY-01', 'POWER', 'pass');
  await assert.rejects(
    test.useCases.submitChecklist(tenantId, workOrderId, 'SAFETY-01'),
    FieldExecutionValidationError,
  );
  await test.useCases.answerChecklistItem(
    tenantId,
    workOrderId,
    'SAFETY-01',
    'TEST',
    'not_applicable',
    'Functional test is performed by the customer after handover',
  );
  const submitted = await test.useCases.submitChecklist(tenantId, workOrderId, 'SAFETY-01');
  assert.equal(submitted.status, 'submitted');

  await test.useCases.addLabour({
    tenantId,
    workOrderId,
    technicianId,
    startedAt: at('2026-12-28T09:00:00Z'),
    endedAt: at('2026-12-28T10:00:00Z'),
  });
  await test.useCases.addEvidence({
    tenantId,
    workOrderId,
    technicianId,
    evidenceType: 'after_photo',
    storageKey: 'tenant-1/work-orders/work-order-1/evidence.jpg',
    mediaType: 'image/jpeg',
    byteSize: 5120,
    sha256: 'c'.repeat(64),
    capturedAt: at('2026-12-28T10:00:00Z'),
    uploadedAt: at('2026-12-28T10:01:00Z'),
  });

  const rework = await test.useCases.requestRework(
    tenantId,
    workOrderId,
    'reviewer-1',
    'Attach the signed customer handover form',
  );
  assert.equal(rework.decision, 'rework');
  assert.equal(test.checklist('SAFETY-01')?.status, 'open');
  assert.equal(test.workOrder.status, 'in_progress');

  await test.useCases.answerChecklistItem(
    tenantId,
    workOrderId,
    'SAFETY-01',
    'TEST',
    'pass',
    'Operational test passed after rework',
  );
  await test.useCases.submitChecklist(tenantId, workOrderId, 'SAFETY-01');
  await test.useCases.addEvidence({
    tenantId,
    workOrderId,
    technicianId,
    evidenceType: 'customer_signature',
    storageKey: 'tenant-1/work-orders/work-order-1/customer-signature.pdf',
    mediaType: 'application/pdf',
    byteSize: 2048,
    sha256: 'd'.repeat(64),
    capturedAt: at('2026-12-28T12:00:00Z'),
    uploadedAt: at('2026-12-28T12:01:00Z'),
  });

  const completed = await test.useCases.approveCompletion(
    tenantId,
    workOrderId,
    'reviewer-1',
    'Repair and verification completed. Customer handover recorded.',
  );
  assert.equal(completed.status, 'completed');
  assert.equal(test.verifications().length, 2);
  assert.deepEqual(
    test.verifications().map((item) => item.decision),
    ['rework', 'approved'],
  );
  assert.equal(test.history().length, 1);
});

it('rejects completion before checklist, labour and evidence prerequisites exist', async () => {
  const test = fixture();
  await assert.rejects(
    test.useCases.approveCompletion(tenantId, workOrderId, 'reviewer-1', 'Done'),
    FieldExecutionReadinessError,
  );
  await assert.rejects(
    test.useCases.checklist(tenantId, workOrderId, 'MISSING'),
    FieldExecutionNotFoundError,
  );
  assert.equal(test.workOrder.status, 'in_progress');
});
