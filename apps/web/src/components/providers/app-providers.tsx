'use client';

import type { ReactNode } from 'react';

import { ThemeProvider } from '@project/ui';

export function AppProviders({ children }: { children: ReactNode }) {
  return <ThemeProvider defaultTheme="system">{children}</ThemeProvider>;
}
