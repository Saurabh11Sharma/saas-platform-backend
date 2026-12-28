import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WorkOrderAssignment, WorkOrderAssignmentValidationError } from './work-order-assignment';

const base = {
  id: 'assignment-1',
  tenantId: 'tenant-1',
  workOrderId: 'work-order-1',
  technicianId: 'technician-1',
  scheduledStartAt: new Date('2026-12-29T09:00:00Z'),
  scheduledEndAt: new Date('2026-12-29T10:00:00Z'),
  createdAt: new Date('2026-12-28T10:00:00Z'),
};

describe('WorkOrderAssignment aggregate', () => {
  it('creates an active assignment with a valid schedule', () => {
    const item = WorkOrderAssignment.create(base);
    assert.equal(item.status, 'active');
    assert.equal(item.version, 1);
  });

  it('rejects empty and reversed schedule windows', () => {
    assert.throws(
      () => WorkOrderAssignment.create({ ...base, scheduledEndAt: base.scheduledStartAt }),
      WorkOrderAssignmentValidationError,
    );
    assert.throws(
      () =>
        WorkOrderAssignment.create({
          ...base,
          scheduledEndAt: new Date('2026-12-29T08:00:00Z'),
        }),
      WorkOrderAssignmentValidationError,
    );
  });

  it('requires complete release metadata only for released assignments', () => {
    const releasedAt = new Date('2026-12-28T11:00:00Z');
    assert.throws(
      () => WorkOrderAssignment.create({ ...base, releasedAt }),
      WorkOrderAssignmentValidationError,
    );
    assert.throws(
      () =>
        WorkOrderAssignment.create({
          ...base,
          status: 'released',
          releasedAt,
        }),
      WorkOrderAssignmentValidationError,
    );
    assert.throws(
      () =>
        WorkOrderAssignment.create({
          ...base,
          status: 'active',
          releaseReason: 'Customer rescheduled',
        }),
      WorkOrderAssignmentValidationError,
    );
    assert.throws(
      () =>
        WorkOrderAssignment.create({
          ...base,
          status: 'released',
          releaseReason: 'Customer rescheduled',
        }),
      WorkOrderAssignmentValidationError,
    );
    assert.throws(
      () =>
        WorkOrderAssignment.create({
          ...base,
          status: 'released',
          releasedAt: new Date('2026-12-28T09:00:00Z'),
          releaseReason: 'Customer rescheduled',
        }),
      WorkOrderAssignmentValidationError,
    );
  });

  it('retains release history and rejects repeated release', () => {
    const item = WorkOrderAssignment.create(base);
    item.release('Customer rescheduled', new Date('2026-12-28T11:00:00Z'));
    assert.equal(item.status, 'released');
    assert.equal(item.releaseReason, 'Customer rescheduled');
    assert.throws(
      () => item.release('Again', new Date('2026-12-28T12:00:00Z')),
      WorkOrderAssignmentValidationError,
    );
  });
});
