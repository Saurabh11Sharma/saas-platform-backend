import {
  AvailabilityWindow,
  Technician,
  TechnicianRepository,
} from '../domain/technician';
import { Clock } from './ports/clock';
import { IdGenerator } from './ports/id-generator';

export interface TechnicianRepository {
  create(technician: Technician): Promise<void>;
  findById(tenantId: string, technicianId: string): Promise<Technician | null>;
  list(tenantId: string, limit?: number): Promise<Technician[]>;
  save(technician: Technician, expectedVersion: number): Promise<boolean>;
}

export class TechnicianNotFoundError extends Error {
  constructor() {
    super('Technician was not found');
    this.name = 'TechnicianNotFoundError';
  }
}

export class TechnicianConflictError extends Error {
  constructor() {
    super('Technician changed before the operation could be saved');
    this.name = 'TechnicianConflictError';
  }
}

export interface RegisterTechnicianCommand {
  readonly tenantId: string;
  readonly name: string;
  readonly email: string;
  readonly qualifications?: string[];
  readonly availability?: AvailabilityWindow[];
}

/** Tenant scope must be derived from a verified principal by the inbound boundary. */
export class TechnicianUseCases {
  constructor(
    private readonly technicians: TechnicianRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async register(command: RegisterTechnicianCommand): Promise<Technician> {
    const technician = Technician.register({
      id: this.ids.generate(),
      tenantId: command.tenantId,
      name: command.name,
      email: command.email,
      qualifications: command.qualifications,
      availability: command.availability,
      createdAt: this.clock.now(),
    });
    await this.technicians.create(technician);
    return technician;
  }

  async find(tenantId: string, technicianId: string): Promise<Technician> {
    const technician = await this.technicians.findById(tenantId, technicianId);
    if (technician === null) {
      throw new TechnicianNotFoundError();
    }
    return technician;
  }

  async list(tenantId: string, limit = 50): Promise<Technician[]> {
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      throw new RangeError('Technician list limit must be between 1 and 100');
    }
    return this.technicians.list(tenantId, limit);
  }

  async addQualification(
    tenantId: string,
    technicianId: string,
    qualification: string,
  ): Promise<Technician> {
    const technician = await this.find(tenantId, technicianId);
    const expectedVersion = technician.version;
    technician.addQualification(qualification);
    await this.persist(technician, expectedVersion);
    return technician;
  }

  async replaceAvailability(
    tenantId: string,
    technicianId: string,
    availability: AvailabilityWindow[],
  ): Promise<Technician> {
    const technician = await this.find(tenantId, technicianId);
    const expectedVersion = technician.version;
    technician.replaceAvailability(availability);
    await this.persist(technician, expectedVersion);
    return technician;
  }

  async deactivate(tenantId: string, technicianId: string): Promise<Technician> {
    const technician = await this.find(tenantId, technicianId);
    const expectedVersion = technician.version;
    technician.deactivate();
    await this.persist(technician, expectedVersion);
    return technician;
  }

  private async persist(technician: Technician, expectedVersion: number): Promise<void> {
    if (!(await this.technicians.save(technician, expectedVersion))) {
      throw new TechnicianConflictError();
    }
    technician.advanceVersion(expectedVersion);
  }
}
