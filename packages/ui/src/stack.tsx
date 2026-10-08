import type { CSSProperties, ReactNode } from 'react';

export interface StackProps {
  children: ReactNode;
  gap?: number;
}

/**
 * Presentational layout primitive only — no business logic.
 */
export function Stack({ children, gap = 8 }: StackProps) {
  const style: CSSProperties = {
    display: 'flex',
    flexDirection: 'column',
    gap,
  };

  return <div style={style}>{children}</div>;
}
