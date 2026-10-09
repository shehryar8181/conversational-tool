import type { ReactNode } from 'react';

import { Alert, AlertDescription } from '@project/ui';

export function Banner({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'error' | 'success';
  children: ReactNode;
}) {
  const variant = tone === 'error' ? 'destructive' : tone === 'success' ? 'success' : 'default';

  return (
    <Alert variant={variant} role={tone === 'error' ? 'alert' : 'status'}>
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  );
}
