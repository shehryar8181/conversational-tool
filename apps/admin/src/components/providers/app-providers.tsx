'use client';

import type { ReactNode } from 'react';

import { ThemeProvider } from '@project/ui/theme/theme-provider';

import { THEME_STORAGE_KEY } from '../../lib/theme/theme-storage';

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider defaultTheme="system" enableStorage storageKey={THEME_STORAGE_KEY}>
      {children}
    </ThemeProvider>
  );
}
