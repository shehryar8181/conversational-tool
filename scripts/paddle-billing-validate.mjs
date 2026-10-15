#!/usr/bin/env node
/**
 * M61 — Paddle production billing validation runner.
 *
 * Levels:
 *   local (default)     — deterministic fixtures; no provider network
 *   sandbox             — opt-in sandbox API read-only probes
 *   live-readonly       — opt-in live API read-only probes (PADDLE_LIVE_*)
 *   live-transaction    — opt-in real-money smoke (requires explicit auth; never default)
 *
 * Statuses: PASS | FAIL | BLOCKED | SKIPPED | NOT_APPLICABLE
 * A required FAIL fails the process. Required BLOCKED fails only with --strict-approval.
 *
 * Env (never print secret values):
 *   PADDLE_BILLING_VALIDATE_SANDBOX=1
 *   PADDLE_BILLING_VALIDATE_LIVE=1
 *   PADDLE_BILLING_VALIDATE_LIVE_TRANSACTION=1
 *   PADDLE_LIVE_TRANSACTION_AUTHORIZED=1  (separate explicit authorization)
 *   PADDLE_COMMERCIAL_MATRIX_PATH         (optional absolute/relative path)
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const strictApproval = args.has('--strict-approval');
const wantSandbox =
  args.has('--sandbox') || process.env.PADDLE_BILLING_VALIDATE_SANDBOX === '1';
const wantLive =
  args.has('--live-readonly') || process.env.PADDLE_BILLING_VALIDATE_LIVE === '1';
const wantLiveTxn =
  args.has('--live-transaction') ||
  process.env.PADDLE_BILLING_VALIDATE_LIVE_TRANSACTION === '1';
const liveTxnAuthorized = process.env.PADDLE_LIVE_TRANSACTION_AUTHORIZED === '1';

/** @typedef {'PASS'|'FAIL'|'BLOCKED'|'SKIPPED'|'NOT_APPLICABLE'} CheckStatus */

/**
 * @typedef {{
 *   id: string;
 *   scope: string;
 *   purpose: string;
 *   environment: 'local'|'sandbox'|'live';
 *   requiredFor: 'm61-local'|'m61-approval'|'m62'|'optional';
 *   status: CheckStatus;
 *   detail: string;
 *   evidence?: Record<string, unknown>;
 *   durationMs: number;
 * }} CheckResult
 */

/** @type {CheckResult[]} */
const checks = [];

function pushCheck(check) {
  checks.push(check);
  const mark = check.status.padEnd(14);
  process.stderr.write(`[${mark}] ${check.id} — ${check.detail}\n`);
}

