'use client';

import type { ReactNode } from 'react';

import { ThemeProvider } from '@project/ui/theme/theme-provider';

export function AppProviders({ children }: { children: ReactNode }) {
  return <ThemeProvider defaultTheme="system">{children}</ThemeProvider>;
}
