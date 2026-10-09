import path from 'node:path';
import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const desktopRoot = path.dirname(fileURLToPath(import.meta.url));
const uiSrc = path.resolve(desktopRoot, '../../packages/ui/src');

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: [
      {
        find: '@project/ui/globals.css',
        replacement: path.join(uiSrc, 'styles/globals.css'),
      },
      {
        find: '@project/ui',
        replacement: path.join(uiSrc, 'index.ts'),
      },
    ],
  },
  test: {
    root: '.',
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
