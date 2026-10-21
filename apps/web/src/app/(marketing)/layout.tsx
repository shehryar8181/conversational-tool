import type { ReactNode } from 'react';

import '@fontsource/instrument-serif/400.css';
import '@fontsource/instrument-serif/400-italic.css';
import 'lenis/dist/lenis.css';

import { MarketingFooter } from '../../features/marketing/components/marketing-footer';
import { MarketingHeader } from '../../features/marketing/components/marketing-header';
import { SmoothScroll } from '../../features/marketing/motion/smooth-scroll';

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <SmoothScroll>
      <div className="mk-root">
        <div className="mk-grain" aria-hidden="true" />
        {/* <SiteMotion /> */}
        <MarketingHeader />
        <main className="mk-main">{children}</main>
        <MarketingFooter />
      </div>
    </SmoothScroll>
  );
}
