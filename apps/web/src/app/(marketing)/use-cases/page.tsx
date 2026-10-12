import type { Metadata } from 'next';

import { UseCasesMarketingPage } from '../../../features/marketing/components/use-cases-marketing-page';
import { PRODUCT_NAME } from '../../../features/marketing/content/product-claims';

export const metadata: Metadata = {
  title: `Use cases — ${PRODUCT_NAME}`,
  description:
    'Interviews, meetings, client conversations, language barriers, and technical discussions.',
};

export default function UseCasesPage() {
  return <UseCasesMarketingPage />;
}
