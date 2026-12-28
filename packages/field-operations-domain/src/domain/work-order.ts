import { ServiceRequestPriority } from './service-request';

export type WorkOrderStatus = 'open' | 'in_progress' | 'completed' | 'cancelled';

export class WorkOrderValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkOrderValidationError';
  }
}

export interface WorkOrderProps {
  readonly id: string;
  readonly tenantId: string;
  readonly serviceRequestId: string;
  readonly customerId: string;
  readonly siteId: string;
  readonly assetId?: string;
  readonly title: string;
  readonly description: string;
  readonly priority: ServiceRequestPriority;
  readonly responseDueAt: Date;
  readonly resolutionDueAt: Date;
  readonly createdAt: Date;
  readonly status?: WorkOrderStatus;
  readonly completedAt?: Date;
  readonly cancellationReason?: string;
  readonly version?: number;
  readonly requiredQualifications?: string[];
}

function requiredText(value: string, field: string, maxLength: number): string {
  const normalized = value.trim();
  if (normalized.length === 0 || Array.from(normalized).length > maxLength) {
    throw new WorkOrderValidationError(
      `${field} must contain between 1 and ${maxLength} characters`,
    );
  }
  return normalized;
}

function validDate(value: Date, field: string): Date {
  if (Number.isNaN(value.getTime())) {
    throw new WorkOrderValidationError(`${field} must be a valid date`);
  }
  return new Date(value);
}

/** Work order aggregate created from a triaged service request. */
export class WorkOrder {
  readonly id: string;
  readonly tenantId: string;
  readonly serviceRequestId: string;
  readonly customerId: string;
  readonly siteId: string;
  readonly assetId?: string;
  readonly title: string;
  readonly description: string;
  readonly priority: ServiceRequestPriority;
  readonly responseDueAt: Date;
  readonly resolutionDueAt: Date;
  readonly createdAt: Date;
  readonly requiredQualifications: string[];
  private currentStatus: WorkOrderStatus;
  private currentCompletedAt?: Date;
  private currentCancellationReason?: string;
  private currentVersion: number;

  private constructor(props: WorkOrderProps) {
    this.id = requiredText(props.id, 'Work order id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.serviceRequestId = requiredText(props.serviceRequestId, 'Service request id', 160);
    this.customerId = requiredText(props.customerId, 'Customer id', 160);
    this.siteId = requiredText(props.siteId, 'Site id', 160);
    this.assetId =
      props.assetId === undefined ? undefined : requiredText(props.assetId, 'Asset id', 160);
    this.title = requiredText(props.title, 'Title', 160);
    this.description = requiredText(props.description, 'Description', 5000);
    this.priority = props.priority;
    this.requiredQualifications = [
      ...new Set(
        (props.requiredQualifications ?? []).map((code) => {
          const normalized = requiredText(code, 'Required qualification', 64).toUpperCase();
          if (!/^[A-Z0-9][A-Z0-9._-]{1,63}$/.test(normalized)) {
            throw new WorkOrderValidationError(
              'Required qualification contains unsupported characters',
            );
          }
          return normalized;
        }),
      ),
    ].sort();
    this.createdAt = validDate(props.createdAt, 'Created date');
    this.responseDueAt = validDate(props.responseDueAt, 'Response due date');
    this.resolutionDueAt = validDate(props.resolutionDueAt, 'Resolution due date');
    if (
      this.responseDueAt.getTime() < this.createdAt.getTime() ||
      this.resolutionDueAt.getTime() < this.responseDueAt.getTime()
    ) {
      throw new WorkOrderValidationError('SLA deadlines must be ordered after work order creation');
    }
    this.currentStatus = props.status ?? 'open';
    this.currentCompletedAt =
      props.completedAt === undefined ? undefined : validDate(props.completedAt, 'Completed date');
    this.currentCancellationReason =
      props.cancellationReason === undefined
        ? undefined
        : requiredText(props.cancellationReason, 'Cancellation reason', 2000);
    this.currentVersion = props.version ?? 1;
    if (!['open', 'in_progress', 'completed', 'cancelled'].includes(this.currentStatus)) {
      throw new WorkOrderValidationError('Work order status is invalid');
    }
    if (!['low', 'normal', 'high', 'urgent'].includes(this.priority)) {
      throw new WorkOrderValidationError('Work order priority is invalid');
    }
    if (!Number.isInteger(this.currentVersion) || this.currentVersion < 1) {
      throw new WorkOrderValidationError('Work order version is invalid');
    }
    if (this.currentStatus === 'completed' && this.currentCompletedAt === undefined) {
      throw new WorkOrderValidationError('Completed work orders require a completion date');
    }
    if (
      this.currentCompletedAt !== undefined &&
      this.currentCompletedAt.getTime() < this.createdAt.getTime()
    ) {
      throw new WorkOrderValidationError('Completed date cannot be before work order creation');
    }
    if (this.currentStatus !== 'completed' && this.currentCompletedAt !== undefined) {
      throw new WorkOrderValidationError('Only completed work orders can have a completion date');
    }
    if (this.currentStatus === 'cancelled' && this.currentCancellationReason === undefined) {
      throw new WorkOrderValidationError('Cancelled work orders require a cancellation reason');
    }
    if (this.currentStatus !== 'cancelled' && this.currentCancellationReason !== undefined) {
      throw new WorkOrderValidationError(
        'Only cancelled work orders can have a cancellation reason',
      );
    }
  }

  static create(props: WorkOrderProps): WorkOrder {
    return new WorkOrder(props);
  }

  get status(): WorkOrderStatus {
    return this.currentStatus;
  }

  get completedAt(): Date | undefined {
    return this.currentCompletedAt === undefined ? undefined : new Date(this.currentCompletedAt);
  }

  get cancellationReason(): string | undefined {
    return this.currentCancellationReason;
  }

  get version(): number {
    return this.currentVersion;
  }

  start(): void {
    if (this.currentStatus !== 'open') {
      throw new WorkOrderValidationError('Only open work orders can be started');
    }
    this.currentStatus = 'in_progress';
  }

  complete(completedAt: Date): void {
    if (this.currentStatus !== 'in_progress') {
      throw new WorkOrderValidationError('Only in-progress work orders can be completed');
    }
    const normalizedCompletedAt = validDate(completedAt, 'Completed date');
    if (normalizedCompletedAt.getTime() < this.createdAt.getTime()) {
      throw new WorkOrderValidationError('Completed date cannot be before work order creation');
    }
    this.currentCompletedAt = normalizedCompletedAt;
    this.currentStatus = 'completed';
  }

  cancel(reason: string): void {
    if (this.currentStatus === 'completed' || this.currentStatus === 'cancelled') {
      throw new WorkOrderValidationError('This work order cannot be cancelled');
    }
    this.currentCancellationReason = requiredText(reason, 'Cancellation reason', 2000);
    this.currentStatus = 'cancelled';
  }

  /** Called only after the repository confirms a version-checked write. */
  advanceVersion(expectedVersion: number): void {
    if (this.currentVersion !== expectedVersion) {
      throw new WorkOrderValidationError('Work order version changed unexpectedly');
    }
    this.currentVersion += 1;
  }
}
