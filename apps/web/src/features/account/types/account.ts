export interface AccountProfile {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  emailVerified: boolean;
  createdAt: string;
}

export interface UpdateAccountProfileInput {
  displayName?: string;
  avatarUrl?: string | null;
}
