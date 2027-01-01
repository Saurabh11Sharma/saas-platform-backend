import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const roots = ['packages', 'apps/services'];
const forbiddenPackages = new Set([
  'postgres',
  'pg',
  'typeorm',
  'prisma',
  'drizzle-orm',
  'sequelize',
  'amqplib',
  'aws-sdk',
  'ioredis',
  'redis',
  'mongodb',
  'mongoose',
]);
const forbiddenPrefixes = ['@nestjs/', '@prisma/', '@aws-sdk/'];
const forbiddenLayerPath =
  /(?:^|\/)(?:infrastructure|interfaces?|presentation|transport)(?:\/|$)/;
const importPattern =
  /\b(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)['"]([^'"]+)['"]/g;

async function collectSourceFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist') {
      continue;
    }

    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectSourceFiles(absolute)));
    } else if (/\.(?:[cm]?tsx?|jsx?)$/.test(entry.name)) {
      files.push(absolute);
    }
  }

  return files;
}

function isForbiddenModule(specifier) {
  const isKnownPackage = forbiddenPackages.has(specifier);
  const isKnownPrefix = forbiddenPrefixes.some((prefix) =>
    specifier.startsWith(prefix),
  );
  return isKnownPackage || isKnownPrefix;
}

const sourceFiles = [];
for (const root of roots) {
  sourceFiles.push(...(await collectSourceFiles(root)));
}

const violations = [];
for (const file of sourceFiles) {
  const normalized = file.split(path.sep).join('/');
  const isDomainOrApplication =
    normalized.includes('/src/domain/') || normalized.includes('/src/application/');
  if (!isDomainOrApplication) {
    continue;
  }

  const source = await readFile(file, 'utf8');
  for (const match of source.matchAll(importPattern)) {
    const specifier = match[1];
    const importsInfrastructure =
      specifier.startsWith('.') && forbiddenLayerPath.test(specifier);
    if (isForbiddenModule(specifier) || importsInfrastructure) {
      violations.push(normalized + ': forbidden dependency "' + specifier + '"');
    }
  }
}

if (violations.length > 0) {
  console.error('Domain/Application dependency boundary violations:');
  for (const violation of violations) {
    console.error('- ' + violation);
  }
  process.exitCode = 1;
} else {
  console.log('Domain/Application dependency boundaries are clear.');
}
