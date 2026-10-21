'use client';

import { useRef, type ElementType, type ReactNode } from 'react';

import { EASE_OUT, FULL_MOTION_QUERY, gsap, useGSAP } from './gsap';

type RevealProps = {
  as?: ElementType;
  children: ReactNode;
  className?: string;
  /** Animate direct children one after another instead of the wrapper as a whole. */
  stagger?: number;
  y?: number;
  delay?: number;
  immediate?: boolean;
} & Record<string, unknown>;

export function Reveal({
  as: Tag = 'div',
  children,
  className,
  stagger,
  y = 48,
  delay = 0,
  immediate = false,
  ...rest
}: RevealProps) {
  const ref = useRef<HTMLElement>(null);

  useGSAP(
    () => {
      const node = ref.current;
      if (!node) return;
      const mm = gsap.matchMedia();
      mm.add(FULL_MOTION_QUERY, () => {
        const targets = stagger ? Array.from(node.children) : node;
        gsap.from(targets, {
          y,
          autoAlpha: 0,
          duration: 1.1,
          ease: EASE_OUT,
          delay,
          stagger: stagger ?? 0,
          scrollTrigger: immediate ? undefined : { trigger: node, start: 'top 88%', once: true },
        });
      });
      return () => mm.revert();
    },
    { scope: ref },
  );

  return (
    <Tag ref={ref} className={className} {...rest}>
      {children}
    </Tag>
  );
}
