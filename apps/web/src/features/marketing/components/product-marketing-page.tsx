import { Pin, PanelTop, UserRoundCheck } from 'lucide-react';

import {
  answerStyles,
  conversationModes,
  futureDirectionNote,
  shippedCapabilities,
  supportedLanguages,
  windowFacts,
} from '../content/product-claims';
import { Reveal } from '../motion/reveal';
import { SplitHeading } from '../motion/split-heading';
import { FinalCta } from './home/home-story';
import { MarketingPageHero } from './marketing-page-hero';

const WINDOW_ICONS = [PanelTop, Pin, UserRoundCheck];

export function ProductMarketingPage() {
  return (
    <>
      <MarketingPageHero
        crumb="Product"
        kicker="Capabilities"
        title={
          <>
            Everything Cue does. <em className="mk-serif mk-gradient-text">And what it doesn’t.</em>
          </>
        }
        lead="Every capability below ships today, and each one comes with its honest limit. No roadmap dressed up as a feature."
      />

      <section className="pb-24" aria-label="Shipped capabilities">
        <div className="mk-container">
          {shippedCapabilities.map((capability, index) => (
            <Reveal as="article" key={capability.id} className="mk-row">
              <span className="mk-row__index">{String(index + 1).padStart(2, '0')}</span>
              <h2 className="mk-row__title">{capability.title}</h2>
              <div>
                <p className="mk-row__body">{capability.summary}</p>
                <p className="mk-limit">
                  <strong>Good to know</strong>
                  {capability.limitation}
                </p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mk-section mk-modes !min-h-0" aria-labelledby="product-modes">
        <div className="mk-container">
          <p className="mk-kicker">Modes</p>
          <SplitHeading id="product-modes" className="mk-heading mt-5 max-w-3xl">
            Nine ways to <em className="mk-serif">read the room.</em>
          </SplitHeading>
          <Reveal className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-3" stagger={0.05}>
            {conversationModes.map((mode) => (
              <article key={mode.id} className="mk-card">
                <p className="mk-mode-card__group">{mode.group}</p>
                <h3 className="mk-card__title">{mode.label}</h3>
                <p className="mk-mode-card__quote mt-4">{mode.listensFor}</p>
                <p className="mk-card__body">{mode.gives}</p>
              </article>
            ))}
          </Reveal>
        </div>
      </section>

      <section className="mk-section" aria-label="Styles and languages">
        <div className="mk-container grid gap-4 lg:grid-cols-2">
          <Reveal className="mk-card">
            <p className="mk-kicker">Answer styles</p>
            <h2 className="mk-row__title mt-5">Three lengths, one voice.</h2>
            <dl className="mt-8 grid gap-3">
              {answerStyles.map((style) => (
                <div
                  key={style.title}
                  className="flex items-baseline justify-between gap-4 rounded-xl border border-white/8 px-4 py-3"
                >
                  <dt className="font-medium">{style.title}</dt>
                  <dd className="text-right text-sm text-white/60">{style.body}</dd>
                </div>
              ))}
            </dl>
          </Reveal>
          <Reveal className="mk-card" delay={0.1}>
            <p className="mk-kicker">Languages</p>
            <h2 className="mk-row__title mt-5">Hear in one. Answer in another.</h2>
            <ul className="mt-8 flex list-none flex-wrap gap-2 p-0">
              <li className="mk-tag mk-tag--solid">Auto-detect</li>
              {supportedLanguages.map((language) => (
                <li key={language} className="mk-tag">
                  {language}
                </li>
              ))}
            </ul>
            <p className="mk-card__body mt-6">
              Choose a listening language and a reply language separately, or answer in the same
              language you hear.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="mk-section pt-0" aria-labelledby="product-window">
        <div className="mk-container">
          <p className="mk-kicker">The desktop window</p>
          <SplitHeading id="product-window" className="mk-heading mt-5 max-w-3xl">
            Right beside the call, <em className="mk-serif">never in the way.</em>
          </SplitHeading>
          <Reveal className="mt-14 grid gap-4 md:grid-cols-3" stagger={0.08}>
            {windowFacts.map((fact, index) => {
              const Icon = WINDOW_ICONS[index] ?? PanelTop;
              return (
                <article key={fact.title} className="mk-card">
                  <span className="mk-icon-tile">
                    <Icon className="size-5" aria-hidden="true" />
                  </span>
                  <h3 className="mk-card__title">{fact.title}</h3>
                  <p className="mk-card__body">{fact.body}</p>
                </article>
              );
            })}
          </Reveal>
          <p className="mk-note mt-10">{futureDirectionNote}</p>
        </div>
      </section>

      <FinalCta />
    </>
  );
}
