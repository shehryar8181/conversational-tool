import { Loader2Icon } from 'lucide-react';

import { cn } from '../lib/utils.js';

export type SpinnerProps = {
  className?: string;
  label?: string;
  /** When true, the label is visible; otherwise it is screen-reader only. */
  showLabel?: boolean;
};

function Spinner({ className, label = 'Loading', showLabel = false }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn('inline-flex items-center gap-2 text-sm text-muted-foreground', className)}
    >
      <Loader2Icon className="size-4 animate-spin" aria-hidden />
      {showLabel ? <span>{label}</span> : <span className="sr-only">{label}</span>}
    </span>
  );
}

export { Spinner };
