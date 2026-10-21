import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { BRAND } from '../../brand/brand';
import { CueMark } from '../../brand/cue-mark';

export interface PublicPanelProps {
  readonly icon?: LucideIcon;
  readonly tone?: 'brand' | 'danger';
  readonly eyebrow?: string;
  readonly title: string;
  readonly children: ReactNode;
}

/** Centered branded panel for signed-out, error and access screens. */
export function PublicPanel({
  icon: Icon,
  tone = 'brand',
  eyebrow,
  title,
  children,
}: PublicPanelProps) {
  return (
    <main className="cue-canvas public-shell">
      <div className="cue-aurora" aria-hidden="true">
        <span />
      </div>
      <div className="cue-grid" aria-hidden="true" />
      <div className="cue-rise">
        <div className="mb-8 flex items-center justify-center gap-2.5">
          <CueMark className="size-8" />
          <span className="text-[15px] font-semibold tracking-[-0.02em] text-foreground">
            {BRAND.product}
          </span>
        </div>
        <section className="cue-surface p-7 text-center sm:p-8">
          {Icon ? (
            <span
              className={
                tone === 'danger'
                  ? 'mx-auto mb-5 grid size-12 place-items-center rounded-2xl border border-[color-mix(in_oklab,var(--destructive)_35%,transparent)] bg-[color-mix(in_oklab,var(--destructive)_12%,transparent)] text-[var(--destructive)]'
                  : 'page-header__icon mx-auto mb-5 size-12'
              }
              aria-hidden="true"
            >
              <Icon className="size-5" />
            </span>
          ) : null}
          {eyebrow ? <p className="cue-eyebrow mb-2">{eyebrow}</p> : null}
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-foreground">{title}</h1>
          <div className="mt-4 flex flex-col gap-4 text-left">{children}</div>
        </section>
      </div>
    </main>
  );
}
