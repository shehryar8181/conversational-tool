import { Activity, KeyRound, ScrollText, type LucideIcon } from 'lucide-react';

import { BRAND } from '../../../brand/brand';
import { CueMark } from '../../../brand/cue-mark';

const HIGHLIGHTS: readonly { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: KeyRound,
    title: 'Role-scoped access',
    body: 'Permissions resolve server-side on every request.',
  },
  {
    icon: ScrollText,
    title: 'Append-only audit',
    body: 'Every administrative action leaves a durable trail.',
  },
  {
    icon: Activity,
    title: 'Honest analytics',
    body: 'Missing measurements are never reported as zero.',
  },
];

const BARS = [38, 52, 44, 63, 58, 72, 66, 81, 74, 88, 79, 94];

/** Brand panel beside the sign-in form (large screens only). */
export function AuthShowcase() {
  return (
    <aside className="auth-showcase" aria-hidden="true">
      <div className="auth-orbit">
        <span />
        <span />
      </div>

      <div className="flex items-center gap-3">
        <CueMark className="size-10 drop-shadow-[0_10px_24px_rgba(109,91,255,0.6)]" />
        <div className="leading-tight">
          <p className="text-lg font-semibold tracking-[-0.03em]">{BRAND.name}</p>
          <p className="text-[11px] tracking-[0.16em] text-white/60 uppercase">Console</p>
        </div>
      </div>

      <div className="my-auto max-w-lg py-12">
        <p className="mb-4 text-xs font-semibold tracking-[0.18em] text-[oklch(0.85_0.13_200)] uppercase">
          Operator console
        </p>
        <h2 className="text-5xl leading-[1.05] font-semibold tracking-[-0.045em]">
          Run Cue with
          <br />
          <span className="bg-[linear-gradient(120deg,#C4B5FD,#818CF8_45%,#67E8F9)] bg-clip-text text-transparent">
            calm precision.
          </span>
        </h2>
        <p className="mt-5 max-w-md text-[15px] leading-relaxed text-white/65">
          People, prompts, models and usage — one quiet place to keep every conversation copilot
          healthy.
        </p>

        <div className="auth-glass mt-10 max-w-sm p-4">
          <div className="flex items-center justify-between text-xs text-white/60">
            <span>Provider attempts · 12h</span>
            <span className="inline-flex items-center gap-1.5 text-[oklch(0.82_0.15_165)]">
              <span className="size-1.5 rounded-full bg-current" />
              Healthy
            </span>
          </div>
          <div className="mt-3 flex h-16 items-end gap-1">
            {BARS.map((height, index) => (
              <span
                key={index}
                className="flex-1 rounded-t-[4px] bg-[linear-gradient(to_top,rgba(109,91,255,0.35),#A78BFA)]"
                style={{ height: `${height}%`, opacity: 0.55 + index * 0.035 }}
              />
            ))}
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
