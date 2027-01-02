import type { PublicSitePayload } from '@/lib/api/site';
import { serverApiBase } from '@/lib/legal';

export const SITE_REVALIDATE_SECONDS = 300;

/** Server-side fetch of public site config; empty object on failure. */
export async function fetchPublicSiteServer(
  revalidateSeconds = SITE_REVALIDATE_SECONDS,
): Promise<Partial<PublicSitePayload>> {
  try {
    const res = await fetch(`${serverApiBase()}/api/site`, {
      next: { revalidate: revalidateSeconds },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return {};
    return (await res.json()) as PublicSitePayload;
  } catch {
    return {};
  }
}

/** Server-side GET of a public API route for ISR snapshots; null on failure. */
export async function fetchPublicApiServer<T>(path: string, revalidateSeconds: number): Promise<T | null> {
  try {
    const res = await fetch(`${serverApiBase()}${path}`, {
      next: { revalidate: revalidateSeconds },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
