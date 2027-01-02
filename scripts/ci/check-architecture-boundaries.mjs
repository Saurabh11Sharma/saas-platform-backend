import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const sourceExtensions = /\.(?:[cm]?tsx?|jsx?)$/;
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
    } else if (sourceExtensions.test(entry.name)) {
      files.push(absolute);
    }
  }

  return files;
}

async function collectLayerDirectories(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const layers = [];

  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name === 'node_modules' || entry.name === 'dist') {
      continue;
    }

    const absolute = path.join(directory, entry.name);
    if (entry.name === 'domain' || entry.name === 'application') {
      layers.push(absolute);
    } else {
      layers.push(...(await collectLayerDirectories(absolute)));
    }
  }

  return layers;
}

function isForbiddenModule(specifier) {
  return (
    forbiddenPackages.has(specifier) ||
    forbiddenPrefixes.some((prefix) => specifier.startsWith(prefix))
  );
}

export async function scanArchitectureBoundaries(roots) {
  const violations = [];
  const scannedFiles = [];

  for (const root of roots) {
    let layerDirectories;
    try {
      layerDirectories = await collectLayerDirectories(root);
    } catch (error) {
      if (error?.code === 'ENOENT') continue;
      throw error;
    }

    for (const directory of layerDirectories) {
      const files = await collectSourceFiles(directory);
      for (const file of files) {
        const normalized = file.split(path.sep).join('/');
        scannedFiles.push(normalized);
        const source = await readFile(file, 'utf8');

        for (const match of source.matchAll(importPattern)) {
          const specifier = match[1];
          const importsOutward =
            specifier.startsWith('.') && forbiddenLayerPath.test(specifier);
          if (isForbiddenModule(specifier) || importsOutward) {
            violations.push(normalized + ': forbidden dependency "' + specifier + '"');
          }
        }
      }
    }
  }

  return { scannedFiles, violations };
}

async function main() {
  const { scannedFiles, violations } = await scanArchitectureBoundaries([
    'packages',
    'apps/services',
  ]);

  if (violations.length > 0) {
    console.error('Domain/Application dependency boundary violations:');
    for (const violation of violations) console.error('- ' + violation);
    process.exitCode = 1;
    return;
  }

  console.log(
    'Domain/Application dependency boundaries are clear (' +
      scannedFiles.length +
      ' source files scanned).',
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href
) {
  await main();
}
