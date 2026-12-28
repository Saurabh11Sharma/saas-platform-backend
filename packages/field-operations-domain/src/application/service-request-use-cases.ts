import {
  ServiceRequest,
  ServiceRequestPriority,
  ServiceRequestStatus,
} from '../domain/service-request';
import { Clock } from './ports/clock';
import { IdGenerator } from './ports/id-generator';
import { RegistryRepository } from './ports/registry-repository';

export interface ServiceRequestRepository {
  create(request: ServiceRequest): Promise<void>;
  findById(tenantId: string, requestId: string): Promise<ServiceRequest | null>;
  list(tenantId: string, limit?: number): Promise<ServiceRequest[]>;
  transition(
    request: ServiceRequest,
    expectedStatus: ServiceRequestStatus,
    expectedVersion: number,
  ): Promise<boolean>;
}

export class ServiceRequestNotFoundError extends Error {
  constructor() {
    super('Service request was not found');
    this.name = 'ServiceRequestNotFoundError';
  }
}

export class ServiceRequestConflictError extends Error {
  constructor() {
    super('Service request changed before the operation could be saved');
    this.name = 'ServiceRequestConflictError';
  }
}

export interface SubmitServiceRequestCommand {
  readonly tenantId: string;
  readonly customerId: string;
  readonly siteId: string;
  readonly title: string;
  readonly description: string;
}

/** Tenant scope must be derived from a verified principal by the inbound boundary. */
export class ServiceRequestUseCases {
  constructor(
    private readonly registry: RegistryRepository,
    private readonly requests: ServiceRequestRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async submit(command: SubmitServiceRequestCommand): Promise<ServiceRequest> {
    const customer = await this.registry.findCustomerById(command.tenantId, command.customerId);
    const site = await this.registry.findSiteById(command.tenantId, command.siteId);
    if (customer === null || site === null || site.customerId !== customer.id) {
      throw new ServiceRequestNotFoundError();
    }
    const request = ServiceRequest.submit({
      id: this.ids.generate(),
      tenantId: command.tenantId,
      customerId: customer.id,
      siteId: site.id,
      title: command.title,
      description: command.description,
      createdAt: this.clock.now(),
    });
    await this.requests.create(request);
    return request;
  }

  async find(tenantId: string, requestId: string): Promise<ServiceRequest> {
    const request = await this.requests.findById(tenantId, requestId);
    if (request === null) throw new ServiceRequestNotFoundError();
    return request;
  }

  async list(tenantId: string, limit = 50): Promise<ServiceRequest[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError('Service request list limit must be between 1 and 100');
    }
    return this.requests.list(tenantId, limit);
  }

  async triage(
    tenantId: string,
    requestId: string,
    priority: ServiceRequestPriority,
    note: string,
  ): Promise<ServiceRequest> {
    const request = await this.find(tenantId, requestId);
    const previousStatus = request.status;
    const previousVersion = request.version;
    request.triage(priority, note);
    await this.persistTransition(request, previousStatus, previousVersion);
    return request;
  }

  async markWorkOrderCreated(tenantId: string, requestId: string): Promise<ServiceRequest> {
    const request = await this.find(tenantId, requestId);
    const previousStatus = request.status;
    const previousVersion = request.version;
    request.markWorkOrderCreated();
    await this.persistTransition(request, previousStatus, previousVersion);
    return request;
  }

  async cancel(tenantId: string, requestId: string, reason: string): Promise<ServiceRequest> {
    const request = await this.find(tenantId, requestId);
    const previousStatus = request.status;
    const previousVersion = request.version;
    request.cancel(reason);
    await this.persistTransition(request, previousStatus, previousVersion);
    return request;
  }

  private async persistTransition(
    request: ServiceRequest,
    expectedStatus: ServiceRequestStatus,
    expectedVersion: number,
  ): Promise<void> {
    if (!(await this.requests.transition(request, expectedStatus, expectedVersion))) {
      throw new ServiceRequestConflictError();
    }
    request.advanceVersion(expectedVersion);
  }
}
