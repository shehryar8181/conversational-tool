import type { ReactNode } from 'react';
import type { Metadata } from 'next';

import { AppProviders } from '../components/providers/app-providers';
import { PRODUCT_NAME, productTagline } from '../features/marketing/content/product-claims';
import '../styles/globals.css';

const siteOrigin = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '');

export const metadata: Metadata = {
  ...(siteOrigin ? { metadataBase: new URL(siteOrigin) } : {}),
  title: {
    default: PRODUCT_NAME,
    template: `%s · ${PRODUCT_NAME}`,
  },
  description: productTagline,
  openGraph: {
    title: PRODUCT_NAME,
    description: productTagline,
    type: 'website',
  },
  twitter: {
    card: 'summary',
    title: PRODUCT_NAME,
    description: productTagline,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
