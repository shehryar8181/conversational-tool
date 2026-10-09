import type { ReactNode } from 'react';

import { AppProviders } from '../components/providers/app-providers';
import '../styles/globals.css';

export const metadata = {
  title: 'Internal Administration',
  description: 'Internal administration application',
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
