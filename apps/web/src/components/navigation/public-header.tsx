import { routes } from '../../lib/routes/routes';

export function PublicHeader() {
  return (
    <header className="row" style={{ justifyContent: 'space-between', marginBottom: '1.25rem' }}>
      <a href={routes.home} style={{ fontWeight: 700, color: 'inherit', textDecoration: 'none' }}>
        Conversational Tool
      </a>
      <nav className="row" aria-label="Public">
        <a href={routes.login}>Sign in</a>
        <a href={routes.register}>Create account</a>
      </nav>
    </header>
  );
}
