export type ChecklistResult = 'pending' | 'pass' | 'fail' | 'not_applicable';
export type ChecklistStatus = 'open' | 'submitted';
export type EvidenceType =
  'before_photo' | 'after_photo' | 'document' | 'checklist_photo' | 'customer_signature';
export type VerificationDecision = 'approved' | 'rework';

export class FieldExecutionValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FieldExecutionValidationError';
  }
}

function requiredText(value: string, field: string, maxLength: number): string {
  const normalized = value.trim();
  if (normalized.length === 0 || Array.from(normalized).length > maxLength) {
    throw new FieldExecutionValidationError(
      `${field} must contain between 1 and ${maxLength} characters`,
    );
  }
  return normalized;
}

function validDate(value: Date, field: string): Date {
  if (Number.isNaN(value.getTime())) {
    throw new FieldExecutionValidationError(`${field} must be a valid date`);
  }
  return new Date(value);
}

function validVersion(value: number): number {
  if (!Number.isInteger(value) || value < 1) {
    throw new FieldExecutionValidationError('Version must be a positive integer');
  }
  return value;
}

export interface ChecklistItemProps {
  readonly code: string;
  readonly description: string;
  readonly required?: boolean;
  readonly position: number;
  readonly result?: ChecklistResult;
  readonly notes?: string;
  readonly answeredAt?: Date;
}

export class ChecklistItem {
  readonly code: string;
  readonly description: string;
  readonly required: boolean;
  readonly position: number;
  private currentResult: ChecklistResult;
  private currentNotes?: string;
  private currentAnsweredAt?: Date;

  private constructor(props: ChecklistItemProps) {
    this.code = requiredText(props.code, 'Checklist item code', 80).toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._/-]*$/.test(this.code)) {
      throw new FieldExecutionValidationError(
        'Checklist item code contains unsupported characters',
      );
    }
    this.description = requiredText(props.description, 'Checklist item description', 500);
    this.required = props.required ?? true;
    if (!Number.isInteger(props.position) || props.position < 0 || props.position > 999) {
      throw new FieldExecutionValidationError('Checklist item position is invalid');
    }
    this.position = props.position;
    this.currentResult = props.result ?? 'pending';
    if (!['pending', 'pass', 'fail', 'not_applicable'].includes(this.currentResult)) {
      throw new FieldExecutionValidationError('Checklist result is invalid');
    }
    this.currentNotes =
      props.notes === undefined ? undefined : requiredText(props.notes, 'Checklist notes', 2000);
    this.currentAnsweredAt =
      props.answeredAt === undefined
        ? undefined
        : validDate(props.answeredAt, 'Checklist answer date');
    if (this.currentResult === 'pending' && (this.currentNotes || this.currentAnsweredAt)) {
      throw new FieldExecutionValidationError(
        'Pending checklist items cannot contain answer metadata',
      );
    }
    if (this.currentResult !== 'pending' && this.currentAnsweredAt === undefined) {
      throw new FieldExecutionValidationError('Answered checklist items require an answer date');
    }
    if (
      (this.currentResult === 'fail' || this.currentResult === 'not_applicable') &&
      this.currentNotes === undefined
    ) {
      throw new FieldExecutionValidationError(
        'Failed and not-applicable items require an explanation',
      );
    }
  }

  static create(props: ChecklistItemProps): ChecklistItem {
    return new ChecklistItem(props);
  }

  get result(): ChecklistResult {
    return this.currentResult;
  }

  get notes(): string | undefined {
    return this.currentNotes;
  }

  get answeredAt(): Date | undefined {
    return this.currentAnsweredAt === undefined ? undefined : new Date(this.currentAnsweredAt);
  }

  answer(
    result: Exclude<ChecklistResult, 'pending'>,
    notes: string | undefined,
    answeredAt: Date,
  ): void {
    const date = validDate(answeredAt, 'Checklist answer date');
    const normalizedNotes =
      notes === undefined ? undefined : requiredText(notes, 'Checklist notes', 2000);
    if ((result === 'fail' || result === 'not_applicable') && normalizedNotes === undefined) {
      throw new FieldExecutionValidationError(
        'Failed and not-applicable items require an explanation',
      );
    }
    this.currentResult = result;
    this.currentNotes = normalizedNotes;
    this.currentAnsweredAt = date;
  }
}

