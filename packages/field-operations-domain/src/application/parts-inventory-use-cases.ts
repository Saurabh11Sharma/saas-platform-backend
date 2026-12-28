import { WorkOrder } from '../domain/work-order';
import {
  InsufficientStockError,
  InventoryBalance,
  PartCatalogItem,
  PartsInventoryNotFoundError,
  PartsInventoryValidationError,
  PartsReservation,
  PartsReservationConflictError,
  StockLocation,
  StockMovement,
  WorkOrderNotReservableError,
} from '../domain/parts-inventory';
import { Clock } from './ports/clock';
import { IdGenerator } from './ports/id-generator';
import {
  PartsInventoryRepository,
  StockMovementFilter,
} from './ports/parts-inventory-repository';

export interface WorkOrderLookup {
  findById(tenantId: string, workOrderId: string): Promise<WorkOrder | null>;
}

export interface PartsInventoryUseCaseDependencies {
  readonly repository: PartsInventoryRepository;
  readonly workOrders: WorkOrderLookup;
  readonly ids: IdGenerator;
  readonly clock: Clock;
}

export interface CreatePartCommand {
  readonly tenantId: string;
  readonly sku: string;
  readonly name: string;
  readonly unit: string;
}

export interface CreateStockLocationCommand {
  readonly tenantId: string;
  readonly code: string;
  readonly name: string;
}

export interface StockReceiptCommand {
  readonly tenantId: string;
  readonly partId: string;
  readonly locationId: string;
  readonly quantity: number;
  readonly reference?: string;
}

export interface StockAdjustmentCommand {
  readonly tenantId: string;
  readonly partId: string;
  readonly locationId: string;
  readonly deltaOnHand: number;
  readonly reason: string;
}

export interface ReservePartsCommand {
  readonly tenantId: string;
  readonly workOrderId: string;
  readonly partId: string;
  readonly locationId: string;
  readonly quantity: number;
}

/** Tenant scope is supplied by a trusted principal at the future inbound boundary. */
export class PartsInventoryUseCases {
  constructor(private readonly dependencies: PartsInventoryUseCaseDependencies) {}

  async createPart(command: CreatePartCommand): Promise<PartCatalogItem> {
    const part = PartCatalogItem.create({
      id: this.dependencies.ids.generate(),
      tenantId: command.tenantId,
      sku: command.sku,
      name: command.name,
      unit: command.unit,
      createdAt: this.dependencies.clock.now(),
    });
    await this.dependencies.repository.createPart(part);
    return part;
  }

  async listParts(tenantId: string, limit = 50): Promise<PartCatalogItem[]> {
    return this.dependencies.repository.listParts(tenantId, this.requireLimit(limit));
  }

  async deactivatePart(tenantId: string, partId: string): Promise<void> {
    const part = await this.requirePart(tenantId, partId);
    if (!part.active) {
      throw new PartsInventoryValidationError('Part is already inactive');
    }
    if (!(await this.dependencies.repository.deactivatePart(tenantId, partId))) {
      throw new PartsReservationConflictError();
    }
    part.deactivate();
  }

  async createLocation(command: CreateStockLocationCommand): Promise<StockLocation> {
    const location = StockLocation.create({
      id: this.dependencies.ids.generate(),
      tenantId: command.tenantId,
      code: command.code,
      name: command.name,
      createdAt: this.dependencies.clock.now(),
    });
    await this.dependencies.repository.createLocation(location);
    return location;
  }

  async listLocations(tenantId: string, limit = 50): Promise<StockLocation[]> {
    return this.dependencies.repository.listLocations(tenantId, this.requireLimit(limit));
  }

  async deactivateLocation(tenantId: string, locationId: string): Promise<void> {
    const location = await this.requireLocation(tenantId, locationId);
    if (!location.active) {
      throw new PartsInventoryValidationError('Stock location is already inactive');
    }
    if (
      !(await this.dependencies.repository.deactivateLocation(tenantId, locationId))
    ) {
      throw new PartsReservationConflictError();
    }
    location.deactivate();
  }

