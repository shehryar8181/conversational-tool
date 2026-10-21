'use client';

import { Cell, Pie, PieChart, Tooltip } from 'recharts';

import {
  CATEGORICAL_COLORS,
  ChartFrame,
  ChartLegend,
  ChartTooltipCard,
  formatInteger,
  type ChartTooltipContentProps,
  type ValueFormatter,
} from './chart-primitives';

export interface DonutSlice {
  readonly key: string;
  readonly label: string;
  readonly value: number;
  readonly color?: string;
}

export interface DonutChartProps {
  readonly label: string;
  readonly slices: readonly DonutSlice[];
  readonly centerLabel: string;
  readonly format?: ValueFormatter;
  readonly size?: number;
}

function percent(value: number, total: number): string {
  return total > 0 ? `${Math.round((value / total) * 1000) / 10}%` : '0%';
}

/** Share-of-total ring with the total in the centre and a value legend. */
export function DonutChart({
  label,
  slices,
  centerLabel,
  format = formatInteger,
  size = 200,
}: DonutChartProps) {
  const colored = slices.map((slice, index) => ({
    ...slice,
    color: slice.color ?? CATEGORICAL_COLORS[index % CATEGORICAL_COLORS.length] ?? 'var(--brand-1)',
  }));
  const total = colored.reduce((sum, slice) => sum + slice.value, 0);
  const visible = colored.filter((slice) => slice.value > 0);

  const renderTooltip = ({ active, payload }: ChartTooltipContentProps) => {
    const slice = payload?.[0]?.payload as (DonutSlice & { color: string }) | undefined;
    if (!active || !slice) {
      return null;
    }
    return (
      <ChartTooltipCard
        rows={[
          {
            key: slice.key,
            label: slice.label,
            color: slice.color,
            value: `${format(slice.value)} · ${percent(slice.value, total)}`,
          },
        ]}
      />
    );
  };

  return (
    <figure className="admin-donut m-0">
      <div className="admin-donut__ring" style={{ width: size }}>
        <ChartFrame label={label} height={size}>
          <PieChart>
            <Tooltip content={renderTooltip} />
            <Pie
              data={visible.length > 0 ? visible : [{ key: 'empty', label: 'None', value: 1 }]}
              dataKey="value"
              nameKey="label"
              innerRadius="68%"
              outerRadius="96%"
              paddingAngle={visible.length > 1 ? 2.5 : 0}
              cornerRadius={6}
              stroke="none"
              startAngle={90}
              endAngle={-270}
              animationDuration={800}
            >
              {visible.length > 0 ? (
                visible.map((slice) => <Cell key={slice.key} fill={slice.color} />)
              ) : (
                <Cell fill="var(--muted)" />
              )}
            </Pie>
          </PieChart>
        </ChartFrame>
        <div className="admin-donut__center" aria-hidden="true">
          <span className="admin-donut__total">{format(total)}</span>
          <span className="admin-donut__caption">{centerLabel}</span>
        </div>
      </div>
      <ChartLegend
        items={colored.map((slice) => ({
          key: slice.key,
          label: slice.label,
          color: slice.color,
          value: (
            <>
              {format(slice.value)}
              <span className="text-muted-foreground"> · {percent(slice.value, total)}</span>
            </>
          ),
        }))}
      />
    </figure>
  );
}
