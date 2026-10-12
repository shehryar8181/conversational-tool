import Link from 'next/link';

import { routes } from '../../../lib/routes/routes';
import { PRODUCT_NAME, howItWorksSteps } from '../content/product-claims';
import { MarketingCta } from './marketing-cta';

export function HowItWorksMarketingPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
      <p className="text-sm text-muted-foreground">
        <Link href={routes.home}>Home</Link> / How it works
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">How it works</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        {PRODUCT_NAME} pairs a desktop assistance session with a web account portal. Live capture
        and suggestions happen when you start them — not by silently reading every app on your
        computer.
      </p>

      <ol className="mt-10 space-y-4">
        {howItWorksSteps.map((step, index) => (
          <li
            key={step.title}
            className="grid gap-3 rounded-2xl border border-border p-6 md:grid-cols-[auto_1fr] md:gap-6"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
              {index + 1}
            </span>
            <div>
              <h2 className="text-lg font-semibold text-foreground">{step.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{step.body}</p>
            </div>
          </li>
        ))}
      </ol>

      <div className="mt-10 rounded-2xl border border-border bg-muted/25 p-6 text-sm text-muted-foreground">
        <p>
          Operating-system support follows the current desktop packaging for this repository (Windows
          packaging is documented for local builds). We do not claim every OS, browser, or
          third-party meeting app is integrated.
        </p>
      </div>

      <MarketingCta className="mt-10" />
    </div>
  );
}
