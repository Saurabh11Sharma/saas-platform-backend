export type WorkOrderAssignmentStatus = 'active' | 'released' | 'completed';

export interface WorkOrderAssignmentProps {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly technicianId: string;
  readonly scheduledStartAt: Date;
  readonly scheduledEndAt: Date;
  readonly createdAt: Date;
  readonly status?: WorkOrderAssignmentStatus;
  readonly releasedAt?: Date;
  readonly releaseReason?: string;
  readonly version?: number;
}

export class WorkOrderAssignmentValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkOrderAssignmentValidationError';
  }
}

function requiredText(value: string, field: string, maxLength: number): string {
  const normalized = value.trim();
  if (!normalized || Array.from(normalized).length > maxLength) {
    throw new WorkOrderAssignmentValidationError(
      `${field} must contain between 1 and ${maxLength} characters`,
    );
  }
  return normalized;
}

function validDate(value: Date, field: string): Date {
  if (Number.isNaN(value.getTime())) {
    throw new WorkOrderAssignmentValidationError(`${field} must be valid`);
  }
  return new Date(value);
}

export class WorkOrderAssignment {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly technicianId: string;
  readonly scheduledStartAt: Date;
  readonly scheduledEndAt: Date;
  readonly createdAt: Date;
  private currentStatus: WorkOrderAssignmentStatus;
  private currentReleasedAt?: Date;
  private currentReleaseReason?: string;
  private currentVersion: number;

  private constructor(props: WorkOrderAssignmentProps) {
    this.id = requiredText(props.id, 'Assignment id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.workOrderId = requiredText(props.workOrderId, 'Work order id', 160);
    this.technicianId = requiredText(props.technicianId, 'Technician id', 160);
    this.scheduledStartAt = validDate(props.scheduledStartAt, 'Scheduled start');
    this.scheduledEndAt = validDate(props.scheduledEndAt, 'Scheduled end');
    this.createdAt = validDate(props.createdAt, 'Created date');
    if (this.scheduledEndAt.getTime() <= this.scheduledStartAt.getTime()) {
      throw new WorkOrderAssignmentValidationError('Assignment end must be after its start');
    }
    this.currentStatus = props.status ?? 'active';
    if (!['active', 'released', 'completed'].includes(this.currentStatus)) {
      throw new WorkOrderAssignmentValidationError('Assignment status is invalid');
    }
    this.currentReleasedAt =
      props.releasedAt === undefined ? undefined : validDate(props.releasedAt, 'Released date');
    this.currentReleaseReason =
      props.releaseReason === undefined
        ? undefined
        : requiredText(props.releaseReason, 'Release reason', 2000);
    const hasReleasedAt = this.currentReleasedAt !== undefined;
    const hasReleaseReason = this.currentReleaseReason !== undefined;
    if (
      (this.currentStatus === 'released' && (!hasReleasedAt || !hasReleaseReason)) ||
      (this.currentStatus !== 'released' && (hasReleasedAt || hasReleaseReason))
    ) {
      throw new WorkOrderAssignmentValidationError(
        'Release metadata must exist only for released assignments and include both date and reason',
      );
    }
    if (
      this.currentReleasedAt !== undefined &&
      this.currentReleasedAt.getTime() < this.createdAt.getTime()
    ) {
      throw new WorkOrderAssignmentValidationError(
        'Release date cannot be before assignment creation',
      );
    }
    this.currentVersion = props.version ?? 1;
    if (!Number.isInteger(this.currentVersion) || this.currentVersion < 1) {
      throw new WorkOrderAssignmentValidationError('Assignment version is invalid');
    }
  }

  static create(props: WorkOrderAssignmentProps): WorkOrderAssignment {
    return new WorkOrderAssignment(props);
  }

  get status(): WorkOrderAssignmentStatus {
    return this.currentStatus;
  }

  get releasedAt(): Date | undefined {
    return this.currentReleasedAt === undefined ? undefined : new Date(this.currentReleasedAt);
  }

  get releaseReason(): string | undefined {
    return this.currentReleaseReason;
  }

  get version(): number {
    return this.currentVersion;
  }

  release(reason: string, at: Date): void {
    if (this.currentStatus !== 'active') {
      throw new WorkOrderAssignmentValidationError('Only active assignments can be released');
    }
    const normalizedReason = requiredText(reason, 'Release reason', 2000);
    const releasedAt = validDate(at, 'Released date');
    if (releasedAt.getTime() < this.createdAt.getTime()) {
      throw new WorkOrderAssignmentValidationError(
        'Release date cannot be before assignment creation',
      );
    }
    this.currentReleaseReason = normalizedReason;
    this.currentReleasedAt = releasedAt;
    this.currentStatus = 'released';
  }

  advanceVersion(expectedVersion: number): void {
    if (this.currentVersion !== expectedVersion) {
      throw new WorkOrderAssignmentValidationError('Assignment version changed unexpectedly');
    }
    this.currentVersion += 1;
  }
}
