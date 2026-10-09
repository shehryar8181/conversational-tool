import type { ReactNode } from 'react';

import { cn } from './lib/utils.js';

export interface StackProps {
  children: ReactNode;
  gap?: 'sm' | 'md' | 'lg' | number;
  className?: string;
}

/**
 * Presentational layout primitive only — no business logic.
 */
export function Stack({ children, gap = 'md', className }: StackProps) {
  const gapClass =
    gap === 'sm' ? 'gap-2' : gap === 'md' ? 'gap-4' : gap === 'lg' ? 'gap-6' : undefined;

  return (
    <div
      className={cn('flex flex-col', gapClass, className)}
      style={typeof gap === 'number' ? { gap } : undefined}
    >
      {children}
    </div>
  );
}
