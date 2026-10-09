import Link from 'next/link';

import { routes } from '../lib/routes/routes';

export default function NotFound() {
  return (
    <main className="public-shell stack">
      <div className="card stack">
        <h1 className="page-title">Page not found</h1>
        <p className="muted" style={{ margin: 0 }}>
          That administration route does not exist.
        </p>
        <Link href={routes.home}>Return home</Link>
      </div>
    </main>
  );
}
