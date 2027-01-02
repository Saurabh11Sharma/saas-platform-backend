import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, it } from 'node:test';
import { scanArchitectureBoundaries } from './check-architecture-boundaries.mjs';

const temporaryDirectories = [];

async function fixture(files) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'architecture-boundary-'));
  temporaryDirectories.push(root);

  for (const [relativePath, source] of Object.entries(files)) {
    const absolutePath = path.join(root, relativePath);
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, source, 'utf8');
  }

  return root;
}

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true }),
    ),
  );
});

it('rejects framework, database, broker, cloud and vendor imports', async () => {
  const root = await fixture({
    'packages/sample/src/domain/framework.ts': "import { Injectable } from '@nestjs/common';",
    'packages/sample/src/application/database.ts': "import postgres from 'postgres';",
    'apps/services/sample/src/domain/broker.ts': "import amqp from 'amqplib';",
    'apps/services/sample/src/application/cloud.ts': "import { S3Client } from '@aws-sdk/client-s3';",
    'apps/services/sample/src/domain/cache.ts': "import Redis from 'ioredis';",
  });

  const result = await scanArchitectureBoundaries([root]);
  assert.equal(result.scannedFiles.length, 5);
  assert.equal(result.violations.length, 5);
});

it('rejects relative imports that point outward into infrastructure or transport layers', async () => {
  const root = await fixture({
    'packages/sample/src/domain/repository.ts': "import { Adapter } from '../infrastructure/postgres-adapter.js';",
    'apps/services/sample/src/application/controller.ts': "import { Controller } from '../../interfaces/http/controller.js';",
    'apps/services/sample/src/domain/transport.ts': "import { Handler } from '../transport/handler.js';",
  });

  const result = await scanArchitectureBoundaries([root]);
  assert.equal(result.violations.length, 3);
});

it('allows application-owned ports, type-only imports and ordinary dependencies', async () => {
  const root = await fixture({
    'packages/sample/src/domain/model.ts': 'export interface Model { id: string; }',
    'packages/sample/src/application/use-case.ts':
      "import type { Model } from '../domain/model.js';\nimport { InjectablePort } from '../ports/repository.js';\nimport assert from 'node:assert/strict';",
    'packages/sample/src/ports/repository.ts': 'export interface InjectablePort { save(): Promise<void>; }',
  });

  const result = await scanArchitectureBoundaries([root]);
  assert.equal(result.scannedFiles.length, 3);
  assert.deepEqual(result.violations, []);
});

it('discovers Domain and Application directories across package and service layouts', async () => {
  const root = await fixture({
    'packages/one/src/domain/model.ts': 'export const model = true;',
    'packages/two/src/application/use-case.ts': 'export const useCase = true;',
    'apps/services/field-operations/src/domain/asset.ts': 'export const asset = true;',
    'apps/services/identity/src/application/register.ts': 'export const register = true;',
    'apps/services/identity/src/infrastructure/adapter.ts': "import pg from 'pg';",
  });

  const result = await scanArchitectureBoundaries([root]);
  assert.equal(result.scannedFiles.length, 4);
  assert.deepEqual(result.violations, []);
});
