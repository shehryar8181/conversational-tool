import type { Metadata } from 'next';

import { HomeMarketingPage } from '../../features/marketing/components/home-marketing-page';
import { PRODUCT_NAME, productTagline } from '../../features/marketing/content/product-claims';

export const metadata: Metadata = {
  title: `${PRODUCT_NAME} — AI assistance for interviews and professional conversations`,
  description: productTagline,
};

export default function MarketingHomePage() {
  return <HomeMarketingPage />;
}
