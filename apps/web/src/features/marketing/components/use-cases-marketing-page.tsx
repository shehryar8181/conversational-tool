import { Check } from 'lucide-react';
import Image from 'next/image';
import type { CSSProperties } from 'react';

import { marketingMedia } from '../content/marketing-media';
import { futureDirectionNote, useCases, useCaseToolkits } from '../content/product-claims';
import { Reveal } from '../motion/reveal';
import { SplitHeading } from '../motion/split-heading';
import { FinalCta } from './home/home-story';
import { MarketingPageHero } from './marketing-page-hero';

const HUES = [285, 205, 320, 170];

export function UseCasesMarketingPage() {
  return (
    <>
      <MarketingPageHero
        crumb="Use cases"
        kicker="Where Cue helps"
        title={
          <>
            For the conversations{' '}
            <em className="mk-serif mk-gradient-text">that shape your work.</em>
          </>
        }
        lead="Interviews, meetings, client calls, and conversations across languages. Each one asks for something different, so Cue changes how it listens and how it answers."
      />

      {useCases.map((useCase, index) => {
        const image = marketingMedia.useCaseImages[useCase.id];
        return (
          <section
            key={useCase.id}
            className="mk-section border-t border-white/8"
            aria-labelledby={`case-${useCase.id}`}
            style={{ '--hue': HUES[index] } as CSSProperties}
          >
            <div className="mk-container grid gap-12 lg:grid-cols-2 lg:gap-20">
              <div className={index % 2 === 1 ? 'lg:order-2' : undefined}>
                <p className="mk-kicker">
                  {String(index + 1).padStart(2, '0')} · {useCase.eyebrow}
                </p>
                <SplitHeading id={`case-${useCase.id}`} className="mk-heading mt-5">
                  {useCase.title}
                </SplitHeading>
                <p className="mk-lead mt-6">{useCase.body}</p>
                <Reveal as="ul" className="mt-10 grid list-none gap-3 p-0" stagger={0.06}>
                  {useCaseToolkits[useCase.id].map((tool) => (
                    <li key={tool} className="flex items-start gap-3 text-white/80">
                      <Check className="mt-1 size-4 shrink-0 text-[#22d3ee]" aria-hidden="true" />
                      {tool}
                    </li>
                  ))}
                </Reveal>
                <ul className="mt-8 flex list-none flex-wrap gap-1.5 p-0">
                  {useCase.modes.map((mode) => (
                    <li key={mode} className="mk-tag">
                      {mode}
                    </li>
                  ))}
                </ul>
              </div>

              <Reveal className="mk-stack__visual min-h-[28rem]" aria-hidden="true">
                {image ? (
                  <Image
                    src={image}
                    alt=""
                    fill
                    sizes="(min-width: 64rem) 45vw, 100vw"
                    className="mk-stack__image"
                  />
                ) : null}
                <div className="mk-exchange">
                  <p className="mk-exchange__heard">
                    <span>Heard</span>
                    {useCase.exchange.heard}
                  </p>
                  <p className="mk-exchange__answer">
                    <span>Suggested reply</span>
                    {useCase.exchange.suggestion}
                  </p>
                </div>
              </Reveal>
            </div>
          </section>
        );
      })}

      <div className="mk-container pb-8">
        <p className="mk-note">Example exchanges are illustrative. {futureDirectionNote}</p>
      </div>
      <FinalCta />
    </>
  );
}
