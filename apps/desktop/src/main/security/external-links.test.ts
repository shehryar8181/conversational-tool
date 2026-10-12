import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  shell: {
    openExternal: vi.fn(async () => undefined),
  },
}));

import { shell } from 'electron';

import { openApprovedExternalUrl } from './external-links.js';

describe('external links (M49)', () => {
  it('rejects URLs when no allowlist is provided', async () => {
    await expect(openApprovedExternalUrl('https://example.com')).resolves.toBe(false);
    expect(shell.openExternal).not.toHaveBeenCalled();
  });

  it('opens only allowlisted origins', async () => {
    await expect(
      openApprovedExternalUrl('https://app.example', {
        allowedOrigins: ['https://app.example'],
      }),
    ).resolves.toBe(true);
    await expect(
      openApprovedExternalUrl('https://evil.example', {
        allowedOrigins: ['https://app.example'],
      }),
    ).resolves.toBe(false);
  });
});
