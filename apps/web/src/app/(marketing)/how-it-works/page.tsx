import type { Metadata } from 'next';

import { HowItWorksMarketingPage } from '../../../features/marketing/components/how-it-works-marketing-page';
import { PRODUCT_NAME } from '../../../features/marketing/content/product-claims';

export const metadata: Metadata = {
  title: `How it works — ${PRODUCT_NAME}`,
  description:
    'Sign in, start a desktop session, choose your microphone or screen source, and review AI suggestions.',
};

export default function HowItWorksPage() {
  return <HowItWorksMarketingPage />;
}
