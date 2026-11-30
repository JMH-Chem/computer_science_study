/** Matches absolute URLs with a scheme (https:, mailto:, ...) and protocol-relative URLs. */
const EXTERNAL = /^([a-zA-Z][a-zA-Z0-9+.-]*:|\/\/)/;

/**
 * Pure helper: join a base path and a site-internal path with exactly one slash between them.
 * External URLs and `#anchors` are returned unchanged.
 */
export function joinBase(base: string, path: string): string {
  if (EXTERNAL.test(path) || path.startsWith('#')) return path;
  const b = base.replace(/\/+$/, '');
  const p = path.replace(/^\/+/, '');
  if (p === '') return b === '' ? '/' : `${b}/`;
  return `${b}/${p}`;
}

/** Prefix a site-internal path with the configured Astro `base` (import.meta.env.BASE_URL). */
export function withBase(path: string): string {
  return joinBase(import.meta.env.BASE_URL ?? '/', path);
}