export interface WorkOrderChecklistProps {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly checklistCode: string;
  readonly templateVersion: number;
  readonly title: string;
  readonly items: ChecklistItemProps[];
  readonly status?: ChecklistStatus;
  readonly submittedAt?: Date;
  readonly version?: number;
  readonly createdAt: Date;
}

export class WorkOrderChecklist {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly checklistCode: string;
  readonly templateVersion: number;
  readonly title: string;
  readonly createdAt: Date;
  private currentItems: ChecklistItem[];
  private currentStatus: ChecklistStatus;
  private currentSubmittedAt?: Date;
  private currentVersion: number;

  private constructor(props: WorkOrderChecklistProps) {
    this.id = requiredText(props.id, 'Checklist id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.workOrderId = requiredText(props.workOrderId, 'Work Order id', 160);
    this.checklistCode = requiredText(props.checklistCode, 'Checklist code', 80).toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._/-]*$/.test(this.checklistCode)) {
      throw new FieldExecutionValidationError('Checklist code contains unsupported characters');
    }
    this.templateVersion = validVersion(props.templateVersion);
    this.title = requiredText(props.title, 'Checklist title', 160);
    if (!Array.isArray(props.items) || props.items.length < 1 || props.items.length > 100) {
      throw new FieldExecutionValidationError('A checklist must contain between 1 and 100 items');
    }
    this.currentItems = props.items.map((item) => ChecklistItem.create(item));
    const codes = this.currentItems.map((item) => item.code);
    if (new Set(codes).size !== codes.length) {
      throw new FieldExecutionValidationError('Checklist item codes must be unique');
    }
    this.currentItems.sort((a, b) => a.position - b.position);
    this.createdAt = validDate(props.createdAt, 'Checklist creation date');
    this.currentStatus = props.status ?? 'open';
    if (!['open', 'submitted'].includes(this.currentStatus)) {
      throw new FieldExecutionValidationError('Checklist status is invalid');
    }
    this.currentSubmittedAt =
      props.submittedAt === undefined
        ? undefined
        : validDate(props.submittedAt, 'Checklist submission date');
    this.currentVersion = validVersion(props.version ?? 1);
    if ((this.currentStatus === 'submitted') !== (this.currentSubmittedAt !== undefined)) {
      throw new FieldExecutionValidationError('Submitted checklists require a submission date');
    }
    if (this.currentStatus === 'submitted' && !this.isReadyForSubmission()) {
      throw new FieldExecutionValidationError('Checklist contains incomplete required items');
    }
  }

  static create(props: WorkOrderChecklistProps): WorkOrderChecklist {
    return new WorkOrderChecklist(props);
  }

  get status(): ChecklistStatus {
    return this.currentStatus;
  }

  get submittedAt(): Date | undefined {
    return this.currentSubmittedAt === undefined ? undefined : new Date(this.currentSubmittedAt);
  }

  get version(): number {
    return this.currentVersion;
  }

  get items(): ChecklistItemProps[] {
    return this.currentItems.map((item) => ({
      code: item.code,
      description: item.description,
      required: item.required,
      position: item.position,
      result: item.result,
      notes: item.notes,
      answeredAt: item.answeredAt,
    }));
  }

  answerItem(
    itemCode: string,
    result: Exclude<ChecklistResult, 'pending'>,
    notes: string | undefined,
    answeredAt: Date,
  ): void {
    this.assertOpen();
    const normalizedCode = requiredText(itemCode, 'Checklist item code', 80).toUpperCase();
    const item = this.currentItems.find((candidate) => candidate.code === normalizedCode);
    if (!item) {
      throw new FieldExecutionValidationError('Checklist item was not found');
    }
    item.answer(result, notes, answeredAt);
  }

  submit(submittedAt: Date): void {
    this.assertOpen();
    if (!this.isReadyForSubmission()) {
      throw new FieldExecutionValidationError(
        'All required checklist items must pass or be not applicable',
      );
    }
    this.currentSubmittedAt = validDate(submittedAt, 'Checklist submission date');
    this.currentStatus = 'submitted';
  }

  reopenForRework(): void {
    if (this.currentStatus !== 'submitted') {
      throw new FieldExecutionValidationError('Only submitted checklists can be reopened');
    }
    this.currentStatus = 'open';
    this.currentSubmittedAt = undefined;
  }

  advanceVersion(expectedVersion: number): void {
    if (this.currentVersion !== expectedVersion) {
      throw new FieldExecutionValidationError('Checklist version changed unexpectedly');
    }
    this.currentVersion += 1;
  }

  private assertOpen(): void {
    if (this.currentStatus !== 'open') {
      throw new FieldExecutionValidationError(
        'Submitted checklists must be reopened before editing',
      );
    }
  }

  private isReadyForSubmission(): boolean {
    return this.currentItems.every(
      (item) => !item.required || item.result === 'pass' || item.result === 'not_applicable',
    );
  }
}

