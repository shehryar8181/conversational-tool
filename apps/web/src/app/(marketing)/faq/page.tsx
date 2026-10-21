import type { Metadata } from 'next';

import { FaqMarketingPage } from '../../../features/marketing/components/faq-marketing-page';

export const metadata: Metadata = {
  title: 'FAQ',
  description:
    'What Cue does, what it does not do, which languages it supports, and where its limits are today.',
};

export default function FaqPage() {
  return <FaqMarketingPage />;
}
