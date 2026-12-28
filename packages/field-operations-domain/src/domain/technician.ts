export type TechnicianStatus = 'active' | 'inactive';

export interface AvailabilityWindow {
  readonly startAt: Date;
  readonly endAt: Date;
}

export interface TechnicianProps {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly email: string;
  readonly createdAt: Date;
  readonly status?: TechnicianStatus;
  readonly qualifications?: string[];
  readonly availability?: AvailabilityWindow[];
  readonly version?: number;
}

export class TechnicianValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TechnicianValidationError';
  }
}

function requiredText(value: string, field: string, maxLength: number): string {
  const normalized = value.trim();
  if (normalized.length === 0 || Array.from(normalized).length > maxLength) {
    throw new TechnicianValidationError(
      `${field} must contain between 1 and ${maxLength} characters`,
    );
  }
  return normalized;
}

function qualificationCode(value: string): string {
  const normalized = requiredText(value, 'Qualification code', 64).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._-]{1,63}$/.test(normalized)) {
    throw new TechnicianValidationError('Qualification code contains unsupported characters');
  }
  return normalized;
}

function copyWindow(window: AvailabilityWindow): AvailabilityWindow {
  return {
    startAt: new Date(window.startAt),
    endAt: new Date(window.endAt),
  };
}

function validateWindows(windows: AvailabilityWindow[]): AvailabilityWindow[] {
  if (windows.length > 500) {
    throw new TechnicianValidationError(
      'A technician cannot have more than 500 availability windows',
    );
  }
  const sorted = windows
    .map(copyWindow)
    .sort((a, b) => a.startAt.getTime() - b.startAt.getTime());
  for (let index = 0; index < sorted.length; index += 1) {
    const current = sorted[index];
    if (
      Number.isNaN(current.startAt.getTime()) ||
      Number.isNaN(current.endAt.getTime()) ||
      current.endAt.getTime() <= current.startAt.getTime()
    ) {
      throw new TechnicianValidationError('Availability windows must have valid increasing dates');
    }
    const next = sorted[index + 1];
    if (next && current.endAt.getTime() > next.startAt.getTime()) {
      throw new TechnicianValidationError('Availability windows cannot overlap');
    }
  }
  return sorted;
}

/** Tenant-owned technician profile, qualifications and declared availability. */
export class Technician {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly email: string;
  readonly createdAt: Date;
  private currentStatus: TechnicianStatus;
  private currentQualifications: string[];
  private currentAvailability: AvailabilityWindow[];
  private currentVersion: number;

  private constructor(props: TechnicianProps) {
    this.id = requiredText(props.id, 'Technician id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.name = requiredText(props.name, 'Technician name', 160);
    this.email = requiredText(props.email, 'Technician email', 254).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email)) {
      throw new TechnicianValidationError('Technician email must be valid');
    }
    if (Number.isNaN(props.createdAt.getTime())) {
      throw new TechnicianValidationError('Created date must be valid');
    }
    this.createdAt = new Date(props.createdAt);
    this.currentStatus = props.status ?? 'active';
    if (!['active', 'inactive'].includes(this.currentStatus)) {
      throw new TechnicianValidationError('Technician status is invalid');
    }
    this.currentQualifications = [
      ...new Set((props.qualifications ?? []).map(qualificationCode)),
    ].sort();
    this.currentAvailability = validateWindows(props.availability ?? []);
    this.currentVersion = props.version ?? 1;
    if (!Number.isInteger(this.currentVersion) || this.currentVersion < 1) {
      throw new TechnicianValidationError('Technician version is invalid');
    }
  }

  static register(props: TechnicianProps): Technician {
    return new Technician(props);
  }

  get status(): TechnicianStatus {
    return this.currentStatus;
  }

  get qualifications(): string[] {
    return [...this.currentQualifications];
  }

  get availability(): AvailabilityWindow[] {
    return this.currentAvailability.map(copyWindow);
  }

  get version(): number {
    return this.currentVersion;
  }

  addQualification(code: string): void {
    const normalized = qualificationCode(code);
    if (this.currentQualifications.includes(normalized)) {
      throw new TechnicianValidationError('Technician already has this qualification');
    }
    this.currentQualifications = [...this.currentQualifications, normalized].sort();
  }

  replaceAvailability(windows: AvailabilityWindow[]): void {
    this.currentAvailability = validateWindows(windows);
  }

  deactivate(): void {
    if (this.currentStatus === 'inactive') {
      throw new TechnicianValidationError('Technician is already inactive');
    }
    this.currentStatus = 'inactive';
  }

  canPerform(requiredQualifications: string[]): boolean {
    return requiredQualifications
      .map(qualificationCode)
      .every((code) => this.currentQualifications.includes(code));
  }

  isAvailable(startAt: Date, endAt: Date): boolean {
    if (
      this.currentStatus !== 'active' ||
      Number.isNaN(startAt.getTime()) ||
      Number.isNaN(endAt.getTime()) ||
      endAt.getTime() <= startAt.getTime()
    ) {
      return false;
    }
    return this.currentAvailability.some(
      (window) =>
        window.startAt.getTime() <= startAt.getTime() && window.endAt.getTime() >= endAt.getTime(),
    );
  }

  /** Called only after the repository confirms a version-checked write. */
  advanceVersion(expectedVersion: number): void {
    if (this.currentVersion !== expectedVersion) {
      throw new TechnicianValidationError('Technician version changed unexpectedly');
    }
    this.currentVersion += 1;
  }
}
