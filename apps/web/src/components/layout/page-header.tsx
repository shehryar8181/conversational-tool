import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export function PageHeader({
  title,
  subtitle,
  actions,
  icon: Icon,
  eyebrow,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  icon?: LucideIcon;
  eyebrow?: string;
}) {
  return (
    <header className="page-header">
      <div className="flex min-w-0 items-start gap-4">
        {Icon ? (
          <span className="cue-icon-tile" aria-hidden="true">
            <Icon />
          </span>
        ) : null}
        <div className="flex min-w-0 flex-col gap-1">
          {eyebrow ? <p className="cue-eyebrow">{eyebrow}</p> : null}
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.03em] text-foreground">
            {title}
          </h1>
          {subtitle ? (
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
