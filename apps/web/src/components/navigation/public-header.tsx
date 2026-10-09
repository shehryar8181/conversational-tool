import { buttonVariants, cn } from '@project/ui';

import { routes } from '../../lib/routes/routes';

export function PublicHeader() {
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
      <a href={routes.home} className="font-bold text-foreground no-underline hover:no-underline">
        Conversational Tool
      </a>
      <nav className="flex flex-wrap items-center gap-3" aria-label="Public">
        <a href={routes.login} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }))}>
          Sign in
        </a>
        <a
          href={routes.register}
          className={cn(buttonVariants({ variant: 'outline', size: 'sm' }))}
        >
          Create account
        </a>
      </nav>
    </header>
  );
}
