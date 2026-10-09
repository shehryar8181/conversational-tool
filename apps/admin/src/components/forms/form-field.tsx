import type { InputHTMLAttributes, ReactNode } from 'react';

import { FormField as UiFormField, Input } from '@project/ui';

interface FormFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: ReactNode;
}

export function FormField({ id, label, error, hint, required, ...inputProps }: FormFieldProps) {
  const fieldId = id ?? inputProps.name ?? 'field';

  return (
    <UiFormField id={fieldId} label={label} description={hint} error={error} required={required}>
      <Input {...inputProps} />
    </UiFormField>
  );
}
