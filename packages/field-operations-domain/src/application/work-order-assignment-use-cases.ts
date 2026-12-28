import { Technician } from '../domain/technician';
import { WorkOrder } from '../domain/work-order';
import { WorkOrderAssignment } from '../domain/work-order-assignment';
import { Clock } from './ports/clock';
import { IdGenerator } from './ports/id-generator';

export interface AssignmentWorkOrderReader {
  findById(tenantId: string, workOrderId: string): Promise<WorkOrder | null>;
}

export interface AssignmentTechnicianReader {
  findById(tenantId: string, technicianId: string): Promise<Technician | null>;
}

export interface WorkOrderAssignmentRepository {
  create(assignment: WorkOrderAssignment): Promise<void>;
  findById(tenantId: string, assignmentId: string): Promise<WorkOrderAssignment | null>;
  findActiveByWorkOrder(tenantId: string, workOrderId: string): Promise<WorkOrderAssignment | null>;
  listByWorkOrder(tenantId: string, workOrderId: string): Promise<WorkOrderAssignment[]>;
  release(assignment: WorkOrderAssignment, expectedVersion: number): Promise<boolean>;
}

export class AssignmentNotFoundError extends Error {
  constructor() {
    super('Work order or technician was not found');
    this.name = 'AssignmentNotFoundError';
  }
}

export class AssignmentConflictError extends Error {
  constructor() {
    super('The work order or technician assignment changed, or the schedule conflicts');
    this.name = 'AssignmentConflictError';
  }
}

export class AssignmentEligibilityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AssignmentEligibilityError';
  }
}

export interface AssignTechnicianCommand {
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly technicianId: string;
  readonly scheduledStartAt: Date;
  readonly scheduledEndAt: Date;
}

export class WorkOrderAssignmentUseCases {
  constructor(
    private readonly workOrders: AssignmentWorkOrderReader,
    private readonly technicians: AssignmentTechnicianReader,
    private readonly assignments: WorkOrderAssignmentRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async assign(command: AssignTechnicianCommand): Promise<WorkOrderAssignment> {
    const [workOrder, technician] = await Promise.all([
      this.workOrders.findById(command.tenantId, command.workOrderId),
      this.technicians.findById(command.tenantId, command.technicianId),
    ]);
    if (!workOrder || !technician) {
      throw new AssignmentNotFoundError();
    }
    if (workOrder.status !== 'open') {
      throw new AssignmentEligibilityError('Only open work orders can be assigned');
    }
    if (technician.status !== 'active') {
      throw new AssignmentEligibilityError('Inactive technicians cannot be assigned');
    }
    if (!technician.canPerform(workOrder.requiredQualifications)) {
      throw new AssignmentEligibilityError('Technician does not hold all required qualifications');
    }
    if (!technician.isAvailable(command.scheduledStartAt, command.scheduledEndAt)) {
      throw new AssignmentEligibilityError('Scheduled window is outside technician availability');
    }
    if (await this.assignments.findActiveByWorkOrder(command.tenantId, command.workOrderId)) {
      throw new AssignmentConflictError();
    }

    const assignment = WorkOrderAssignment.create({
      id: this.ids.generate(),
      tenantId: command.tenantId,
      workOrderId: command.workOrderId,
      technicianId: command.technicianId,
      scheduledStartAt: command.scheduledStartAt,
      scheduledEndAt: command.scheduledEndAt,
      createdAt: this.clock.now(),
    });

    try {
      await this.assignments.create(assignment);
    } catch (error) {
      if (error instanceof Error && /unique|exclusion|overlap|conflict/i.test(error.message)) {
        throw new AssignmentConflictError();
      }
      throw error;
    }
    return assignment;
  }

  async release(
    tenantId: string,
    assignmentId: string,
    reason: string,
  ): Promise<WorkOrderAssignment> {
    const assignment = await this.assignments.findById(tenantId, assignmentId);
    if (!assignment) {
      throw new AssignmentNotFoundError();
    }
    const expectedVersion = assignment.version;
    assignment.release(reason, this.clock.now());
    if (!(await this.assignments.release(assignment, expectedVersion))) {
      throw new AssignmentConflictError();
    }
    assignment.advanceVersion(expectedVersion);
    return assignment;
  }

  async history(tenantId: string, workOrderId: string): Promise<WorkOrderAssignment[]> {
    return this.assignments.listByWorkOrder(tenantId, workOrderId);
  }
}
