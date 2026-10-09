import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SignInForm } from './sign-in-form.js';

describe('SignInForm', () => {
  afterEach(() => {
    cleanup();
  });

  it('validates email and password before submitting', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onOpenExternal = vi.fn();

    render(
      <SignInForm
        pending={false}
        errorMessage={null}
        onSubmit={onSubmit}
        onOpenExternal={onOpenExternal}
      />,
    );

    await user.click(screen.getByRole('button', { name: /^sign in$/i }));
    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('disables submission while authentication is pending', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(<SignInForm pending errorMessage={null} onSubmit={onSubmit} onOpenExternal={vi.fn()} />);

    expect(screen.getByRole('button', { name: /signing in/i })).toBeDisabled();
    expect(screen.getByLabelText(/^email/i)).toBeDisabled();
    expect(screen.getByLabelText(/^password/i)).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /signing in/i }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('submits valid credentials and surfaces auth errors', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn(async () => ({
      ok: false as const,
      errorCode: 'INVALID_CREDENTIALS' as const,
      snapshot: {
        phase: 'signed-out' as const,
        user: null,
        errorMessage: 'Unable to sign in with those credentials.',
      },
    }));

    render(
      <SignInForm
        pending={false}
        errorMessage={null}
        onSubmit={onSubmit}
        onOpenExternal={vi.fn()}
      />,
    );

    await user.type(screen.getByLabelText(/^email/i), 'user@example.com');
    await user.type(screen.getByLabelText(/^password/i), 'correct-horse-battery');
    await user.click(screen.getByRole('button', { name: /^sign in$/i }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      email: 'user@example.com',
      password: 'correct-horse-battery',
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /unable to sign in with those credentials/i,
    );
  });

  it('opens customer-web account links through the trusted handler', async () => {
    const user = userEvent.setup();
    const onOpenExternal = vi.fn(async () => ({ ok: true }));

    render(
      <SignInForm
        pending={false}
        errorMessage={null}
        onSubmit={vi.fn()}
        onOpenExternal={onOpenExternal}
      />,
    );

    await user.click(screen.getByRole('button', { name: /create an account/i }));
    await user.click(screen.getByRole('button', { name: /forgot password/i }));
    await user.click(screen.getByRole('button', { name: /verify email/i }));

    expect(onOpenExternal).toHaveBeenCalledWith('register');
    expect(onOpenExternal).toHaveBeenCalledWith('forgot-password');
    expect(onOpenExternal).toHaveBeenCalledWith('verify-email');
  });
});