export interface LabourEntryProps {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly technicianId: string;
  readonly startedAt: Date;
  readonly endedAt: Date;
  readonly breakMinutes?: number;
  readonly notes?: string;
  readonly createdAt: Date;
}

export class WorkOrderLabourEntry {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly technicianId: string;
  readonly startedAt: Date;
  readonly endedAt: Date;
  readonly breakMinutes: number;
  readonly notes?: string;
  readonly createdAt: Date;
  readonly durationMinutes: number;

  private constructor(props: LabourEntryProps) {
    this.id = requiredText(props.id, 'Labour entry id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.workOrderId = requiredText(props.workOrderId, 'Work Order id', 160);
    this.technicianId = requiredText(props.technicianId, 'Technician id', 160);
    this.startedAt = validDate(props.startedAt, 'Labour start time');
    this.endedAt = validDate(props.endedAt, 'Labour end time');
    this.createdAt = validDate(props.createdAt, 'Labour entry creation date');
    const elapsedMinutes = Math.floor((this.endedAt.getTime() - this.startedAt.getTime()) / 60_000);
    this.breakMinutes = props.breakMinutes ?? 0;
    if (elapsedMinutes < 1 || !Number.isInteger(this.breakMinutes) || this.breakMinutes < 0) {
      throw new FieldExecutionValidationError('Labour time interval or break duration is invalid');
    }
    if (this.breakMinutes >= elapsedMinutes) {
      throw new FieldExecutionValidationError(
        'Break duration must be shorter than the labour interval',
      );
    }
    this.durationMinutes = elapsedMinutes - this.breakMinutes;
    this.notes =
      props.notes === undefined ? undefined : requiredText(props.notes, 'Labour notes', 2000);
  }

  static create(props: LabourEntryProps): WorkOrderLabourEntry {
    return new WorkOrderLabourEntry(props);
  }
}

export interface WorkOrderEvidenceProps {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly technicianId: string;
  readonly evidenceType: EvidenceType;
  readonly storageKey: string;
  readonly mediaType: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly capturedAt: Date;
  readonly uploadedAt: Date;
  readonly caption?: string;
}

export class WorkOrderEvidence {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly technicianId: string;
  readonly evidenceType: EvidenceType;
  readonly storageKey: string;
  readonly mediaType: string;
  readonly byteSize: number;
  readonly sha256: string;
  readonly capturedAt: Date;
  readonly uploadedAt: Date;
  readonly caption?: string;

