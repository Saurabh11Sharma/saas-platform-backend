import postgres = require('postgres');

function requiredEnvironmentValue(environment: NodeJS.ProcessEnv, name: string): string {
  const value = environment[name];
  if (value === undefined || value.length === 0) {
    throw new Error('Required Field Operations database configuration is missing: ' + name);
  }
  return value;
}

export function createFieldOperationsPostgresClient(
  environment: NodeJS.ProcessEnv = process.env,
): postgres.Sql {
  const port = Number(environment.FIELD_OPERATIONS_DB_PORT ?? '5432');
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('Field Operations database port is invalid');
  }
  return postgres({
    host: requiredEnvironmentValue(environment, 'FIELD_OPERATIONS_DB_HOST'),
    port,
    database: requiredEnvironmentValue(environment, 'FIELD_OPERATIONS_DB_NAME'),
    username: requiredEnvironmentValue(environment, 'FIELD_OPERATIONS_DB_USER'),
    password: requiredEnvironmentValue(environment, 'FIELD_OPERATIONS_DB_PASSWORD'),
    ssl: environment.FIELD_OPERATIONS_DB_SSL === 'true' ? 'require' : false,
    max: 10,
    idle_timeout: 20,
    connect_timeout: 5,
    connection: { application_name: 'field-operations-service' },
  });
}
