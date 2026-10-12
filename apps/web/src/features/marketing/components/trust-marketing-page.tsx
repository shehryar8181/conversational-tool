import Link from 'next/link';

import { routes } from '../../../lib/routes/routes';
import { PRODUCT_NAME, trustPoints } from '../content/product-claims';
import { MarketingCta } from './marketing-cta';

export function TrustMarketingPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-12 md:py-16">
      <p className="text-sm text-muted-foreground">
        <Link href={routes.home}>Home</Link> / Trust
      </p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight md:text-4xl">
        Trust &amp; privacy overview
      </h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">
        This page summarizes implementation-backed behavior for {PRODUCT_NAME}. It is not a
        substitute for a formal legal privacy policy. No formal public privacy or terms document is
        published in this repository yet.
      </p>

      <div className="mt-10 grid gap-4 md:grid-cols-2">
        {trustPoints.map((item) => (
          <article key={item.title} className="rounded-2xl border border-border p-6">
            <h2 className="text-lg font-semibold text-foreground">{item.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
          </article>
        ))}
      </div>

      <div className="mt-10 space-y-3 rounded-2xl border border-border bg-muted/25 p-6 text-sm text-muted-foreground">
        <p>
          Signed-in customers can request a data export or account deletion from the account portal
          under Privacy &amp; data. Exports cover application-stored categories only — not every
          copy held by backups, email recipients, offline devices, or external AI providers.
        </p>
        <p>
          This page is not a legal privacy policy or compliance attestation. Administrative tools
          exist for operators; ordinary customers cannot access admin audit trails, prompt
          management, or model-routing controls through this website.
        </p>
      </div>

      <MarketingCta className="mt-10" />
    </div>
  );
}
