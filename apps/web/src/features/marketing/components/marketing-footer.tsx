import Link from 'next/link';

import { routes } from '../../../lib/routes/routes';
import { PRODUCT_NAME } from '../content/product-claims';

export function MarketingFooter() {
  return (
    <footer className="border-t border-border bg-muted/30">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 md:grid-cols-[1.2fr_1fr_1fr]">
        <div>
          <p className="text-base font-semibold text-foreground">{PRODUCT_NAME}</p>
          <p className="mt-2 max-w-sm text-sm text-muted-foreground">
            Assistance for interviews, meetings, and professional conversations. Suggestions are
            yours to review — not automatic replies.
          </p>
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">Explore</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link href={routes.product} className="text-muted-foreground">
                Product
              </Link>
            </li>
            <li>
              <Link href={routes.useCases} className="text-muted-foreground">
                Use cases
              </Link>
            </li>
            <li>
              <Link href={routes.howItWorks} className="text-muted-foreground">
                How it works
              </Link>
            </li>
            <li>
              <Link href={routes.faq} className="text-muted-foreground">
                FAQ
              </Link>
            </li>
          </ul>
        </div>
        <div>
          <p className="text-sm font-medium text-foreground">Account</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link href={routes.login} className="text-muted-foreground">
                Sign in
              </Link>
            </li>
            <li>
              <Link href={routes.register} className="text-muted-foreground">
                Create account
              </Link>
            </li>
            <li>
              <Link href={routes.trust} className="text-muted-foreground">
                Trust &amp; privacy
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border/70 px-4 py-4 text-center text-xs text-muted-foreground">
        {PRODUCT_NAME}. No fabricated customer counts, pricing plans, or compliance badges on this
        site.
      </div>
    </footer>
  );
}
