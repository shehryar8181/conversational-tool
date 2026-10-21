import { useId } from 'react';

import { cn } from '@project/ui';

export interface CueMarkProps {
  readonly className?: string;
  /** `tile` renders the full-color app tile; `glyph` renders the bare mark in `currentColor`. */
  readonly variant?: 'tile' | 'glyph';
  readonly title?: string;
}

/**
 * The Cue mark: an open speech arc with a signal dot resting in the gap —
 * the moment the right words arrive.
 */
export function CueMark({ className, variant = 'tile', title }: CueMarkProps) {
  const id = useId().replace(/:/g, '');
  const fill = `cue-fill-${id}`;
  const shine = `cue-shine-${id}`;
  const labelled = Boolean(title);

  if (variant === 'glyph') {
    return (
      <svg
        viewBox="0 0 32 32"
        className={cn('size-4', className)}
        role={labelled ? 'img' : undefined}
        aria-hidden={labelled ? undefined : true}
        aria-label={title}
      >
        <path
          d="M22.14 11.7A7.5 7.5 0 1 0 22.14 20.3"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.4"
          strokeLinecap="round"
        />
        <circle cx="24.4" cy="16" r="2.1" fill="currentColor" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 32 32"
      className={cn('size-7', className)}
      role={labelled ? 'img' : undefined}
      aria-hidden={labelled ? undefined : true}
      aria-label={title}
    >
      <defs>
        <linearGradient id={fill} x1="2" y1="2" x2="30" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#A78BFA" />
          <stop offset="0.48" stopColor="#6D5BFF" />
          <stop offset="1" stopColor="#22D3EE" />
        </linearGradient>
        <radialGradient id={shine} cx="0.3" cy="0.15" r="0.75">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.45" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill={`url(#${fill})`} />
      <rect width="32" height="32" rx="9" fill={`url(#${shine})`} />
      <rect
        x="0.5"
        y="0.5"
        width="31"
        height="31"
        rx="8.5"
        fill="none"
        stroke="#FFFFFF"
        strokeOpacity="0.22"
      />
      <path
        d="M22.14 11.7A7.5 7.5 0 1 0 22.14 20.3"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
      <circle cx="24.4" cy="16" r="2" fill="#FFFFFF" />
    </svg>
  );
}
