import assert from 'node:assert/strict';
import { it } from 'node:test';
import { Technician } from '../domain/technician';
import { WorkOrder } from '../domain/work-order';
import { WorkOrderAssignment } from '../domain/work-order-assignment';
import {
  AssignmentConflictError,
  AssignmentEligibilityError,
  WorkOrderAssignmentUseCases,
} from './work-order-assignment-use-cases';

const at = (value: string) => new Date(value);

const order = WorkOrder.create({
  id: 'wo',
  tenantId: 'tenant',
  serviceRequestId: 'req',
  customerId: 'cust',
  siteId: 'site',
  title: 'Repair',
  description: 'Repair equipment',
  priority: 'high',
  requiredQualifications: ['HVAC-L2'],
  createdAt: at('2026-12-28T08:00:00Z'),
  responseDueAt: at('2026-12-28T09:00:00Z'),
  resolutionDueAt: at('2026-12-29T09:00:00Z'),
});

const technician = (
  qualifications: string[],
  status: 'active' | 'inactive' = 'active',
) =>
  Technician.register({
    id: 'tech',
    tenantId: 'tenant',
    name: 'Alex',
    email: 'alex@example.com',
    createdAt: at('2026-12-28T08:00:00Z'),
    qualifications,
    status,
    availability: [
      {
        startAt: at('2026-12-29T08:00:00Z'),
        endAt: at('2026-12-29T12:00:00Z'),
      },
    ],
  });

const command = {
  tenantId: 'tenant',
  workOrderId: 'wo',
  technicianId: 'tech',
  scheduledStartAt: at('2026-12-29T09:00:00Z'),
  scheduledEndAt: at('2026-12-29T10:00:00Z'),
};

it('checks active status, required qualifications and declared availability', async () => {
  const build = (item: Technician) =>
    new WorkOrderAssignmentUseCases(
      { findById: async () => order },
      { findById: async () => item },
      {
        create: async () => {},
        findById: async () => null,
        findActiveByWorkOrder: async () => null,
        listByWorkOrder: async () => [],
        release: async () => true,
      },
      { generate: () => 'a' },
      { now: () => at('2026-12-28T09:00:00Z') },
    );

  await assert.rejects(
    build(technician(['ELECTRICAL-L1'])).assign(command),
    AssignmentEligibilityError,
  );
  await assert.rejects(
    build(technician(['HVAC-L2'], 'inactive')).assign(command),
    AssignmentEligibilityError,
  );
  await assert.rejects(
    build(technician(['HVAC-L2'])).assign({
      ...command,
      scheduledStartAt: at('2026-12-29T07:00:00Z'),
    }),
    AssignmentEligibilityError,
  );
  assert.equal((await build(technician(['HVAC-L2'])).assign(command)).status, 'active');
});

it('rejects a second active assignment for one work order', async () => {
  const active = WorkOrderAssignment.create({
    id: 'old',
    tenantId: 'tenant',
    workOrderId: 'wo',
    technicianId: 'tech',
    scheduledStartAt: command.scheduledStartAt,
    scheduledEndAt: command.scheduledEndAt,
    createdAt: at('2026-12-28T09:00:00Z'),
  });
  const useCases = new WorkOrderAssignmentUseCases(
    { findById: async () => order },
    { findById: async () => technician(['HVAC-L2']) },
    {
      create: async () => {
        throw Error('not expected');
      },
      findById: async () => active,
      findActiveByWorkOrder: async () => active,
      listByWorkOrder: async () => [active],
      release: async () => true,
    },
    { generate: () => 'new' },
    { now: () => at('2026-12-28T09:00:00Z') },
  );
  await assert.rejects(useCases.assign(command), AssignmentConflictError);
});
