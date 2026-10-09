import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { NextConfig } from 'next';

const appDirectory = path.dirname(fileURLToPath(import.meta.url));
// pnpm can install a second Next for better-auth's peer set. Webpack must
// record client references against this app's copy, or builtin/global-error
// is missing from the React Client Manifest.
const nextPackage = path.join(appDirectory, 'node_modules', 'next');

const nextConfig: NextConfig = {
  transpilePackages: ['@project/ui', '@project/types', '@project/validation'],
  outputFileTracingRoot: path.join(appDirectory, '../..'),
  // Ensure the browser bundle always receives an absolute API origin.
  // Production deployments must override NEXT_PUBLIC_API_URL.
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001',
  },
  // Protected account pages must not be statically cached across users.
  experimental: {
    staleTimes: {
      dynamic: 0,
    },
  },
  webpack: (config) => {
    const alias = config.resolve?.alias;
    if (alias && !Array.isArray(alias)) {
      config.resolve!.alias = {
        ...alias,
        next: nextPackage,
      };
    }
    return config;
  },
};

export default nextConfig;
