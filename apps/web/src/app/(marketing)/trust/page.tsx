import type { Metadata } from 'next';

import { TrustMarketingPage } from '../../../features/marketing/components/trust-marketing-page';

export const metadata: Metadata = {
  title: 'Trust & privacy',
  description:
    'You start capture, you approve personal context, and Cue never speaks or sends for you. How Cue handles audio, screens, profiles, and AI requests.',
};

export default function TrustPage() {
  return <TrustMarketingPage />;
}
