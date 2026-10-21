import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export type StatTone = 'brand' | 'ok' | 'warn' | 'danger' | 'info';

export interface StatTileProps {
  readonly label: string;
  readonly value: ReactNode;
  readonly hint?: ReactNode;
  readonly icon?: LucideIcon;
  readonly tone?: StatTone;
}

/** A single metric; render inside a `<dl>`. */
export function StatTile({ label, value, hint, icon: Icon, tone }: StatTileProps) {
  return (
    <div className="admin-stat" data-tone={tone}>
      <dt className="flex items-center gap-1.5">
        {Icon ? <Icon className="size-3.5" aria-hidden="true" /> : null}
        {label}
      </dt>
      <dd>{value}</dd>
      {hint ? <p className="mt-1.5 text-xs leading-snug text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
