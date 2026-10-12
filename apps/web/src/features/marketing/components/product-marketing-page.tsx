import Link from 'next/link';

import { Button, Card, CardContent, CardHeader, CardTitle } from '@project/ui';

import { routes } from '../../../lib/routes/routes';
import {
  PRODUCT_NAME,
  futureDirectionNote,
  shippedCapabilities,
} from '../content/product-claims';
import { MarketingCta } from './marketing-cta';

export function ProductMarketingPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
      <p className="text-sm text-muted-foreground">
        <Link href={routes.home}>Home</Link> / Product
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">
        Product capabilities
      </h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        {PRODUCT_NAME} ships assistance features in the desktop application, backed by an
        authenticated API and a web account portal. Below is what exists today — not the full
        roadmap.
      </p>

      <div className="mt-10 space-y-4">
        {shippedCapabilities.map((item) => (
          <Card key={item.id} className="shadow-none">
            <CardHeader>
              <CardTitle className="text-lg">{item.title}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>{item.summary}</p>
              <p>
                <span className="font-medium text-foreground">Limitation: </span>
                {item.limitation}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-10 rounded-2xl border border-border bg-muted/30 p-6">
        <h2 className="text-xl font-semibold">Looking ahead</h2>
        <p className="mt-2 text-sm text-muted-foreground">{futureDirectionNote}</p>
        <p className="mt-3 text-sm text-muted-foreground">
          We do not list third-party ATS, CRM, calendar, or meeting-platform integrations as shipping
          features. Prompt administration, model routing, and operator tools are internal — not
          customer marketing claims.
        </p>
      </div>

      <MarketingCta className="mt-10" />
      <Button variant="ghost" className="mt-4" asChild>
        <Link href={routes.howItWorks}>How it works</Link>
      </Button>
    </div>
  );
}
