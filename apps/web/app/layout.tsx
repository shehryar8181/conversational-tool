import type { ReactNode } from 'react';

import '../styles/globals.css';

export const metadata = {
  title: 'Web Application',
  description: 'Customer-facing web application foundation',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
