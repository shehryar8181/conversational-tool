export function StatusLabel({
  children,
  tone = 'neutral',
}: {
  children: string;
  tone?: 'neutral' | 'ok' | 'warn' | 'danger';
}) {
  return (
    <span className="status-pill" data-tone={tone === 'neutral' ? undefined : tone}>
      {children}
    </span>
  );
}
