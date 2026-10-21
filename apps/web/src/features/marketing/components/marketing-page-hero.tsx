import Link from 'next/link';
import type { ReactNode } from 'react';

import { routes } from '../../../lib/routes/routes';
import { Reveal } from '../motion/reveal';
import { SplitHeading } from '../motion/split-heading';

type MarketingPageHeroProps = {
  crumb: string;
  kicker: string;
  title: ReactNode;
  lead: string;
  children?: ReactNode;
};

export function MarketingPageHero({
  crumb,
  kicker,
  title,
  lead,
  children,
}: MarketingPageHeroProps) {
  return (
    <section className="mk-page-hero">
      <div className="mk-container">
        <nav aria-label="Breadcrumb" className="mk-crumb">
          <Link href={routes.home}>Home</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="text-white/70">
            {crumb}
          </span>
        </nav>
        <p className="mk-kicker mt-10">{kicker}</p>
        <SplitHeading as="h1" className="mk-display mt-6 max-w-[15ch]" onScroll={false}>
          {title}
        </SplitHeading>
        <Reveal immediate delay={0.5} className="mt-8 max-w-2xl">
          <p className="mk-lead">{lead}</p>
          {children}
        </Reveal>
      </div>
    </section>
  );
}
