'use client';

import { ArrowRight, ArrowUpRight, ShieldCheck, X } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';

import { routes } from '../../../../lib/routes/routes';
import {
  conversationModes,
  dataHandling,
  journeySteps,
  manifesto,
  neverList,
  screenActions,
  supportedLanguages,
} from '../../content/product-claims';
import { EASE_OUT, FULL_MOTION_QUERY, gsap, useGSAP } from '../../motion/gsap';
import { Magnetic } from '../../motion/magnetic';
import { Marquee } from '../../motion/marquee';
import { Reveal } from '../../motion/reveal';
import { ScrubText } from '../../motion/scrub-text';
import { SplitHeading } from '../../motion/split-heading';

const MOMENTS = [
  'Behavioral interviews',
  'System design rounds',
  'Client discovery calls',
  'Weekly stand-ups',
  'Coding interviews',
  'Stakeholder reviews',
  'Conversations across languages',
  'Live debugging',
];

export function MomentsMarquee() {
  return (
    <div className="mk-marquee-band" aria-label="Moments Cue helps with">
      <Marquee speed={60}>
        {MOMENTS.map((moment) => (
          <span key={moment} className="mk-marquee__item">
            {moment}
            <span className="mk-marquee__star" aria-hidden="true">
              ✦
            </span>
          </span>
        ))}
      </Marquee>
    </div>
  );
}

export function Manifesto() {
  return (
    <section className="mk-section mk-section--tight" aria-label="Why Cue exists">
      <div className="mk-container">
        <p className="mk-kicker">Why Cue</p>
        <ScrubText className="mk-manifesto mt-8">{manifesto}</ScrubText>
      </div>
    </section>
  );
}

const FACTS = [
  { value: conversationModes.length, label: 'conversation modes, from behavioral to client calls' },
  { value: supportedLanguages.length, label: 'languages to hear in and answer in' },
  { value: screenActions.length, label: 'screen actions, each started by you' },
  { value: 0, label: 'messages ever sent on your behalf' },
];