  async receiveStock(command: StockReceiptCommand): Promise<InventoryBalance> {
    await this.requireActivePartAndLocation(command.tenantId, command.partId, command.locationId);
    const movement = StockMovement.create({
      id: this.dependencies.ids.generate(),
      tenantId: command.tenantId,
      type: 'receipt',
      locationId: command.locationId,
      partId: command.partId,
      quantity: command.quantity,
      deltaOnHand: command.quantity,
      deltaReserved: 0,
      reference: command.reference,
      createdAt: this.dependencies.clock.now(),
    });
    return this.dependencies.repository.receiveStock(movement);
  }

  async adjustStock(command: StockAdjustmentCommand): Promise<InventoryBalance> {
    await this.requireActivePartAndLocation(command.tenantId, command.partId, command.locationId);
    if (
      !Number.isFinite(command.deltaOnHand) ||
      command.deltaOnHand === 0 ||
      Math.abs(command.deltaOnHand * 1000 - Math.round(command.deltaOnHand * 1000)) > 1e-7
    ) {
      throw new PartsInventoryValidationError(
        'Stock adjustment must be non-zero and use at most three decimal places',
      );
    }
    const movement = StockMovement.create({
      id: this.dependencies.ids.generate(),
      tenantId: command.tenantId,
      type: 'adjustment',
      locationId: command.locationId,
      partId: command.partId,
      quantity: Math.abs(command.deltaOnHand),
      deltaOnHand: command.deltaOnHand,
      deltaReserved: 0,
      reason: command.reason,
      createdAt: this.dependencies.clock.now(),
    });
    return this.dependencies.repository.adjustStock(movement);
  }

  async balance(
    tenantId: string,
    locationId: string,
    partId: string,
  ): Promise<InventoryBalance> {
    const balance = await this.dependencies.repository.findBalance(tenantId, locationId, partId);
    if (balance === null) {
      throw new PartsInventoryNotFoundError('Inventory balance');
    }
    return balance;
  }

  async listBalances(
    tenantId: string,
    locationId?: string,
    limit = 100,
  ): Promise<InventoryBalance[]> {
    if (locationId !== undefined) {
      await this.requireLocation(tenantId, locationId);
    }
    return this.dependencies.repository.listBalances(
      tenantId,
      locationId,
      this.requireLimit(limit),
    );
  }

  async reserve(command: ReservePartsCommand): Promise<PartsReservation> {
    await this.requireReservableWorkOrder(command.tenantId, command.workOrderId);
    await this.requireActivePartAndLocation(command.tenantId, command.partId, command.locationId);
    const createdAt = this.dependencies.clock.now();
    const reservation = PartsReservation.create({
      id: this.dependencies.ids.generate(),
      tenantId: command.tenantId,
      workOrderId: command.workOrderId,
      locationId: command.locationId,
      partId: command.partId,
      quantity: command.quantity,
      createdAt,
    });
    const movement = StockMovement.create({
      id: this.dependencies.ids.generate(),
      tenantId: command.tenantId,
      type: 'reservation',
      locationId: command.locationId,
      partId: command.partId,
      workOrderId: command.workOrderId,
      reservationId: reservation.id,
      quantity: command.quantity,
      deltaOnHand: 0,
      deltaReserved: command.quantity,
      createdAt,
    });
    await this.dependencies.repository.reserveStock(reservation, movement);
    return reservation;
  }

  async release(
    tenantId: string,
    reservationId: string,
    reason: string,
  ): Promise<PartsReservation> {
    const reservation = await this.requireReservation(tenantId, reservationId);
    await this.requireReservableWorkOrder(tenantId, reservation.workOrderId);
    const expectedVersion = reservation.version;
    const releasedAt = this.dependencies.clock.now();
    reservation.release(reason, releasedAt);
    const movement = StockMovement.create({
      id: this.dependencies.ids.generate(),
      tenantId,
      type: 'release',
      locationId: reservation.locationId,
      partId: reservation.partId,
      workOrderId: reservation.workOrderId,
      reservationId,
      quantity: reservation.quantity,
      deltaOnHand: 0,
      deltaReserved: -reservation.quantity,
      reason,
      createdAt: releasedAt,
    });
    if (
      !(await this.dependencies.repository.releaseStock(reservation, movement, expectedVersion))
    ) {
      throw new PartsReservationConflictError();
    }
    reservation.advanceVersion(expectedVersion);
    return reservation;
  }

