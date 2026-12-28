export type InventoryUnit = string;
export type InventoryReservationStatus = 'reserved' | 'released' | 'consumed';
export type StockMovementType =
  | 'receipt'
  | 'adjustment'
  | 'reservation'
  | 'release'
  | 'consumption';

export class PartsInventoryValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PartsInventoryValidationError';
  }
}

function requiredText(value: string, field: string, maxLength: number): string {
  const normalized = value.trim();
  if (normalized.length === 0 || Array.from(normalized).length > maxLength) {
    throw new PartsInventoryValidationError(
      `${field} must contain between 1 and ${maxLength} characters`,
    );
  }
  return normalized;
}

function code(value: string, field: string, maxLength: number): string {
  const normalized = requiredText(value, field, maxLength).toUpperCase();
  if (!/^[A-Z0-9][A-Z0-9._/-]*$/.test(normalized)) {
    throw new PartsInventoryValidationError(`${field} contains unsupported characters`);
  }
  return normalized;
}

function validDate(value: Date, field: string): Date {
  if (Number.isNaN(value.getTime())) {
    throw new PartsInventoryValidationError(`${field} must be a valid date`);
  }
  return new Date(value);
}

/** Quantities are non-negative decimal values with at most three fractional digits. */
export function validateInventoryQuantity(value: number, field = 'Quantity'): number {
  if (
    !Number.isFinite(value) ||
    value <= 0 ||
    value > 999_999_999.999 ||
    Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-7
  ) {
    throw new PartsInventoryValidationError(
      `${field} must be greater than zero and use at most three decimal places`,
    );
  }
  return Math.round(value * 1000) / 1000;
}

export interface PartCatalogItemProps {
  readonly id: string;
  readonly tenantId: string;
  readonly sku: string;
  readonly name: string;
  readonly unit: InventoryUnit;
  readonly active?: boolean;
  readonly createdAt: Date;
}

export class PartCatalogItem {
  readonly id: string;
  readonly tenantId: string;
  readonly sku: string;
  readonly name: string;
  readonly unit: InventoryUnit;
  readonly createdAt: Date;
  private currentActive: boolean;

  private constructor(props: PartCatalogItemProps) {
    this.id = requiredText(props.id, 'Part id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.sku = code(props.sku, 'Part SKU', 80);
    this.name = requiredText(props.name, 'Part name', 160);
    this.unit = requiredText(props.unit, 'Inventory unit', 16).toUpperCase();
    if (!/^[A-Z][A-Z0-9._/-]*$/.test(this.unit)) {
      throw new PartsInventoryValidationError('Inventory unit contains unsupported characters');
    }
    this.createdAt = validDate(props.createdAt, 'Part creation date');
    this.currentActive = props.active ?? true;
  }

  static create(props: PartCatalogItemProps): PartCatalogItem {
    return new PartCatalogItem(props);
  }

  get active(): boolean {
    return this.currentActive;
  }

  deactivate(): void {
    if (!this.currentActive) {
      throw new PartsInventoryValidationError('Part is already inactive');
    }
    this.currentActive = false;
  }
}

export interface StockLocationProps {
  readonly id: string;
  readonly tenantId: string;
  readonly code: string;
  readonly name: string;
  readonly active?: boolean;
  readonly createdAt: Date;
}

export class StockLocation {
  readonly id: string;
  readonly tenantId: string;
  readonly code: string;
  readonly name: string;
  readonly createdAt: Date;
  private currentActive: boolean;

  private constructor(props: StockLocationProps) {
    this.id = requiredText(props.id, 'Stock location id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.code = code(props.code, 'Stock location code', 40);
    this.name = requiredText(props.name, 'Stock location name', 160);
    this.createdAt = validDate(props.createdAt, 'Stock location creation date');
    this.currentActive = props.active ?? true;
  }

  static create(props: StockLocationProps): StockLocation {
    return new StockLocation(props);
  }

  get active(): boolean {
    return this.currentActive;
  }

  deactivate(): void {
    if (!this.currentActive) {
      throw new PartsInventoryValidationError('Stock location is already inactive');
    }
    this.currentActive = false;
  }
}

export interface InventoryBalanceProps {
  readonly tenantId: string;
  readonly locationId: string;
  readonly partId: string;
  readonly onHand: number;
  readonly reserved: number;
  readonly version: number;
}

export class InventoryBalance {
  readonly tenantId: string;
  readonly locationId: string;
  readonly partId: string;
  readonly onHand: number;
  readonly reserved: number;
  readonly version: number;

