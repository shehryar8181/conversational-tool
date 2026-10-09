import { Button, Card, CardContent, CardHeader, CardTitle } from '@project/ui';

import { routes } from '../lib/routes/routes';

export default function NotFoundPage() {
  return (
    <div className="public-shell">
      <Card>
        <CardHeader>
          <CardTitle className="text-2xl tracking-tight">Page not found</CardTitle>
        </CardHeader>
        <CardContent>
          <Button variant="outline" asChild>
            <a href={routes.home}>Return home</a>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
