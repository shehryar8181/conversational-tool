import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

import { CueMark } from '../../brand/cue-mark';
import { PRODUCT_NAME } from '../../features/marketing/content/product-claims';
import { routes } from '../../lib/routes/routes';
import { ThemeToggle } from './theme-toggle';

export function PublicHeader() {
  return (
    <header className="flex items-center justify-between gap-4">
      <Link
        href={routes.home}
        className="flex items-center gap-2.5 text-foreground no-underline hover:no-underline"
        aria-label={`${PRODUCT_NAME} home`}
      >
        <CueMark className="size-8" />
        <span className="text-lg font-semibold tracking-[-0.03em]">{PRODUCT_NAME}</span>
      </Link>
      <nav className="flex items-center gap-2" aria-label="Public">
        <Link
          href={routes.home}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm text-muted-foreground no-underline transition-colors hover:text-foreground hover:no-underline"
        >
          <ArrowLeft className="size-3.5" aria-hidden="true" />
          Back to site
        </Link>
        <ThemeToggle />
      </nav>
    </header>
  );
}
