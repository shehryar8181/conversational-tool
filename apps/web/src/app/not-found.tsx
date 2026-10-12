import Link from 'next/link';

import { Button, Card, CardContent, CardHeader, CardTitle } from '@project/ui';

import { MarketingFooter } from '../features/marketing/components/marketing-footer';
import { MarketingHeader } from '../features/marketing/components/marketing-header';
import { PRODUCT_NAME } from '../features/marketing/content/product-claims';
import { routes } from '../lib/routes/routes';

export default function NotFoundPage() {
  return (
    <div className="marketing-shell flex min-h-screen flex-col bg-background text-foreground">
      <MarketingHeader />
      <main className="mx-auto flex w-full max-w-lg flex-1 items-center px-4 py-16">
        <Card className="w-full shadow-none">
          <CardHeader>
            <CardTitle className="text-2xl tracking-tight">Page not found</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">
              That address is not part of the {PRODUCT_NAME} public site.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button asChild>
                <Link href={routes.home}>Return home</Link>
              </Button>
              <Button variant="outline" asChild>
                <Link href={routes.product}>Product</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
      <MarketingFooter />
    </div>
  );
}
