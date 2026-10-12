import Link from 'next/link';

import { routes } from '../../../lib/routes/routes';
import { PRODUCT_NAME, futureDirectionNote, useCases } from '../content/product-claims';
import { MarketingCta } from './marketing-cta';

export function UseCasesMarketingPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
      <p className="text-sm text-muted-foreground">
        <Link href={routes.home}>Home</Link> / Use cases
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">Use cases</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        {PRODUCT_NAME} is built for people who want clearer support during demanding conversations.
        It does not guarantee job offers, closed deals, promotions, or perfect language fluency.
      </p>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {useCases.map((item) => (
          <article key={item.title} className="rounded-2xl border border-border p-6">
            <h2 className="text-lg font-semibold text-foreground">{item.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
          </article>
        ))}
      </div>

      <div className="mt-10 space-y-3 rounded-2xl border border-border bg-muted/25 p-6 text-sm text-muted-foreground">
        <p>
          We do not invent testimonials, customer logos, usage statistics, or success stories. If
          you see outcome claims elsewhere, treat only implementation-backed capabilities as current.
        </p>
        <p>{futureDirectionNote}</p>
      </div>

      <MarketingCta className="mt-10" />
    </div>
  );
}
