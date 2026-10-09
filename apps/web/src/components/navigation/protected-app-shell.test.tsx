import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const replace = vi.fn();
const refresh = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace, refresh }),
  usePathname: () => '/app',
}));

vi.mock('../../lib/auth/auth-client.js', () => ({
  useSession: vi.fn(),
  authClient: {},
}));

import { useSession } from '../../lib/auth/auth-client';
import { ProtectedAppShell } from './protected-app-shell';

describe('ProtectedAppShell', () => {
  beforeEach(() => {
    replace.mockReset();
    refresh.mockReset();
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
      <ProtectedAppShell>
        <div>Secret</div>
      </ProtectedAppShell>,
    );
    expect(screen.getByText(/Checking your session/i)).toBeInTheDocument();
    expect(screen.queryByText('Secret')).not.toBeInTheDocument();
  });

  it('redirects when unauthenticated', () => {
    vi.mocked(useSession).mockReturnValue({
      data: null,
      isPending: false,
      error: null,
      isRefetching: false,
      refetch: vi.fn(),
    } as never);

    render(
      <ProtectedAppShell>
        <div>Secret</div>
      </ProtectedAppShell>,
    );
    expect(screen.getByText(/Redirecting to sign in/i)).toBeInTheDocument();
    expect(replace).toHaveBeenCalled();
  });
});
