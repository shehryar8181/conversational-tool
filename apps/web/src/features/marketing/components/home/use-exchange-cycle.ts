'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

import type { MockStage } from '../cue-window-mock';

export type Exchange = { heard: string; answer: string; mode: string };

const HOLD_MS: Record<MockStage, (exchange: Exchange) => number> = {
  idle: () => 700,
  listen: (exchange) => (exchange.heard.length / 30) * 1000 + 700,
  understand: () => 1100,
  suggest: (exchange) => (exchange.answer.length / 60) * 1000 + 900,
  speak: () => 2800,
};

const NEXT: Record<MockStage, MockStage> = {
  idle: 'listen',
  listen: 'understand',
  understand: 'suggest',
  suggest: 'speak',
  speak: 'idle',
};

/** Loops a list of exchanges through every window stage while the target is on screen. */
export function useExchangeCycle(
  exchanges: readonly Exchange[],
  target: RefObject<Element | null>,
) {
  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<MockStage>('idle');
  const [visible, setVisible] = useState(true);
  const reduced = useRef(false);

  useEffect(() => {
    reduced.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced.current) setStage('speak');
    const node = target.current;
    if (!node) return;
    const observer = new IntersectionObserver(([entry]) =>
      setVisible(Boolean(entry?.isIntersecting)),
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [target]);

  useEffect(() => {
    if (!visible || reduced.current) return;
    const exchange = exchanges[index];
    if (!exchange) return;
    const timer = window.setTimeout(() => {
      const next = NEXT[stage];
      if (next === 'idle') setIndex((value) => (value + 1) % exchanges.length);
      setStage(next);
    }, HOLD_MS[stage](exchange));
    return () => window.clearTimeout(timer);
  }, [stage, index, visible, exchanges]);

  return { exchange: exchanges[index] ?? exchanges[0]!, stage, index };
}
