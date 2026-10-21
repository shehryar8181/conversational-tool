import type { Metadata } from 'next';

import { HowItWorksMarketingPage } from '../../../features/marketing/components/how-it-works-marketing-page';

export const metadata: Metadata = {
  title: 'How it works',
  description:
    'Create an account, sign in on the Cue desktop app, press Start listening, and review answers as each question lands.',
};

export default function HowItWorksPage() {
  return <HowItWorksMarketingPage />;
}
