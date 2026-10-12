import Link from 'next/link';

import { routes } from '../../../lib/routes/routes';
import { faqItems } from '../content/product-claims';
import { MarketingCta } from './marketing-cta';

export function FaqMarketingPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 md:py-16">
      <p className="text-sm text-muted-foreground">
        <Link href={routes.home}>Home</Link> / FAQ
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">FAQ</h1>
      <p className="mt-3 text-muted-foreground">
        Answers reflect the current implementation. If something is not available yet, we say so.
      </p>

      <div className="mt-10 space-y-4">
        {faqItems.map((item) => (
          <details
            key={item.question}
            className="group rounded-2xl border border-border p-5 open:bg-muted/20"
          >
            <summary className="cursor-pointer list-none font-medium text-foreground marker:content-none">
              <span className="flex items-start justify-between gap-4">
                {item.question}
                <span className="text-muted-foreground group-open:hidden" aria-hidden>
                  +
                </span>
                <span className="hidden text-muted-foreground group-open:inline" aria-hidden>
                  −
                </span>
              </span>
            </summary>
            <p className="mt-3 text-sm text-muted-foreground">{item.answer}</p>
          </details>
        ))}
      </div>

      <MarketingCta className="mt-10" />
    </div>
  );
}
