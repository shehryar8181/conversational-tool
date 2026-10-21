import type { Metadata } from 'next';

import { HomeMarketingPage } from '../../features/marketing/components/home-marketing-page';
import {
  PRODUCT_NAME,
  productDescriptor,
  productSummary,
} from '../../features/marketing/content/product-claims';

export const metadata: Metadata = {
  title: { absolute: `${PRODUCT_NAME} · ${productDescriptor}` },
  description: productSummary,
};

export default function MarketingHomePage() {
  return <HomeMarketingPage />;
}
