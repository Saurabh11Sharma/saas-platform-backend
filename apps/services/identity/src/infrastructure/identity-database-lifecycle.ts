import { Inject, Injectable, OnApplicationShutdown } from '@nestjs/common';
import postgres = require('postgres');
import { IDENTITY_SQL } from './tokens';

@Injectable()
export class IdentityDatabaseLifecycle implements OnApplicationShutdown {
  constructor(@Inject(IDENTITY_SQL) private readonly sql: postgres.Sql) {}

  async onApplicationShutdown(): Promise<void> {
    await this.sql.end({ timeout: 5 });
  }
}
