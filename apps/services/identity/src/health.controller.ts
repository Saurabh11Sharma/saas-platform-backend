import { Controller, Get, Inject, ServiceUnavailableException } from '@nestjs/common';
import postgres = require('postgres');
import { IDENTITY_SQL } from './infrastructure/tokens';

@Controller('health')
export class HealthController {
  constructor(@Inject(IDENTITY_SQL) private readonly sql: postgres.Sql) {}

  @Get('live')
  live() {
    return {
      service: 'identity',
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
    };
  }

  @Get('ready')
  async ready() {
    try {
      await this.sql`SELECT 1`;
    } catch {
      throw new ServiceUnavailableException({
        service: 'identity',
        status: 'not_ready',
      });
    }

    return { service: 'identity', status: 'ready', timestamp: new Date().toISOString() };
  }
}
