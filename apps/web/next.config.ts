import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@project/ui', '@project/types', '@project/validation'],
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
};

export default nextConfig;
