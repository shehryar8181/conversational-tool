'use client';

import { ArrowUpRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRef, type CSSProperties } from 'react';

import { routes } from '../../../../lib/routes/routes';
import { marketingMedia } from '../../content/marketing-media';
import { useCases } from '../../content/product-claims';
import { FULL_MOTION_QUERY, gsap, useGSAP } from '../../motion/gsap';
import { SplitHeading } from '../../motion/split-heading';

const HUES = [285, 205, 320, 170];

export function UseCaseStack() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(`(min-width: 48rem) and ${FULL_MOTION_QUERY}`, () => {
        const cards = gsap.utils.toArray<HTMLElement>('[data-stack-card]');
        cards.forEach((card, index) => {
          if (index === cards.length - 1) return;
          gsap.fromTo(
            card.querySelector('[data-stack-inner]'),
            { scale: 1, '--dim': 0 },
            {
              scale: 0.92 + index * 0.02,
              '--dim': 0.55,
              ease: 'none',
              scrollTrigger: {
                trigger: cards[index + 1],
                start: 'top 70%',
                end: 'top 15%',
                scrub: true,
              },
            },
          );
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="mk-section" aria-labelledby="usecases-title">
      <div className="mk-container">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="mk-kicker">Where Cue helps</p>
            <SplitHeading id="usecases-title" className="mk-heading mt-5">
              Built for the moments <em className="mk-serif">that matter most.</em>
            </SplitHeading>
          </div>
          <Link href={routes.useCases} className="mk-arrow-link">
            Explore every use case
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="mk-stack mt-14">
          {useCases.map((useCase, index) => {
            const image = marketingMedia.useCaseImages[useCase.id];
            return (
              <article
                key={useCase.id}
                className="mk-stack__card"
                data-stack-card
                style={{ '--hue': HUES[index], '--i': index } as CSSProperties}
              >
                <div className="mk-stack__inner" data-stack-inner>
                  <div className="mk-stack__copy">
                    <p className="mk-kicker">
                      {String(index + 1).padStart(2, '0')} · {useCase.eyebrow}
                    </p>
                    <h3 className="mk-stack__title">{useCase.title}</h3>
                    <p className="mk-stack__body">{useCase.body}</p>
                    <ul className="mt-6 flex list-none flex-wrap gap-1.5 p-0">
                      {useCase.modes.map((mode) => (
                        <li key={mode} className="mk-tag">
                          {mode}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="mk-stack__visual" aria-hidden="true">
                    <span className="mk-stack__index">{String(index + 1).padStart(2, '0')}</span>
                    {image ? (
                      <Image
                        src={image}
                        alt=""
                        fill
                        sizes="(min-width: 64rem) 40vw, 100vw"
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
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
