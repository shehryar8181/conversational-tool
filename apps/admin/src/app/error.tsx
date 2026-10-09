'use client';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="public-shell">
      <div className="card stack">
        <h1 className="page-title">Something went wrong</h1>
        <p className="muted" style={{ margin: 0 }}>
          An unexpected error occurred. Please try again.
        </p>
        <button type="button" className="btn" onClick={reset}>
          Try again
        </button>
        {error.digest ? (
          <p className="muted" style={{ margin: 0, fontSize: '0.85rem' }}>
            Reference: {error.digest}
          </p>
        ) : null}
      </div>
    </main>
  );
}
