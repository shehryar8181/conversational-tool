'use client';

import { Area, Bar, CartesianGrid, ComposedChart, Line, Tooltip, XAxis, YAxis } from 'recharts';

import {
  AXIS_TICK,
  ChartFrame,
  ChartLegend,
  ChartTooltipCard,
  formatCompactNumber,
  formatInteger,
  type ChartTooltipContentProps,
  useChartId,
  type ValueFormatter,
} from './chart-primitives';

export type TrendDatum = Readonly<Record<string, string | number | null>>;

export interface TrendSeries {
  readonly key: string;
  readonly label: string;
  readonly color: string;
  readonly kind: 'area' | 'bar' | 'line';
  /** Series sharing a stack id are stacked on top of each other. */
  readonly stackId?: string;
  /** Plot against the right-hand axis (e.g. a rate or latency next to counts). */
  readonly axis?: 'left' | 'right';
}

export interface TrendChartProps {
  readonly label: string;
  readonly data: readonly TrendDatum[];
  readonly xKey: string;
  readonly series: readonly TrendSeries[];
  readonly height?: number;
  readonly formatX?: (value: string) => string;
  readonly formatTooltipX?: (value: string) => string;
  readonly formatLeft?: ValueFormatter;
  readonly formatRight?: ValueFormatter;
}

export function TrendChart({
  label,
  data,
  xKey,
  series,
  height = 260,
  formatX = (value) => value,
  formatTooltipX,
  formatLeft = formatInteger,
  formatRight = formatInteger,
}: TrendChartProps) {
  const gradientPrefix = useChartId('trend');
  const hasRightAxis = series.some((item) => item.axis === 'right');
  const formatterFor = (key: string): ValueFormatter =>
    series.find((item) => item.key === key)?.axis === 'right' ? formatRight : formatLeft;

  const renderTooltip = ({ active, payload, label: x }: ChartTooltipContentProps) => {
    if (!active || !payload?.length) {
      return null;
    }
    const title = typeof x === 'string' ? (formatTooltipX ?? formatX)(x) : undefined;
    return (
      <ChartTooltipCard
        title={title}
        rows={series.flatMap((item) => {
          const entry = payload.find((candidate) => candidate.dataKey === item.key);
          if (!entry || typeof entry.value !== 'number') {
            return [];
          }
          return [
            {
              key: item.key,
              label: item.label,
              color: item.color,
              value: formatterFor(item.key)(entry.value),
            },
          ];
        })}
      />
    );
  };

  return (
    <figure className="m-0">
      <ChartLegend
        items={series.map(({ key, label: name, color }) => ({ key, label: name, color }))}
      />
      <ChartFrame label={label} height={height}>
        <ComposedChart data={[...data]} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
          <defs>
            {series
              .filter((item) => item.kind === 'area')
              .map((item) => (
                <linearGradient
                  key={item.key}
                  id={`${gradientPrefix}-${item.key}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={item.color} stopOpacity={0.45} />
                  <stop offset="100%" stopColor={item.color} stopOpacity={0.02} />
                </linearGradient>
              ))}
          </defs>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey={xKey}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={24}
            tickFormatter={(value: string) => formatX(value)}
          />
          <YAxis
            yAxisId="left"
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={44}
            allowDecimals={false}
            tickFormatter={(value: number) => formatCompactNumber(value)}
          />
          {hasRightAxis ? (
            <YAxis
              yAxisId="right"
              orientation="right"
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
              width={68}
              tickFormatter={(value: number) => formatRight(value)}
            />
          ) : null}
          <Tooltip
            content={renderTooltip}
            cursor={{
              stroke: 'var(--border)',
              strokeWidth: 1,
              fill: 'var(--muted)',
              fillOpacity: 0.4,
            }}
          />
          {series.map((item) => {
            const common = {
              dataKey: item.key,
              name: item.label,
              yAxisId: item.axis ?? 'left',
              stackId: item.stackId,
              isAnimationActive: true,
              animationDuration: 700,
            } as const;
            if (item.kind === 'bar') {
              return (
                <Bar
                  key={item.key}
                  {...common}
                  fill={item.color}
                  radius={item.stackId ? 0 : [4, 4, 0, 0]}
                  maxBarSize={28}
                />
              );
            }
            if (item.kind === 'line') {
              return (
                <Line
                  key={item.key}
                  {...common}
                  type="monotone"
                  stroke={item.color}
                  strokeWidth={2}
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 0 }}
                  connectNulls
                />
              );
            }
            return (
              <Area
                key={item.key}
                {...common}
                type="monotone"
                stroke={item.color}
                strokeWidth={2}
                fill={`url(#${gradientPrefix}-${item.key})`}
                activeDot={{ r: 4, strokeWidth: 0 }}
              />
            );
          })}
        </ComposedChart>
      </ChartFrame>
    </figure>
  );
}
