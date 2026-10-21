'use client';

import { useRef, useState } from 'react';

import { momentStages, useCases } from '../../content/product-claims';
import { FULL_MOTION_QUERY, gsap, ScrollTrigger, useGSAP } from '../../motion/gsap';
import { SplitHeading } from '../../motion/split-heading';
import { CueWindowMock, type MockStage } from '../cue-window-mock';

const STAGE_FOR: Record<(typeof momentStages)[number]['id'], MockStage> = {
  listen: 'listen',
  understand: 'understand',
  suggest: 'suggest',
  speak: 'speak',
};

const example = useCases[0].exchange;

export function MomentWalkthrough() {
  const root = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);

  useGSAP(
    () => {
      const blocks = gsap.utils.toArray<HTMLElement>('[data-moment]');
      const triggers = blocks.map((block, index) =>
        ScrollTrigger.create({
          trigger: block,
          start: 'top 55%',
          end: 'bottom 55%',
          onToggle: (self) => self.isActive && setActive(index),
        }),
      );
      const mm = gsap.matchMedia();
      mm.add(FULL_MOTION_QUERY, () => {
        gsap.fromTo(
          '[data-moment-progress]',
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: '[data-moment-list]',
              start: 'top 55%',
              end: 'bottom 55%',
              scrub: true,
            },
          },
        );
      });
      return () => {
        triggers.forEach((trigger) => trigger.kill());
        mm.revert();
      };
    },
    { scope: root },
  );

  const current = momentStages[active] ?? momentStages[0];

  return (
    <section ref={root} className="mk-section" aria-labelledby="moment-title">
      <div className="mk-container">
        <div className="max-w-3xl">
          <p className="mk-kicker">Anatomy of a moment</p>
          <SplitHeading id="moment-title" className="mk-heading mt-5">
            Four beats. <em className="mk-serif">A few seconds.</em> One calm answer.
          </SplitHeading>
        </div>

        <div className="mt-16 grid gap-12 lg:mt-24 lg:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] lg:gap-20">
          <ol className="mk-moments" data-moment-list>
            <span className="mk-moments__rail" aria-hidden="true">
              <span data-moment-progress />
            </span>
            {momentStages.map((moment, index) => (
              <li
                key={moment.id}
                className="mk-moment"
                data-moment
                data-active={index === active}
                aria-current={index === active ? 'step' : undefined}
              >
                <span className="mk-moment__index">{moment.index}</span>
                <div>
                  <p className="mk-kicker">{moment.title}</p>
                  <h3 className="mk-moment__title">{moment.headline}</h3>
                  <p className="mk-moment__body">{moment.body}</p>
                  <span className="mk-tag mt-6">{moment.detail}</span>
                </div>
              </li>
            ))}
          </ol>

          <div className="relative hidden lg:block">
            <div className="mk-sticky-stage">
              <span className="mk-stage-halo" aria-hidden="true" />
              <CueWindowMock
                stage={STAGE_FOR[current.id]}
                heard={example.heard}
                answer={example.suggestion}
                mode="Behavioral interview"
              />
              <p className="mt-5 text-center text-xs text-white/40">
                Step {current.index} of 04 · {current.title}
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
