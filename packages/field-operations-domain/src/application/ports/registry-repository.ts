import { Asset, Customer, Site } from '../../domain/registry';

/** All reads and writes are tenant-scoped. Inbound adapters derive tenantId
 * from a verified principal, never directly from request data or headers. */
export interface RegistryRepository {
  createCustomer(tenantId: string, customer: Customer): Promise<void>;
  findCustomerById(tenantId: string, customerId: string): Promise<Customer | null>;
  createSite(tenantId: string, site: Site): Promise<void>;
  findSiteById(tenantId: string, siteId: string): Promise<Site | null>;
  createAsset(tenantId: string, asset: Asset): Promise<void>;
}
