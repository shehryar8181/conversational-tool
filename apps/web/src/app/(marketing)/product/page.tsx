import type { Metadata } from 'next';

import { ProductMarketingPage } from '../../../features/marketing/components/product-marketing-page';
import { PRODUCT_NAME } from '../../../features/marketing/content/product-claims';

export const metadata: Metadata = {
  title: `Product — ${PRODUCT_NAME}`,
  description:
    'Shipped capabilities for live transcription, reply suggestions, interview modes, screen assistance, multilingual help, and more.',
};

export default function ProductPage() {
  return <ProductMarketingPage />;
}
