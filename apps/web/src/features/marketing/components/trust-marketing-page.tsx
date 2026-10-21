import { Fingerprint, History, KeyRound, Mic, Scale, Server, X } from 'lucide-react';

import { dataHandling, neverList, trustPoints } from '../content/product-claims';
import { Reveal } from '../motion/reveal';
import { SplitHeading } from '../motion/split-heading';
import { FinalCta } from './home/home-story';
import { MarketingPageHero } from './marketing-page-hero';

const TRUST_ICONS = [Mic, Fingerprint, Server, History, KeyRound, Scale];

export function TrustMarketingPage() {
  return (
    <>
      <MarketingPageHero
        crumb="Trust"
        kicker="Privacy and control"
        title={
          <>
            Help you can trust,{' '}
            <em className="mk-serif mk-gradient-text">because you’re in charge.</em>
          </>
        }
        lead="Cue starts when you start it, sees only what you show it, and knows only what you approve. Here is exactly how it works, including the parts we will not overclaim."
      />

      <section className="pb-20" aria-labelledby="never-title">
        <div className="mk-container grid gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <p className="mk-kicker">Plain promises</p>
            <h2 id="never-title" className="mk-row__title mt-5">
              Cue will never
            </h2>
          </div>
          <Reveal as="ul" className="m-0 list-none p-0" stagger={0.06}>
            {neverList.map((item) => (
              <li key={item} className="mk-never">
                <span className="mk-never__mark" aria-hidden="true">
                  <X className="size-4" />
                </span>
                <span className="mk-never__text">{item}</span>
              </li>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="mk-section border-t border-white/8" aria-labelledby="trust-principles">
        <div className="mk-container">
          <p className="mk-kicker">How we handle it</p>
          <SplitHeading id="trust-principles" className="mk-heading mt-5 max-w-3xl">
            Six principles, <em className="mk-serif">stated plainly.</em>
          </SplitHeading>
          <Reveal className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3" stagger={0.06}>
            {trustPoints.map((point, index) => {
              const Icon = TRUST_ICONS[index] ?? Scale;
              return (
                <article key={point.title} className="mk-card">
                  <span className="mk-icon-tile">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mk-card__title">{point.title}</h3>
                  <p className="mk-card__body">{point.body}</p>
                </article>
              );
            })}
          </Reveal>
        </div>
      </section>

      <section className="mk-section pt-0" aria-labelledby="data-title">
        <div className="mk-container grid gap-12 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <p className="mk-kicker">Your data</p>
            <h2 id="data-title" className="mk-row__title mt-5">
              What is kept, and what is not.
            </h2>
          </div>
          <Reveal className="mk-data-table">
            <dl className="m-0">
              {dataHandling.map((row) => (
                <div key={row.item}>
                  <dt>{row.item}</dt>
                  <dd>{row.kept}</dd>
                </div>
              ))}
            </dl>
            <p className="mk-note mt-10">
              Formal privacy policy and terms are not yet published on this site. Remote AI
              providers may apply their own retention policies to requests they process.
            </p>
          </Reveal>
        </div>
      </section>

      <FinalCta />
    </>
  );
}
