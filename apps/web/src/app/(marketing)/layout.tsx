import type { ReactNode } from 'react';

import { MarketingFooter } from '../../features/marketing/components/marketing-footer';
import { MarketingHeader } from '../../features/marketing/components/marketing-header';

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div className="marketing-shell flex min-h-screen flex-col bg-background text-foreground">
      <MarketingHeader />
      <main className="flex-1">{children}</main>
      <MarketingFooter />
    </div>
  );
}
