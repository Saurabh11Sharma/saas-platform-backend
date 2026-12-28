import { ServiceRequest, ServiceRequestPriority } from '../domain/service-request';
import { WorkOrder, WorkOrderStatus } from '../domain/work-order';
import { Clock } from './ports/clock';
import { IdGenerator } from './ports/id-generator';
import { ServiceRequestRepository } from './service-request-use-cases';

export interface SlaTargets {
  readonly responseMinutes: number;
  readonly resolutionMinutes: number;
}

export interface SlaPolicy {
  targetsFor(priority: ServiceRequestPriority): SlaTargets;
}

export class ConfiguredSlaPolicy implements SlaPolicy {
  private readonly targets: Record<ServiceRequestPriority, SlaTargets>;

  constructor(targets: Record<ServiceRequestPriority, SlaTargets>) {
    this.targets = {
      low: { ...targets.low },
      normal: { ...targets.normal },
      high: { ...targets.high },
      urgent: { ...targets.urgent },
    };
    for (const priority of ['low', 'normal', 'high', 'urgent'] as const) {
      const target = this.targets[priority];
      if (
        !Number.isInteger(target.responseMinutes) ||
        !Number.isInteger(target.resolutionMinutes) ||
        target.responseMinutes < 1 ||
        target.resolutionMinutes < target.responseMinutes
      ) {
        throw new RangeError(`SLA targets for ${priority} are invalid`);
      }
    }
  }

  targetsFor(priority: ServiceRequestPriority): SlaTargets {
    return { ...this.targets[priority] };
  }
}

export interface WorkOrderRepository {
  createFromServiceRequest(
    request: ServiceRequest,
    workOrder: WorkOrder,
    expectedRequestVersion: number,
  ): Promise<boolean>;
  findById(tenantId: string, workOrderId: string): Promise<WorkOrder | null>;
  list(tenantId: string, limit?: number): Promise<WorkOrder[]>;
  transition(
    workOrder: WorkOrder,
    expectedStatus: WorkOrderStatus,
    expectedVersion: number,
  ): Promise<boolean>;
}

export class WorkOrderNotFoundError extends Error {
  constructor() {
    super('Work order was not found');
    this.name = 'WorkOrderNotFoundError';
  }
}

export class WorkOrderConflictError extends Error {
  constructor() {
    super('Work order or source request changed before the operation could be saved');
    this.name = 'WorkOrderConflictError';
  }
}

/** Tenant scope must be derived from a verified principal by the inbound boundary. */
export class WorkOrderUseCases {
  constructor(
    private readonly requests: ServiceRequestRepository,
    private readonly workOrders: WorkOrderRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly slaPolicy: SlaPolicy,
  ) {}

  async createFromServiceRequest(
    tenantId: string,
    requestId: string,
    requiredQualifications: string[] = [],
  ): Promise<WorkOrder> {
    const request = await this.requests.findById(tenantId, requestId);
    if (request === null) {
      throw new WorkOrderNotFoundError();
    }
    const expectedRequestVersion = request.version;
    request.markWorkOrderCreated();
    const createdAt = this.clock.now();
    const targets = this.slaPolicy.targetsFor(request.priority);
    const workOrder = WorkOrder.create({
      id: this.ids.generate(),
      tenantId: request.tenantId,
      serviceRequestId: request.id,
      customerId: request.customerId,
      siteId: request.siteId,
      assetId: request.assetId,
      title: request.title,
      description: request.description,
      priority: request.priority,
      requiredQualifications,
      createdAt,
      responseDueAt: new Date(createdAt.getTime() + targets.responseMinutes * 60_000),
      resolutionDueAt: new Date(createdAt.getTime() + targets.resolutionMinutes * 60_000),
    });
    if (
      !(await this.workOrders.createFromServiceRequest(request, workOrder, expectedRequestVersion))
    ) {
      throw new WorkOrderConflictError();
    }
    request.advanceVersion(expectedRequestVersion);
    return workOrder;
  }

  async find(tenantId: string, workOrderId: string): Promise<WorkOrder> {
    const workOrder = await this.workOrders.findById(tenantId, workOrderId);
    if (workOrder === null) {
      throw new WorkOrderNotFoundError();
    }
    return workOrder;
  }

  async list(tenantId: string, limit = 50): Promise<WorkOrder[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError('Work order list limit must be between 1 and 100');
    }
    return this.workOrders.list(tenantId, limit);
  }

  async start(tenantId: string, workOrderId: string): Promise<WorkOrder> {
    const workOrder = await this.find(tenantId, workOrderId);
    const expectedStatus = workOrder.status;
    const expectedVersion = workOrder.version;
    workOrder.start();
    await this.persistTransition(workOrder, expectedStatus, expectedVersion);
    return workOrder;
  }

  async complete(tenantId: string, workOrderId: string): Promise<WorkOrder> {
    const workOrder = await this.find(tenantId, workOrderId);
    const expectedStatus = workOrder.status;
    const expectedVersion = workOrder.version;
    workOrder.complete(this.clock.now());
    await this.persistTransition(workOrder, expectedStatus, expectedVersion);
    return workOrder;
  }

  async cancel(tenantId: string, workOrderId: string, reason: string): Promise<WorkOrder> {
    const workOrder = await this.find(tenantId, workOrderId);
    const expectedStatus = workOrder.status;
    const expectedVersion = workOrder.version;
    workOrder.cancel(reason);
    await this.persistTransition(workOrder, expectedStatus, expectedVersion);
    return workOrder;
  }

  private async persistTransition(
    workOrder: WorkOrder,
    expectedStatus: WorkOrderStatus,
    expectedVersion: number,
  ): Promise<void> {
    if (!(await this.workOrders.transition(workOrder, expectedStatus, expectedVersion))) {
      throw new WorkOrderConflictError();
    }
    workOrder.advanceVersion(expectedVersion);
  }
}
