#!/usr/bin/env node
/**
 * M58 — Consolidated pre-release validation gate.
 *
 * Modes:
 *   quick  — lint, typecheck, unit/integration tests, compose + prod config fixture, RC identity
 *   full   — quick + web/admin E2E + production build + dependency audit summary
 *   desktop — desktop E2E only (Windows-oriented; optional)
 *
 * Env:
 *   PRE_RELEASE_MODE=quick|full|desktop (default: quick)
 *   PRE_RELEASE_SKIP_E2E=1 — skip E2E even in full (reported as BLOCKED, fails gate if required)
 *   PRE_RELEASE_ALLOW_DIRTY=1 — allow dirty git tree without failing identity step
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mode = (process.env.PRE_RELEASE_MODE ?? process.argv[2] ?? 'quick').toLowerCase();
const skipE2e = process.env.PRE_RELEASE_SKIP_E2E === '1';
const allowDirty = process.env.PRE_RELEASE_ALLOW_DIRTY === '1';

/** @typedef {'PASS'|'FAIL'|'BLOCKED'|'SKIPPED'} StepStatus */

/**
 * @typedef {{
 *   id: string;
 *   name: string;
 *   required: boolean;
 *   status: StepStatus;
 *   exitCode: number | null;
 *   durationMs: number;
 *   detail?: string;
 * }} StepResult
 */

/** @type {StepResult[]} */
const results = [];

