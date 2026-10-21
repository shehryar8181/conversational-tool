'use client';

import { useRef, type ElementType, type ReactNode } from 'react';

import { FULL_MOTION_QUERY, gsap, SplitText, useGSAP } from './gsap';

type ScrubTextProps = {
  as?: ElementType;
  children: ReactNode;
  className?: string;
};

/** Words light up one by one as the paragraph scrolls through the viewport. */
export function ScrubText({ as: Tag = 'p', children, className }: ScrubTextProps) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const node = ref.current;
      if (!node) return;
      const mm = gsap.matchMedia();
      mm.add(FULL_MOTION_QUERY, () => {
        const split = SplitText.create(node, { type: 'words', wordsClass: 'mk-scrub-word' });
        gsap.fromTo(
          split.words,
          { opacity: 0.16 },
          {
            opacity: 1,
            ease: 'none',
            stagger: 0.08,
            scrollTrigger: { trigger: node, start: 'top 78%', end: 'bottom 42%', scrub: 0.6 },
          },
        );
        return () => split.revert();
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <Tag ref={ref} className={className}>
      {children}
    </Tag>
  );
}
