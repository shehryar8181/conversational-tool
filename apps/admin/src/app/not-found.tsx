import Link from 'next/link';
import { Compass } from 'lucide-react';

import { Button } from '@project/ui';

import { PublicPanel } from '../components/layout/public-panel';
import { routes } from '../lib/routes/routes';

export default function NotFound() {
  return (
    <PublicPanel icon={Compass} eyebrow="404" title="Page not found">
      <p className="text-center text-sm text-muted-foreground">
        That administration route does not exist.
      </p>
      <Button variant="outline" asChild>
        <Link href={routes.home} className="text-foreground no-underline hover:no-underline">
          Return home
        </Link>
      </Button>
    </PublicPanel>
  );
}
