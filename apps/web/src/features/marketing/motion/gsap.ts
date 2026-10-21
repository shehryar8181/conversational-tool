'use client';

import { useGSAP } from '@gsap/react';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';

if (typeof window !== 'undefined') {
  gsap.registerPlugin(useGSAP, ScrollTrigger, SplitText);
}

export const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
export const FULL_MOTION_QUERY = '(prefers-reduced-motion: no-preference)';

export const EASE_OUT = 'expo.out';
export const EASE_IN_OUT = 'power3.inOut';

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

export { gsap, ScrollTrigger, SplitText, useGSAP };
