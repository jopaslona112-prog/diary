/**
 * Resolves a public/ asset path against Vite's configured BASE_URL so assets load
 * reliably on root domains ('/') and GitHub Pages subpaths ('/<repo-name>/').
 */
export function resolvePublicAssetUrl(assetPath: string): string {
  const base =
    (typeof import.meta !== 'undefined' &&
      (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) ||
    '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${assetPath.replace(/^\/+/, '')}`;
}
