import path from 'node:path';
import { fileURLToPath } from 'node:url';

import type { NextConfig } from 'next';

const appDirectory = path.dirname(fileURLToPath(import.meta.url));
// pnpm can install a second Next for better-auth's peer set. Webpack must
// record client references against this app's copy, or builtin/global-error
// is missing from the React Client Manifest.
const nextPackage = path.join(appDirectory, 'node_modules', 'next');

const apiOrigin = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

function buildContentSecurityPolicy(): string {
  const connectSrc = ["'self'", apiOrigin];
  try {
    const parsed = new URL(apiOrigin);
    if (parsed.protocol === 'https:') {
      connectSrc.push(`wss://${parsed.host}`);
    } else if (parsed.protocol === 'http:') {
      connectSrc.push(`ws://${parsed.host}`);
    }
  } catch {
    // Keep self + raw origin string only.
  }
  // Next.js webpack/turbopack client bundles use eval in development; without
  // 'unsafe-eval' the browser never hydrates and auth forms stay inert.
  const scriptSrc =
    process.env.NODE_ENV === 'production'
      ? "script-src 'self' 'unsafe-inline'"
      : "script-src 'self' 'unsafe-inline' 'unsafe-eval'";
  return [
    "default-src 'self'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    scriptSrc,
    `connect-src ${connectSrc.join(' ')}`,
    'form-action \'self\'',
  ].join('; ');
}

const nextConfig: NextConfig = {
  transpilePackages: ['@project/ui', '@project/types', '@project/validation'],
  // Standalone output for production container images (M55).
  output: 'standalone',
  outputFileTracingRoot: path.join(appDirectory, '../..'),
  // Ensure the browser bundle always receives an absolute API origin.
  // Production deployments must override NEXT_PUBLIC_API_URL.
  env: {
    NEXT_PUBLIC_API_URL: apiOrigin,
  },
  // Protected account pages must not be statically cached across users.
  experimental: {
    staleTimes: {
      dynamic: 0,
    },
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'Content-Security-Policy', value: buildContentSecurityPolicy() },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'no-referrer' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), payment=()',
          },
        ],
      },
    ];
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
