import type { ReactNode } from 'react';

import '../styles/globals.css';

export const metadata = {
  title: 'Admin Application',
  description: 'Internal administration application foundation',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
