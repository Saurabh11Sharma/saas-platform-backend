import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';
import { Argon2PasswordHasher } from './infrastructure/argon2-password-hasher';
import { IdentityDatabaseLifecycle } from './infrastructure/identity-database-lifecycle';
import { createIdentityPostgresClient } from './infrastructure/postgres-client';
import { PostgresIdentityRepository } from './infrastructure/postgres-identity-repository';
import {
  IDENTITY_PASSWORD_HASHER,
  IDENTITY_REPOSITORY,
  IDENTITY_SQL,
} from './infrastructure/tokens';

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
    {
      provide: IDENTITY_PASSWORD_HASHER,
      useClass: Argon2PasswordHasher,
    },
    IdentityDatabaseLifecycle,
  ],
})
export class AppModule {}
