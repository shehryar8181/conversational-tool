'use client';

import type { InputHTMLAttributes } from 'react';

import { FormField, PasswordInput } from '@project/ui';

interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  error?: string;
}

export function PasswordField({ id, label, error, required, ...inputProps }: PasswordFieldProps) {
  const fieldId = id ?? inputProps.name ?? 'password';

  return (
    <FormField id={fieldId} label={label} error={error} required={required}>
      <PasswordInput {...inputProps} />
    </FormField>
  );
}
