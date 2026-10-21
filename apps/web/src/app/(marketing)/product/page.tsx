import type { Metadata } from 'next';

import { ProductMarketingPage } from '../../../features/marketing/components/product-marketing-page';

export const metadata: Metadata = {
  title: 'Product',
  description:
    'Live transcription, streaming answer suggestions, nine conversation modes, screen understanding, and multilingual help, each with its honest limit.',
};

export default function ProductPage() {
  return <ProductMarketingPage />;
}