  private constructor(props: InventoryBalanceProps) {
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.locationId = requiredText(props.locationId, 'Stock location id', 160);
    this.partId = requiredText(props.partId, 'Part id', 160);
    for (const [name, value] of [
      ['On-hand quantity', props.onHand],
      ['Reserved quantity', props.reserved],
    ] as const) {
      if (
        !Number.isFinite(value) ||
        value < 0 ||
        value > 999_999_999.999 ||
        Math.abs(value * 1000 - Math.round(value * 1000)) > 1e-7
      ) {
        throw new PartsInventoryValidationError(`${name} is invalid`);
      }
    }
    if (props.reserved > props.onHand) {
      throw new PartsInventoryValidationError('Reserved quantity cannot exceed on-hand quantity');
    }
    if (!Number.isInteger(props.version) || props.version < 1) {
      throw new PartsInventoryValidationError('Inventory balance version is invalid');
    }
    this.onHand = props.onHand;
    this.reserved = props.reserved;
    this.version = props.version;
  }

  static create(props: InventoryBalanceProps): InventoryBalance {
    return new InventoryBalance(props);
  }

  get available(): number {
    return Math.round((this.onHand - this.reserved) * 1000) / 1000;
  }
}

export interface PartsReservationProps {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly locationId: string;
  readonly partId: string;
  readonly quantity: number;
  readonly status?: InventoryReservationStatus;
  readonly releasedAt?: Date;
  readonly releaseReason?: string;
  readonly consumedAt?: Date;
  readonly version?: number;
  readonly createdAt: Date;
}

export class PartsReservation {
  readonly id: string;
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly locationId: string;
  readonly partId: string;
  readonly quantity: number;
  readonly createdAt: Date;
  private currentStatus: InventoryReservationStatus;
  private currentReleasedAt?: Date;
  private currentReleaseReason?: string;
  private currentConsumedAt?: Date;
  private currentVersion: number;

