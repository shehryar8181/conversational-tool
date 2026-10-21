'use client';

import { Bar, BarChart, CartesianGrid, Cell, Tooltip, XAxis, YAxis } from 'recharts';

import {
  AXIS_TICK,
  CATEGORICAL_COLORS,
  ChartFrame,
  ChartLegend,
  ChartTooltipCard,
  formatCompactNumber,
  formatInteger,
  type ChartTooltipContentProps,
  type ValueFormatter,
} from './chart-primitives';

export type BreakdownDatum = Readonly<Record<string, string | number>> & {
  readonly name: string;
};

export interface BreakdownSeries {
  readonly key: string;
  readonly label: string;
  readonly color: string;
}

export interface BreakdownChartProps {
  readonly label: string;
  readonly data: readonly BreakdownDatum[];
  /**
   * Stacked segments per row. With a single series, rows are coloured categorically
   * and the legend is omitted.
   */
  readonly series: readonly BreakdownSeries[];
  readonly format?: ValueFormatter;
  /** Rows beyond this are dropped; callers should sort descending first. */
  readonly maxRows?: number;
}

const ROW_HEIGHT = 34;

/** Horizontal (optionally stacked) bar chart for ranking categories. */
export function BreakdownChart({
  label,
  data,
  series,
  format = formatInteger,
  maxRows = 10,
}: BreakdownChartProps) {
  const rows = data.slice(0, maxRows);
  const single = series.length === 1;
  const longestName = rows.reduce((max, row) => Math.max(max, row.name.length), 0);
  const labelWidth = Math.min(180, Math.max(72, longestName * 7 + 12));
  const lastKey = series[series.length - 1]?.key;

  const renderTooltip = ({ active, payload }: ChartTooltipContentProps) => {
    const datum = payload?.[0]?.payload as BreakdownDatum | undefined;
    if (!active || !datum) {
      return null;
    }
    return (
      <ChartTooltipCard
        title={datum.name}
        rows={series.map((item) => ({
          key: item.key,
          label: item.label,
          color: single
            ? (CATEGORICAL_COLORS[rows.indexOf(datum) % CATEGORICAL_COLORS.length] ?? item.color)
            : item.color,
          value: format(Number(datum[item.key] ?? 0)),
        }))}
      />
    );
  };

  return (
    <figure className="m-0">
      {single ? null : <ChartLegend items={series} />}
      <ChartFrame label={label} height={rows.length * ROW_HEIGHT + 28}>
        <BarChart
          data={[...rows]}
          layout="vertical"
          margin={{ top: 0, right: 12, bottom: 0, left: 0 }}
          barCategoryGap={8}
        >
          <CartesianGrid horizontal={false} stroke="var(--border)" />
          <XAxis
            type="number"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
            tickFormatter={(value: number) => formatCompactNumber(value)}
          />
          <YAxis
            type="category"
            dataKey="name"
            width={labelWidth}
            tick={{ ...AXIS_TICK, fill: 'var(--foreground)', fontFamily: 'var(--font-mono)' }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip content={renderTooltip} cursor={{ fill: 'var(--muted)', fillOpacity: 0.5 }} />
          {series.map((item) => (
            <Bar
              key={item.key}
              dataKey={item.key}
              name={item.label}
              stackId="breakdown"
              fill={item.color}
              radius={item.key === lastKey ? [0, 5, 5, 0] : 0}
              maxBarSize={22}
              animationDuration={700}
            >
              {single
                ? rows.map((row, index) => (
                    <Cell
                      key={row.name}
                      fill={CATEGORICAL_COLORS[index % CATEGORICAL_COLORS.length]}
                    />
                  ))
                : null}
            </Bar>
          ))}
        </BarChart>
      </ChartFrame>
    </figure>
  );
}
