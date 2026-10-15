/**
 * Load the operator-approved commercial plan matrix from disk (M61/M62).
 * Missing or unapproved files never invent commercial policy.
 */

import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

import {
  assessCommercialEntitlementReadiness,
  type CommercialEntitlementReadiness,
  type CommercialPlanMatrixDocument,
} from './commercial-plan-matrix.js';

export function resolveCommercialMatrixPath(
  cwd: string = process.cwd(),
  explicitPath?: string | null,
): string {
  const fromEnv = explicitPath?.trim() || process.env.PADDLE_COMMERCIAL_MATRIX_PATH?.trim();
  if (fromEnv) {
    return path.isAbsolute(fromEnv) ? fromEnv : path.join(cwd, fromEnv);
  }
  return path.join(cwd, 'infrastructure/ops/billing/commercial-plan-matrix.json');
}

export function loadCommercialPlanMatrixDocument(
  cwd: string = process.cwd(),
  explicitPath?: string | null,
): CommercialPlanMatrixDocument | null {
  const matrixPath = resolveCommercialMatrixPath(cwd, explicitPath);
  if (!existsSync(matrixPath)) {
    return null;
  }
  try {
    const parsed = JSON.parse(readFileSync(matrixPath, 'utf8')) as CommercialPlanMatrixDocument;
    return parsed;
  } catch {
    return null;
  }
}

export function assessCommercialMatrixFromDisk(input?: {
  readonly cwd?: string;
  readonly explicitPath?: string | null;
}): CommercialEntitlementReadiness & { readonly matrixPath: string; readonly matrixPresent: boolean } {
  const cwd = input?.cwd ?? process.cwd();
  const matrixPath = resolveCommercialMatrixPath(cwd, input?.explicitPath);
  const matrix = loadCommercialPlanMatrixDocument(cwd, input?.explicitPath);
  const assessment = assessCommercialEntitlementReadiness({ matrix });
  return {
    ...assessment,
    matrixPath,
    matrixPresent: existsSync(matrixPath),
  };
}
