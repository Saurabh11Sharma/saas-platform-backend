export type TenantId = string & { readonly __brand: 'TenantId' };
export type CustomerId = string & { readonly __brand: 'CustomerId' };
export type SiteId = string & { readonly __brand: 'SiteId' };
export type AssetId = string & { readonly __brand: 'AssetId' };

export class RegistryValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RegistryValidationError';
  }
}

function characterLength(value: string): number {
  return Array.from(value).length;
}

function requiredText(value: string, field: string, maxLength = 160): string {
  const normalized = value.trim();
  const length = characterLength(normalized);
  if (length === 0 || length > maxLength) {
    throw new RegistryValidationError(
      `${field} must contain between 1 and ${maxLength} characters`,
    );
  }
  return normalized;
}

function requiredId<T extends string>(value: string, field: string, maxLength?: number): T {
  const normalized = value.trim();
  const length = characterLength(normalized);
  if (length === 0 || (maxLength !== undefined && length > maxLength)) {
    throw new RegistryValidationError(
      maxLength === undefined
        ? `${field} is required`
        : `${field} must contain between 1 and ${maxLength} characters`,
    );
  }
  return normalized as T;
}

export interface CustomerProps {
  readonly id: string;
  readonly tenantId: string;
  readonly name: string;
  readonly createdAt: Date;
}

export class Customer {
  readonly id: CustomerId;
  readonly tenantId: TenantId;
  readonly name: string;
  readonly createdAt: Date;

  private constructor(props: CustomerProps) {
    this.id = requiredId<CustomerId>(props.id, 'Customer id');
    this.tenantId = requiredId<TenantId>(props.tenantId, 'Tenant id', 160);
    this.name = requiredText(props.name, 'Customer name');
    if (Number.isNaN(props.createdAt.getTime())) {
      throw new RegistryValidationError('Customer createdAt must be a valid date');
    }
    this.createdAt = new Date(props.createdAt);
  }

  static create(props: CustomerProps): Customer {
    return new Customer(props);
  }
}

export interface SiteProps {
  readonly id: string;
  readonly tenantId: string;
  readonly customerId: string;
  readonly name: string;
  readonly addressLine1: string;
  readonly city: string;
  readonly postalCode: string;
  readonly createdAt: Date;
}

export class Site {
  readonly id: SiteId;
  readonly tenantId: TenantId;
  readonly customerId: CustomerId;
  readonly name: string;
  readonly addressLine1: string;
  readonly city: string;
  readonly postalCode: string;
  readonly createdAt: Date;

  private constructor(props: SiteProps) {
    this.id = requiredId<SiteId>(props.id, 'Site id');
    this.tenantId = requiredId<TenantId>(props.tenantId, 'Tenant id');
    this.customerId = requiredId<CustomerId>(props.customerId, 'Customer id');
    this.name = requiredText(props.name, 'Site name');
    this.addressLine1 = requiredText(props.addressLine1, 'Address line 1');
    this.city = requiredText(props.city, 'City');
    this.postalCode = requiredText(props.postalCode, 'Postal code', 32);
    if (Number.isNaN(props.createdAt.getTime())) {
      throw new RegistryValidationError('Site createdAt must be a valid date');
    }
    this.createdAt = new Date(props.createdAt);
  }

  static create(props: SiteProps): Site {
    return new Site(props);
  }

  assertCustomer(customer: Customer): void {
    if (customer.id !== this.customerId || customer.tenantId !== this.tenantId) {
      throw new RegistryValidationError(
        'Site customer must belong to the same tenant and match customerId',
      );
    }
  }
}

export type AssetStatus = 'in_service' | 'out_of_service' | 'retired';

export interface AssetProps {
  readonly id: string;
  readonly tenantId: string;
  readonly siteId: string;
  readonly name: string;
  readonly serialNumber: string;
  readonly status?: AssetStatus;
  readonly createdAt: Date;
}

export class Asset {
  readonly id: AssetId;
  readonly tenantId: TenantId;
  readonly siteId: SiteId;
  readonly name: string;
  readonly serialNumber: string;
  readonly status: AssetStatus;
  readonly createdAt: Date;

  private constructor(props: AssetProps) {
    this.id = requiredId<AssetId>(props.id, 'Asset id');
    this.tenantId = requiredId<TenantId>(props.tenantId, 'Tenant id');
    this.siteId = requiredId<SiteId>(props.siteId, 'Site id');
    this.name = requiredText(props.name, 'Asset name');
    this.serialNumber = requiredText(
      requiredText(props.serialNumber, 'Asset serial number', 100).toUpperCase(),
      'Asset serial number',
      100,
    );
    this.status = props.status ?? 'in_service';
    if (!['in_service', 'out_of_service', 'retired'].includes(this.status)) {
      throw new RegistryValidationError('Asset status is invalid');
    }
    if (Number.isNaN(props.createdAt.getTime())) {
      throw new RegistryValidationError('Asset createdAt must be a valid date');
    }
    this.createdAt = new Date(props.createdAt);
  }

  static create(props: AssetProps): Asset {
    return new Asset(props);
  }

  assertSite(site: Site): void {
    if (site.id !== this.siteId || site.tenantId !== this.tenantId) {
      throw new RegistryValidationError(
        'Asset site must belong to the same tenant and match siteId',
      );
    }
  }
}
