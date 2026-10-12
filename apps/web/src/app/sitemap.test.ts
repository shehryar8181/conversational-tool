import { afterEach, describe, expect, it } from 'vitest';

import sitemap from './sitemap';
import robots from './robots';

describe('marketing SEO routes (M46)', () => {
  afterEach(() => {
    delete process.env.NEXT_PUBLIC_SITE_URL;
  });

  it('sitemap lists only public marketing and auth entry routes', () => {
    const entries = sitemap();
    const urls = entries.map((entry) => entry.url);

    expect(urls).toEqual(
      expect.arrayContaining([
        '/',
        '/product',
        '/use-cases',
        '/how-it-works',
        '/trust',
        '/faq',
        '/login',
        '/register',
      ]),
    );
    expect(urls.some((url) => url.includes('/app'))).toBe(false);
    expect(urls.some((url) => url.includes('/admin'))).toBe(false);
  });

  it('sitemap uses absolute URLs only when SITE_URL is set', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.test/';
    const entries = sitemap();
    expect(entries[0]?.url).toBe('https://example.test');
    expect(entries.find((entry) => entry.url === 'https://example.test/product')).toBeTruthy();
  });

  it('robots disallows authenticated and admin surfaces', () => {
    const result = robots();
    const rules = Array.isArray(result.rules) ? result.rules[0] : result.rules;
    expect(rules?.disallow).toEqual(
      expect.arrayContaining(['/app/', '/admin', '/api/', '/ui-showcase']),
    );
    expect(result.sitemap).toBeUndefined();
  });

  it('robots includes sitemap when SITE_URL is configured', () => {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://example.test';
    const result = robots();
    expect(result.sitemap).toBe('https://example.test/sitemap.xml');
  });
});
