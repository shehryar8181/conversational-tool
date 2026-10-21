'use client';

import { Bug, Code2, History, ScanText, UserRound } from 'lucide-react';
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';

import { answerStyles, screenActions, supportedLanguages } from '../../content/product-claims';
import { gsap, prefersReducedMotion, useGSAP } from '../../motion/gsap';
import { Reveal } from '../../motion/reveal';
import { SplitHeading } from '../../motion/split-heading';

const GREETINGS = ['Hello', 'سلام', 'Hola', 'Bonjour', 'Hallo', 'مرحبا', 'नमस्ते', '你好'];

const STYLE_SAMPLES: Record<string, string> = {
  Concise: 'I would shard by tenant, then cache hot reads at the edge.',
  Balanced:
    'I would shard by tenant so no customer can starve another, then cache hot reads at the edge. That keeps p95 latency flat as we grow.',
  Detailed:
    'Start with requirements: multi-tenant, read-heavy, strict isolation. Shard by tenant ID so one noisy customer cannot starve another. Put a write-through cache at the edge for hot reads, and add a queue in front of writes to absorb spikes. The trade-off is cross-tenant reporting, which moves to an async warehouse.',
};

const SCREEN_ICONS = [ScanText, Code2, Bug];

const SNAPSHOT_LINES = [
  { text: 'def two_sum(nums, target):', tone: 'code' },
  { text: '    seen = {}', tone: 'code' },
  { text: '    for i, n in enumerate(nums):', tone: 'code' },
  { text: '        if target - n in seen:', tone: 'code' },
  { text: '# Cue: one pass with a hash map, O(n) time', tone: 'cue' },
] as const;

function Tile({ className, children }: { className?: string; children: ReactNode }) {
  const onMove = (event: PointerEvent<HTMLElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--mx', `${event.clientX - rect.left}px`);
    event.currentTarget.style.setProperty('--my', `${event.clientY - rect.top}px`);
  };
  return (
    <article className={['mk-tile', className].filter(Boolean).join(' ')} onPointerMove={onMove}>
      {children}
    </article>
  );
}

function GreetingCycle() {
  const ref = useRef<HTMLSpanElement>(null);
  useGSAP(
    () => {
      const words = gsap.utils.toArray<HTMLElement>('[data-greeting]');
      if (prefersReducedMotion() || words.length === 0) return;
      gsap.set(words, { yPercent: 110, autoAlpha: 0 });
      const tl = gsap.timeline({ repeat: -1 });
      words.forEach((word) => {
        tl.to(word, { yPercent: 0, autoAlpha: 1, duration: 0.7, ease: 'expo.out' }).to(
          word,
          { yPercent: -110, autoAlpha: 0, duration: 0.6, ease: 'expo.in' },
          '+=1.1',
        );
      });
    },
    { scope: ref },
  );
  return (
    <span ref={ref} className="mk-greeting" aria-hidden="true">
      {GREETINGS.map((word, index) => (
        <span key={word} data-greeting className={index === 0 ? 'mk-greeting__first' : undefined}>
          {word}
        </span>
      ))}
    </span>
  );
}

export function CapabilityBento() {
  const [style, setStyle] = useState<string>('Balanced');

  return (
    <section className="mk-section" aria-labelledby="bento-title">
      <div className="mk-container">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <p className="mk-kicker">Beyond the transcript</p>
            <SplitHeading id="bento-title" className="mk-heading mt-5">
              Sees what you share. <em className="mk-serif">Speaks your language.</em>
            </SplitHeading>
          </div>
          <p className="mk-lead max-w-sm">
            The details that turn a transcript into an answer you would actually say out loud.
          </p>
        </div>

        <Reveal className="mk-bento mt-14" stagger={0.08}>
          <Tile className="mk-bento__screen">
            <p className="mk-kicker">Screen understanding</p>
            <h3 className="mk-tile__title">Point at the problem. Cue reads it.</h3>
            <p className="mk-tile__body">
              Take a snapshot of a window, then choose what you need. Nothing is uploaded until you
              pick an action.
            </p>
            <div className="mk-snapshot" aria-hidden="true">
              <div className="mk-snapshot__bar">
                <i />
                <i />
                <i />
                <span>two_sum.py</span>
              </div>
              <pre className="mk-snapshot__code">
                {SNAPSHOT_LINES.map((line, index) => (
                  <span key={index} data-tone={line.tone}>
                    {line.text}
                  </span>
                ))}
              </pre>
              <span className="mk-snapshot__scan" />
            </div>
            <ul className="mt-6 flex list-none flex-wrap gap-2 p-0">
              {screenActions.map((action, index) => {
                const Icon = SCREEN_ICONS[index] ?? ScanText;
                return (
                  <li key={action.title} className="mk-tag mk-tag--solid">
                    <Icon className="size-3.5" aria-hidden="true" />
                    {action.title}
                  </li>
                );
              })}
            </ul>
          </Tile>

          <Tile className="mk-bento__lang">
            <p className="mk-kicker">Across languages</p>
            <GreetingCycle />
            <h3 className="mk-tile__title">Hear one language. Answer in another.</h3>
            <ul className="mt-5 flex list-none flex-wrap gap-1.5 p-0">
              {supportedLanguages.map((language) => (
                <li key={language} className="mk-tag">
                  {language}
                </li>
              ))}
            </ul>
          </Tile>

          <Tile className="mk-bento__human">
            <p className="mk-kicker">Sounds like you</p>
            <h3 className="mk-tile__title">Written to be said, not read.</h3>
            <div className="mt-6 grid gap-3">
              <p className="mk-compare mk-compare--before">
                “Leveraging cross-functional synergies, I facilitated stakeholder alignment.”
              </p>
              <p className="mk-compare mk-compare--after">
                “I got design and backend in one room, and we agreed on the API in a day.”
              </p>
            </div>
          </Tile>

          <Tile className="mk-bento__style">
            <p className="mk-kicker">Answer style</p>
            <h3 className="mk-tile__title">As short or as deep as the moment needs.</h3>
            <div className="mk-segment" role="group" aria-label="Preview an answer style">
              {answerStyles.map((option) => (
                <button
                  key={option.title}
                  type="button"
                  aria-pressed={style === option.title}
                  onClick={() => setStyle(option.title)}
                >
                  {option.title}
                </button>
              ))}
            </div>
            <p className="mk-style-sample" key={style}>
              {STYLE_SAMPLES[style]}
            </p>
          </Tile>

          <Tile className="mk-bento__profile">
            <UserRound className="mk-tile__icon" aria-hidden="true" />
            <p className="mk-kicker">Your story</p>
            <h3 className="mk-tile__title">Grounded in your real experience.</h3>
            <p className="mk-tile__body">
              Import a resume, approve the facts, and switch personalization on. It is off until you
              do, and originals are never kept.
            </p>
            <span className="mk-switch" aria-hidden="true">
              <span />
              Personalization
            </span>
          </Tile>

          <Tile className="mk-bento__history">
            <History className="mk-tile__icon" aria-hidden="true" />
            <p className="mk-kicker">History</p>
            <h3 className="mk-tile__title">Every question, remembered as text.</h3>
            <ul className="mk-history" aria-hidden="true">
              <li>
                <span>Behavioral interview</span>
                <span>12 turns</span>
              </li>
              <li>
                <span>Client / Business</span>
                <span>8 turns</span>
              </li>
              <li>
                <span>System design</span>
                <span>15 turns</span>
              </li>
            </ul>
            <p className="mk-tile__note">No audio. No screenshots.</p>
          </Tile>
        </Reveal>
      </div>
    </section>
  );
}
