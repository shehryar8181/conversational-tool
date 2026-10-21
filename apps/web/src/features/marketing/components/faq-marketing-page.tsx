import { Plus } from 'lucide-react';

import { faqItems } from '../content/product-claims';
import { Reveal } from '../motion/reveal';
import { FinalCta } from './home/home-story';
import { MarketingPageHero } from './marketing-page-hero';

export function FaqMarketingPage() {
  return (
    <>
      <MarketingPageHero
        crumb="FAQ"
        kicker="Questions"
        title={
          <>
            Asked often. <em className="mk-serif mk-gradient-text">Answered plainly.</em>
          </>
        }
        lead="What Cue does, what it doesn’t, and where its limits are today."
      />

      <section className="pb-24" aria-label="Frequently asked questions">
        <Reveal className="mk-container border-t border-white/8" stagger={0.04}>
          {faqItems.map((item, index) => (
            <details key={item.question} className="mk-faq" open={index === 0}>
              <summary>
                {item.question}
                <span className="mk-faq__icon" aria-hidden="true">
                  <Plus className="size-4" />
                </span>
              </summary>
              <p className="mk-faq__answer">{item.answer}</p>
            </details>
          ))}
        </Reveal>
      </section>

      <FinalCta />
    </>
  );
}
