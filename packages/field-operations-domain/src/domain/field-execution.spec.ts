import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AssetServiceHistoryEntry,
  FieldExecutionValidationError,
  WorkOrderChecklist,
  WorkOrderEvidence,
  WorkOrderLabourEntry,
  WorkOrderVerification,
} from './field-execution';

const at = (value: string) => new Date(value);
const createdAt = at('2026-12-28T08:00:00Z');

describe('Field execution domain', () => {
  it('requires required checklist items to pass or be marked not applicable before submission', () => {
    const checklist = WorkOrderChecklist.create({
      id: 'checklist-1',
      tenantId: 'tenant-1',
      workOrderId: 'work-order-1',
      checklistCode: 'SAFETY-01',
      templateVersion: 2,
      title: 'Safety inspection',
      createdAt,
      items: [
        { code: 'POWER', description: 'Isolate power', position: 1 },
        { code: 'GUARD', description: 'Inspect safety guard', position: 2 },
      ],
    });

    checklist.answerItem('POWER', 'pass', undefined, at('2026-12-28T09:00:00Z'));
    assert.throws(
      () => checklist.submit(at('2026-12-28T09:01:00Z')),
      FieldExecutionValidationError,
    );
    checklist.answerItem(
      'GUARD',
      'not_applicable',
      'Guard is not fitted to this model',
      at('2026-12-28T09:02:00Z'),
    );
    checklist.submit(at('2026-12-28T09:03:00Z'));
    assert.equal(checklist.status, 'submitted');
    assert.equal(checklist.items[1].result, 'not_applicable');
    assert.throws(
      () => checklist.answerItem('POWER', 'fail', 'Unsafe', at('2026-12-28T09:04:00Z')),
      FieldExecutionValidationError,
    );
  });

  it('reopens a submitted checklist after a rework decision without losing answers', () => {
    const checklist = WorkOrderChecklist.create({
      id: 'checklist-1',
      tenantId: 'tenant-1',
      workOrderId: 'work-order-1',
      checklistCode: 'FINAL',
      templateVersion: 1,
      title: 'Final checks',
      createdAt,
      items: [{ code: 'TEST', description: 'Run operational test', position: 1 }],
    });
    checklist.answerItem('TEST', 'pass', undefined, at('2026-12-28T09:00:00Z'));
    checklist.submit(at('2026-12-28T09:01:00Z'));
    checklist.advanceVersion(1);
    checklist.reopenForRework();
    assert.equal(checklist.status, 'open');
    assert.equal(checklist.submittedAt, undefined);
    assert.equal(checklist.items[0].result, 'pass');
    checklist.answerItem('TEST', 'pass', 'Retest passed after repair', at('2026-12-28T10:00:00Z'));
  });

  it('calculates technician labour time after breaks and rejects invalid intervals', () => {
    const entry = WorkOrderLabourEntry.create({
      id: 'labour-1',
      tenantId: 'tenant-1',
      workOrderId: 'work-order-1',
      technicianId: 'technician-1',
      startedAt: at('2026-12-28T09:00:00Z'),
      endedAt: at('2026-12-28T11:30:00Z'),
      breakMinutes: 15,
      notes: 'Replaced the cooling fan',
      createdAt,
    });
    assert.equal(entry.durationMinutes, 135);
    assert.throws(
      () =>
        WorkOrderLabourEntry.create({
          id: 'labour-2',
          tenantId: 'tenant-1',
          workOrderId: 'work-order-1',
          technicianId: 'technician-1',
          startedAt: at('2026-12-28T09:00:00Z'),
          endedAt: at('2026-12-28T10:00:00Z'),
          breakMinutes: 60,
          createdAt,
        }),
      FieldExecutionValidationError,
    );
  });

  it('validates evidence storage keys, file types, sizes and content hashes', () => {
    const evidence = WorkOrderEvidence.create({
      id: 'evidence-1',
      tenantId: 'tenant-1',
      workOrderId: 'work-order-1',
      technicianId: 'technician-1',
      evidenceType: 'after_photo',
      storageKey: 'tenant-1/work-orders/work-order-1/after.jpg',
      mediaType: 'image/jpeg',
      byteSize: 1024,
      sha256: 'a'.repeat(64),
      capturedAt: at('2026-12-28T10:00:00Z'),
      uploadedAt: at('2026-12-28T10:01:00Z'),
    });
    assert.equal(evidence.mediaType, 'image/jpeg');
    assert.throws(
      () =>
        WorkOrderEvidence.create({
          id: 'evidence-2',
          tenantId: 'tenant-1',
          workOrderId: 'work-order-1',
          technicianId: 'technician-1',
          evidenceType: 'after_photo',
          storageKey: '../escape.jpg',
          mediaType: 'image/jpeg',
          byteSize: 1024,
          sha256: 'a'.repeat(64),
          capturedAt: at('2026-12-28T10:00:00Z'),
          uploadedAt: at('2026-12-28T10:01:00Z'),
        }),
      FieldExecutionValidationError,
    );
    assert.throws(
      () =>
        WorkOrderEvidence.create({
          id: 'evidence-3',
          tenantId: 'tenant-1',
          workOrderId: 'work-order-1',
          technicianId: 'technician-1',
          evidenceType: 'document',
          storageKey: 'tenant-1/evidence/document.exe',
          mediaType: 'application/x-msdownload',
          byteSize: 1024,
          sha256: 'a'.repeat(64),
          capturedAt: at('2026-12-28T10:00:00Z'),
          uploadedAt: at('2026-12-28T10:01:00Z'),
        }),
      FieldExecutionValidationError,
    );
  });

  it('retains verification decisions and validates asset service history', () => {
    const rework = WorkOrderVerification.create({
      id: 'verification-1',
      tenantId: 'tenant-1',
      workOrderId: 'work-order-1',
      decision: 'rework',
      verifiedBy: 'quality-reviewer-1',
      notes: 'Repeat pressure test after the seal replacement',
      verifiedAt: at('2026-12-28T11:00:00Z'),
    });
    const approved = WorkOrderVerification.create({
      id: 'verification-2',
      tenantId: 'tenant-1',
      workOrderId: 'work-order-1',
      decision: 'approved',
      verifiedBy: 'quality-reviewer-1',
      notes: 'Repair verified. Unit passed operational checks.',
      verifiedAt: at('2026-12-28T13:00:00Z'),
    });
    assert.equal(rework.decision, 'rework');
    assert.equal(approved.decision, 'approved');

    const history = AssetServiceHistoryEntry.create({
      id: 'history-1',
      tenantId: 'tenant-1',
      assetId: 'asset-1',
      workOrderId: 'work-order-1',
      verificationId: approved.id,
      summary: approved.notes,
      completedAt: approved.verifiedAt,
    });
    assert.equal(history.verificationId, approved.id);
    assert.throws(
      () =>
        WorkOrderVerification.create({
          id: 'verification-3',
          tenantId: 'tenant-1',
          workOrderId: 'work-order-1',
          decision: 'rework',
          verifiedBy: 'reviewer',
          notes: ' ',
          verifiedAt: at('2026-12-28T14:00:00Z'),
        }),
      FieldExecutionValidationError,
    );
  });
});
