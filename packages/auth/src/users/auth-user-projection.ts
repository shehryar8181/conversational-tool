export interface AuthUserProjection {
  id: string;
  email: string;
  displayName: string | null;
  image: string | null;
  emailVerified: boolean;
}

export interface AuthIdentity {
  userId: string;
  email: string;
  displayName: string | null;
  emailVerified: boolean;
  sessionId: string;
}

/**
 * Safe client-facing user projection. Never include password hashes,
 * provider tokens, status internals, or soft-delete timestamps.
 */
export function toAuthUserProjection(user: {
  id: string;
  email: string;
  name?: string | null;
  displayName?: string | null;
  image?: string | null;
  avatarUrl?: string | null;
  emailVerified: boolean;
}): AuthUserProjection {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName ?? user.name ?? null,
    image: user.image ?? user.avatarUrl ?? null,
    emailVerified: Boolean(user.emailVerified),
  };
}
