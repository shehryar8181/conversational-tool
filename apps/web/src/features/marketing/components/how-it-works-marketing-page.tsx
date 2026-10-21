import { controlSettings, howItWorksSteps, momentStages } from '../content/product-claims';
import { Reveal } from '../motion/reveal';
import { SplitHeading } from '../motion/split-heading';
import { FinalCta } from './home/home-story';
import { MomentWalkthrough } from './home/moment-walkthrough';
import { MarketingPageHero } from './marketing-page-hero';

export function HowItWorksMarketingPage() {
  return (
    <>
      <MarketingPageHero
        crumb="How it works"
        kicker="From sign-up to first answer"
        title={
          <>
            Question in. <em className="mk-serif mk-gradient-text">Calm answer out.</em>
          </>
        }
        lead={`Cue runs in a floating desktop window, signs in with your web account, and works in ${momentStages.length} quiet beats every time someone asks you something.`}
      />

      <section className="pb-16" aria-label="Setup steps">
        <div className="mk-container">
          <ol className="m-0 list-none p-0">
            {howItWorksSteps.map((step, index) => (
              <Reveal as="li" key={step.title} className="mk-row">
                <span className="mk-row__index">{String(index + 1).padStart(2, '0')}</span>
                <h2 className="mk-row__title">{step.title}</h2>
                <p className="mk-row__body">{step.body}</p>
              </Reveal>
            ))}
          </ol>
        </div>
      </section>

      <MomentWalkthrough />

      <section className="mk-section border-t border-white/8" aria-labelledby="settings-title">
        <div className="mk-container">
          <p className="mk-kicker">Settings you control</p>
          <SplitHeading id="settings-title" className="mk-heading mt-5 max-w-3xl">
            Tuned to you, <em className="mk-serif">not the other way around.</em>
          </SplitHeading>
          <Reveal
            className="mt-14 grid gap-px overflow-hidden rounded-[1.75rem] border border-white/8 bg-white/8 sm:grid-cols-2 lg:grid-cols-4"
            stagger={0.04}
          >
            {controlSettings.map((setting) => (
              <article key={setting.title} className="bg-[oklch(0.14_0.024_282)] p-7">
                <h3 className="text-lg font-semibold tracking-[-0.03em]">{setting.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-white/60">{setting.body}</p>
              </article>
            ))}
          </Reveal>
          <p className="mt-8 text-sm text-white/45">
            Cue does not claim integration with every operating system, browser, or meeting app.
            System audio capture is Windows-only.
          </p>
        </div>
      </section>

      <FinalCta />
    </>
  );
}
