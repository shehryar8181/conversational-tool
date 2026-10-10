import { safeAssistanceErrorMessage, type AssistanceErrorCode } from '@project/realtime';

import type { AssistanceProviderFailureCategory } from './types.js';

export function createAssistanceError(
  code: AssistanceErrorCode,
  category: AssistanceProviderFailureCategory,
  options?: { cause?: unknown },
): Error & { code: AssistanceErrorCode; category: AssistanceProviderFailureCategory } {
  const error = new Error(safeAssistanceErrorMessage(code)) as Error & {
    code: AssistanceErrorCode;
    category: AssistanceProviderFailureCategory;
  };
  error.code = code;
  error.category = category;
  if (options?.cause !== undefined) {
    Object.defineProperty(error, 'cause', { value: options.cause, enumerable: false });
  }
  return error;
}

export function isAssistanceServiceError(
  error: unknown,
): error is Error & { code: AssistanceErrorCode; category: AssistanceProviderFailureCategory } {
  return Boolean(
    error &&
    typeof error === 'object' &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string' &&
    String((error as { code: string }).code).startsWith('ASSISTANCE_'),
  );
}
