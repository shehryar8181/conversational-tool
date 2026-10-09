'use client';

import { useState, type InputHTMLAttributes } from 'react';

import { InlineError } from '../feedback/inline-error';

interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  error?: string;
}

export function PasswordField({ id, label, error, ...inputProps }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const fieldId = id ?? inputProps.name;
  const errorId = fieldId ? `${fieldId}-error` : undefined;

  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}</label>
      <div className="row" style={{ gap: '0.5rem' }}>
        <input
          id={fieldId}
          type={visible ? 'text' : 'password'}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          style={{ flex: 1 }}
          {...inputProps}
        />
        <button
          type="button"
          className="btn btn-secondary"
          aria-pressed={visible}
          onClick={() => setVisible((value) => !value)}
        >
          {visible ? 'Hide' : 'Show'}
        </button>
      </div>
      <InlineError id={errorId} message={error} />
    </div>
  );
}
