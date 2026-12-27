import { Asset, Customer, Site } from '../domain/registry';
import { Clock } from './ports/clock';
import { IdGenerator } from './ports/id-generator';
import { RegistryRepository } from './ports/registry-repository';

export class RegistryResourceNotFoundError extends Error {
  constructor(resource: 'Customer' | 'Site') {
    super(`${resource} was not found`);
    this.name = 'RegistryResourceNotFoundError';
  }
}

export interface CreateCustomerCommand {
  readonly tenantId: string;
  readonly name: string;
}

export interface CreateSiteCommand {
  readonly tenantId: string;
  readonly customerId: string;
  readonly name: string;
  readonly addressLine1: string;
  readonly city: string;
  readonly postalCode: string;
}

export interface CreateAssetCommand {
  readonly tenantId: string;
  readonly siteId: string;
  readonly name: string;
  readonly serialNumber: string;
}

export interface RegistryUseCaseDependencies {
  readonly repository: RegistryRepository;
  readonly ids: IdGenerator;
  readonly clock: Clock;
}

/** tenantId must come from a verified, authorization-checked principal. */
export class RegistryUseCases {
  constructor(private readonly dependencies: RegistryUseCaseDependencies) {}

  async createCustomer(command: CreateCustomerCommand): Promise<Customer> {
    const customer = Customer.create({
      id: this.dependencies.ids.generate(),
      tenantId: command.tenantId,
      name: command.name,
      createdAt: this.dependencies.clock.now(),
    });
    await this.dependencies.repository.createCustomer(command.tenantId, customer);
    return customer;
  }

  async listCustomers(tenantId: string): Promise<Customer[]> {
    return this.dependencies.repository.listCustomers(tenantId);
  }

  async createSite(command: CreateSiteCommand): Promise<Site> {
    const customer = await this.dependencies.repository.findCustomerById(
      command.tenantId,
      command.customerId,
    );
    if (customer === null) {
      throw new RegistryResourceNotFoundError('Customer');
    }

    const site = Site.create({
      id: this.dependencies.ids.generate(),
      tenantId: command.tenantId,
      customerId: command.customerId,
      name: command.name,
      addressLine1: command.addressLine1,
      city: command.city,
      postalCode: command.postalCode,
      createdAt: this.dependencies.clock.now(),
    });
    site.assertCustomer(customer);
    await this.dependencies.repository.createSite(command.tenantId, site);
    return site;
  }

  async listSitesForCustomer(tenantId: string, customerId: string): Promise<Site[]> {
    const customer = await this.dependencies.repository.findCustomerById(
      tenantId,
      customerId,
    );
    if (customer === null) {
      throw new RegistryResourceNotFoundError('Customer');
    }
    return this.dependencies.repository.listSitesForCustomer(tenantId, customerId);
  }

  async createAsset(command: CreateAssetCommand): Promise<Asset> {
    const site = await this.dependencies.repository.findSiteById(
      command.tenantId,
      command.siteId,
    );
    if (site === null) {
      throw new RegistryResourceNotFoundError('Site');
    }

    const asset = Asset.create({
      id: this.dependencies.ids.generate(),
      tenantId: command.tenantId,
      siteId: command.siteId,
      name: command.name,
      serialNumber: command.serialNumber,
      createdAt: this.dependencies.clock.now(),
    });
    asset.assertSite(site);
    await this.dependencies.repository.createAsset(command.tenantId, asset);
    return asset;
  }

  async listAssetsForSite(tenantId: string, siteId: string): Promise<Asset[]> {
    const site = await this.dependencies.repository.findSiteById(tenantId, siteId);
    if (site === null) {
      throw new RegistryResourceNotFoundError('Site');
    }
    return this.dependencies.repository.listAssetsForSite(tenantId, siteId);
  }
}
