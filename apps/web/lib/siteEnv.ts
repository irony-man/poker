/**
 * Deployment identity shared by next.config, middleware and app code.
 * Both values come from environment variables only.
 */

export type SiteEnv = 'production' | 'staging';

/** Normalize `NEXT_PUBLIC_SITE_URL` to an origin without a trailing slash. */
export function parseSiteUrl(raw: string | undefined): string {
  const value = raw?.trim() ?? '';
  if (!value) {
    throw new Error('NEXT_PUBLIC_SITE_URL is required (e.g. https://example.com).');
  }
  const url = new URL(value);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`NEXT_PUBLIC_SITE_URL must be an http(s) URL, got "${value}".`);
  }
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

/**
 * Resolve `SITE_ENV`. Unset falls back to Vercel's environment when present,
 * otherwise production builds are indexable and `next dev` / tests are staging.
 */
export function parseSiteEnv(
  raw: string | undefined,
  fallback: { nodeEnv?: string; vercelEnv?: string } = {},
): SiteEnv {
  const value = raw?.trim().toLowerCase() ?? '';
  if (value === 'production' || value === 'staging') return value;
  if (value) {
    throw new Error(`SITE_ENV must be "production" or "staging", got "${raw}".`);
  }
  if (fallback.vercelEnv) return fallback.vercelEnv === 'production' ? 'production' : 'staging';
  return fallback.nodeEnv === 'production' ? 'production' : 'staging';
}
