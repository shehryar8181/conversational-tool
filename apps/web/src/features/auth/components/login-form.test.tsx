import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock('../../../lib/auth/auth-client.js', () => ({
  authClient: {
    signIn: {
      email: vi.fn(),
    },
  },
}));

import { LoginForm } from './login-form';

describe('LoginForm', () => {
  it('validates required fields before submitting', async () => {
    const user = userEvent.setup();
    render(<LoginForm />);
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(await screen.findByText(/valid email/i)).toBeInTheDocument();
  });
});
