import {
  AssetServiceHistoryEntry,
  WorkOrderChecklist,
  WorkOrderEvidence,
  WorkOrderLabourEntry,
  WorkOrderVerification,
} from '../../domain/field-execution';
import { WorkOrder, WorkOrderStatus } from '../../domain/work-order';

export interface FieldExecutionRepository {
  hasActiveAssignment(
    tenantId: string,
    workOrderId: string,
    technicianId?: string,
  ): Promise<boolean>;
  createChecklist(checklist: WorkOrderChecklist): Promise<void>;
  findChecklist(
    tenantId: string,
    workOrderId: string,
    checklistCode: string,
  ): Promise<WorkOrderChecklist | null>;
  listChecklists(tenantId: string, workOrderId: string): Promise<WorkOrderChecklist[]>;
  saveChecklist(checklist: WorkOrderChecklist, expectedVersion: number): Promise<boolean>;
  addLabourEntry(entry: WorkOrderLabourEntry): Promise<void>;
  listLabourEntries(tenantId: string, workOrderId: string): Promise<WorkOrderLabourEntry[]>;
  addEvidence(evidence: WorkOrderEvidence): Promise<void>;
  listEvidence(tenantId: string, workOrderId: string): Promise<WorkOrderEvidence[]>;
  recordRework(
    verification: WorkOrderVerification,
    expectedWorkOrderStatus: WorkOrderStatus,
    expectedWorkOrderVersion: number,
  ): Promise<boolean>;
  approveAndComplete(
    workOrder: WorkOrder,
    expectedWorkOrderStatus: WorkOrderStatus,
    expectedWorkOrderVersion: number,
    verification: WorkOrderVerification,
  ): Promise<boolean>;
  listVerifications(tenantId: string, workOrderId: string): Promise<WorkOrderVerification[]>;
  listAssetServiceHistory(
    tenantId: string,
    assetId: string,
    limit: number,
  ): Promise<AssetServiceHistoryEntry[]>;
}
