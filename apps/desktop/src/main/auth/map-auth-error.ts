import type { DesktopAuthResult } from '../../shared/types/auth-types.js';

export function mapAuthFailure(input: {
  status: number;
  bodyText: string;
  networkError?: boolean;
}): Pick<DesktopAuthResult, 'errorCode'> & { message: string } {
  if (input.networkError) {
    return {
      errorCode: 'NETWORK',
      message: 'Unable to reach the authentication service.',
    };
  }

  const normalized = input.bodyText.toLowerCase();

  if (input.status === 429) {
    return {
      errorCode: 'RATE_LIMITED',
      message: 'Too many sign-in attempts. Please wait and try again.',
    };
  }

  if (
    normalized.includes('verif') ||
    normalized.includes('email not verified') ||
    normalized.includes('verify your email')
  ) {
    return {
      errorCode: 'VERIFICATION_REQUIRED',
      message:
        'Verify your email before signing in. Use the customer web app to resend verification.',
    };
  }

  if (
    input.status === 403 ||
    normalized.includes('disabled') ||
    normalized.includes('unavailable') ||
    normalized.includes('forbidden') ||
    normalized.includes('suspended')
  ) {
    return {
      errorCode: 'ACCOUNT_UNAVAILABLE',
      message: 'This account is not available for sign-in.',
    };
  }

  if (input.status === 401 || input.status === 400) {
    return {
      errorCode: 'INVALID_CREDENTIALS',
      message: 'Unable to sign in with those credentials.',
    };
  }

  if (input.status >= 500) {
    return {
      errorCode: 'SERVER',
      message: 'The authentication service returned an unexpected error.',
    };
  }

  return {
    errorCode: 'UNEXPECTED',
    message: 'Unable to complete authentication.',
  };
}