export function FactsStrip() {
  const root = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(FULL_MOTION_QUERY, () => {
        gsap.utils.toArray<HTMLElement>('[data-count]').forEach((node) => {
          const target = Number(node.dataset.count);
          const counter = { value: 0 };
          gsap.to(counter, {
            value: target,
            duration: 1.6,
            ease: 'power2.out',
            scrollTrigger: { trigger: node, start: 'top 90%', once: true },
            onUpdate: () => {
              node.textContent = String(Math.round(counter.value));
            },
          });
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <div ref={root} className="mk-container">
      <dl className="mk-facts">
        {FACTS.map((fact) => (
          <div key={fact.label} className="mk-fact">
            <dt className="sr-only">{fact.label}</dt>
            <dd className="mk-fact__value" data-count={fact.value}>
              {fact.value}
            </dd>
            <dd className="mk-fact__label">{fact.label}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ControlSection() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(FULL_MOTION_QUERY, () => {
        gsap.utils.toArray<HTMLElement>('[data-never]').forEach((row) => {
          gsap.from(row.querySelector('[data-strike]'), {
            scale: 0,
            rotate: -90,
            duration: 0.9,
            ease: 'back.out(2)',
            scrollTrigger: { trigger: row, start: 'top 85%', once: true },
          });
          gsap.from(row.querySelector('.mk-never__text'), {
            x: -24,
            autoAlpha: 0,
            duration: 1,
            ease: EASE_OUT,
            scrollTrigger: { trigger: row, start: 'top 85%', once: true },
          });
        });
        gsap.fromTo(
          '[data-switch-knob]',
          { xPercent: 0 },
          {
            xPercent: 105,
            ease: 'none',
            scrollTrigger: {
              trigger: '[data-switch]',
              start: 'top 75%',
              end: 'top 40%',
              scrub: true,
            },
          },
        );
        gsap.fromTo(
          '[data-switch]',
          { '--on': 0 },
          {
            '--on': 1,
            ease: 'none',
            scrollTrigger: {
              trigger: '[data-switch]',
              start: 'top 75%',
              end: 'top 40%',
              scrub: true,
            },
          },
        );
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="mk-section mk-control" aria-labelledby="control-title">
      <div className="mk-container grid gap-16 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-24">
        <div>
          <p className="mk-kicker">Privacy by design</p>
          <SplitHeading id="control-title" className="mk-heading mt-5">
            Nothing starts <em className="mk-serif">until you do.</em>
          </SplitHeading>
          <p className="mk-lead mt-6 max-w-md">
            Cue is built to stay out of the way. You choose when it listens, what it sees, and what
            it knows about you.
          </p>

          <div className="mk-big-switch" data-switch aria-hidden="true">
            <span className="mk-big-switch__track">
              <span className="mk-big-switch__knob" data-switch-knob />
            </span>
            <span className="mk-big-switch__label">Start listening</span>
          </div>

          <p className="mk-honest mt-10">
            <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
            <span>
              Honest by default: when Cue writes an answer, the relevant context is processed by
              remote AI providers through our server. We never claim it stays on your device.
            </span>
          </p>
        </div>

        <div>
          <p className="mk-kicker">Cue will never</p>
          <ul className="mt-6 list-none p-0">
            {neverList.map((item) => (
              <li key={item} className="mk-never" data-never>
                <span className="mk-never__mark" data-strike aria-hidden="true">
                  <X className="size-4" />
                </span>
                <span className="mk-never__text">{item}</span>
              </li>
            ))}
          </ul>
          <Reveal className="mk-data-table mt-12">
            <p className="mk-kicker">What is kept</p>
            <dl className="mt-4">
              {dataHandling.slice(0, 3).map((row) => (
                <div key={row.item}>
                  <dt>{row.item}</dt>
                  <dd>{row.kept}</dd>
                </div>
              ))}
            </dl>
            <Link href={routes.trust} className="mk-arrow-link mt-6">
              Read how Cue handles your data
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Link>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

export function JourneySection() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(FULL_MOTION_QUERY, () => {
        gsap.fromTo(
          '[data-journey-line]',
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: root.current,
              start: 'top 70%',
              end: 'center 50%',
              scrub: true,
            },
          },
        );
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="mk-section" aria-labelledby="journey-title">
      <div className="mk-container">
        <p className="mk-kicker">Get started</p>
        <SplitHeading id="journey-title" className="mk-heading mt-5 max-w-3xl">
          Ready for your next conversation <em className="mk-serif">in three steps.</em>
        </SplitHeading>

        <div className="relative mt-16">
          <span className="mk-journey__line" aria-hidden="true">
            <span data-journey-line />
          </span>
          <Reveal as="ol" className="mk-journey" stagger={0.12}>
            {journeySteps.map((step) => (
              <li key={step.index} className="mk-journey__step">
                <span className="mk-journey__dot" aria-hidden="true">
                  {step.index}
                </span>
                <h3 className="mk-journey__title">{step.title}</h3>
                <p className="mk-journey__body">{step.body}</p>
              </li>
            ))}
          </Reveal>
        </div>
        <p className="mt-10 text-sm text-white/45">
          The desktop app runs on Windows. A public download page is not available yet.
        </p>
      </div>
    </section>
  );
}

export function FinalCta() {
  const root = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(FULL_MOTION_QUERY, () => {
        gsap.fromTo(
          '[data-cta-orb]',
          { scale: 0.4, autoAlpha: 0 },
          {
            scale: 1,
            autoAlpha: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: root.current,
              start: 'top bottom',
              end: 'center center',
              scrub: true,
            },
          },
        );
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="mk-final" aria-labelledby="final-title">
      <span className="mk-final__orb" data-cta-orb aria-hidden="true" />
      <div className="mk-container relative text-center">
        <p className="mk-kicker">Your next conversation</p>
        <SplitHeading id="final-title" className="mk-display mk-display--center mt-6">
          Walk in <em className="mk-serif mk-gradient-text">ready.</em>
        </SplitHeading>
        <p className="mk-lead mx-auto mt-6 max-w-lg">
          Create your Cue account, sign in on desktop, and let the next question find you prepared.
        </p>
        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Magnetic>
            <Link href={routes.register} className="mk-btn mk-btn--light mk-btn--lg">
              Create your account
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </Magnetic>
          <Link href={routes.login} className="mk-btn mk-btn--ghost mk-btn--lg">
            Sign in
          </Link>
        </div>
      </div>
    </section>
  );
}