  private constructor(props: PartsReservationProps) {
    this.id = requiredText(props.id, 'Reservation id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.workOrderId = requiredText(props.workOrderId, 'Work Order id', 160);
    this.locationId = requiredText(props.locationId, 'Stock location id', 160);
    this.partId = requiredText(props.partId, 'Part id', 160);
    this.quantity = validateInventoryQuantity(props.quantity, 'Reservation quantity');
    this.createdAt = validDate(props.createdAt, 'Reservation creation date');
    this.currentStatus = props.status ?? 'reserved';
    this.currentReleasedAt =
      props.releasedAt === undefined ? undefined : validDate(props.releasedAt, 'Release date');
    this.currentReleaseReason =
      props.releaseReason === undefined
        ? undefined
        : requiredText(props.releaseReason, 'Release reason', 2000);
    this.currentConsumedAt =
      props.consumedAt === undefined
        ? undefined
        : validDate(props.consumedAt, 'Consumption date');
    this.currentVersion = props.version ?? 1;

    if (!['reserved', 'released', 'consumed'].includes(this.currentStatus)) {
      throw new PartsInventoryValidationError('Reservation status is invalid');
    }
    if (!Number.isInteger(this.currentVersion) || this.currentVersion < 1) {
      throw new PartsInventoryValidationError('Reservation version is invalid');
    }
    const hasReleaseDate = this.currentReleasedAt !== undefined;
    const hasReleaseReason = this.currentReleaseReason !== undefined;
    if (
      (this.currentStatus === 'released' && (!hasReleaseDate || !hasReleaseReason)) ||
      (this.currentStatus !== 'released' && (hasReleaseDate || hasReleaseReason))
    ) {
      throw new PartsInventoryValidationError(
        'Release metadata must exist only on released reservations and include both date and reason',
      );
    }
    if (
      this.currentReleasedAt !== undefined &&
      this.currentReleasedAt.getTime() < this.createdAt.getTime()
    ) {
      throw new PartsInventoryValidationError('Release date cannot be before reservation creation');
    }
    if ((this.currentStatus === 'consumed') !== (this.currentConsumedAt !== undefined)) {
      throw new PartsInventoryValidationError(
        'Consumption date must exist only on consumed reservations',
      );
    }
    if (
      this.currentConsumedAt !== undefined &&
      this.currentConsumedAt.getTime() < this.createdAt.getTime()
    ) {
      throw new PartsInventoryValidationError(
        'Consumption date cannot be before reservation creation',
      );
    }
  }

  static create(props: PartsReservationProps): PartsReservation {
    return new PartsReservation(props);
  }

  get status(): InventoryReservationStatus {
    return this.currentStatus;
  }

  get releasedAt(): Date | undefined {
    return this.currentReleasedAt === undefined ? undefined : new Date(this.currentReleasedAt);
  }

  get releaseReason(): string | undefined {
    return this.currentReleaseReason;
  }

  get consumedAt(): Date | undefined {
    return this.currentConsumedAt === undefined ? undefined : new Date(this.currentConsumedAt);
  }

  get version(): number {
    return this.currentVersion;
  }

  release(reason: string, releasedAt: Date): void {
    if (this.currentStatus !== 'reserved') {
      throw new PartsInventoryValidationError('Only reserved parts can be released');
    }
    const date = validDate(releasedAt, 'Release date');
    if (date.getTime() < this.createdAt.getTime()) {
      throw new PartsInventoryValidationError('Release date cannot be before reservation creation');
    }
    this.currentReleaseReason = requiredText(reason, 'Release reason', 2000);
    this.currentReleasedAt = date;
    this.currentStatus = 'released';
  }

  consume(consumedAt: Date): void {
    if (this.currentStatus !== 'reserved') {
      throw new PartsInventoryValidationError('Only reserved parts can be consumed');
    }
    const date = validDate(consumedAt, 'Consumption date');
    if (date.getTime() < this.createdAt.getTime()) {
      throw new PartsInventoryValidationError(
        'Consumption date cannot be before reservation creation',
      );
    }
    this.currentConsumedAt = date;
    this.currentStatus = 'consumed';
  }

  /** Called only after a repository confirms a version-checked atomic write. */
  advanceVersion(expectedVersion: number): void {
    if (this.currentVersion !== expectedVersion) {
      throw new PartsInventoryValidationError('Reservation version changed unexpectedly');
    }
    this.currentVersion += 1;
  }
}

export interface StockMovementProps {
  readonly id: string;
  readonly tenantId: string;
  readonly type: StockMovementType;
  readonly locationId: string;
  readonly partId: string;
  readonly workOrderId?: string;
  readonly reservationId?: string;
  readonly quantity: number;
  readonly deltaOnHand: number;
  readonly deltaReserved: number;
  readonly reason?: string;
  readonly reference?: string;
  readonly createdAt: Date;
}

/** Append-only record of every physical or reserved-stock balance change. */
export class StockMovement {
  readonly id: string;
  readonly tenantId: string;
  readonly type: StockMovementType;
  readonly locationId: string;
  readonly partId: string;
  readonly workOrderId?: string;
  readonly reservationId?: string;
  readonly quantity: number;
  readonly deltaOnHand: number;
  readonly deltaReserved: number;
  readonly reason?: string;
  readonly reference?: string;
  readonly createdAt: Date;

