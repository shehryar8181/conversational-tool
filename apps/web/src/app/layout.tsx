import type { ReactNode } from 'react';
import type { Metadata } from 'next';

import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';

import { AppProviders } from '../components/providers/app-providers';
import { PRODUCT_NAME, productTagline } from '../features/marketing/content/product-claims';
import { THEME_STORAGE_KEY } from '../lib/theme/theme-storage';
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

// Applies the stored or system theme before first paint to avoid a light flash.
const themeBootstrap = `(function(){try{var t=localStorage.getItem('${THEME_STORAGE_KEY}');if(t!=='light'&&t!=='dark'){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}var r=document.documentElement;r.classList.toggle('dark',t==='dark');r.style.colorScheme=t}catch(e){}})()`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootstrap }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
