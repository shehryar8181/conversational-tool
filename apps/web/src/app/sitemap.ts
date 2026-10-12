import type { MetadataRoute } from 'next';

import { routes } from '../lib/routes/routes';

/**
 * Public marketing + auth entry routes only.
 * Authenticated `/app/*` and admin routes are intentionally excluded.
 * Absolute URLs require NEXT_PUBLIC_SITE_URL; otherwise relative paths are omitted
 * from absolute sitemap entries by falling back to a documented unset origin.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const origin = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, '');
  const paths = [
    routes.home,
    routes.product,
    routes.useCases,
    routes.howItWorks,
    routes.trust,
    routes.faq,
    routes.login,
    routes.register,
  ] as const;

  const lastModified = new Date();

  if (!origin) {
    // Next.js still accepts path-only entries in some hosts; prefer absolute when configured.
    return paths.map((path) => ({
      url: path === '/' ? '/' : path,
      lastModified,
    }));
  }

  return paths.map((path) => ({
    url: path === '/' ? origin : `${origin}${path}`,
    lastModified,
  }));
}
