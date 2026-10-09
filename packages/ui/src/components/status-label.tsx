import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '../lib/utils.js';

const statusLabelVariants = cva(
  'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium',
  {
    variants: {
      tone: {
        neutral: 'border-border bg-muted text-muted-foreground',
        success:
          'border-success/30 bg-success/10 text-success dark:border-success/40 dark:bg-success/15',
        warning:
          'border-warning/30 bg-warning/10 text-warning-foreground dark:border-warning/40 dark:bg-warning/15',
        info: 'border-info/30 bg-info/10 text-info dark:border-info/40 dark:bg-info/15',
        destructive:
          'border-destructive/30 bg-destructive/10 text-destructive dark:border-destructive/40 dark:bg-destructive/15',
      },
    },
    defaultVariants: {
      tone: 'neutral',
    },
  },
);

export type StatusLabelProps = React.ComponentProps<'span'> &
  VariantProps<typeof statusLabelVariants> & {
    label: React.ReactNode;
  };

function StatusLabel({ className, tone, label, ...props }: StatusLabelProps) {
  return (
    <span
      data-slot="status-label"
      className={cn(statusLabelVariants({ tone }), className)}
      {...props}
    >
      <span
        aria-hidden
        className={cn(
          'size-1.5 rounded-full',
          tone === 'success' && 'bg-success',
          tone === 'warning' && 'bg-warning',
          tone === 'info' && 'bg-info',
          tone === 'destructive' && 'bg-destructive',
          (!tone || tone === 'neutral') && 'bg-muted-foreground',
        )}
      />
      {label}
    </span>
  );
}

export { StatusLabel, statusLabelVariants };
