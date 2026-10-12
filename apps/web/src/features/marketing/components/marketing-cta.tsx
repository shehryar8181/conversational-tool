import Link from 'next/link';

import { Button, cn } from '@project/ui';

import { routes } from '../../../lib/routes/routes';

export function MarketingCta({
  className,
  align = 'start',
}: {
  className?: string;
  align?: 'start' | 'center';
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap gap-3',
        align === 'center' && 'justify-center',
        className,
      )}
    >
      <Button size="lg" asChild>
        <Link href={routes.register}>Create account</Link>
      </Button>
      <Button size="lg" variant="outline" asChild>
        <Link href={routes.login}>Sign in</Link>
      </Button>
      <Button size="lg" variant="ghost" asChild>
        <Link href={routes.howItWorks}>How it works</Link>
      </Button>
    </div>
  );
}
