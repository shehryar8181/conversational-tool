import Link from 'next/link';
import { ArrowRight, LockKeyhole } from 'lucide-react';

import { Button } from '@project/ui';

import { PublicPanel } from '../components/layout/public-panel';
import { routes } from '../lib/routes/routes';

export default function AdminEntryPage() {
  return (
    <PublicPanel icon={LockKeyhole} eyebrow="Operators only" title="Internal administration">
      <p className="text-center text-sm leading-relaxed text-muted-foreground">
        Restricted to authorized platform operators. Customer accounts without an administrative
        grant cannot enter this application.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Button asChild>
          <Link href={routes.login} className="text-white no-underline hover:no-underline">
            Sign in
            <ArrowRight aria-hidden="true" />
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link href={routes.admin} className="text-foreground no-underline hover:no-underline">
            Open admin
          </Link>
        </Button>
      </div>
    </PublicPanel>
  );
}
