import {
  AssetServiceHistoryEntry,
  ChecklistItemProps,
  EvidenceType,
  FieldExecutionValidationError,
  WorkOrderChecklist,
  WorkOrderEvidence,
  WorkOrderLabourEntry,
  WorkOrderVerification,
} from '../domain/field-execution';
import { WorkOrder, WorkOrderStatus } from '../domain/work-order';
import { Clock } from './ports/clock';
import { IdGenerator } from './ports/id-generator';
import { FieldExecutionRepository } from './ports/field-execution-repository';

export interface FieldExecutionWorkOrderReader {
  findById(tenantId: string, workOrderId: string): Promise<WorkOrder | null>;
}

export class FieldExecutionNotFoundError extends Error {
  constructor(resource: string) {
    super(`${resource} was not found`);
    this.name = 'FieldExecutionNotFoundError';
  }
}

export class FieldExecutionConflictError extends Error {
  constructor() {
    super('Field execution data changed before the operation could be saved');
    this.name = 'FieldExecutionConflictError';
  }
}

export class FieldExecutionReadinessError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FieldExecutionReadinessError';
  }
}

export interface CreateChecklistCommand {
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly checklistCode: string;
  readonly templateVersion: number;
  readonly title: string;
  readonly items: ChecklistItemProps[];
}

export interface AddLabourCommand {
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly technicianId: string;
  readonly startedAt: Date;
  readonly endedAt: Date;
  readonly breakMinutes?: number;
  readonly notes?: string;
}

