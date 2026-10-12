import type { MetadataRoute } from 'next';

/**
 * Allow indexing of public marketing and auth entry pages.
 * Disallow authenticated customer app and admin surfaces.
 */
export default function robots(): MetadataRoute.Robots {
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '');

  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/product', '/use-cases', '/how-it-works', '/trust', '/faq', '/login', '/register'],
      disallow: ['/app/', '/admin', '/api/', '/ui-showcase'],
    },
    sitemap: origin ? `${origin}/sitemap.xml` : undefined,
  };
}
