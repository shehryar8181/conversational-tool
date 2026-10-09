import { describe, expect, it } from 'vitest';

import { isAllowedNavigation } from './navigation-policy.js';
import { buildContentSecurityPolicy } from './content-security-policy.js';

describe('navigation and CSP policy', () => {
  it('allows only configured renderer origins', () => {
    expect(isAllowedNavigation('http://localhost:5173/', ['http://localhost:5173'])).toBe(true);
    expect(isAllowedNavigation('file:///app/index.html', ['file:'])).toBe(true);
    expect(isAllowedNavigation('https://example.com', ['http://localhost:5173'])).toBe(false);
    expect(isAllowedNavigation('javascript:alert(1)', ['http://localhost:5173'])).toBe(false);
  });

  it('builds stricter packaged CSP than development CSP', () => {
    const packaged = buildContentSecurityPolicy({ isPackaged: true });
    const development = buildContentSecurityPolicy({
      isPackaged: false,
      rendererDevUrl: 'http://localhost:5173',
    });

    expect(packaged).toContain("script-src 'self'");
    expect(packaged).not.toContain('localhost:5173');
    expect(development).toContain('http://localhost:5173');
    expect(development).toContain('ws://localhost:5173');
  });
});
