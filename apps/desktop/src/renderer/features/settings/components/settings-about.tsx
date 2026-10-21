import { BRAND } from '../../../brand/brand.js';
import { CueMark } from '../../../brand/cue-mark.js';

export function SettingsAbout({ version }: { readonly version: string }) {
  return (
    <footer className="flex flex-col items-center gap-2 pt-2 pb-3 text-center" aria-label="About">
      <CueMark className="size-9 opacity-90" />
      <div>
        <p className="cue-wordmark text-sm text-foreground">
          {BRAND.name}{' '}
          <span className="font-mono text-[11px] font-normal text-muted-foreground">
            v{version}
          </span>
        </p>
        <p className="text-[11px] text-muted-foreground">{BRAND.tagline}</p>
      </div>
    </footer>
  );
}
