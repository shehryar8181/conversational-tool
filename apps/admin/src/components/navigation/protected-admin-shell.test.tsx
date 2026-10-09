import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
const refresh = vi.fn();
const router = { replace, refresh };

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => '/admin',
}));

vi.mock('next/link', () => ({
  default: ({ children, href }: { children: unknown; href: string }) => (
    <a href={href}>{children as never}</a>
  ),
}));

vi.mock('../../lib/auth/auth-client', () => ({
  useSession: vi.fn(),
  authClient: {
    signOut: vi.fn(),
  },
}));

vi.mock('../../features/administration/services/admin-me-service', () => ({
  fetchAdminMe: vi.fn(),
}));

import { useSession } from '../../lib/auth/auth-client';
import { fetchAdminMe } from '../../features/administration/services/admin-me-service';
import { ApiClientError } from '../../lib/api/api-error';
import { ProtectedAdminShell } from './protected-admin-shell';

describe('ProtectedAdminShell', () => {
  beforeEach(() => {
    replace.mockReset();
    refresh.mockReset();
    vi.mocked(useSession).mockReset();
    vi.mocked(fetchAdminMe).mockReset();
  });

  it('shows pending state while session is unknown', () => {
    vi.mocked(useSession).mockReturnValue({
      data: null,
      isPending: true,
      error: null,
      isRefetching: false,
      refetch: vi.fn(),
    } as never);

    render(
      <ProtectedAdminShell>
        <div>Secret admin</div>
      </ProtectedAdminShell>,
    );

    expect(screen.getByText(/Verifying administrative access/i)).toBeInTheDocument();
    expect(screen.queryByText('Secret admin')).not.toBeInTheDocument();
  });

  it('redirects unauthenticated users to login', async () => {
    vi.mocked(useSession).mockReturnValue({
      data: null,
      isPending: false,
      error: null,
      isRefetching: false,
      refetch: vi.fn(),
    } as never);

    render(
      <ProtectedAdminShell>
        <div>Secret admin</div>
      </ProtectedAdminShell>,
    );

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/login');
    });
    expect(screen.queryByText('Secret admin')).not.toBeInTheDocument();
  });

  it('redirects authenticated non-admins to access denied', async () => {
    vi.mocked(useSession).mockReturnValue({
      data: { session: { id: 's1' }, user: { email: 'user@example.com' } },
      isPending: false,
      error: null,
      isRefetching: false,
      refetch: vi.fn(),
    } as never);
    vi.mocked(fetchAdminMe).mockRejectedValue(
      new ApiClientError('FORBIDDEN', 'Denied', { statusCode: 403 }),
    );

    render(
      <ProtectedAdminShell>
        <div>Secret admin</div>
      </ProtectedAdminShell>,
    );

    await waitFor(() => {
      expect(replace).toHaveBeenCalledWith('/access-denied');
    });
    expect(screen.queryByText('Secret admin')).not.toBeInTheDocument();
  });
});
