import Link from 'next/link';

import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@project/ui';

import { routes } from '../../../lib/routes/routes';
import {
  PRODUCT_NAME,
  futureDirectionNote,
  howItWorksSteps,
  productSummary,
  productTagline,
  shippedCapabilities,
  trustPoints,
  useCases,
} from '../content/product-claims';
import { MarketingCta } from './marketing-cta';

export function HomeMarketingPage() {
  return (
    <div>
      <section className="marketing-hero relative overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,oklch(0.92_0.04_175)_0%,transparent_55%),radial-gradient(ellipse_at_bottom_left,oklch(0.94_0.02_250)_0%,transparent_50%)]"
        />
        <div className="relative mx-auto grid max-w-6xl gap-10 px-4 py-16 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] md:items-center md:py-24">
          <div>
            <p className="text-sm font-medium tracking-wide text-primary">{PRODUCT_NAME}</p>
            <h1 className="mt-3 max-w-xl text-4xl font-semibold tracking-tight text-foreground md:text-5xl">
              Clearer conversations when the stakes are high
            </h1>
            <p className="mt-4 max-w-xl text-lg text-muted-foreground">{productTagline}</p>
            <p className="mt-3 max-w-xl text-sm text-muted-foreground">{productSummary}</p>
            <MarketingCta className="mt-8" />
          </div>
          <div
            aria-hidden="true"
            className="relative min-h-[16rem] overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
          >
            <div className="absolute inset-0 bg-[linear-gradient(145deg,oklch(0.97_0.02_175),oklch(0.96_0.01_250)_45%,oklch(0.93_0.03_175))]" />
            <div className="relative flex h-full flex-col justify-end gap-3 p-6">
              <Badge variant="secondary">Desktop-centered assistance</Badge>
              <p className="text-sm font-medium text-foreground">
                Transcribe → review context → choose a suggestion
              </p>
              <p className="text-xs text-muted-foreground">
                Honest product flow — not a simulated OS screenshot.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-2xl font-semibold tracking-tight">What you can do today</h2>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          Capabilities below are implemented in the current product. They are assistance tools, not
          guarantees of outcomes.
        </p>
        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {shippedCapabilities.slice(0, 6).map((item) => (
            <Card key={item.id} className="border-border/80 shadow-none">
              <CardHeader>
                <CardTitle className="text-base">{item.title}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm text-muted-foreground">
                <p>{item.summary}</p>
                <p className="text-xs">{item.limitation}</p>
              </CardContent>
            </Card>
          ))}
        </div>
        <Button variant="outline" className="mt-6" asChild>
          <Link href={routes.product}>Full product overview</Link>
        </Button>
      </section>

      <section className="border-y border-border bg-muted/25">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-2xl font-semibold tracking-tight">Who it helps</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {useCases.map((item) => (
              <div key={item.title} className="rounded-xl border border-border bg-background p-5">
                <h3 className="font-medium text-foreground">{item.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
              </div>
            ))}
          </div>
          <Button variant="outline" className="mt-6" asChild>
            <Link href={routes.useCases}>Explore use cases</Link>
          </Button>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="text-2xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-8 grid gap-4 md:grid-cols-2">
          {howItWorksSteps.map((step, index) => (
            <li key={step.title} className="rounded-xl border border-border p-5">
              <p className="text-xs font-medium text-primary">Step {index + 1}</p>
              <h3 className="mt-1 font-medium text-foreground">{step.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
        <Button variant="outline" className="mt-6" asChild>
          <Link href={routes.howItWorks}>See the workflow</Link>
        </Button>
      </section>

      <section className="border-t border-border bg-muted/20">
        <div className="mx-auto max-w-6xl px-4 py-14">
          <h2 className="text-2xl font-semibold tracking-tight">Trust, without the hype</h2>
          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {trustPoints.slice(0, 4).map((item) => (
              <div key={item.title} className="rounded-xl border border-border bg-background p-5">
                <h3 className="font-medium text-foreground">{item.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
              </div>
            ))}
          </div>
          <p className="mt-6 max-w-3xl text-sm text-muted-foreground">{futureDirectionNote}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button variant="outline" asChild>
              <Link href={routes.trust}>Trust details</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href={routes.faq}>FAQ</Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-16 text-center">
        <h2 className="text-2xl font-semibold tracking-tight">Start with an account</h2>
        <p className="mx-auto mt-3 max-w-xl text-muted-foreground">
          Create an account to access the customer portal. Live assistance runs in the desktop app
          once you sign in — a public installer download is not listed here yet.
        </p>
        <MarketingCta className="mt-8" align="center" />
      </section>
    </div>
  );
}
