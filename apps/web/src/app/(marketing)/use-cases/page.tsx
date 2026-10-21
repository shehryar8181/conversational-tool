import type { Metadata } from 'next';

import { UseCasesMarketingPage } from '../../../features/marketing/components/use-cases-marketing-page';

export const metadata: Metadata = {
  title: 'Use cases',
  description:
    'Cue for interviews, meetings, client calls, and conversations across languages, with modes shaped for each moment.',
};

export default function UseCasesPage() {
  return <UseCasesMarketingPage />;
}
