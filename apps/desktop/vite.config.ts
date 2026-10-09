import path from 'node:path';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const desktopRoot = path.dirname(fileURLToPath(import.meta.url));
const uiSrc = path.resolve(desktopRoot, '../../packages/ui/src');
const realtimeSrc = path.resolve(desktopRoot, '../../packages/realtime/src');

export default defineConfig({
  root: 'src/renderer',
  base: './',
  plugins: [react(), tailwindcss()],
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
      {
        find: '@project/realtime/browser',
        replacement: path.join(realtimeSrc, 'browser.ts'),
      },
    ],
  },
  build: {
    outDir: '../../dist/renderer',
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    strictPort: true,
  },
});
