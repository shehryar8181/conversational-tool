import { describe, expect, it } from 'vitest';

import { resolveSafeReturnPath, withReturnPath } from './safe-return-url';

describe('resolveSafeReturnPath', () => {
  it('allows relative in-app paths', () => {
    expect(resolveSafeReturnPath('/admin')).toBe('/admin');
    expect(resolveSafeReturnPath('/admin?tab=1')).toBe('/admin?tab=1');
  });

  it('rejects external and unsafe URLs', () => {
    expect(resolveSafeReturnPath('https://evil.example')).toBe('/admin');
    expect(resolveSafeReturnPath('//evil.example')).toBe('/admin');
    expect(resolveSafeReturnPath('javascript:alert(1)')).toBe('/admin');
    expect(resolveSafeReturnPath('\\evil')).toBe('/admin');
    expect(resolveSafeReturnPath('/%2f%2fevil.example')).toBe('/admin');
  });

  it('defaults safely', () => {
    expect(resolveSafeReturnPath(null)).toBe('/admin');
    expect(resolveSafeReturnPath('')).toBe('/admin');
  });
});

describe('withReturnPath', () => {
  it('omits default return path', () => {
    expect(withReturnPath('/login', '/admin')).toBe('/login');
  });

  it('embeds validated return path', () => {
    expect(withReturnPath('/login', '/admin?x=1')).toBe('/login?next=%2Fadmin%3Fx%3D1');
  });
});
