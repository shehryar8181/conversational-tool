#!/usr/bin/env node
/**
 * M58 — Resolve a reproducible release-candidate identity from the working tree.
 * Does not invent commit SHAs; reports dirty trees explicitly.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function readJson(relativePath) {
  return JSON.parse(readFileSync(path.join(root, relativePath), 'utf8'));
}

function git(args) {
  try {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch {
    return null;
  }
}

const commit = git(['rev-parse', 'HEAD']);
const shortCommit = git(['rev-parse', '--short=12', 'HEAD']);
const branch = git(['rev-parse', '--abbrev-ref', 'HEAD']);
const dirty = Boolean(git(['status', '--porcelain']));
const describe = git(['describe', '--tags', '--always', '--dirty']);

const rootPkg = readJson('package.json');
const desktopPkg = readJson('apps/desktop/package.json');
const webPkg = readJson('apps/web/package.json');
const adminPkg = readJson('apps/admin/package.json');
const apiPkg = readJson('apps/api/package.json');

/** Product-facing RC version: desktop installer metadata is authoritative. */
const productVersion = desktopPkg.version;

const identity = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  productVersion,
  monorepoVersion: rootPkg.version,
  git: {
    commit: commit ?? 'unavailable',
    shortCommit: shortCommit ?? 'unavailable',
    branch: branch ?? 'unavailable',
    describe: describe ?? 'unavailable',
    dirty,
  },
  components: {
    desktop: desktopPkg.version,
    web: webPkg.version,
    admin: adminPkg.version,
    api: apiPkg.version,
  },
  notes: [
    'Commit and dirty flag come from the local git working tree at generation time.',
    'Do not embed this file into public browser bundles.',
    'Authenticode signing and public update feeds remain M62.',
  ],
};

const outDir = path.join(root, 'infrastructure/ops/readiness-results');
mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'release-candidate.json');
writeFileSync(outFile, `${JSON.stringify(identity, null, 2)}\n`, 'utf8');

process.stdout.write(`${JSON.stringify(identity, null, 2)}\n`);
process.stderr.write(`Wrote ${path.relative(root, outFile)}\n`);

if (!commit) {
  process.exitCode = 2;
}
if (dirty) {
  process.stderr.write(
    'WARNING: working tree is dirty; RC identity includes uncommitted changes.\n',
  );
}
