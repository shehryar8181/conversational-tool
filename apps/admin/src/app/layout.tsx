import type { ReactNode } from 'react';

import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';

import { BRAND } from '../brand/brand';
import { AppProviders } from '../components/providers/app-providers';
import { THEME_STORAGE_KEY } from '../lib/theme/theme-storage';
import '../styles/globals.css';

export const metadata = {
  title: { default: BRAND.product, template: `%s · ${BRAND.product}` },
  description: BRAND.descriptor,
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
