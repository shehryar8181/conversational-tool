#!/usr/bin/env node
/**
 * M62 — Gated production cutover preflight.
 *
 * Phase A (default): non-destructive preparation checks. Records blockers.
 * Phase B: refused unless every mandatory gate passes AND M62_CUTOVER_AUTHORIZED=1.
 *
 * Never rewrites M61's productionBillingApproved field.
 * Never enables DNS/TLS/live checkout as a side effect of this script.
 *
 * Usage:
 *   pnpm cutover:preflight
 *   pnpm cutover:preflight -- --phase=b
 *   M62_CUTOVER_AUTHORIZED=1 pnpm cutover:preflight -- --phase=b --execute-cutover
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const phaseArg = [...args].find((a) => a.startsWith('--phase='));
const phase = (phaseArg?.split('=')[1] ?? (args.has('--phase=b') ? 'b' : 'a')).toLowerCase();
const wantExecute = args.has('--execute-cutover');
const cutoverAuthorized = process.env.M62_CUTOVER_AUTHORIZED === '1';

/** @typedef {'PASS'|'FAIL'|'BLOCKED'|'SKIPPED'|'NOT_APPLICABLE'} CheckStatus */

/**
 * @typedef {{
 *   id: string;
 *   purpose: string;
 *   blocksPhaseB: boolean;
 *   status: CheckStatus;
 *   detail: string;
 *   evidence?: Record<string, unknown>;
 *   operatorAction?: string | null;
 * }} GateCheck
 */

/** @type {GateCheck[]} */
const checks = [];

function push(check) {
  checks.push(check);
  process.stderr.write(`[${check.status.padEnd(14)}] ${check.id} — ${check.detail}\n`);
}

