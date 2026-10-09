import Link from 'next/link';

import { routes } from '../lib/routes/routes';

export default function AdminEntryPage() {
  return (
    <main className="public-shell stack">
      <div className="card stack">
        <h1 className="page-title">Internal administration</h1>
        <p className="muted" style={{ margin: 0 }}>
          Restricted to authorized platform operators. Customer accounts without an administrative
          grant cannot enter this application.
        </p>
        <div className="row">
          <Link className="btn" href={routes.login}>
            Sign in
          </Link>
          <Link className="btn btn-secondary" href={routes.admin}>
            Open admin
          </Link>
        </div>
      </div>
    </main>
  );
}