  private constructor(props: WorkOrderEvidenceProps) {
    this.id = requiredText(props.id, 'Evidence id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.workOrderId = requiredText(props.workOrderId, 'Work Order id', 160);
    this.technicianId = requiredText(props.technicianId, 'Technician id', 160);
    this.evidenceType = props.evidenceType;
    if (
      ![
        'before_photo',
        'after_photo',
        'document',
        'checklist_photo',
        'customer_signature',
      ].includes(this.evidenceType)
    ) {
      throw new FieldExecutionValidationError('Evidence type is invalid');
    }
    this.storageKey = requiredText(props.storageKey, 'Evidence storage key', 512);
    if (this.storageKey.startsWith('/') || this.storageKey.includes('..')) {
      throw new FieldExecutionValidationError('Evidence storage key is invalid');
    }
    this.mediaType = requiredText(props.mediaType, 'Evidence media type', 100).toLowerCase();
    if (!['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(this.mediaType)) {
      throw new FieldExecutionValidationError('Evidence media type is not supported');
    }
    if (
      !Number.isInteger(props.byteSize) ||
      props.byteSize < 1 ||
      props.byteSize > 25 * 1024 * 1024
    ) {
      throw new FieldExecutionValidationError('Evidence size must be between 1 byte and 25 MiB');
    }
    this.byteSize = props.byteSize;
    this.sha256 = requiredText(props.sha256, 'Evidence SHA-256', 64).toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(this.sha256)) {
      throw new FieldExecutionValidationError('Evidence SHA-256 digest is invalid');
    }
    this.capturedAt = validDate(props.capturedAt, 'Evidence capture date');
    this.uploadedAt = validDate(props.uploadedAt, 'Evidence upload date');
    if (this.uploadedAt.getTime() < this.capturedAt.getTime()) {
      throw new FieldExecutionValidationError('Evidence upload date cannot be before capture date');
    }
    this.caption =
      props.caption === undefined
        ? undefined
        : requiredText(props.caption, 'Evidence caption', 1000);
  }

  static create(props: WorkOrderEvidenceProps): WorkOrderEvidence {
    return new WorkOrderEvidence(props);
  }
}

export interface WorkOrderVerificationProps {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly decision: VerificationDecision;
  readonly verifiedBy: string;
  readonly notes: string;
  readonly verifiedAt: Date;
}

export class WorkOrderVerification {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly decision: VerificationDecision;
  readonly verifiedBy: string;
  readonly notes: string;
  readonly verifiedAt: Date;

  private constructor(props: WorkOrderVerificationProps) {
    this.id = requiredText(props.id, 'Verification id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.workOrderId = requiredText(props.workOrderId, 'Work Order id', 160);
    this.decision = props.decision;
    if (!['approved', 'rework'].includes(this.decision)) {
      throw new FieldExecutionValidationError('Verification decision is invalid');
    }
    this.verifiedBy = requiredText(props.verifiedBy, 'Verifier reference', 160);
    this.notes = requiredText(props.notes, 'Verification notes', 5000);
    this.verifiedAt = validDate(props.verifiedAt, 'Verification date');
  }

  static create(props: WorkOrderVerificationProps): WorkOrderVerification {
    return new WorkOrderVerification(props);
  }
}

export interface AssetServiceHistoryProps {
  readonly id: string;
  readonly tenantId: string;
  readonly assetId: string;
  readonly workOrderId: string;
  readonly verificationId: string;
  readonly summary: string;
  readonly completedAt: Date;
}

export class AssetServiceHistoryEntry {
  readonly id: string;
  readonly tenantId: string;
  readonly assetId: string;
  readonly workOrderId: string;
  readonly verificationId: string;
  readonly summary: string;
  readonly completedAt: Date;

  private constructor(props: AssetServiceHistoryProps) {
    this.id = requiredText(props.id, 'Service history id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.assetId = requiredText(props.assetId, 'Asset id', 160);
    this.workOrderId = requiredText(props.workOrderId, 'Work Order id', 160);
    this.verificationId = requiredText(props.verificationId, 'Verification id', 160);
    this.summary = requiredText(props.summary, 'Service summary', 5000);
    this.completedAt = validDate(props.completedAt, 'Service completion date');
  }

  static create(props: AssetServiceHistoryProps): AssetServiceHistoryEntry {
    return new AssetServiceHistoryEntry(props);
  }
}
