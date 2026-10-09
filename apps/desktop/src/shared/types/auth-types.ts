export type DesktopAuthPhase =
  'initializing' | 'signed-out' | 'authenticating' | 'authenticated' | 'signing-out' | 'error';

export interface DesktopAuthUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string | null;
  readonly emailVerified: boolean;
}

export interface DesktopAuthSnapshot {
  readonly phase: DesktopAuthPhase;
  readonly user: DesktopAuthUser | null;
  readonly errorMessage: string | null;
}

export interface DesktopSignInRequest {
  readonly email: string;
  readonly password: string;
}

export type DesktopExternalAuthPath = 'register' | 'forgot-password' | 'verify-email';

export interface DesktopAuthResult {
  readonly ok: boolean;
  readonly snapshot: DesktopAuthSnapshot;
  readonly errorCode?:
    | 'INVALID_CREDENTIALS'
    | 'VERIFICATION_REQUIRED'
    | 'ACCOUNT_UNAVAILABLE'
    | 'RATE_LIMITED'
    | 'NETWORK'
    | 'SERVER'
    | 'VALIDATION'
    | 'UNTRUSTED_SENDER'
    | 'UNEXPECTED';
}
