import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const roots = ['packages', 'apps/services'];
const forbiddenExact = new Set([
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
const importPattern = /\b(?:from\s*|import\s*(?:\(\s*)?|require\s*\(\s*)['"]([^'"]+)['"]/g;

function isForbiddenModule(specifier) {
  return (
    forbiddenExact.has(specifier) ||
    forbiddenPrefixes.some((prefix) => specifier.startsWith(prefix))
  );
}

async function visit(directory, files = []) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    const isMissingDirectory =
      error &&
      typeof error === 'object' &&
      'code' in error &&
      error.code === 'ENOENT';
    if (isMissingDirectory) return files;
    throw error;
  }

  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await visit(absolute, files);
    } else if (/\.(?:[cm]?tsx?|jsx?)$/.test(entry.name)) {
      files.push(absolute);
    }
  }
  return files;
}

const violations = [];
for (const root of roots) {
  for (const file of await visit(root)) {
    const normalized = file.split(path.sep).join('/');
    if (!/\/src\/(?:domain|application)\//.test(normalized)) continue;
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1];
      if (
        isForbiddenModule(specifier) ||
        (specifier.startsWith('.') && forbiddenLayerPath.test(specifier))
      ) {
        const message = normalized + ': forbidden dependency "' + specifier + '"';
        violations.push(message);
      }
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
