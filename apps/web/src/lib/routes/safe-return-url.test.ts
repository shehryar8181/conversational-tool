import { describe, expect, it } from 'vitest';

import { resolveSafeReturnPath, withReturnPath } from './safe-return-url';

describe('resolveSafeReturnPath', () => {
  it('allows relative app paths', () => {
    expect(resolveSafeReturnPath('/app/account')).toBe('/app/account');
    expect(resolveSafeReturnPath('/app/sessions?tab=1')).toBe('/app/sessions?tab=1');
  });

  it('rejects external and unsafe URLs', () => {
    expect(resolveSafeReturnPath('https://evil.example/phish')).toBe('/app');
    expect(resolveSafeReturnPath('//evil.example')).toBe('/app');
    expect(resolveSafeReturnPath('javascript:alert(1)')).toBe('/app');
    expect(resolveSafeReturnPath('\\evil')).toBe('/app');
    expect(resolveSafeReturnPath('app')).toBe('/app');
  });

  it('defaults safely', () => {
    expect(resolveSafeReturnPath(null)).toBe('/app');
    expect(resolveSafeReturnPath('')).toBe('/app');
  });

  it('builds login links with validated next params', () => {
    expect(withReturnPath('/login', '/app/devices')).toBe('/login?next=%2Fapp%2Fdevices');
    expect(withReturnPath('/login', 'https://evil.example')).toBe('/login');
  });
});