function runStep(id, name, command, args, options = {}) {
  const required = options.required !== false;
  const start = Date.now();
  process.stderr.write(`\n==> [${id}] ${name}\n`);
  const spawned = spawnSync(command, args, {
    cwd: root,
    env: { ...process.env, ...(options.env ?? {}) },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  const exitCode = spawned.status ?? 1;
  const status = exitCode === 0 ? 'PASS' : 'FAIL';
  const durationMs = Date.now() - start;
  /** @type {StepResult} */
  const step = { id, name, required, status, exitCode, durationMs };
  results.push(step);
  process.stderr.write(`<== [${id}] ${status} (${durationMs}ms, exit ${exitCode})\n`);
  return step;
}

function blocked(id, name, detail, required = true) {
  /** @type {StepResult} */
  const step = {
    id,
    name,
    required,
    status: 'BLOCKED',
    exitCode: null,
    durationMs: 0,
    detail,
  };
  results.push(step);
  process.stderr.write(`\n==> [${id}] ${name}\n`);
  process.stderr.write(`<== [${id}] BLOCKED — ${detail}\n`);
  return step;
}

function skipped(id, name, detail) {
  /** @type {StepResult} */
  const step = {
    id,
    name,
    required: false,
    status: 'SKIPPED',
    exitCode: null,
    durationMs: 0,
    detail,
  };
  results.push(step);
  process.stderr.write(`\n==> [${id}] ${name}\n`);
  process.stderr.write(`<== [${id}] SKIPPED — ${detail}\n`);
  return step;
}

if (!['quick', 'full', 'desktop'].includes(mode)) {
  console.error(`Unknown mode "${mode}". Use quick | full | desktop.`);
  process.exit(2);
}

process.stderr.write(`Pre-release validation mode=${mode}\n`);

// Always capture RC identity first.
runStep('rc-identity', 'Release candidate identity', process.execPath, [
  path.join('scripts', 'release-candidate-identity.mjs'),
]);

if (!allowDirty) {
  try {
    const identityPath = path.join(
      root,
      'infrastructure/ops/readiness-results/release-candidate.json',
    );
    if (existsSync(identityPath)) {
      const identity = JSON.parse(readFileSync(identityPath, 'utf8'));
      if (identity.git?.dirty) {
        results[results.length - 1].status = 'FAIL';
        results[results.length - 1].detail =
          'Working tree dirty. Commit or stash, or set PRE_RELEASE_ALLOW_DIRTY=1.';
        process.stderr.write(
          'RC identity marked FAIL: dirty working tree (set PRE_RELEASE_ALLOW_DIRTY=1 to override).\n',
        );
      }
    }
  } catch {
    // Identity step already recorded its own failure.
  }
}

if (mode === 'desktop') {
  if (process.platform !== 'win32') {
    blocked(
      'desktop-e2e',
      'Desktop Electron E2E',
      `Platform ${process.platform} is not Windows; run on Windows or mark controlled limitation.`,
      true,
    );
  } else {
    runStep('desktop-e2e', 'Desktop Electron E2E', 'pnpm', ['test:e2e:desktop']);
  }
} else {
  runStep('lint', 'Lint', 'pnpm', ['lint']);
  runStep('typecheck', 'Typecheck', 'pnpm', ['typecheck']);
  runStep('unit-integration', 'Unit + integration tests', 'pnpm', ['test']);
  runStep('compose-config', 'Production Compose config check', 'pnpm', ['prod:compose:config']);
  runStep(
    'prod-config-fixture',
    'Production config validation (fixture)',
    process.execPath,
    [
      path.join('infrastructure', 'ops', 'validate-production-config.mjs'),
      '--env-file',
      path.join('infrastructure', 'ops', 'fixtures', 'production.env.valid'),
    ],
  );

  if (mode === 'full') {
    if (skipE2e) {
      blocked(
        'web-admin-e2e',
        'Web + admin E2E',
        'PRE_RELEASE_SKIP_E2E=1 set; required E2E not executed.',
        true,
      );
    } else {
      runStep('web-admin-e2e', 'Web + admin E2E', 'pnpm', ['test:e2e']);
    }

    runStep('build', 'Production-oriented workspace build', 'pnpm', ['build']);

    runStep('audit-prod', 'Production dependency audit (informational fail-soft)', 'pnpm', [
      'audit',
      '--prod',
    ], { required: false });

    if (process.platform === 'win32') {
      skipped(
        'desktop-e2e',
        'Desktop Electron E2E',
        'Not part of default full gate; run: PRE_RELEASE_MODE=desktop pnpm release:validate',
      );
    } else {
      blocked(
        'desktop-e2e',
        'Desktop Electron E2E',
        'Non-Windows host; desktop E2E remains a controlled Windows validation.',
        false,
      );
    }
  }
}

const outDir = path.join(root, 'infrastructure/ops/readiness-results');
mkdirSync(outDir, { recursive: true });

let identity = null;
const identityPath = path.join(outDir, 'release-candidate.json');
if (existsSync(identityPath)) {
  try {
    identity = JSON.parse(readFileSync(identityPath, 'utf8'));
  } catch {
    identity = null;
  }
}

const requiredFailed = results.filter((r) => r.required && r.status === 'FAIL');
const requiredBlocked = results.filter((r) => r.required && r.status === 'BLOCKED');
const gatePassed = requiredFailed.length === 0 && requiredBlocked.length === 0;

const summary = {
  schemaVersion: 1,
  mode,
  generatedAt: new Date().toISOString(),
  gatePassed,
  releaseCandidate: identity,
  steps: results,
  requiredFailed: requiredFailed.map((r) => r.id),
  requiredBlocked: requiredBlocked.map((r) => r.id),
};

const summaryPath = path.join(outDir, `pre-release-${mode}.json`);
writeFileSync(summaryPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');

process.stdout.write('\n');
process.stdout.write(JSON.stringify({ gatePassed, mode, steps: results.map((r) => ({
  id: r.id,
  status: r.status,
  required: r.required,
  exitCode: r.exitCode,
  detail: r.detail,
})) }, null, 2));
process.stdout.write('\n');
process.stderr.write(`\nWrote ${path.relative(root, summaryPath)}\n`);
process.stderr.write(
  gatePassed
    ? 'GATE: PASS (all required checks passed)\n'
    : `GATE: FAIL (failed=${requiredFailed.map((r) => r.id).join(',') || 'none'}; blocked=${requiredBlocked.map((r) => r.id).join(',') || 'none'})\n`,
);

process.exit(gatePassed ? 0 : 1);
