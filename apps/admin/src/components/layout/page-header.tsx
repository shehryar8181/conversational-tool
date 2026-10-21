import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

export interface PageHeaderProps {
  readonly icon?: LucideIcon;
  readonly eyebrow?: string;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  /** Extra content under the title row (badges, ids). */
  readonly meta?: ReactNode;
  readonly actions?: ReactNode;
}

export function PageHeader({
  icon: Icon,
  eyebrow,
  title,
  description,
  meta,
  actions,
}: PageHeaderProps) {
  return (
    <header className="page-header">
      <div className="flex min-w-0 items-start gap-4">
        {Icon ? (
          <span className="page-header__icon" aria-hidden="true">
            <Icon />
          </span>
        ) : null}
        <div className="flex min-w-0 flex-col gap-1">
          {eyebrow ? <p className="cue-eyebrow">{eyebrow}</p> : null}
          <h1 className="text-[1.75rem] leading-tight font-semibold tracking-[-0.03em] text-foreground">
            {title}
          </h1>
          {description ? (
            <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{description}</p>
          ) : null}
          {meta ? <div className="mt-1.5 flex flex-wrap items-center gap-2">{meta}</div> : null}
        </div>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}
