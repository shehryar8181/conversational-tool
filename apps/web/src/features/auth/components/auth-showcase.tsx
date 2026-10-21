import { Hand, Sparkles, ToggleLeft, type LucideIcon } from 'lucide-react';

import { BRAND } from '../../../brand/brand';

const HIGHLIGHTS: readonly { icon: LucideIcon; title: string; body: string }[] = [
  { icon: Hand, title: 'You start capture', body: 'Microphone and screen only when you say so.' },
  {
    icon: Sparkles,
    title: 'You choose the words',
    body: 'Suggestions to review — never autopilot.',
  },
  {
    icon: ToggleLeft,
    title: 'Opt-in context',
    body: 'Personalization stays off until you enable it.',
  },
];

/** Brand panel beside the auth forms (large screens only). */
export function AuthShowcase() {
  return (
    <aside className="auth-showcase" aria-hidden="true">
      <div className="auth-orbit">
        <span />
        <span />
      </div>

      <p className="text-xs font-semibold tracking-[0.18em] text-[oklch(0.85_0.13_200)] uppercase">
        {BRAND.descriptor}
      </p>

      <div className="my-auto max-w-lg py-12">
        <h2 className="text-5xl leading-[1.04] font-semibold tracking-[-0.045em]">
          Prepared for the
          <br />
          <span className="bg-[linear-gradient(120deg,#C4B5FD,#818CF8_45%,#67E8F9)] bg-clip-text text-transparent">
            moments that matter.
          </span>
        </h2>
        <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/65">
          Follow the conversation, review a suggested reply, and say it your way. {BRAND.tagline}
        </p>

        <div className="auth-glass mt-10 max-w-md p-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#c4b5fd] uppercase">
            <Sparkles className="size-3.5" />
            Suggested reply
          </p>
          <p className="mt-2 text-sm leading-relaxed text-white/85">
            “I’d start with the outcome we were aiming for, then walk through the trade-off I made
            and what I learned from it.”
          </p>
          <div className="mt-3 flex gap-1.5">
            <span className="h-1 flex-1 rounded-full bg-[linear-gradient(90deg,#A78BFA,#22D3EE)]" />
            <span className="h-1 w-8 rounded-full bg-white/15" />
            <span className="h-1 w-5 rounded-full bg-white/15" />
          </div>
        </div>
      </div>

      <ul className="m-0 grid list-none gap-3 p-0 xl:grid-cols-3">
        {HIGHLIGHTS.map(({ icon: Icon, title, body }) => (
          <li key={title} className="auth-glass p-4">
            <Icon className="mb-3 size-4 text-[oklch(0.85_0.13_200)]" />
            <p className="text-sm font-medium">{title}</p>
            <p className="mt-1 text-xs leading-relaxed text-white/55">{body}</p>
          </li>
        ))}
      </ul>
    </aside>
  );
}
