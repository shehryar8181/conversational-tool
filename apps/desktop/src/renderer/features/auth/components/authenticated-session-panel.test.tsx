import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AuthenticatedSessionPanel } from './authenticated-session-panel.js';

const user = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  email: 'ada@example.com',
  displayName: 'Ada Lovelace',
  emailVerified: true,
};

const realtimeSnapshot = {
  phase: 'connected' as const,
  connectionId: '550e8400-e29b-41d4-a716-446655440001',
  protocolVersion: 1,
  errorCode: null,
  errorMessage: null,
  lastReadyAt: new Date().toISOString(),
};

describe('AuthenticatedSessionPanel', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows server-confirmed identity and sign-out', async () => {
    const events = userEvent.setup();
    const onSignOut = vi.fn();

    render(
      <AuthenticatedSessionPanel
        user={user}
        signingOut={false}
        errorMessage={null}
        realtimeSnapshot={realtimeSnapshot}
        onSignOut={onSignOut}
      />,
    );

    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();
    expect(screen.getByText(/email verified/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/realtime status: connected/i)).toBeInTheDocument();

    await events.click(screen.getByRole('button', { name: /^sign out$/i }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it('disables sign-out while signing out and surfaces recovery errors', () => {
    render(
      <AuthenticatedSessionPanel
        user={user}
        signingOut
        errorMessage="Signed out locally, but the server could not confirm session revocation."
        realtimeSnapshot={{ ...realtimeSnapshot, phase: 'disconnected' }}
        onSignOut={vi.fn()}
      />,
    );

    expect(screen.getByRole('button', { name: /signing out/i })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent(/could not confirm session revocation/i);
  });
});
