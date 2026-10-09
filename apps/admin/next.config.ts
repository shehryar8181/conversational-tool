import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@project/ui', '@project/types', '@project/validation'],
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001',
  },
  experimental: {
    staleTimes: {
      dynamic: 0,
    },
  },
};

export default nextConfig;
