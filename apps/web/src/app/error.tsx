'use client';

export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="public-shell">
      <div className="card stack">
        <h1 className="page-title">Something went wrong</h1>
        <p className="muted" style={{ margin: 0 }}>
          An unexpected error occurred. Please try again.
        </p>
        <button className="btn" type="button" onClick={reset}>
          Try again
        </button>
      </div>
    </div>
  );
}
