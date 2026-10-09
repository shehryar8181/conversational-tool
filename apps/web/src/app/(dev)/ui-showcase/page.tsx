import { notFound } from 'next/navigation';

import { UiShowcaseContent } from './ui-showcase-content';

export default function UiShowcasePage() {
  if (process.env.NODE_ENV === 'production') {
    notFound();
  }

  return <UiShowcaseContent />;
}