function run(command, cmdArgs) {
  return spawnSync(command, cmdArgs, {
    cwd: root,
    env: process.env,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
}

function readJson(filePath) {
  if (!existsSync(filePath)) return null;
  try {
    return JSON.parse(readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

process.stderr.write(`M62 cutover preflight phase=${phase}\n`);

// RC identity
process.stderr.write('\n==> release candidate identity\n');
const rc = run(process.execPath, [path.join('scripts', 'release-candidate-identity.mjs')]);
const identity = readJson(path.join(root, 'infrastructure/ops/readiness-results/release-candidate.json'));
push({
  id: 'G01_release_candidate',
  purpose: 'Identifiable release candidate (commit + dirty flag)',
  blocksPhaseB: true,
  // Dirty tree blocks Phase B but is expected during Phase A preparation before the M62 commit.
  status:
    identity?.git?.commit && !identity.git.dirty
      ? 'PASS'
      : identity?.git?.dirty
        ? 'BLOCKED'
        : 'BLOCKED',
  detail: identity?.git?.dirty
    ? 'Working tree is dirty; commit or stash before Phase B cutover.'
    : identity?.git?.commit
      ? `RC commit ${identity.git.shortCommit ?? identity.git.commit}`
      : 'Unable to resolve release-candidate identity.',
  evidence: identity
    ? {
        commit: identity.git?.commit ?? null,
        dirty: identity.git?.dirty ?? null,
        productVersion: identity.productVersion ?? null,
      }
    : null,
  operatorAction: identity?.git?.dirty ? 'Commit M62 changes (or stash unrelated work); re-run preflight.' : null,
});
// Fresh M61 billing validation (local deterministic — never invents approval)
process.stderr.write('\n==> M61 billing validation (local)\n');
const billing = run('pnpm', ['billing:validate']);
const billingArtifact = readJson(
  path.join(root, 'infrastructure/ops/readiness-results/paddle-billing-validation.json'),
);
const m61Approved = billingArtifact?.productionBillingApproved === true;
push({
  id: 'G02_m61_billing_approval',
  purpose: 'Authoritative M61 productionBillingApproved',
  blocksPhaseB: true,
  status:
    (billing.status ?? 1) !== 0
      ? 'FAIL'
      : m61Approved
        ? 'PASS'
        : 'BLOCKED',
  detail: m61Approved
    ? 'M61 productionBillingApproved=true'
    : billingArtifact?.approvalDecision ??
      'M61 artifact missing or productionBillingApproved is false.',
  evidence: billingArtifact
    ? {
        productionBillingApproved: billingArtifact.productionBillingApproved,
        approvalDecision: billingArtifact.approvalDecision,
        generatedAt: billingArtifact.generatedAt,
        gatePassed: billingArtifact.gatePassed,
        // Do not rewrite; report as read.
        artifactPath: 'infrastructure/ops/readiness-results/paddle-billing-validation.json',
      }
    : null,
  operatorAction: m61Approved
    ? null
    : 'Complete approved commercial matrix + live Paddle evidence, then re-run pnpm billing:validate / billing:validate:strict.',
});

// Commercial matrix from disk (same source M61 uses)
async function loadBillingAssessment() {
  const dist = path.join(root, 'packages/billing/dist/index.js');
  if (!existsSync(dist)) {
    run('pnpm', ['--filter', '@project/billing', 'build']);
  }
  const billingMod = await import(pathToFileURL(path.join(root, 'packages/billing/dist/index.js')).href);
  return billingMod.assessCommercialMatrixFromDisk({ cwd: root });
}

const commercial = await loadBillingAssessment();
push({
  id: 'G03_commercial_matrix',
  purpose: 'Approved commercial plan/price/entitlement matrix',
  blocksPhaseB: true,
  status: commercial.productionBillingApproved
    ? 'PASS'
    : commercial.status === 'invalid'
      ? 'FAIL'
      : 'BLOCKED',
  detail: commercial.detail,
  evidence: {
    assessmentStatus: commercial.status,
    matrixPresent: commercial.matrixPresent,
    defaultEqualsProCapabilities: commercial.defaultEqualsProCapabilities,
  },
  operatorAction: commercial.requiredOperatorAction,
});

// Live checkout env safety — flags must not be on while approval is false
const allowLive = process.env.PADDLE_ALLOW_LIVE_CHECKOUT === '1';
const attested = process.env.PADDLE_PRODUCTION_BILLING_APPROVED === '1';
if (!m61Approved && (allowLive || attested)) {
  push({
    id: 'G04_live_checkout_env_safety',
    purpose: 'Live checkout env flags must not bypass failed M61 approval',
    blocksPhaseB: true,
    status: 'FAIL',
    detail:
      'PADDLE_ALLOW_LIVE_CHECKOUT and/or PADDLE_PRODUCTION_BILLING_APPROVED is set while M61 productionBillingApproved is false.',
    evidence: {
      PADDLE_ALLOW_LIVE_CHECKOUT: allowLive,
      PADDLE_PRODUCTION_BILLING_APPROVED: attested,
      productionBillingApproved: false,
    },
    operatorAction: 'Unset both live activation flags until M61 approval is true.',
  });
} else if (m61Approved && allowLive && attested) {
  push({
    id: 'G04_live_checkout_env_safety',
    purpose: 'Live checkout env flags aligned with M61 approval',
    blocksPhaseB: true,
    status: 'PASS',
    detail: 'Both live activation flags are set and M61 approval is true.',
    evidence: { PADDLE_ALLOW_LIVE_CHECKOUT: true, PADDLE_PRODUCTION_BILLING_APPROVED: true },
  });
} else {
  push({
    id: 'G04_live_checkout_env_safety',
    purpose: 'Live checkout remains disabled while preparation continues',
    blocksPhaseB: true,
    status: m61Approved ? 'BLOCKED' : 'PASS',
    detail: m61Approved
      ? 'M61 approved but live activation flags are not both set (expected until authorized cutover).'
      : 'Live checkout flags are unset; safe while M61 approval is false.',
    evidence: {
      PADDLE_ALLOW_LIVE_CHECKOUT: allowLive,
      PADDLE_PRODUCTION_BILLING_APPROVED: attested,
    },
    operatorAction: m61Approved
      ? 'After remaining Phase B gates pass, set both flags only under explicit cutover authorization.'
      : null,
  });
}

// Live Paddle credentials presence (no network unless separately opted)
const liveKeyPresent = Boolean(process.env.PADDLE_LIVE_API_KEY?.trim());
push({
  id: 'G05_live_paddle_credentials',
  purpose: 'Live Paddle credentials available for read-only validation',
  blocksPhaseB: true,
  status: liveKeyPresent ? 'PASS' : 'BLOCKED',
  detail: liveKeyPresent
    ? 'PADDLE_LIVE_API_KEY is present (value not logged).'
    : 'PADDLE_LIVE_* credentials are not configured in this environment.',
  evidence: {
    liveApiKeyPresent: liveKeyPresent,
    livePricePresent: Boolean(process.env.PADDLE_LIVE_PRICE_ID_PRO?.trim()),
  },
  operatorAction: liveKeyPresent
    ? 'Run pnpm billing:validate -- --live-readonly under operator control.'
    : 'Supply PADDLE_LIVE_* through the secure runtime configuration channel (never paste into chat/git).',
});

// Domain / TLS / DNS — operator owned
const productionHost = process.env.PRODUCTION_PUBLIC_HOSTNAME?.trim() || null;
push({
  id: 'G06_domain_dns_tls',
  purpose: 'Approved production hostname / DNS / TLS',
  blocksPhaseB: true,
  status: productionHost ? 'BLOCKED' : 'BLOCKED',
  detail: productionHost
    ? `Hostname configured as ${productionHost}, but DNS/TLS activation was not performed by this preflight.`
    : 'No PRODUCTION_PUBLIC_HOSTNAME provided; public DNS/TLS cutover not authorized here.',
  evidence: { productionHostnameConfigured: Boolean(productionHost) },
  operatorAction:
    'Provide approved hostname, DNS control, TLS certificate, and authorize cutover separately. This script never modifies DNS.',
});

// Desktop signing
push({
  id: 'G07_desktop_authenticode',
  purpose: 'Windows installer build + Authenticode signing',
  blocksPhaseB: true,
  status: process.platform === 'win32' ? 'BLOCKED' : 'BLOCKED',
  detail:
    'Public desktop distribution requires Windows package smoke + valid Authenticode signature. Not verified in this preflight.',
  operatorAction:
    'On Windows: pnpm desktop:package + inspect + sign with approved certificate; verify signature before publishing.',
});

// Email / legal
push({
  id: 'G08_email_legal',
  purpose: 'Email deliverability + formal privacy/ToS review',
  blocksPhaseB: true,
  status: 'BLOCKED',
  detail:
    'Operator-owned: SPF/DKIM/DMARC deliverability and formal legal privacy/Terms review are not attested in this run.',
  operatorAction: 'Complete mail-domain verification and counsel/product-owner policy approval before public launch.',
});

// Backup / restore — accepts disposable logical dump/restore evidence only.
// Offsite storage / PITR remain separate launch blockers even when G09 passes.
const drillEvidencePath = path.join(
  root,
  'infrastructure/ops/readiness-results/backup-restore-drill.json',
);
const drillEvidence = readJson(drillEvidencePath);
const drillOk =
  drillEvidence?.schemaVersion === 1 &&
  drillEvidence?.status === 'PASS' &&
  drillEvidence?.kind === 'logical_pg_dump_restore' &&
  drillEvidence?.markerVerified === true &&
  drillEvidence?.notProduction === true &&
  typeof drillEvidence?.disposableRestoreDatabase === 'string' &&
  /_restore$/i.test(drillEvidence.disposableRestoreDatabase);
push({
  id: 'G09_backup_restore',
  purpose: 'Disposable backup + restore drill evidence',
  blocksPhaseB: true,
  status: drillOk ? 'PASS' : 'BLOCKED',
  detail: drillOk
    ? `Disposable logical dump/restore evidence present (${drillEvidence.disposableRestoreDatabase}). Offsite/PITR remain launch prerequisites.`
    : 'No disposable restore drill evidence was supplied to this preflight.',
  evidence: drillOk
    ? {
        artifactPath: 'infrastructure/ops/readiness-results/backup-restore-drill.json',
        generatedAt: drillEvidence.generatedAt ?? null,
        kind: drillEvidence.kind,
      }
    : null,
  operatorAction: drillOk
    ? 'Retain offsite/encrypted backups and PITR evidence separately before public launch.'
    : 'Run packages/db backup-restore.integration.test.ts or prod:backup/restore into an isolated *_restore database; write readiness-results/backup-restore-drill.json.',
});

// Production env file
const prodEnvExists = existsSync(path.join(root, '.env.production'));
push({
  id: 'G10_production_env',
  purpose: 'Operator .env.production present',
  blocksPhaseB: true,
  status: prodEnvExists ? 'PASS' : 'BLOCKED',
  detail: prodEnvExists
    ? '.env.production exists (contents not inspected/printed).'
    : '.env.production is missing; production config cannot be validated against real secrets.',
  operatorAction: prodEnvExists
    ? 'Run pnpm prod:config:check against the real file under operator control.'
    : 'Create operator-owned .env.production from the documented template (never commit secrets).',
});

// Compose config (fixture-safe)
process.stderr.write('\n==> production compose config\n');
const compose = run('pnpm', ['prod:compose:config']);
push({
  id: 'G11_compose_config',
  purpose: 'Production Compose configuration renders',
  blocksPhaseB: true,
  status: (compose.status ?? 1) === 0 ? 'PASS' : 'FAIL',
  detail:
    (compose.status ?? 1) === 0
      ? 'docker-compose.production.yml config check passed.'
      : 'Compose config check failed.',
});

// Cutover authorization / Phase B execution
const phaseBBlockers = checks.filter(
  (c) => c.blocksPhaseB && (c.status === 'FAIL' || c.status === 'BLOCKED'),
);
const phaseBAllowed = phaseBBlockers.length === 0 && m61Approved;

let phaseBExecuted = false;
let phaseBDetail =
  'Phase B was not executed. Public DNS/TLS, live checkout, and desktop publishing remain unchanged.';

if (phase === 'b' || wantExecute) {
  if (!phaseBAllowed) {
    push({
      id: 'G12_phase_b_execution',
      purpose: 'Execute authorized public cutover',
      blocksPhaseB: true,
      status: 'BLOCKED',
      detail: `Phase B refused: ${phaseBBlockers.length} mandatory gate(s) unresolved. M61 approved=${m61Approved}.`,
      evidence: { blockerIds: phaseBBlockers.map((c) => c.id) },
      operatorAction: 'Resolve all BLOCKED/FAIL gates, then obtain M62_CUTOVER_AUTHORIZED=1 for an authorized run.',
    });
  } else if (!cutoverAuthorized || !wantExecute) {
    push({
      id: 'G12_phase_b_execution',
      purpose: 'Execute authorized public cutover',
      blocksPhaseB: true,
      status: 'BLOCKED',
      detail:
        'Gates appear clear in this report, but cutover was not authorized/executed. Set M62_CUTOVER_AUTHORIZED=1 and --execute-cutover only for the real operation.',
      operatorAction: 'Obtain explicit operator authorization before any public change.',
    });
  } else {
    // Even with authorization, this automation does not mutate DNS/TLS/Paddle.
    // Real cutover remains a documented operator procedure.
    push({
      id: 'G12_phase_b_execution',
      purpose: 'Execute authorized public cutover',
      blocksPhaseB: true,
      status: 'BLOCKED',
      detail:
        'Authorization flag present, but this repository preflight never mutates public DNS, TLS, or live checkout. Follow docs/operations/m62-cutover-checklist.md under operator control and record evidence separately.',
      operatorAction: 'Perform checklist steps manually with verified targets; keep this gate evidence attached to the RC.',
    });
    phaseBDetail =
      'Authorization was present but no automated public mutation exists in this runner; cutover remains operator-executed.';
  }
} else {
  push({
    id: 'G12_phase_b_execution',
    purpose: 'Execute authorized public cutover',
    blocksPhaseB: true,
    status: 'SKIPPED',
    detail: 'Phase A preparation only. Use --phase=b to evaluate Phase B readiness.',
  });
}

const summary = {
  schemaVersion: 1,
  milestone: 'M62',
  generatedAt: new Date().toISOString(),
  phase,
  phaseBAllowed,
  phaseBExecuted,
  phaseBDetail,
  publicCutoverStatus: phaseBExecuted
    ? 'PUBLIC_CUTOVER_COMPLETE'
    : phaseBAllowed
      ? 'PREPARED_GATES_CLEAR_BUT_NOT_EXECUTED'
      : 'PREPARED_BUT_BLOCKED',
  m61: {
    productionBillingApproved: m61Approved,
    approvalDecision: billingArtifact?.approvalDecision ?? null,
    artifactGeneratedAt: billingArtifact?.generatedAt ?? null,
  },
  releaseCandidate: identity
    ? {
        commit: identity.git?.commit ?? null,
        dirty: identity.git?.dirty ?? null,
        productVersion: identity.productVersion ?? null,
      }
    : null,
  checks,
  blockers: phaseBBlockers.map((c) => ({
    id: c.id,
    status: c.status,
    detail: c.detail,
    operatorAction: c.operatorAction ?? null,
  })),
  counts: {
    PASS: checks.filter((c) => c.status === 'PASS').length,
    FAIL: checks.filter((c) => c.status === 'FAIL').length,
    BLOCKED: checks.filter((c) => c.status === 'BLOCKED').length,
    SKIPPED: checks.filter((c) => c.status === 'SKIPPED').length,
    NOT_APPLICABLE: checks.filter((c) => c.status === 'NOT_APPLICABLE').length,
  },
};

const outDir = path.join(root, 'infrastructure/ops/readiness-results');
mkdirSync(outDir, { recursive: true });
const outPath = path.join(outDir, 'm62-cutover-preflight.json');
writeFileSync(outPath, `${JSON.stringify(summary, null, 2)}\n`, 'utf8');

process.stdout.write(
  `${JSON.stringify(
    {
      publicCutoverStatus: summary.publicCutoverStatus,
      phaseBAllowed: summary.phaseBAllowed,
      phaseBExecuted: summary.phaseBExecuted,
      m61productionBillingApproved: summary.m61.productionBillingApproved,
      counts: summary.counts,
      blockers: summary.blockers.map((b) => b.id),
    },
    null,
    2,
  )}\n`,
);
process.stderr.write(`\nWrote ${path.relative(root, outPath)}\n`);
process.stderr.write(`M62 status: ${summary.publicCutoverStatus}\n`);

// Phase A: fail only on FAIL (prep defects). BLOCKED is expected and truthful.
const hardFails = checks.filter((c) => c.status === 'FAIL');
if (phase === 'b' || wantExecute) {
  process.exit(phaseBAllowed && phaseBExecuted ? 0 : 1);
}
process.exit(hardFails.length === 0 ? 0 : 1);
