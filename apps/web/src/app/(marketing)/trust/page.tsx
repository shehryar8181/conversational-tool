import type { Metadata } from 'next';

import { TrustMarketingPage } from '../../../features/marketing/components/trust-marketing-page';
import { PRODUCT_NAME } from '../../../features/marketing/content/product-claims';

export const metadata: Metadata = {
  title: `Trust & privacy — ${PRODUCT_NAME}`,
  description:
    'Implementation-backed notes on capture control, authentication, opt-in personalization, and AI processing.',
};

export default function TrustPage() {
  return <TrustMarketingPage />;
}
