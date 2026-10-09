import type { ReactNode } from 'react';

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card">
      <h2 className="page-title" style={{ fontSize: '1.2rem' }}>
        {title}
      </h2>
      {children ? (
        <div className="muted" style={{ marginTop: '0.5rem' }}>
          {children}
        </div>
      ) : null}
    </div>
  );
}
