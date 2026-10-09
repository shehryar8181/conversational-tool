import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { FormField } from './form-field.js';
import { Input } from './input.js';
import { PasswordInput } from './password-input.js';

describe('FormField and PasswordInput', () => {
  it('associates labels and surfaces invalid state', () => {
    render(
      <FormField id="email" label="Email" error="Enter a valid email" required>
        <Input type="email" />
      </FormField>,
    );

    const input = screen.getByLabelText(/email/i);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent(/valid email/i);
  });

  it('toggles password visibility with an accessible control', async () => {
    const user = userEvent.setup();
    render(
      <FormField id="password" label="Password">
        <PasswordInput />
      </FormField>,
    );

    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');

    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(input).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', { name: /hide password/i })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('disables password input and toggle together', () => {
    render(<PasswordInput disabled aria-label="Secret" />);
    expect(screen.getByLabelText('Secret')).toBeDisabled();
    expect(screen.getByRole('button', { name: /show password/i })).toBeDisabled();
  });
});