export interface AddEvidenceCommand {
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

export class FieldExecutionUseCases {
  constructor(
    private readonly workOrders: FieldExecutionWorkOrderReader,
    private readonly repository: FieldExecutionRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async createChecklist(command: CreateChecklistCommand): Promise<WorkOrderChecklist> {
    await this.requireInProgressWorkOrder(command.tenantId, command.workOrderId);
    const checklist = WorkOrderChecklist.create({
      id: this.ids.generate(),
      tenantId: command.tenantId,
      workOrderId: command.workOrderId,
      checklistCode: command.checklistCode,
      templateVersion: command.templateVersion,
      title: command.title,
      items: command.items,
      createdAt: this.clock.now(),
    });
    await this.repository.createChecklist(checklist);
    return checklist;
  }

  async checklist(
    tenantId: string,
    workOrderId: string,
    checklistCode: string,
  ): Promise<WorkOrderChecklist> {
    const checklist = await this.repository.findChecklist(tenantId, workOrderId, checklistCode);
    if (checklist === null) {
      throw new FieldExecutionNotFoundError('Work Order checklist');
    }
    return checklist;
  }

  async answerChecklistItem(
    tenantId: string,
    workOrderId: string,
    checklistCode: string,
    itemCode: string,
    result: 'pass' | 'fail' | 'not_applicable',
    notes?: string,
  ): Promise<WorkOrderChecklist> {
    await this.requireInProgressWorkOrder(tenantId, workOrderId);
    const checklist = await this.checklist(tenantId, workOrderId, checklistCode);
    const expectedVersion = checklist.version;
    checklist.answerItem(itemCode, result, notes, this.clock.now());
    if (!(await this.repository.saveChecklist(checklist, expectedVersion))) {
      throw new FieldExecutionConflictError();
    }
    checklist.advanceVersion(expectedVersion);
    return checklist;
  }

  async submitChecklist(
    tenantId: string,
    workOrderId: string,
    checklistCode: string,
  ): Promise<WorkOrderChecklist> {
    await this.requireInProgressWorkOrder(tenantId, workOrderId);
    const checklist = await this.checklist(tenantId, workOrderId, checklistCode);
    const expectedVersion = checklist.version;
    checklist.submit(this.clock.now());
    if (!(await this.repository.saveChecklist(checklist, expectedVersion))) {
      throw new FieldExecutionConflictError();
    }
    checklist.advanceVersion(expectedVersion);
    return checklist;
  }

  async addLabour(command: AddLabourCommand): Promise<WorkOrderLabourEntry> {
    const workOrder = await this.requireInProgressWorkOrder(command.tenantId, command.workOrderId);
    if (
      !(await this.repository.hasActiveAssignment(
        command.tenantId,
        command.workOrderId,
        command.technicianId,
      ))
    ) {
      throw new FieldExecutionReadinessError(
        'Only an actively assigned technician can record labour',
      );
    }
    const now = this.clock.now();
    if (
      command.startedAt.getTime() < workOrder.createdAt.getTime() ||
      command.endedAt.getTime() > now.getTime()
    ) {
      throw new FieldExecutionValidationError(
        'Labour time must fall within the Work Order lifetime and not be in the future',
      );
    }
    const entry = WorkOrderLabourEntry.create({
      id: this.ids.generate(),
      tenantId: command.tenantId,
      workOrderId: command.workOrderId,
      technicianId: command.technicianId,
      startedAt: command.startedAt,
      endedAt: command.endedAt,
      breakMinutes: command.breakMinutes,
      notes: command.notes,
      createdAt: now,
    });
    await this.repository.addLabourEntry(entry);
    return entry;
  }

  async labourEntries(tenantId: string, workOrderId: string): Promise<WorkOrderLabourEntry[]> {
    await this.requireWorkOrder(tenantId, workOrderId);
    return this.repository.listLabourEntries(tenantId, workOrderId);
  }

  async addEvidence(command: AddEvidenceCommand): Promise<WorkOrderEvidence> {
    const workOrder = await this.requireInProgressWorkOrder(command.tenantId, command.workOrderId);
    if (
      !(await this.repository.hasActiveAssignment(
        command.tenantId,
        command.workOrderId,
        command.technicianId,
      ))
    ) {
      throw new FieldExecutionReadinessError(
        'Only an actively assigned technician can attach evidence',
      );
    }
    const now = this.clock.now();
    if (
      command.capturedAt.getTime() < workOrder.createdAt.getTime() ||
      command.uploadedAt.getTime() > now.getTime()
    ) {
      throw new FieldExecutionValidationError(
        'Evidence dates must fall within the Work Order lifetime',
      );
    }
    const evidence = WorkOrderEvidence.create({
      id: this.ids.generate(),
      ...command,
    });
    await this.repository.addEvidence(evidence);
    return evidence;
  }

  async evidence(tenantId: string, workOrderId: string): Promise<WorkOrderEvidence[]> {
    await this.requireWorkOrder(tenantId, workOrderId);
    return this.repository.listEvidence(tenantId, workOrderId);
  }

  async requestRework(
    tenantId: string,
    workOrderId: string,
    verifiedBy: string,
    notes: string,
  ): Promise<WorkOrderVerification> {
    const workOrder = await this.requireInProgressWorkOrder(tenantId, workOrderId);
    const verification = WorkOrderVerification.create({
      id: this.ids.generate(),
      tenantId,
      workOrderId,
      decision: 'rework',
      verifiedBy,
      notes,
      verifiedAt: this.clock.now(),
    });
    if (!(await this.repository.recordRework(verification, workOrder.status, workOrder.version))) {
      throw new FieldExecutionConflictError();
    }
    return verification;
  }

  async approveCompletion(
    tenantId: string,
    workOrderId: string,
    verifiedBy: string,
    completionSummary: string,
  ): Promise<WorkOrder> {
    const workOrder = await this.requireInProgressWorkOrder(tenantId, workOrderId);
    const [checklists, labour, evidence] = await Promise.all([
      this.repository.listChecklists(tenantId, workOrderId),
      this.repository.listLabourEntries(tenantId, workOrderId),
      this.repository.listEvidence(tenantId, workOrderId),
    ]);
    if (checklists.length === 0 || checklists.some((item) => item.status !== 'submitted')) {
      throw new FieldExecutionReadinessError(
        'Every required Work Order checklist must be submitted',
      );
    }
    if (labour.length === 0) {
      throw new FieldExecutionReadinessError(
        'At least one labour entry is required before approval',
      );
    }
    if (evidence.length === 0) {
      throw new FieldExecutionReadinessError(
        'At least one completion evidence item is required before approval',
      );
    }
    const expectedStatus: WorkOrderStatus = workOrder.status;
    const expectedVersion = workOrder.version;
    const completedAt = this.clock.now();
    const verification = WorkOrderVerification.create({
      id: this.ids.generate(),
      tenantId,
      workOrderId,
      decision: 'approved',
      verifiedBy,
      notes: completionSummary,
      verifiedAt: completedAt,
    });
    workOrder.complete(completedAt);
    if (
      !(await this.repository.approveAndComplete(
        workOrder,
        expectedStatus,
        expectedVersion,
        verification,
      ))
    ) {
      throw new FieldExecutionConflictError();
    }
    workOrder.advanceVersion(expectedVersion);
    return workOrder;
  }

  async verificationHistory(
    tenantId: string,
    workOrderId: string,
  ): Promise<WorkOrderVerification[]> {
    await this.requireWorkOrder(tenantId, workOrderId);
    return this.repository.listVerifications(tenantId, workOrderId);
  }

  async assetServiceHistory(
    tenantId: string,
    assetId: string,
    limit = 50,
  ): Promise<AssetServiceHistoryEntry[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError('Asset service history limit must be between 1 and 100');
    }
    return this.repository.listAssetServiceHistory(tenantId, assetId, limit);
  }

  private async requireWorkOrder(tenantId: string, workOrderId: string): Promise<WorkOrder> {
    const workOrder = await this.workOrders.findById(tenantId, workOrderId);
    if (workOrder === null) {
      throw new FieldExecutionNotFoundError('Work Order');
    }
    return workOrder;
  }

  private async requireInProgressWorkOrder(
    tenantId: string,
    workOrderId: string,
  ): Promise<WorkOrder> {
    const workOrder = await this.requireWorkOrder(tenantId, workOrderId);
    if (workOrder.status !== 'in_progress') {
      throw new FieldExecutionReadinessError('Work Order must be in progress for field execution');
    }
    return workOrder;
  }
}
