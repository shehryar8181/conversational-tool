import { CueMark } from '../brand/cue-mark';

export default function Loading() {
  return (
    <div className="grid min-h-[60vh] place-items-center" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3">
        <CueMark className="size-10 animate-pulse" />
        <p className="text-sm text-muted-foreground">Loading…</p>
      </div>
    </div>
  );
}
