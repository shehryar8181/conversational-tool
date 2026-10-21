'use client';

import { useId, type ReactElement, type ReactNode } from 'react';
import { ResponsiveContainer, type TooltipContentProps, type TooltipValueType } from 'recharts';

export type ChartTooltipContentProps = TooltipContentProps<TooltipValueType, string | number>;

/** Cue palette resolved from CSS tokens, so charts follow the active theme. */
export const CHART_COLORS = {
  brand: 'var(--brand-1)',
  brandDeep: 'var(--brand-2)',
  cyan: 'var(--brand-3)',
  ok: 'var(--success)',
  warn: 'var(--warning)',
  danger: 'var(--destructive)',
  info: 'var(--info)',
  muted: 'var(--muted-foreground)',
} as const;

export type ChartColor = (typeof CHART_COLORS)[keyof typeof CHART_COLORS];

/** Cycle used for categorical breakdowns (providers, surfaces, features). */
export const CATEGORICAL_COLORS: readonly ChartColor[] = [
  CHART_COLORS.brand,
  CHART_COLORS.cyan,
  CHART_COLORS.ok,
  CHART_COLORS.warn,
  CHART_COLORS.brandDeep,
  CHART_COLORS.info,
  CHART_COLORS.danger,
  CHART_COLORS.muted,
];

export type ValueFormatter = (value: number) => string;

export const formatCompactNumber: ValueFormatter = (value) =>
  new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(value);

export const formatInteger: ValueFormatter = (value) => value.toLocaleString();

export const AXIS_TICK = { fill: 'var(--muted-foreground)', fontSize: 11 } as const;

/** SVG ids may not contain the colons React's `useId` emits. */
export function useChartId(prefix: string): string {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
}

export interface LegendEntry {
  readonly key: string;
  readonly label: string;
  readonly color: string;
  readonly value?: ReactNode;
}

export function ChartLegend({ items }: { readonly items: readonly LegendEntry[] }) {
  return (
    <ul className="admin-chart-legend">
      {items.map((item) => (
        <li key={item.key}>
          <span className="admin-chart-legend__swatch" style={{ background: item.color }} />
          <span>{item.label}</span>
          {item.value !== undefined ? (
            <span className="admin-chart-legend__value">{item.value}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

interface TooltipRow {
  readonly key: string;
  readonly label: string;
  readonly color: string;
  readonly value: string;
}

export function ChartTooltipCard({
  title,
  rows,
}: {
  readonly title?: ReactNode;
  readonly rows: readonly TooltipRow[];
}) {
  if (rows.length === 0) {
    return null;
  }
  return (
    <div className="admin-chart-tooltip">
      {title ? <p className="admin-chart-tooltip__title">{title}</p> : null}
      <ul>
        {rows.map((row) => (
          <li key={row.key}>
            <span className="admin-chart-legend__swatch" style={{ background: row.color }} />
            <span className="admin-chart-tooltip__label">{row.label}</span>
            <span className="admin-chart-tooltip__value">{row.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Sized, labelled wrapper for a Recharts chart. The SVG is hidden from assistive tech;
 * `label` summarises it and the adjacent data table stays the source of truth.
 */
export function ChartFrame({
  label,
  height,
  children,
}: {
  readonly label: string;
  readonly height: number;
  readonly children: ReactElement;
}) {
  return (
    <div className="admin-chart" role="img" aria-label={label} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 640, height }}>
        {children}
      </ResponsiveContainer>
    </div>
  );
}
