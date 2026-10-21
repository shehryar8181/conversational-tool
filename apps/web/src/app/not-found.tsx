import '@fontsource/instrument-serif/400-italic.css';

import { ArrowRight } from 'lucide-react';
import Link from 'next/link';

import { MarketingFooter } from '../features/marketing/components/marketing-footer';
import { MarketingHeader } from '../features/marketing/components/marketing-header';
import { PRODUCT_NAME } from '../features/marketing/content/product-claims';
import { routes } from '../lib/routes/routes';

export default function NotFoundPage() {
  return (
    <div className="mk-root">
      <MarketingHeader />
      <main className="mk-main mk-page-hero flex items-center">
        <div className="mk-container text-center">
          <p className="mk-kicker justify-center">Error 404</p>
          <h1 className="mk-display mk-display--center mt-6">
            Lost the <em className="mk-serif mk-gradient-text">thread?</em>
          </h1>
          <p className="mk-lead mx-auto mt-6 max-w-md">
            That address is not part of the {PRODUCT_NAME} site. Let’s get you back to the
            conversation.
          </p>
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <Link href={routes.home} className="mk-btn mk-btn--light mk-btn--lg">
              Return home
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
            <Link href={routes.product} className="mk-btn mk-btn--ghost mk-btn--lg">
              Explore the product
            </Link>
          </div>
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
