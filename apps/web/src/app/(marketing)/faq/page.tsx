import type { Metadata } from 'next';

import { FaqMarketingPage } from '../../../features/marketing/components/faq-marketing-page';
import { PRODUCT_NAME } from '../../../features/marketing/content/product-claims';

export const metadata: Metadata = {
  title: `FAQ — ${PRODUCT_NAME}`,
  description: 'Common questions about capabilities, accounts, desktop access, and limitations.',
};

export default function FaqPage() {
  return <FaqMarketingPage />;
}
