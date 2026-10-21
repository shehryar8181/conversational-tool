'use client';

import { useRef, type ElementType, type ReactNode } from 'react';

import { EASE_OUT, FULL_MOTION_QUERY, gsap, SplitText, useGSAP } from './gsap';

type SplitHeadingProps = {
  as?: ElementType;
  children: ReactNode;
  className?: string;
  /** Animate when scrolled into view instead of immediately on mount. */
  onScroll?: boolean;
  delay?: number;
  id?: string;
};

/** Masked line-by-line reveal. Text stays fully readable without JavaScript or with reduced motion. */
export function SplitHeading({
  as: Tag = 'h2',
  children,
  className,
  onScroll = true,
  delay = 0,
  id,
}: SplitHeadingProps) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const node = ref.current;
      if (!node) return;
      const mm = gsap.matchMedia();
      mm.add(FULL_MOTION_QUERY, () => {
        let split: SplitText | undefined;
        const run = () => {
          split = SplitText.create(node, {
            type: 'lines',
            mask: 'lines',
            linesClass: 'mk-split-line',
            autoSplit: true,
            onSplit(self) {
              return gsap.from(self.lines, {
                yPercent: 110,
                rotate: 2,
                duration: 1.25,
                ease: EASE_OUT,
                stagger: 0.09,
                delay,
                scrollTrigger: onScroll
                  ? { trigger: node, start: 'top 85%', once: true }
                  : undefined,
              });
            },
          });
          node.dataset.split = 'ready';
        };
        if (document.fonts?.status === 'loaded') run();
        else void document.fonts.ready.then(run);
        return () => split?.revert();
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <Tag ref={ref} id={id} className={className} data-split="pending">
      {children}
    </Tag>
  );
}
