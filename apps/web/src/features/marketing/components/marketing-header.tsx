'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';

import { Button, cn } from '@project/ui';

import { routes } from '../../../lib/routes/routes';
import { PRODUCT_NAME } from '../content/product-claims';

const navLinks = [
  { href: routes.home, label: 'Home' },
  { href: routes.product, label: 'Product' },
  { href: routes.useCases, label: 'Use cases' },
  { href: routes.howItWorks, label: 'How it works' },
  { href: routes.trust, label: 'Trust' },
  { href: routes.faq, label: 'FAQ' },
] as const;

export function MarketingHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <header className="relative border-b border-border/80 bg-background/90 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4">
        <Link
          href={routes.home}
          className="text-lg font-semibold tracking-tight text-foreground no-underline hover:no-underline"
        >
          {PRODUCT_NAME}
        </Link>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="md:hidden"
          aria-expanded={open}
          aria-controls="marketing-nav"
          onClick={() => setOpen((value) => !value)}
        >
          Menu
        </Button>
        <nav
          id="marketing-nav"
          className={cn(
            'absolute left-0 right-0 top-[3.75rem] z-20 border-b border-border bg-background px-4 py-3 md:static md:flex md:items-center md:gap-1 md:border-0 md:bg-transparent md:p-0',
            open ? 'flex flex-col gap-1' : 'hidden md:flex',
          )}
          aria-label="Marketing"
        >
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              onClick={() => setOpen(false)}
              className={cn(
                'rounded-md px-3 py-2 text-sm text-foreground no-underline hover:bg-accent hover:no-underline',
                pathname === link.href && 'bg-accent font-medium',
              )}
            >
              {link.label}
            </Link>
          ))}
          <div className="mt-2 flex flex-wrap gap-2 md:mt-0 md:ml-3">
            <Button variant="ghost" size="sm" asChild>
              <Link href={routes.login}>Sign in</Link>
            </Button>
            <Button size="sm" asChild>
              <Link href={routes.register}>Create account</Link>
            </Button>
          </div>
        </nav>
      </div>
    </header>
  );
}