  async consume(tenantId: string, reservationId: string): Promise<PartsReservation> {
    const reservation = await this.requireReservation(tenantId, reservationId);
    await this.requireReservableWorkOrder(tenantId, reservation.workOrderId);
    const expectedVersion = reservation.version;
    const consumedAt = this.dependencies.clock.now();
    reservation.consume(consumedAt);
    const movement = StockMovement.create({
      id: this.dependencies.ids.generate(),
      tenantId,
      type: 'consumption',
      locationId: reservation.locationId,
      partId: reservation.partId,
      workOrderId: reservation.workOrderId,
      reservationId,
      quantity: reservation.quantity,
      deltaOnHand: -reservation.quantity,
      deltaReserved: -reservation.quantity,
      createdAt: consumedAt,
    });
    if (
      !(await this.dependencies.repository.consumeStock(reservation, movement, expectedVersion))
    ) {
      throw new PartsReservationConflictError();
    }
    reservation.advanceVersion(expectedVersion);
    return reservation;
  }

  async reservationsForWorkOrder(
    tenantId: string,
    workOrderId: string,
  ): Promise<PartsReservation[]> {
    if ((await this.dependencies.workOrders.findById(tenantId, workOrderId)) === null) {
      throw new PartsInventoryNotFoundError('Work Order');
    }
    return this.dependencies.repository.listReservationsForWorkOrder(tenantId, workOrderId);
  }

  async movementHistory(
    tenantId: string,
    filter: StockMovementFilter = {},
    limit = 100,
  ): Promise<StockMovement[]> {
    if (
      filter.workOrderId !== undefined &&
      (await this.dependencies.workOrders.findById(tenantId, filter.workOrderId)) === null
    ) {
      throw new PartsInventoryNotFoundError('Work Order');
    }
    if (filter.partId !== undefined) {
      await this.requirePart(tenantId, filter.partId);
    }
    if (filter.locationId !== undefined) {
      await this.requireLocation(tenantId, filter.locationId);
    }
    return this.dependencies.repository.listMovements(
      tenantId,
      filter,
      this.requireLimit(limit),
    );
  }

  private async requirePart(tenantId: string, partId: string): Promise<PartCatalogItem> {
    const part = await this.dependencies.repository.findPartById(tenantId, partId);
    if (part === null) {
      throw new PartsInventoryNotFoundError('Part');
    }
    return part;
  }

  private async requireLocation(tenantId: string, locationId: string): Promise<StockLocation> {
    const location = await this.dependencies.repository.findLocationById(tenantId, locationId);
    if (location === null) {
      throw new PartsInventoryNotFoundError('Stock location');
    }
    return location;
  }

  private async requireActivePartAndLocation(
    tenantId: string,
    partId: string,
    locationId: string,
  ): Promise<void> {
    const [part, location] = await Promise.all([
      this.requirePart(tenantId, partId),
      this.requireLocation(tenantId, locationId),
    ]);
    if (!part.active) {
      throw new PartsInventoryValidationError('Inactive parts cannot receive or reserve stock');
    }
    if (!location.active) {
      throw new PartsInventoryValidationError(
        'Inactive stock locations cannot receive or reserve stock',
      );
    }
  }

  private async requireReservation(
    tenantId: string,
    reservationId: string,
  ): Promise<PartsReservation> {
    const reservation = await this.dependencies.repository.findReservation(tenantId, reservationId);
    if (reservation === null) {
      throw new PartsInventoryNotFoundError('Reservation');
    }
    return reservation;
  }

  private async requireReservableWorkOrder(tenantId: string, workOrderId: string): Promise<void> {
    const workOrder = await this.dependencies.workOrders.findById(tenantId, workOrderId);
    if (workOrder === null) {
      throw new PartsInventoryNotFoundError('Work Order');
    }
    if (workOrder.status !== 'open' && workOrder.status !== 'in_progress') {
      throw new WorkOrderNotReservableError();
    }
  }

  private requireLimit(limit: number): number {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError('Parts inventory list limit must be between 1 and 100');
    }
    return limit;
  }
}
