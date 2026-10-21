'use client';

import {
  Bug,
  Code2,
  Cpu,
  Handshake,
  Languages,
  MessagesSquare,
  Network,
  Sparkles,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { useRef, type CSSProperties } from 'react';

import { conversationModes } from '../../content/product-claims';
import { gsap, useGSAP } from '../../motion/gsap';
import { SplitHeading } from '../../motion/split-heading';

const HUES = [285, 262, 230, 205, 190, 315, 330, 170, 250];

const MODE_ICONS: Record<(typeof conversationModes)[number]['id'], LucideIcon> = {
  behavioral: MessagesSquare,
  technical: Cpu,
  'system-design': Network,
  coding: Code2,
  debugging: Bug,
  meeting: Users,
  client: Handshake,
  language: Languages,
  general: Sparkles,
};

function ModeIcon({ id }: { id: (typeof conversationModes)[number]['id'] }) {
  const Icon = MODE_ICONS[id];
  return <Icon className="size-8" strokeWidth={1.5} />;
}

export function ModesRail() {
  const root = useRef<HTMLElement>(null);
  const track = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add('(min-width: 64rem) and (prefers-reduced-motion: no-preference)', () => {
        const node = track.current;
        if (!node) return;
        const distance = () => node.scrollWidth - window.innerWidth + 64;
        const tween = gsap.to(node, {
          x: () => -distance(),
          ease: 'none',
          scrollTrigger: {
            trigger: root.current,
            start: 'top top',
            end: () => `+=${distance()}`,
            pin: true,
            scrub: 0.8,
            invalidateOnRefresh: true,
          },
        });
        gsap.utils.toArray<HTMLElement>('[data-mode-card]').forEach((card) => {
          gsap.from(card.querySelector('[data-mode-art]'), {
            scale: 1.25,
            ease: 'none',
            scrollTrigger: {
              trigger: card,
              containerAnimation: tween,
              start: 'left right',
              end: 'right left',
              scrub: true,
            },
          });
        });
        gsap.to('[data-modes-progress]', {
          scaleX: 1,
          ease: 'none',
          scrollTrigger: {
            trigger: root.current,
            start: 'top top',
            end: () => `+=${distance()}`,
            scrub: true,
          },
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  return (
    <section ref={root} className="mk-modes" aria-labelledby="modes-title">
      <div className="mk-container flex flex-col gap-6 pt-24 lg:flex-row lg:items-end lg:justify-between lg:pt-20">
        <div className="max-w-2xl">
          <p className="mk-kicker">Nine modes</p>
          <SplitHeading id="modes-title" className="mk-heading mt-5">
            Every conversation has its <em className="mk-serif">own shape.</em>
          </SplitHeading>
        </div>
        <p className="mk-lead max-w-sm">
          Pick the mode that fits the room. It changes how Cue reasons and how your answer sounds.
        </p>
      </div>

      <div className="mk-modes__viewport">
        <div ref={track} className="mk-modes__track">
          {conversationModes.map((mode, index) => (
            <article
              key={mode.id}
              className="mk-mode-card"
              data-mode-card
              style={{ '--hue': HUES[index % HUES.length] } as CSSProperties}
            >
              <span className="mk-mode-card__number" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div className="mk-mode-card__art" data-mode-art aria-hidden="true">
                <span className="mk-mode-card__orb">
                  <ModeIcon id={mode.id} />
                </span>
              </div>
              <div className="mk-mode-card__body">
                <p className="mk-mode-card__group">{mode.group}</p>
                <h3 className="mk-mode-card__title">{mode.label}</h3>
                <dl className="mt-6 grid gap-4">
                  <div>
                    <dt className="mk-mode-card__term">Listens for</dt>
                    <dd className="mk-mode-card__quote">{mode.listensFor}</dd>
                  </div>
                  <div>
                    <dt className="mk-mode-card__term">Gives you</dt>
                    <dd className="mk-mode-card__text">{mode.gives}</dd>
                  </div>
                </dl>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="mk-container pb-20 lg:pb-16">
        <span className="mk-modes__progress" aria-hidden="true">
          <span data-modes-progress />
        </span>
      </div>
    </section>
  );
}
