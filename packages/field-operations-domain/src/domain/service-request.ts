export type ServiceRequestPriority = 'low' | 'normal' | 'high' | 'urgent';
export type ServiceRequestStatus = 'submitted' | 'triaged' | 'work_order_created' | 'cancelled';

export class ServiceRequestValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ServiceRequestValidationError';
  }
}

export interface ServiceRequestProps {
  readonly id: string;
  readonly tenantId: string;
  readonly customerId: string;
  readonly siteId: string;
  readonly assetId?: string;
  readonly title: string;
  readonly description: string;
  readonly createdAt: Date;
  readonly status?: ServiceRequestStatus;
  readonly priority?: ServiceRequestPriority;
  readonly triageNote?: string;
  readonly cancellationReason?: string;
  readonly version?: number;
}

function requiredText(value: string, field: string, maxLength: number): string {
  const normalized = value.trim();
  if (normalized.length === 0 || Array.from(normalized).length > maxLength) {
    throw new ServiceRequestValidationError(
      `${field} must contain between 1 and ${maxLength} characters`,
    );
  }
  return normalized;
}

/** Aggregate for a tenant-owned request for field service. */
export class ServiceRequest {
  readonly id: string;
  readonly tenantId: string;
  readonly customerId: string;
  readonly siteId: string;
  readonly assetId?: string;
  readonly title: string;
  readonly description: string;
  readonly createdAt: Date;
  private currentStatus: ServiceRequestStatus;
  private currentPriority: ServiceRequestPriority;
  private currentTriageNote?: string;
  private currentCancellationReason?: string;
  private currentVersion: number;

  private constructor(props: ServiceRequestProps) {
    this.id = requiredText(props.id, 'Service request id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.customerId = requiredText(props.customerId, 'Customer id', 160);
    this.siteId = requiredText(props.siteId, 'Site id', 160);
    this.assetId =
      props.assetId === undefined ? undefined : requiredText(props.assetId, 'Asset id', 160);
    this.title = requiredText(props.title, 'Title', 160);
    this.description = requiredText(props.description, 'Description', 5000);
    if (Number.isNaN(props.createdAt.getTime())) {
      throw new ServiceRequestValidationError('Created date must be valid');
    }
    this.createdAt = new Date(props.createdAt);
    this.currentStatus = props.status ?? 'submitted';
    this.currentPriority = props.priority ?? 'normal';
    this.currentTriageNote = props.triageNote;
    this.currentCancellationReason = props.cancellationReason;
    this.currentVersion = props.version ?? 1;
    if (!['submitted', 'triaged', 'work_order_created', 'cancelled'].includes(this.currentStatus)) {
      throw new ServiceRequestValidationError('Service request status is invalid');
    }
    if (!['low', 'normal', 'high', 'urgent'].includes(this.currentPriority)) {
      throw new ServiceRequestValidationError('Service request priority is invalid');
    }
    if (!Number.isInteger(this.currentVersion) || this.currentVersion < 1) {
      throw new ServiceRequestValidationError('Service request version is invalid');
    }
  }

  static submit(props: ServiceRequestProps): ServiceRequest {
    return new ServiceRequest(props);
  }

  get status(): ServiceRequestStatus {
    return this.currentStatus;
  }

  get priority(): ServiceRequestPriority {
    return this.currentPriority;
  }

  get triageNote(): string | undefined {
    return this.currentTriageNote;
  }

  get cancellationReason(): string | undefined {
    return this.currentCancellationReason;
  }

  get version(): number {
    return this.currentVersion;
  }

  /** Called only after the repository confirms a version-checked write. */
  advanceVersion(expectedVersion: number): void {
    if (this.currentVersion !== expectedVersion) {
      throw new ServiceRequestValidationError('Service request version changed unexpectedly');
    }
    this.currentVersion += 1;
  }

  triage(priority: ServiceRequestPriority, note: string): void {
    if (this.currentStatus !== 'submitted' && this.currentStatus !== 'triaged') {
      throw new ServiceRequestValidationError('Only submitted or triaged requests can be triaged');
    }
    if (!['low', 'normal', 'high', 'urgent'].includes(priority)) {
      throw new ServiceRequestValidationError('Service request priority is invalid');
    }
    const normalizedNote = requiredText(note, 'Triage note', 2000);
    this.currentPriority = priority;
    this.currentTriageNote = normalizedNote;
    this.currentStatus = 'triaged';
  }

  markWorkOrderCreated(): void {
    if (this.currentStatus !== 'triaged') {
      throw new ServiceRequestValidationError(
        'A request must be triaged before a work order is created',
      );
    }
    this.currentStatus = 'work_order_created';
  }

  cancel(reason: string): void {
    if (this.currentStatus === 'work_order_created' || this.currentStatus === 'cancelled') {
      throw new ServiceRequestValidationError('This service request cannot be cancelled');
    }
    this.currentCancellationReason = requiredText(reason, 'Cancellation reason', 2000);
    this.currentStatus = 'cancelled';
  }
}
