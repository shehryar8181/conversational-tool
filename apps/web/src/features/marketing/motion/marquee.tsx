'use client';

import { useRef, type ReactNode } from 'react';

import { FULL_MOTION_QUERY, gsap, ScrollTrigger, useGSAP } from './gsap';

/** Infinite horizontal loop that speeds up and flips direction with scroll velocity. */
export function Marquee({
  children,
  speed = 40,
  className,
}: {
  children: ReactNode;
  speed?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const node = ref.current;
      const track = node?.querySelector<HTMLElement>('[data-marquee-track]');
      if (!node || !track) return;
      const mm = gsap.matchMedia();
      mm.add(FULL_MOTION_QUERY, () => {
        const distance = track.scrollWidth / 2;
        const loop = gsap.to(track, {
          x: -distance,
          duration: distance / speed,
          ease: 'none',
          repeat: -1,
        });
        const trigger = ScrollTrigger.create({
          trigger: node,
          start: 'top bottom',
          end: 'bottom top',
          onUpdate(self) {
            const boost = gsap.utils.clamp(1, 5, 1 + Math.abs(self.getVelocity()) / 400);
            gsap.to(loop, {
              timeScale: self.direction === -1 ? -boost : boost,
              duration: 0.25,
              overwrite: true,
              onComplete: () => {
                gsap.to(loop, { timeScale: self.direction === -1 ? -1 : 1, duration: 1.2 });
              },
            });
          },
        });
        return () => {
          loop.kill();
          trigger.kill();
        };
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <div ref={ref} className={['mk-marquee', className].filter(Boolean).join(' ')}>
      <div className="mk-marquee__track" data-marquee-track>
        <div className="mk-marquee__group">{children}</div>
        <div className="mk-marquee__group" aria-hidden="true">
          {children}
        </div>
      </div>
    </div>
  );
}
