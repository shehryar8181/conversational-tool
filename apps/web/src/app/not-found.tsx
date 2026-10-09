import { routes } from '../lib/routes/routes';

export default function NotFoundPage() {
  return (
    <div className="public-shell">
      <div className="card stack">
        <h1 className="page-title">Page not found</h1>
        <a href={routes.home}>Return home</a>
      </div>
    </div>
  );
}
