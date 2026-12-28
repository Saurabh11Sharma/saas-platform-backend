import { Asset, Customer, Site } from '../../domain/registry';

/** All reads and writes are tenant-scoped. Inbound adapters derive tenantId
 * from a verified principal, never directly from request data or headers. */
export interface RegistryRepository {
  createCustomer(tenantId: string, customer: Customer): Promise<void>;
  findCustomerById(tenantId: string, customerId: string): Promise<Customer | null>;
  listCustomers(tenantId: string): Promise<Customer[]>;
  createSite(tenantId: string, site: Site): Promise<void>;
  findSiteById(tenantId: string, siteId: string): Promise<Site | null>;
  listSitesForCustomer(tenantId: string, customerId: string): Promise<Site[]>;
  createAsset(tenantId: string, asset: Asset): Promise<void>;
  listAssetsForSite(tenantId: string, siteId: string): Promise<Asset[]>;
}
