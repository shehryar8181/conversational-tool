import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { describe, expect, it } from 'vitest';

import { isTrustedRendererFileUrl, resolveRendererRootDir } from './renderer-path-trust.js';

describe('renderer path trust (M49)', () => {
  const root = path.join('C:', 'app', 'dist', 'renderer');
  const indexHtml = path.join(root, 'index.html');
  const asset = path.join(root, 'assets', 'index.js');

  it('accepts files under the renderer root', () => {
    expect(isTrustedRendererFileUrl(pathToFileURL(indexHtml).href, root)).toBe(true);
    expect(isTrustedRendererFileUrl(pathToFileURL(asset).href, root)).toBe(true);
  });

  it('rejects file URLs outside the renderer root', () => {
    const other = path.join('C:', 'Windows', 'Temp', 'evil.html');
    expect(isTrustedRendererFileUrl(pathToFileURL(other).href, root)).toBe(false);
    expect(
      isTrustedRendererFileUrl(pathToFileURL(path.join('C:', 'app', 'dist', 'secrets.html')).href, root),
    ).toBe(false);
  });

  it('rejects non-file URLs', () => {
    expect(isTrustedRendererFileUrl('https://example.com', root)).toBe(false);
  });

  it('resolves renderer root from the index.html path', () => {
    expect(resolveRendererRootDir(indexHtml)).toBe(root);
  });
});
