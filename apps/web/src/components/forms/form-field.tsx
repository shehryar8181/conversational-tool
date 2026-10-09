import type { InputHTMLAttributes, ReactNode } from 'react';

import { InlineError } from '../feedback/inline-error';

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: ReactNode;
}

export function FormField({ id, label, error, hint, ...inputProps }: FormFieldProps) {
  const fieldId = id ?? inputProps.name;
  const errorId = fieldId ? `${fieldId}-error` : undefined;

  return (
    <div className="field">
      <label htmlFor={fieldId}>{label}</label>
      <input
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...inputProps}
      />
      {hint ? <span className="muted">{hint}</span> : null}
      <InlineError id={errorId} message={error} />
    </div>
  );
}
