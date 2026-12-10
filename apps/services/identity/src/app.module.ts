import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { createIdentityPostgresClient } from './infrastructure/postgres-client';
import { IdentityDatabaseLifecycle } from './infrastructure/identity-database-lifecycle';
import { PostgresIdentityRepository } from './infrastructure/postgres-identity-repository';
import { IDENTITY_REPOSITORY, IDENTITY_SQL } from './infrastructure/tokens';

@Module({
  controllers: [HealthController],
  providers: [
    {
      provide: IDENTITY_SQL,
      useFactory: createIdentityPostgresClient,
    },
    {
      provide: IDENTITY_REPOSITORY,
      inject: [IDENTITY_SQL],
      useFactory: (sql: ReturnType<typeof createIdentityPostgresClient>) =>
        new PostgresIdentityRepository(sql),
    },
    IdentityDatabaseLifecycle,
  ],
})
export class AppModule {}
