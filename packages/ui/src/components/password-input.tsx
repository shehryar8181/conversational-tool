'use client';

import * as React from 'react';
import { EyeIcon, EyeOffIcon } from 'lucide-react';

import { cn } from '../lib/utils.js';
import { Button } from './button.js';
import { Input } from './input.js';

export type PasswordInputProps = Omit<React.ComponentProps<typeof Input>, 'type'> & {
  toggleLabels?: {
    show: string;
    hide: string;
  };
};

function PasswordInput({
  className,
  disabled,
  toggleLabels = { show: 'Show password', hide: 'Hide password' },
  ...props
}: PasswordInputProps) {
  const [visible, setVisible] = React.useState(false);

  return (
    <div className="relative">
      <Input
        type={visible ? 'text' : 'password'}
        disabled={disabled}
        className={cn('pr-10', className)}
        {...props}
      />
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        disabled={disabled}
        className="absolute top-1/2 right-1 size-7 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        onClick={() => setVisible((current) => !current)}
        aria-label={visible ? toggleLabels.hide : toggleLabels.show}
        aria-pressed={visible}
      >
        {visible ? <EyeOffIcon /> : <EyeIcon />}
      </Button>
    </div>
  );
}

export { PasswordInput };
