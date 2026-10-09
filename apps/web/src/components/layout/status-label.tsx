import { StatusLabel as UiStatusLabel } from '@project/ui';

export function StatusLabel({
  children,
  tone = 'neutral',
}: {
  children: string;
  tone?: 'neutral' | 'ok' | 'warn' | 'danger';
}) {
  const mapped =
    tone === 'ok'
      ? 'success'
      : tone === 'warn'
        ? 'warning'
        : tone === 'danger'
          ? 'destructive'
          : 'neutral';

  return <UiStatusLabel tone={mapped} label={children} />;
}
