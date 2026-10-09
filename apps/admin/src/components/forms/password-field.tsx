'use client';

import { useId, useState, type InputHTMLAttributes } from 'react';

import { InlineError } from '../feedback/inline-error';

export interface PasswordFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
}

export function PasswordField({ id, label, error, ...inputProps }: PasswordFieldProps) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const errorId = fieldId ? `${fieldId}-error` : undefined;
  const [visible, setVisible] = useState(false);

  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}</label>
      <div className="row">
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