function runCommand(id, purpose, command, cmdArgs, options = {}) {
  const start = Date.now();
  process.stderr.write(`\n==> ${id}: ${purpose}\n`);
  const spawned = spawnSync(command, cmdArgs, {
    cwd: root,
    env: { ...process.env, ...(options.env ?? {}) },
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  const exitCode = spawned.status ?? 1;
  const durationMs = Date.now() - start;
  pushCheck({
    id,
    scope: options.scope ?? 'deterministic',
    purpose,
    environment: options.environment ?? 'local',
    requiredFor: options.requiredFor ?? 'm61-local',
    status: exitCode === 0 ? 'PASS' : 'FAIL',
    detail: exitCode === 0 ? 'Command completed successfully.' : `Command exited ${exitCode}.`,
    evidence: { exitCode, command: [command, ...cmdArgs].join(' ') },
    durationMs,
  });
  return exitCode === 0;
}

function resolveCommercialMatrixPath() {
  const fromEnv = process.env.PADDLE_COMMERCIAL_MATRIX_PATH?.trim();
  if (fromEnv) {
    return path.isAbsolute(fromEnv) ? fromEnv : path.join(root, fromEnv);
  }
  return path.join(root, 'infrastructure/ops/billing/commercial-plan-matrix.json');
}

async function loadBillingModules() {
  const billingDist = path.join(root, 'packages/billing/dist/index.js');
  const configDist = path.join(root, 'packages/config/dist/index.js');
  if (!existsSync(billingDist) || !existsSync(configDist)) {
    process.stderr.write('Building @project/billing and @project/config for validation...\n');
    const build = spawnSync('pnpm', ['--filter', '@project/billing', '--filter', '@project/config', 'build'], {
      cwd: root,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    });
    if ((build.status ?? 1) !== 0) {
      throw new Error('Failed to build billing/config packages for validation.');
    }
  }
  const billing = await import(pathToFileURL(billingDist).href);
  const config = await import(pathToFileURL(configDist).href);
  return { billing, config };
}

function loadMatrixDocument(matrixPath) {
  if (!existsSync(matrixPath)) {
    return null;
  }
  try {
    return JSON.parse(readFileSync(matrixPath, 'utf8'));
  } catch {
    return { __parseError: true };
  }
}

function captureRcIdentity() {
  const identityPath = path.join(root, 'infrastructure/ops/readiness-results/release-candidate.json');
  if (!existsSync(identityPath)) {
    return null;
  }
  try {
    return JSON.parse(readFileSync(identityPath, 'utf8'));
  } catch {
    return null;
  }
}

process.stderr.write('Paddle billing validation (M61)\n');
process.stderr.write(
  `scopes: local=yes sandbox=${wantSandbox ? 'yes' : 'no'} live-readonly=${wantLive ? 'yes' : 'no'} live-transaction=${wantLiveTxn ? 'yes' : 'no'}\n`,
);

// --- Level A: deterministic ---
runCommand(
  'A01_billing_unit',
  'Deterministic @project/billing unit tests',
  'pnpm',
  ['--filter', '@project/billing', 'test'],
  { requiredFor: 'm61-local' },
);

runCommand(
  'A02_config_unit',
  'Deterministic Paddle config unit tests',
  'pnpm',
  ['--filter', '@project/config', 'exec', 'vitest', 'run', 'src/paddle-billing-config.test.ts'],
  { requiredFor: 'm61-local' },
);

runCommand(
  'A03_paddle_checkout_integration',
  'M59 checkout + webhook integration tests',
  'pnpm',
  ['--filter', '@project/api', 'exec', 'vitest', 'run', 'test/integration/paddle-billing.integration.test.ts'],
  { requiredFor: 'm61-local' },
);

runCommand(
  'A04_paddle_lifecycle_integration',
  'M60 subscription lifecycle integration tests',
  'pnpm',
  [
    '--filter',
    '@project/api',
    'exec',
    'vitest',
    'run',
    'test/integration/paddle-subscription-lifecycle.integration.test.ts',
  ],
  { requiredFor: 'm61-local' },
);

runCommand(
  'A05_db_check',
  'Database migration journal check',
  'pnpm',
  ['db:check'],
  { requiredFor: 'm61-local' },
);

const { billing, config } = await loadBillingModules();
const matrixPath = resolveCommercialMatrixPath();
const matrixDoc = loadMatrixDocument(matrixPath);
const startCommercial = Date.now();

if (matrixDoc?.__parseError) {
  pushCheck({
    id: 'A06_commercial_matrix',
    scope: 'commercial-policy',
    purpose: 'Approved plan/price/entitlement matrix',
    environment: 'local',
    requiredFor: 'm61-approval',
    status: 'FAIL',
    detail: `Commercial matrix file exists but is not valid JSON: ${path.relative(root, matrixPath)}`,
    evidence: { matrixPath: path.relative(root, matrixPath) },
    durationMs: Date.now() - startCommercial,
  });
} else {
  const assessment = billing.assessCommercialEntitlementReadiness({
    matrix: matrixDoc,
  });
  const status =
    assessment.status === 'approved'
      ? 'PASS'
      : assessment.status === 'invalid'
        ? 'FAIL'
        : 'BLOCKED';
  pushCheck({
    id: 'A06_commercial_matrix',
    scope: 'commercial-policy',
    purpose: 'Approved plan/price/entitlement matrix',
    environment: 'local',
    requiredFor: 'm61-approval',
    status,
    detail: assessment.detail,
    evidence: {
      matrixPath: existsSync(matrixPath) ? path.relative(root, matrixPath) : null,
      assessmentStatus: assessment.status,
      defaultEqualsProCapabilities: assessment.defaultEqualsProCapabilities,
      productionBillingApproved: assessment.productionBillingApproved,
      requiredOperatorAction: assessment.requiredOperatorAction,
    },
    durationMs: Date.now() - startCommercial,
  });
}

const startConfig = Date.now();
const paddleConfig = config.loadPaddleBillingConfig();
const configSummary = config.summarizePaddleBillingConfig(paddleConfig);
pushCheck({
  id: 'A07_config_summary',
  scope: 'configuration',
  purpose: 'Paddle runtime config parse + secret redaction',
  environment: 'local',
  requiredFor: 'm61-local',
  status: paddleConfig.credentialMismatches.length > 0 ? 'FAIL' : 'PASS',
  detail:
    paddleConfig.credentialMismatches.length > 0
      ? 'Credential environment mismatch detected; checkout disabled.'
      : `Config loaded for environment=${configSummary.environment}; checkoutEnabled=${configSummary.checkoutEnabled}.`,
  evidence: configSummary,
  durationMs: Date.now() - startConfig,
});

const migrationPath = path.join(
  root,
  'packages/db/drizzle/migrations/0018_paddle_subscriptions.sql',
);
pushCheck({
  id: 'A08_subscription_migration',
  scope: 'schema',
  purpose: 'M60 paddle_subscriptions migration present',
  environment: 'local',
  requiredFor: 'm61-local',
  status: existsSync(migrationPath) ? 'PASS' : 'FAIL',
  detail: existsSync(migrationPath)
    ? 'Migration 0018_paddle_subscriptions.sql is present.'
    : 'Missing subscription migration file.',
  evidence: { path: 'packages/db/drizzle/migrations/0018_paddle_subscriptions.sql' },
  durationMs: 0,
});

// --- Level B: sandbox (opt-in) ---
if (!wantSandbox) {
  pushCheck({
    id: 'B01_sandbox_api_auth',
    scope: 'sandbox-provider',
    purpose: 'Sandbox API authentication (event-types)',
    environment: 'sandbox',
    requiredFor: 'optional',
    status: 'SKIPPED',
    detail: 'Sandbox provider checks not selected. Enable with --sandbox or PADDLE_BILLING_VALIDATE_SANDBOX=1.',
    durationMs: 0,
  });
  pushCheck({
    id: 'B02_sandbox_price',
    scope: 'sandbox-provider',
    purpose: 'Sandbox configured Price ID lookup',
    environment: 'sandbox',
    requiredFor: 'optional',
    status: 'SKIPPED',
    detail: 'Sandbox provider checks not selected.',
    durationMs: 0,
  });
} else if (paddleConfig.environment !== 'sandbox' || !paddleConfig.apiKey) {
  pushCheck({
    id: 'B01_sandbox_api_auth',
    scope: 'sandbox-provider',
    purpose: 'Sandbox API authentication (event-types)',
    environment: 'sandbox',
    requiredFor: 'optional',
    status: 'BLOCKED',
    detail:
      'Sandbox validation selected but sandbox API key is unavailable or active environment is not sandbox. Do not fall back to live credentials.',
    evidence: {
      activeEnvironment: paddleConfig.environment,
      apiKeyPresent: Boolean(paddleConfig.apiKey),
    },
    durationMs: 0,
  });
  pushCheck({
    id: 'B02_sandbox_price',
    scope: 'sandbox-provider',
    purpose: 'Sandbox configured Price ID lookup',
    environment: 'sandbox',
    requiredFor: 'optional',
    status: 'BLOCKED',
    detail: 'Sandbox Price probe blocked for the same credential prerequisite.',
    durationMs: 0,
  });
} else {
  const authStart = Date.now();
  const auth = await billing.probePaddleApiAuthentication({
    apiKey: paddleConfig.apiKey,
    environment: 'sandbox',
  });
  pushCheck({
    id: 'B01_sandbox_api_auth',
    scope: 'sandbox-provider',
    purpose: 'Sandbox API authentication (event-types)',
    environment: 'sandbox',
    requiredFor: 'optional',
    status: auth.ok ? 'PASS' : auth.errorClass === 'missing_credentials' ? 'BLOCKED' : 'FAIL',
    detail: auth.detail,
    evidence: {
      errorClass: auth.errorClass,
      eventTypeCount: auth.eventTypeCount,
    },
    durationMs: Date.now() - authStart,
  });

  const priceStart = Date.now();
  const price = await billing.probePaddlePrice({
    apiKey: paddleConfig.apiKey,
    environment: 'sandbox',
    priceId: paddleConfig.priceIds.pro ?? null,
  });
  pushCheck({
    id: 'B02_sandbox_price',
    scope: 'sandbox-provider',
    purpose: 'Sandbox configured Price ID lookup',
    environment: 'sandbox',
    requiredFor: 'optional',
    status: price.ok ? 'PASS' : price.errorClass === 'missing_credentials' ? 'BLOCKED' : 'FAIL',
    detail: price.detail,
    evidence: {
      errorClass: price.errorClass,
      currencyCode: price.currencyCode,
      billingInterval: price.billingInterval,
      status: price.status,
      productIdPresent: Boolean(price.productId),
    },
    durationMs: Date.now() - priceStart,
  });
}

// --- Level C: live read-only (opt-in, PADDLE_LIVE_* only) ---
const liveCreds = config.loadPaddleLiveValidationCredentials();
if (!wantLive) {
  for (const id of ['C01_live_api_auth', 'C02_live_price', 'C03_live_notification_settings']) {
    pushCheck({
      id,
      scope: 'live-readonly',
      purpose: 'Live Paddle read-only validation',
      environment: 'live',
      requiredFor: 'm61-approval',
      status: 'SKIPPED',
      detail:
        'Live read-only checks not selected. Enable with --live-readonly or PADDLE_BILLING_VALIDATE_LIVE=1 and supply PADDLE_LIVE_* credentials.',
      durationMs: 0,
    });
  }
} else if (!liveCreds.apiKey) {
  for (const [id, purpose] of [
    ['C01_live_api_auth', 'Live API authentication (event-types)'],
    ['C02_live_price', 'Live configured Price ID lookup'],
    ['C03_live_notification_settings', 'Live notification destination listing'],
  ]) {
    pushCheck({
      id,
      scope: 'live-readonly',
      purpose,
      environment: 'live',
      requiredFor: 'm61-approval',
      status: 'BLOCKED',
      detail:
        'Live validation selected but PADDLE_LIVE_API_KEY is missing. Sandbox credentials are never used as a substitute.',
      evidence: {
        liveApiKeyPresent: false,
        livePriceConfigured: Boolean(liveCreds.priceIds.pro),
      },
      durationMs: 0,
    });
  }
} else {
  const liveApiKeyEnv = billing.detectPaddleApiKeyEnvironment(liveCreds.apiKey);
  if (liveApiKeyEnv === 'sandbox') {
    pushCheck({
      id: 'C01_live_api_auth',
      scope: 'live-readonly',
      purpose: 'Live API authentication (event-types)',
      environment: 'live',
      requiredFor: 'm61-approval',
      status: 'FAIL',
      detail: 'PADDLE_LIVE_API_KEY appears to be a sandbox key. Refusing live validation.',
      durationMs: 0,
    });
  } else {
    const authStart = Date.now();
    const auth = await billing.probePaddleApiAuthentication({
      apiKey: liveCreds.apiKey,
      environment: 'production',
    });
    pushCheck({
      id: 'C01_live_api_auth',
      scope: 'live-readonly',
      purpose: 'Live API authentication (event-types)',
      environment: 'live',
      requiredFor: 'm61-approval',
      status: auth.ok ? 'PASS' : auth.errorClass === 'missing_credentials' ? 'BLOCKED' : 'FAIL',
      detail: auth.detail,
      evidence: { errorClass: auth.errorClass, eventTypeCount: auth.eventTypeCount },
      durationMs: Date.now() - authStart,
    });
  }

  const priceStart = Date.now();
  const price = await billing.probePaddlePrice({
    apiKey: liveCreds.apiKey,
    environment: 'production',
    priceId: liveCreds.priceIds.pro ?? null,
  });
  pushCheck({
    id: 'C02_live_price',
    scope: 'live-readonly',
    purpose: 'Live configured Price ID lookup',
    environment: 'live',
    requiredFor: 'm61-approval',
    status: price.ok ? 'PASS' : price.errorClass === 'missing_credentials' ? 'BLOCKED' : 'FAIL',
    detail: price.detail,
    evidence: {
      errorClass: price.errorClass,
      currencyCode: price.currencyCode,
      billingInterval: price.billingInterval,
      status: price.status,
      productIdPresent: Boolean(price.productId),
    },
    durationMs: Date.now() - priceStart,
  });

  const notifyStart = Date.now();
  const notify = await billing.probePaddleNotificationSettings({
    apiKey: liveCreds.apiKey,
    environment: 'production',
  });
  pushCheck({
    id: 'C03_live_notification_settings',
    scope: 'live-readonly',
    purpose: 'Live notification destination listing',
    environment: 'live',
    requiredFor: 'm61-approval',
    status: notify.ok
      ? notify.destinationCount && notify.destinationCount > 0
        ? 'PASS'
        : 'BLOCKED'
      : notify.errorClass === 'missing_credentials'
        ? 'BLOCKED'
        : 'FAIL',
    detail: notify.detail,
    evidence: {
      errorClass: notify.errorClass,
      destinationCount: notify.destinationCount,
    },
    durationMs: Date.now() - notifyStart,
  });
}

// --- Level D: live financial smoke (explicit dual authorization) ---
if (!wantLiveTxn) {
  pushCheck({
    id: 'D01_live_transaction_smoke',
    scope: 'live-financial',
    purpose: 'Controlled live transaction smoke test',
    environment: 'live',
    requiredFor: 'optional',
    status: 'SKIPPED',
    detail:
      'Live financial smoke not selected. Requires --live-transaction, PADDLE_BILLING_VALIDATE_LIVE_TRANSACTION=1, and PADDLE_LIVE_TRANSACTION_AUTHORIZED=1.',
    durationMs: 0,
  });
} else if (!liveTxnAuthorized) {
  pushCheck({
    id: 'D01_live_transaction_smoke',
    scope: 'live-financial',
    purpose: 'Controlled live transaction smoke test',
    environment: 'live',
    requiredFor: 'optional',
    status: 'BLOCKED',
    detail:
      'Live transaction flag set without PADDLE_LIVE_TRANSACTION_AUTHORIZED=1. Credentials alone never authorize a charge.',
    durationMs: 0,
  });
} else {
  pushCheck({
    id: 'D01_live_transaction_smoke',
    scope: 'live-financial',
    purpose: 'Controlled live transaction smoke test',
    environment: 'live',
    requiredFor: 'optional',
    status: 'BLOCKED',
    detail:
      'Operator authorized a live smoke, but this runner does not automatically create live charges. Execute the documented manual procedure in docs/operations/paddle-production-billing.md and record evidence separately.',
    durationMs: 0,
  });
}

// Domain / public cutover remain M62
pushCheck({
  id: 'E01_public_domain_cutover',
  scope: 'cutover',
  purpose: 'Public domain / DNS / TLS / live checkout cutover',
  environment: 'live',
  requiredFor: 'm62',
  status: 'NOT_APPLICABLE',
  detail: 'Deferred to M62. M61 must not switch public traffic or activate final TLS/DNS.',
  durationMs: 0,
});

const identity = captureRcIdentity();
const failed = checks.filter((c) => c.status === 'FAIL');
const approvalRequired = checks.filter((c) => c.requiredFor === 'm61-approval');
const approvalBlockedOrFail = approvalRequired.filter(
  (c) => c.status === 'FAIL' || c.status === 'BLOCKED' || c.status === 'SKIPPED',
);
const commercial = checks.find((c) => c.id === 'A06_commercial_matrix');
const productionBillingApproved =
  commercial?.status === 'PASS' && approvalBlockedOrFail.length === 0;

const localRequiredFailed = checks.filter(
  (c) => c.requiredFor === 'm61-local' && c.status === 'FAIL',
);

const gatePassed =
  localRequiredFailed.length === 0 &&
  failed.filter((c) => c.requiredFor === 'm61-local' || c.requiredFor === 'm61-approval').length ===
    0 &&
  (!strictApproval || approvalBlockedOrFail.length === 0);

const summary = {
  schemaVersion: 1,
  milestone: 'M61',
  generatedAt: new Date().toISOString(),
  gatePassed,
  strictApproval,
  productionBillingApproved,
  approvalDecision: productionBillingApproved
    ? 'APPROVED'
    : 'NOT_APPROVED — required commercial and/or live evidence incomplete',
  scopesSelected: {
    local: true,
    sandbox: wantSandbox,
    liveReadonly: wantLive,
    liveTransaction: wantLiveTxn,
  },
  releaseCandidate: identity
    ? {
        commit: identity.git?.commit ?? null,
        dirty: identity.git?.dirty ?? null,
        productVersion: identity.productVersion ?? null,
      }
    : null,
  checks: checks.map((c) => ({
    id: c.id,
    scope: c.scope,
    purpose: c.purpose,
    environment: c.environment,
    requiredFor: c.requiredFor,
    status: c.status,
    detail: c.detail,
    evidence: c.evidence ?? null,
    durationMs: c.durationMs,
  })),
  counts: {
    PASS: checks.filter((c) => c.status === 'PASS').length,
    FAIL: checks.filter((c) => c.status === 'FAIL').length,
    BLOCKED: checks.filter((c) => c.status === 'BLOCKED').length,
    SKIPPED: checks.filter((c) => c.status === 'SKIPPED').length,
    NOT_APPLICABLE: checks.filter((c) => c.status === 'NOT_APPLICABLE').length,
  },
  m62Deferred: [
    'Public DNS / domain cutover',
    'Final TLS activation',
    'Authenticode signing',
    'Public live checkout activation (PADDLE_ALLOW_LIVE_CHECKOUT)',
    'Optional remote alert webhook',
  ],
};

const outDir = path.join(root, 'infrastructure/ops/readiness-results');
mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'paddle-billing-validation.json');
writeFileSync(outPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');

process.stdout.write(`${JSON.stringify({
  gatePassed: summary.gatePassed,
  productionBillingApproved: summary.productionBillingApproved,
  approvalDecision: summary.approvalDecision,
  counts: summary.counts,
  checks: summary.checks.map((c) => ({ id: c.id, status: c.status, requiredFor: c.requiredFor })),
}, null, 2)}\n`);
process.stderr.write(`\nWrote ${path.relative(root, outPath)}\n`);
process.stderr.write(
  `Billing approval: ${summary.approvalDecision}\n` +
    (gatePassed
      ? 'GATE: PASS (no required local FAIL; see approvalDecision for production readiness)\n'
      : 'GATE: FAIL\n'),
);

process.exit(gatePassed ? 0 : 1);
