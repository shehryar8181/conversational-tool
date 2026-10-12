/**
 * Validate electron-builder / electron-updater Windows metadata against local artifacts.
 * Does not publish and does not claim signatures are present.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const releaseRoot = path.join(root, 'release');
const packageJson = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const expectedVersion = String(packageJson.version);

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!existsSync(releaseRoot)) {
  fail('No apps/desktop/release directory. Build installer artifacts first.');
}

const latestYmlPath = path.join(releaseRoot, 'latest.yml');
if (!existsSync(latestYmlPath)) {
  fail(
    'Missing release/latest.yml. Run `pnpm --filter @project/desktop package:installer` (or an equivalent electron-builder NSIS build) before validating update metadata.',
  );
}

const latestYml = readFileSync(latestYmlPath, 'utf8');
const versionMatch = latestYml.match(/^version:\s*(.+)\s*$/m);
const pathMatch = latestYml.match(/^path:\s*(.+)\s*$/m);
const shaMatch = latestYml.match(/sha512:\s*(\S+)/);

if (!versionMatch) {
  fail('latest.yml is missing a version field.');
}
if (!pathMatch) {
  fail('latest.yml is missing a path field.');
}
if (!shaMatch) {
  fail('latest.yml is missing sha512 integrity metadata.');
}

const manifestVersion = versionMatch[1].trim().replace(/^['"]|['"]$/g, '');
const artifactName = pathMatch[1].trim().replace(/^['"]|['"]$/g, '');

if (manifestVersion !== expectedVersion) {
  fail(
    `latest.yml version (${manifestVersion}) does not match package.json version (${expectedVersion}).`,
  );
}

const artifactPath = path.join(releaseRoot, artifactName);
if (!existsSync(artifactPath) || !statSync(artifactPath).isFile()) {
  fail(`latest.yml references missing artifact: ${artifactName}`);
}

if (latestYml.toLowerCase().includes('http://') && !latestYml.includes('localhost')) {
  fail('latest.yml must not embed non-localhost http URLs.');
}

const forbidden = ['BEGIN PRIVATE KEY', 'AWS_SECRET', 'password=', 'token='];
for (const needle of forbidden) {
  if (latestYml.includes(needle)) {
    fail(`latest.yml appears to contain sensitive material (${needle}).`);
  }
}

const files = readdirSync(releaseRoot);
console.log('Update metadata validation passed.');
console.log(`Version: ${manifestVersion}`);
console.log(`Artifact: ${artifactName}`);
console.log(`Release files: ${files.length}`);
console.log(
  'Note: this check does not verify Authenticode signatures or a live HTTPS feed (M62).',
);
