/** True on local dev (`NODE_ENV !== 'production'`) or the dev deployment (`dev.*` / `localhost`). */
export function isDevServer(env: Record<string, string | undefined> = process.env): boolean {
  if (env.NODE_ENV !== 'production') return true;
  const candidates = [
    env.PUBLIC_WEB_URL,
    ...(env.WEB_ORIGIN ?? '').split(','),
  ]
    .map((s) => s?.trim())
    .filter((s): s is string => Boolean(s));

  for (const raw of candidates) {
    try {
      const host = new URL(raw).hostname.toLowerCase();
      if (host === 'localhost' || host === '127.0.0.1' || host.startsWith('dev.')) {
        return true;
      }
    } catch {
      // ignore malformed URL
    }
  }
  return false;
}
