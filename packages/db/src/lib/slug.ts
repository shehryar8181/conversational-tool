/**
 * Deterministic URL-safe slug helper for workspaces.
 * Not a full uniqueness service — callers must handle collisions.
 */
export function toWorkspaceSlug(input: string): string {
  const slug = input
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

  return slug.length > 0 ? slug : 'workspace';
}
