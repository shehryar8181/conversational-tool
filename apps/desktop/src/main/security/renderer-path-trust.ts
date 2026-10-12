import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Restrict `file:` navigation/IPC trust to the packaged (or built) renderer tree.
 * Rejects arbitrary local HTML that could otherwise inherit privileged preload APIs.
 */
export function isTrustedRendererFileUrl(url: string, rendererRootDir: string): boolean {
  let filePath: string;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'file:') {
      return false;
    }
    filePath = fileURLToPath(parsed);
  } catch {
    return false;
  }

  const normalizedFile = path.normalize(filePath);
  const normalizedRoot = path.normalize(rendererRootDir);
  const rootWithSep = normalizedRoot.endsWith(path.sep)
    ? normalizedRoot
    : `${normalizedRoot}${path.sep}`;

  return normalizedFile === normalizedRoot || normalizedFile.startsWith(rootWithSep);
}

export function resolveRendererRootDir(rendererFilePath: string): string {
  return path.dirname(path.normalize(rendererFilePath));
}
