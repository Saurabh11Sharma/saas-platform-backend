import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { WorkOrder, WorkOrderValidationError } from './work-order';

const base = {
  id: 'work-order-1',
  tenantId: 'tenant-1',
  serviceRequestId: 'request-1',
  customerId: 'customer-1',
  siteId: 'site-1',
  assetId: 'asset-1',
  title: 'Cooling unit failure',
  description: 'The cooling unit is not maintaining the target temperature.',
  priority: 'high' as const,
  createdAt: new Date('2026-12-28T10:00:00.000Z'),
  responseDueAt: new Date('2026-12-28T14:00:00.000Z'),
  resolutionDueAt: new Date('2026-12-30T10:00:00.000Z'),
};

describe('WorkOrder aggregate', () => {
  it('starts open with a versioned SLA snapshot', () => {
    const workOrder = WorkOrder.create(base);
    assert.equal(workOrder.status, 'open');
    assert.equal(workOrder.version, 1);
    assert.equal(workOrder.priority, 'high');
    assert.equal(workOrder.resolutionDueAt.toISOString(), base.resolutionDueAt.toISOString());
  });

  it('requires ordered SLA deadlines', () => {
    assert.throws(
      () => WorkOrder.create({ ...base, responseDueAt: new Date('2026-12-28T09:00:00.000Z') }),
      WorkOrderValidationError,
    );
    assert.throws(
      () => WorkOrder.create({ ...base, resolutionDueAt: new Date('2026-12-28T13:00:00.000Z') }),
      WorkOrderValidationError,
    );
  });

  it('enforces start and completion lifecycle transitions', () => {
    const workOrder = WorkOrder.create(base);
    assert.throws(() => workOrder.complete(new Date()), WorkOrderValidationError);
    workOrder.start();
    assert.equal(workOrder.status, 'in_progress');
    workOrder.complete(new Date('2026-12-28T12:00:00.000Z'));
    assert.equal(workOrder.status, 'completed');
    assert.equal(workOrder.completedAt?.toISOString(), '2026-12-28T12:00:00.000Z');
    assert.throws(() => workOrder.cancel('Not needed'), WorkOrderValidationError);
  });

  it('keeps the aggregate unchanged when an invalid completion date is supplied', () => {
    const workOrder = WorkOrder.create(base);
    workOrder.start();
    assert.throws(
      () => workOrder.complete(new Date('2026-12-28T09:00:00.000Z')),
      WorkOrderValidationError,
    );
    assert.equal(workOrder.status, 'in_progress');
    assert.equal(workOrder.completedAt, undefined);
  });

  it('supports cancellation before completion and rejects repeated cancellation', () => {
    const workOrder = WorkOrder.create(base);
    workOrder.cancel('Customer withdrew request');
    assert.equal(workOrder.status, 'cancelled');
    assert.equal(workOrder.cancellationReason, 'Customer withdrew request');
    assert.throws(() => workOrder.start(), WorkOrderValidationError);
    assert.throws(() => workOrder.cancel('Again'), WorkOrderValidationError);
  });

  it('advances only the expected persistence version', () => {
    const workOrder = WorkOrder.create(base);
    workOrder.advanceVersion(1);
    assert.equal(workOrder.version, 2);
    assert.throws(() => workOrder.advanceVersion(1), WorkOrderValidationError);
  });
});
