import type { ReactNode } from 'react';

export function Banner({
  children,
  tone = 'info',
}: {
  children: ReactNode;
  tone?: 'info' | 'error' | 'success';
}) {
  const className =
    tone === 'error'
      ? 'banner banner-error'
      : tone === 'success'
        ? 'banner banner-success'
        : 'banner';
  return (
    <div className={className} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}
