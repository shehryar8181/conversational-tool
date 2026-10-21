import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

import { Label, cn } from '@project/ui';

export type SettingsTone = 'violet' | 'cyan' | 'rose' | 'mint' | 'amber';

export interface SettingsSectionProps {
  readonly id: string;
  readonly icon: LucideIcon;
  readonly tone: SettingsTone;
  readonly title: string;
  readonly description?: string;
  readonly children: ReactNode;
}

export function SettingsSection({
  id,
  icon: Icon,
  tone,
  title,
  description,
  children,
}: SettingsSectionProps) {
  return (
    <section id={id} className="scroll-mt-14" aria-labelledby={`${id}-title`}>
      <header className="mb-2 flex items-center gap-2.5 px-1">
        <span className="cue-section-icon" data-tone={tone} aria-hidden="true">
          <Icon />
        </span>
        <div className="min-w-0">
          <h2
            id={`${id}-title`}
            className="text-[13px] font-semibold tracking-[-0.01em] text-foreground"
          >
            {title}
          </h2>
          {description ? (
            <p className="text-[11px] leading-snug text-muted-foreground">{description}</p>
          ) : null}
        </div>
      </header>
      <div className="cue-surface cue-settings-group">{children}</div>
    </section>
  );
}

export interface SettingsRowProps {
  readonly title: ReactNode;
  readonly htmlFor?: string;
  readonly description?: ReactNode;
  readonly control?: ReactNode;
  readonly children?: ReactNode;
  readonly className?: string;
}

/** A row in a settings group: label + description on the left, control on the right. */
export function SettingsRow({
  title,
  htmlFor,
  description,
  control,
  children,
  className,
}: SettingsRowProps) {
  return (
    <div className={cn('cue-settings-row', className)}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-0.5">
          {htmlFor ? (
            <Label htmlFor={htmlFor} className="text-[13px] font-medium text-foreground">
              {title}
            </Label>
          ) : (
            <p className="text-[13px] font-medium text-foreground">{title}</p>
          )}
          {description ? (
            <p className="text-[11px] leading-relaxed text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {control ? <div className="shrink-0 pt-0.5">{control}</div> : null}
      </div>
      {children}
    </div>
  );
}

export interface SettingsFieldProps {
  readonly label: string;
  readonly hint?: ReactNode;
  readonly children: ReactNode;
  readonly className?: string;
}

/** A stacked label + full-width control (selects, inputs). */
export function SettingsField({ label, hint, children, className }: SettingsFieldProps) {
  return (
    <label className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <span className="text-[11px] font-medium text-muted-foreground">{label}</span>
      {children}
      {hint ? (
        <span className="text-[11px] leading-relaxed text-muted-foreground/80">{hint}</span>
      ) : null}
    </label>
  );
}

export interface SegmentedControlProps<T extends string> {
  readonly label: string;
  readonly value: T;
  readonly options: readonly { readonly value: T; readonly label: string }[];
  readonly onChange: (value: T) => void;
  readonly disabled?: boolean;
}

export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  disabled = false,
}: SegmentedControlProps<T>) {
  const selectedIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const delta =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? -1
          : 0;
    if (!delta || disabled) {
      return;
    }
    event.preventDefault();
    const next = options[(selectedIndex + delta + options.length) % options.length];
    if (next) {
      onChange(next.value);
      const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]');
      buttons[(selectedIndex + delta + options.length) % options.length]?.focus();
    }
  }

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="cue-segmented"
      style={{ ['--segments' as string]: options.length, ['--active' as string]: selectedIndex }}
      onKeyDown={handleKeyDown}
    >
      <span className="cue-segmented__thumb" aria-hidden="true" />
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export interface SettingsNavItem {
  readonly id: string;
  readonly label: string;
}

function findScrollParent(element: HTMLElement | null): HTMLElement | null {
  let current = element?.parentElement ?? null;
  while (current) {
    const { overflowY } = getComputedStyle(current);
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return current;
    }
    current = current.parentElement;
  }
  return null;
}

/** Sticky pill navigation that scrolls to, and highlights, the visible section. */
export function SettingsNav({ items }: { readonly items: readonly SettingsNavItem[] }) {
  const [active, setActive] = useState(items[0]?.id ?? '');
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    const scroller = findScrollParent(nav);
    if (!nav || !scroller) {
      return;
    }
    const onScroll = () => {
      const lastId = items[items.length - 1]?.id;
      // The last section is often too short to reach the top, so pin it once scrolled to the end.
      if (lastId && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) {
        setActive(lastId);
        return;
      }
      const threshold = nav.getBoundingClientRect().bottom + 24;
      let current = items[0]?.id ?? '';
      for (const item of items) {
        const section = document.getElementById(item.id);
        if (section && section.getBoundingClientRect().top <= threshold) {
          current = item.id;
        }
      }
      setActive(current);
    };
    scroller.addEventListener('scroll', onScroll, { passive: true });
    return () => scroller.removeEventListener('scroll', onScroll);
  }, [items]);

  return (
    <nav ref={navRef} className="cue-settings-nav" aria-label="Settings sections">
      <div className="cue-scroll-x flex items-center gap-1">
        {items.map((item) => (
          <button
            key={item.id}
            type="button"
            className="cue-settings-nav__item"
            aria-current={active === item.id ? 'true' : undefined}
            onClick={() => {
              setActive(item.id);
              document
                .getElementById(item.id)
                ?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
            }}
          >
            {item.label}
          </button>
        ))}
      </div>
    </nav>
  );
}
