import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ServiceRequest, ServiceRequestValidationError } from './service-request';

const base = {
  id: 'request-1',
  tenantId: 'tenant-1',
  customerId: 'customer-1',
  siteId: 'site-1',
  assetId: 'asset-1',
  title: 'Cooling unit failure',
  description: 'The cooling unit is not maintaining the target temperature.',
  createdAt: new Date('2026-12-27T10:00:00.000Z'),
};

describe('ServiceRequest aggregate', () => {
  it('submits with normal priority and submitted status', () => {
    const request = ServiceRequest.submit(base);
    assert.equal(request.status, 'submitted');
    assert.equal(request.priority, 'normal');
  });

  it('validates required request content and timestamps', () => {
    assert.throws(
      () => ServiceRequest.submit({ ...base, title: ' ' }),
      ServiceRequestValidationError,
    );
    assert.throws(
      () => ServiceRequest.submit({ ...base, createdAt: new Date('invalid') }),
      ServiceRequestValidationError,
    );
  });

  it('supports triage and allows priority to be revised before dispatch', () => {
    const request = ServiceRequest.submit(base);
    request.triage('high', 'Production impact confirmed');
    assert.equal(request.status, 'triaged');
    assert.equal(request.priority, 'high');
    request.triage('urgent', 'Safety risk identified');
    assert.equal(request.priority, 'urgent');
    assert.equal(request.triageNote, 'Safety risk identified');
  });

  it('requires triage before a work order can be created', () => {
    const request = ServiceRequest.submit(base);
    assert.throws(() => request.markWorkOrderCreated(), ServiceRequestValidationError);
    assert.throws(() => request.triage('urgent', ' '), ServiceRequestValidationError);
    assert.equal(request.priority, 'normal');
    request.triage('normal', 'Initial assessment complete');
    request.markWorkOrderCreated();
    assert.equal(request.status, 'work_order_created');
  });

  it('supports cancellation before work order creation and rejects terminal transitions', () => {
    const request = ServiceRequest.submit(base);
    request.cancel('Duplicate request');
    assert.equal(request.status, 'cancelled');
    assert.equal(request.cancellationReason, 'Duplicate request');
    assert.equal(request.triageNote, undefined);
    assert.throws(() => request.triage('high', 'Reopen'), ServiceRequestValidationError);
    assert.throws(() => request.cancel('Again'), ServiceRequestValidationError);
  });

  it('does not allow cancellation after work order creation', () => {
    const request = ServiceRequest.submit(base);
    request.triage('high', 'Requires technician visit');
    request.markWorkOrderCreated();
    assert.throws(() => request.cancel('No longer needed'), ServiceRequestValidationError);
  });
});
