'use client';

import { ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';

import { routes } from '../../../../lib/routes/routes';
import { heroLead, heroPromises, productDescriptor, useCases } from '../../content/product-claims';
import { marketingMedia } from '../../content/marketing-media';
import { EASE_OUT, FULL_MOTION_QUERY, gsap, useGSAP } from '../../motion/gsap';
import { Magnetic } from '../../motion/magnetic';
import { SplitHeading } from '../../motion/split-heading';
import { CueWindowMock } from '../cue-window-mock';
import { useExchangeCycle, type Exchange } from './use-exchange-cycle';

const MODE_FOR_USE_CASE: Record<string, string> = {
  interviews: 'Behavioral interview',
  meetings: 'Meeting',
  clients: 'Client / Business',
  languages: 'Language support',
};

const EXCHANGES: Exchange[] = useCases.map((useCase) => ({
  heard: useCase.exchange.heard,
  answer: useCase.exchange.suggestion,
  mode: MODE_FOR_USE_CASE[useCase.id] ?? 'General',
}));

export function HomeHero() {
  const root = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const { exchange, stage, index } = useExchangeCycle(EXCHANGES, stageRef);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(FULL_MOTION_QUERY, () => {
        const intro = gsap.timeline({ defaults: { ease: EASE_OUT, duration: 1.2 } });
        intro
          .from('[data-hero="eyebrow"]', { y: 20, autoAlpha: 0 }, 0.15)
          .from('[data-hero="lead"]', { y: 28, autoAlpha: 0 }, 0.75)
          .from('[data-hero="cta"] > *', { y: 24, autoAlpha: 0, stagger: 0.08 }, 0.9)
          .from('[data-hero="promise"]', { y: 16, autoAlpha: 0, stagger: 0.06 }, 1.05)
          .from(
            '[data-hero="stage"]',
            { y: 120, rotateX: 18, autoAlpha: 0, duration: 1.8, transformOrigin: '50% 100%' },
            0.45,
          )
          .from(
            '[data-hero="chip"]',
            { scale: 0.6, autoAlpha: 0, stagger: 0.12, duration: 1 },
            1.2,
          );

        gsap.to('[data-hero="stage"]', {
          yPercent: -16,
          rotateY: 8,
          scale: 0.94,
          ease: 'none',
          scrollTrigger: {
            trigger: root.current,
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        });
        gsap.to('[data-hero="copy"]', {
          yPercent: 18,
          autoAlpha: 0.2,
          ease: 'none',
          scrollTrigger: {
            trigger: root.current,
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        });
        gsap.to('[data-hero="backdrop"]', {
          scale: 1.15,
          autoAlpha: 0.35,
          ease: 'none',
          scrollTrigger: {
            trigger: root.current,
            start: 'top top',
            end: 'bottom top',
            scrub: true,
          },
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="mk-hero" aria-labelledby="hero-title">
      <div className="mk-hero__backdrop" data-hero="backdrop" aria-hidden="true">
        {marketingMedia.heroVideo ? (
          <video
            className="mk-hero__video"
            src={marketingMedia.heroVideo}
            poster={marketingMedia.heroPoster ?? undefined}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
          />
        ) : null}
        <span className="mk-hero__glow mk-hero__glow--a" />
        <span className="mk-hero__glow mk-hero__glow--b" />
        <span className="mk-hero__rings" />
      </div>

      <div className="mk-container mk-hero__grid">
        <div className="mk-hero__copy" data-hero="copy">
          <p className="mk-pill" data-hero="eyebrow">
            <span className="mk-live-dot" />
            {productDescriptor}
          </p>
          <SplitHeading
            as="h1"
            id="hero-title"
            className="mk-display"
            onScroll={false}
            delay={0.25}
          >
            The right words, <em className="mk-serif mk-gradient-text">right on cue.</em>
          </SplitHeading>
          <p className="mk-lead mt-7 max-w-xl" data-hero="lead">
            {heroLead}
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-3" data-hero="cta">
            <Magnetic>
              <Link href={routes.register} className="mk-btn mk-btn--brand mk-btn--lg">
                Create your account
                <ArrowRight className="size-4" aria-hidden="true" />
              </Link>
            </Magnetic>
            <Link href={routes.howItWorks} className="mk-btn mk-btn--ghost mk-btn--lg">
              See how it works
            </Link>
          </div>
          <ul className="mt-10 flex list-none flex-wrap gap-x-6 gap-y-3 p-0">
            {heroPromises.map((promise) => (
              <li key={promise} className="mk-promise" data-hero="promise">
                <Check className="size-3.5" aria-hidden="true" />
                {promise}
              </li>
            ))}
          </ul>
        </div>

        <div ref={stageRef} className="mk-hero__stage" data-hero="stage">
          <CueWindowMock
            key={index}
            stage={stage}
            heard={exchange.heard}
            answer={exchange.answer}
            mode={exchange.mode}
          />
          <span className="mk-float mk-float--a" data-hero="chip" aria-hidden="true">
            <span className="mk-live-dot" /> Live transcription
          </span>
          <span className="mk-float mk-float--b" data-hero="chip" aria-hidden="true">
            9 conversation modes
          </span>
          <span className="mk-float mk-float--c" data-hero="chip" aria-hidden="true">
            Never sends for you
          </span>
        </div>
      </div>

      <p className="mk-hero__caption">
        The desktop assistant. Exchanges are examples, not a live session.
      </p>
    </section>
  );
}
