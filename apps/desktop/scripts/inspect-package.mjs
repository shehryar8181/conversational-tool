import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const releaseRoot = path.join(root, 'release');

const forbiddenNamePatterns = [
  /^\.env$/i,
  /^\.env\./i,
  /credentials/i,
  /secret/i,
  /\.pem$/i,
  /\.key$/i,
];

const requiredRelativePaths = [
  'resources/app.asar',
  // unpacked fallback when asar is disabled in some environments
];

function walk(dir, files = []) {
  if (!existsSync(dir)) {
    return files;
  }
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) {
      walk(full, files);
    } else {
      files.push(full);
    }
  }
  return files;
}

function findWinUnpacked() {
  if (!existsSync(releaseRoot)) {
    return null;
  }
  const candidates = readdirSync(releaseRoot)
    .map((name) => path.join(releaseRoot, name))
    .filter((candidate) => existsSync(candidate) && statSync(candidate).isDirectory())
    .filter(
      (candidate) => candidate.toLowerCase().includes('win') || candidate.endsWith('unpacked'),
    );

  if (candidates.length > 0) {
    return candidates[0];
  }

  // electron-builder --dir often creates win-unpacked
  const winUnpacked = path.join(releaseRoot, 'win-unpacked');
  return existsSync(winUnpacked) ? winUnpacked : null;
}

const unpacked = findWinUnpacked();
if (!unpacked) {
  console.error(
    'No packaged Windows output found under apps/desktop/release. Run pnpm package first.',
  );
  process.exit(1);
}

const files = walk(unpacked);
const relativeFiles = files.map((file) => path.relative(unpacked, file));

const forbidden = relativeFiles.filter((relative) => {
  const base = path.basename(relative);
  return forbiddenNamePatterns.some((pattern) => pattern.test(base) || pattern.test(relative));
});

if (forbidden.length > 0) {
  console.error('Forbidden files found in package:');
  for (const file of forbidden) {
    console.error(` - ${file}`);
  }
  process.exit(1);
}

const hasAsar = relativeFiles.some((file) =>
  file.replace(/\\/g, '/').endsWith('resources/app.asar'),
);
const hasPackageJson = relativeFiles.some((file) =>
  file.replace(/\\/g, '/').endsWith('resources/app/package.json'),
);
const hasExe = relativeFiles.some((file) => file.toLowerCase().endsWith('.exe'));

if (!hasExe) {
  console.error('Packaged output is missing an executable.');
  process.exit(1);
}

if (!hasAsar && !hasPackageJson) {
  console.error('Packaged output is missing app resources (asar or unpacked app).');
  process.exit(1);
}

// Soft check: ensure dist artifacts were built before packaging.
const distMain = path.join(root, 'dist/main/index.js');
const distPreload = path.join(root, 'dist/preload/index.js');
const distRenderer = path.join(root, 'dist/renderer/index.html');
for (const required of [distMain, distPreload, distRenderer]) {
  if (!existsSync(required)) {
    console.error(`Missing build artifact: ${path.relative(root, required)}`);
    process.exit(1);
  }
}

// Ensure built renderer HTML does not hard-code a Vite localhost dependency.
const rendererHtml = readFileSync(distRenderer, 'utf8');
if (rendererHtml.includes('localhost:5173')) {
  console.error('Packaged renderer HTML unexpectedly references the Vite development server.');
  process.exit(1);
}

console.log(`Package inspection passed for ${path.relative(root, unpacked)}`);
console.log(`Files scanned: ${relativeFiles.length}`);
console.log(`Has asar: ${hasAsar}`);
console.log(`Has exe: ${hasExe}`);

// Silence unused for static analysis when asar layout differs.
void requiredRelativePaths;
