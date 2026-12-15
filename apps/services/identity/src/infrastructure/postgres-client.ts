import postgres = require('postgres');

function requiredEnvironmentValue(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name];
  if (value === undefined || value.length === 0) {
    throw new Error(`Required Identity database configuration is missing: ${name}`);
  }
  return value;
}

export function createIdentityPostgresClient(
  environment: NodeJS.ProcessEnv = process.env,
): postgres.Sql {
  const port = Number(environment.IDENTITY_DB_PORT ?? '5432');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Identity database port is invalid');
  }

  return postgres({
    host: requiredEnvironmentValue(environment, 'IDENTITY_DB_HOST'),
    port,
    database: requiredEnvironmentValue(environment, 'IDENTITY_DB_NAME'),
    username: requiredEnvironmentValue(environment, 'IDENTITY_DB_USER'),
    password: requiredEnvironmentValue(environment, 'IDENTITY_DB_PASSWORD'),
    ssl: environment.IDENTITY_DB_SSL === 'true' ? 'require' : false,
    max: 10,
    idle_timeout: 20,
    connect_timeout: 5,
    connection: { application_name: 'identity-service' },
  });
}
