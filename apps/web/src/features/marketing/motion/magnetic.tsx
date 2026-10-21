'use client';

import { useRef, type ReactNode } from 'react';

import { gsap, prefersReducedMotion, useGSAP } from './gsap';

/** Pulls its child toward the pointer on fine-pointer devices. */
export function Magnetic({ children, strength = 0.3 }: { children: ReactNode; strength?: number }) {
  const ref = useRef<HTMLSpanElement>(null);

  useGSAP(
    (_context, contextSafe) => {
      const node = ref.current;
      if (!node || !contextSafe || prefersReducedMotion()) return;
      if (!window.matchMedia('(pointer: fine)').matches) return;

      const xTo = gsap.quickTo(node, 'x', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });
      const yTo = gsap.quickTo(node, 'y', { duration: 0.6, ease: 'elastic.out(1, 0.4)' });

      const move = contextSafe((event: PointerEvent) => {
        const rect = node.getBoundingClientRect();
        xTo((event.clientX - (rect.left + rect.width / 2)) * strength);
        yTo((event.clientY - (rect.top + rect.height / 2)) * strength);
      });
      const leave = contextSafe(() => {
        xTo(0);
        yTo(0);
      });

      node.addEventListener('pointermove', move);
      node.addEventListener('pointerleave', leave);
      return () => {
        node.removeEventListener('pointermove', move);
        node.removeEventListener('pointerleave', leave);
      };
    },
    { scope: ref },
  );

  return (
    <span ref={ref} className="mk-magnetic">
      {children}
    </span>
  );
}
