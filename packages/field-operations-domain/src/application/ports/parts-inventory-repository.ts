import {
  InventoryBalance,
  PartCatalogItem,
  PartsReservation,
  StockLocation,
  StockMovement,
} from '../../domain/parts-inventory';

export interface StockMovementFilter {
  readonly workOrderId?: string;
  readonly partId?: string;
  readonly locationId?: string;
}

/**
 * Tenant-scoped port; implementations must make every balance and reservation mutation atomic.
 */
export interface PartsInventoryRepository {
  createPart(part: PartCatalogItem): Promise<void>;
  findPartById(tenantId: string, partId: string): Promise<PartCatalogItem | null>;
  listParts(tenantId: string, limit: number): Promise<PartCatalogItem[]>;
  deactivatePart(tenantId: string, partId: string): Promise<boolean>;

  createLocation(location: StockLocation): Promise<void>;
  findLocationById(tenantId: string, locationId: string): Promise<StockLocation | null>;
  listLocations(tenantId: string, limit: number): Promise<StockLocation[]>;
  deactivateLocation(tenantId: string, locationId: string): Promise<boolean>;

  findBalance(
    tenantId: string,
    locationId: string,
    partId: string,
  ): Promise<InventoryBalance | null>;
  listBalances(
    tenantId: string,
    locationId: string | undefined,
    limit: number,
  ): Promise<InventoryBalance[]>;

  receiveStock(movement: StockMovement): Promise<InventoryBalance>;
  adjustStock(movement: StockMovement): Promise<InventoryBalance>;
  reserveStock(
    reservation: PartsReservation,
    movement: StockMovement,
  ): Promise<InventoryBalance>;
  releaseStock(
    reservation: PartsReservation,
    movement: StockMovement,
    expectedVersion: number,
  ): Promise<boolean>;
  consumeStock(
    reservation: PartsReservation,
    movement: StockMovement,
    expectedVersion: number,
  ): Promise<boolean>;

  findReservation(
    tenantId: string,
    reservationId: string,
  ): Promise<PartsReservation | null>;
  listReservationsForWorkOrder(
    tenantId: string,
    workOrderId: string,
  ): Promise<PartsReservation[]>;
  listMovements(
    tenantId: string,
    filter: StockMovementFilter,
    limit: number,
  ): Promise<StockMovement[]>;
}