  private constructor(props: StockMovementProps) {
    this.id = requiredText(props.id, 'Stock movement id', 160);
    this.tenantId = requiredText(props.tenantId, 'Tenant id', 160);
    this.type = props.type;
    this.locationId = requiredText(props.locationId, 'Stock location id', 160);
    this.partId = requiredText(props.partId, 'Part id', 160);
    this.workOrderId =
      props.workOrderId === undefined
        ? undefined
        : requiredText(props.workOrderId, 'Work Order id', 160);
    this.reservationId =
      props.reservationId === undefined
        ? undefined
        : requiredText(props.reservationId, 'Reservation id', 160);
    this.quantity = validateInventoryQuantity(props.quantity, 'Movement quantity');
    this.deltaOnHand = props.deltaOnHand;
    this.deltaReserved = props.deltaReserved;
    this.reason =
      props.reason === undefined ? undefined : requiredText(props.reason, 'Movement reason', 2000);
    this.reference =
      props.reference === undefined
        ? undefined
        : requiredText(props.reference, 'Movement reference', 160);
    this.createdAt = validDate(props.createdAt, 'Movement creation date');

    if (
      !['receipt', 'adjustment', 'reservation', 'release', 'consumption'].includes(this.type)
    ) {
      throw new PartsInventoryValidationError('Stock movement type is invalid');
    }
    if (
      !Number.isFinite(this.deltaOnHand) ||
      !Number.isFinite(this.deltaReserved) ||
      Math.abs(this.deltaOnHand * 1000 - Math.round(this.deltaOnHand * 1000)) > 1e-7 ||
      Math.abs(this.deltaReserved * 1000 - Math.round(this.deltaReserved * 1000)) > 1e-7
    ) {
      throw new PartsInventoryValidationError('Stock movement deltas are invalid');
    }

    switch (this.type) {
      case 'receipt':
        if (
          this.deltaOnHand !== this.quantity ||
          this.deltaReserved !== 0 ||
          this.reservationId !== undefined ||
          this.workOrderId !== undefined
        ) {
          throw new PartsInventoryValidationError('Receipt movement deltas are invalid');
        }
        break;
      case 'adjustment':
        if (
          this.deltaOnHand === 0 ||
          Math.abs(this.deltaOnHand) !== this.quantity ||
          this.deltaReserved !== 0 ||
          this.reservationId !== undefined ||
          this.workOrderId !== undefined ||
          this.reason === undefined
        ) {
          throw new PartsInventoryValidationError(
        'Adjustment movement requires a reason and valid delta',
      );
        }
        break;
      case 'reservation':
        if (
          this.deltaOnHand !== 0 ||
          this.deltaReserved !== this.quantity ||
          this.reservationId === undefined ||
          this.workOrderId === undefined
        ) {
          throw new PartsInventoryValidationError('Reservation movement deltas are invalid');
        }
        break;
      case 'release':
        if (
          this.deltaOnHand !== 0 ||
          this.deltaReserved !== -this.quantity ||
          this.reservationId === undefined ||
          this.workOrderId === undefined ||
          this.reason === undefined
        ) {
          throw new PartsInventoryValidationError(
            'Release movement requires a reason and valid deltas',
          );
        }
        break;
      case 'consumption':
        if (
          this.deltaOnHand !== -this.quantity ||
          this.deltaReserved !== -this.quantity ||
          this.reservationId === undefined ||
          this.workOrderId === undefined
        ) {
          throw new PartsInventoryValidationError('Consumption movement deltas are invalid');
        }
        break;
    }
  }

  static create(props: StockMovementProps): StockMovement {
    return new StockMovement(props);
  }
}

export class PartsInventoryNotFoundError extends Error {
  constructor(
    resource: 'Part' | 'Stock location' | 'Reservation' | 'Inventory balance' | 'Work Order',
  ) {
    super(`${resource} was not found`);
    this.name = 'PartsInventoryNotFoundError';
  }
}

export class InsufficientStockError extends Error {
  constructor() {
    super('Available stock is insufficient for this operation');
    this.name = 'InsufficientStockError';
  }
}

export class PartsReservationConflictError extends Error {
  constructor() {
    super('Reservation or inventory balance changed before the operation could be saved');
    this.name = 'PartsReservationConflictError';
  }
}

export class WorkOrderNotReservableError extends Error {
  constructor() {
    super('Parts can be reserved only for open or in-progress Work Orders');
    this.name = 'WorkOrderNotReservableError';
  }
}

export class WorkOrderHasActiveReservationsError extends Error {
  constructor() {
    super('Work Order cannot be completed or cancelled while parts remain reserved');
    this.name = 'WorkOrderHasActiveReservationsError';
  }
}
