import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_PREVIEW_COOKIE, readAdminPreviewToken } from '@/lib/adminPreviewCookie';
import { adminHostRoute, requestHost } from '@/lib/adminHost';
import { isHiddenFromPlayers, isNavGatedPath } from '@/lib/navGate';
import { BUNDLED_SITE_CHROME, chromeShell } from '@/lib/siteChrome';
import { isDevEnvironment, SITE_INDEXABLE } from '@/lib/site';

const chromeGate = chromeShell(BUNDLED_SITE_CHROME);

function apiBase(): string {
  return (
    process.env.API_REWRITE_TARGET ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:4000'
  ).replace(/\/$/, '');
}

const ADMIN_CACHE_TTL_MS = 30_000;
const adminCache = new Map<string, { at: number; ok: boolean }>();

/** Confirm the preview cookie belongs to a superadmin. A forged cookie is not enough. */
async function verifiedSuperAdmin(token: string): Promise<boolean> {
  const hit = adminCache.get(token);
  if (hit && Date.now() - hit.at < ADMIN_CACHE_TTL_MS) return hit.ok;
  let ok = false;
  try {
    const res = await fetch(`${apiBase()}/api/me`, {
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      const body = (await res.json()) as { isSuperAdmin?: unknown };
      ok = body.isSuperAdmin === true;
    }
  } catch {
    return hit?.ok ?? false;
  }
  if (adminCache.size > 32) adminCache.clear();
  adminCache.set(token, { at: Date.now(), ok });
  return ok;
}

/** Staging (and next dev) must stay out of search, including redirect responses. */
function withStagingRobots(res: NextResponse): NextResponse {
  if (!SITE_INDEXABLE) {
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return res;
}

/** Public origin behind Caddy (`x-forwarded-*`), falling back to the request URL. */
function publicOrigin(req: NextRequest): string {
  const proto =
    req.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
    req.nextUrl.protocol.replace(':', '') ||
    'https';
  const host = requestHost(req.headers.get('x-forwarded-host'), req.headers.get('host')) || req.nextUrl.host;
  return `${proto}://${host}`;
}

/** Legacy `/play` bookmarks. `mode` is consumed here so `/join` stays a clean URL. */
function playRedirect(req: NextRequest): NextResponse | null {
  if (req.nextUrl.pathname !== '/play') return null;
  const params = new URLSearchParams(req.nextUrl.search);
  const join = params.get('mode') === 'join';
  params.delete('mode');
  const qs = params.toString();
  const path = `${join ? '/join' : '/host'}${qs ? `?${qs}` : ''}`;
  return NextResponse.redirect(`${publicOrigin(req)}${path}`, 308);
}

/**
 * Admin subdomain routing (see lib/adminHost), then admin-hidden lobby sections
 * (site chrome JSON) return 404 for players. Signed-in admins can still open
 * those pages so they can test them.
 *
 * Admin host `/` → `/admin` is handled by next.config `beforeFiles` (not
 * `NextResponse.rewrite`): middleware rewrites are network-proxied when the
 * server binds to `127.0.0.1` behind TLS termination, which 500s with EPROTO.
 */
export async function middleware(req: NextRequest) {
  const host = requestHost(req.headers.get('x-forwarded-host'), req.headers.get('host'));
  const route = adminHostRoute(host, req.nextUrl.pathname, req.nextUrl.search);
  if (route.kind === 'redirect') {
    return withStagingRobots(NextResponse.redirect(route.url, route.permanent ? 308 : 307));
  }
  if (route.kind === 'rewrite') {
    return withStagingRobots(NextResponse.next());
  }

  const play = playRedirect(req);
  if (play) return withStagingRobots(play);

  if (!isNavGatedPath(req.nextUrl.pathname, req.nextUrl.search)) {
    return withStagingRobots(NextResponse.next());
  }
  if (!isHiddenFromPlayers(chromeGate.lobbyNav, chromeGate.gameCatalog, req.nextUrl.pathname, req.nextUrl.search)) {
    return withStagingRobots(NextResponse.next());
  }
  if (isDevEnvironment()) {
    const token = readAdminPreviewToken(req.cookies.get(ADMIN_PREVIEW_COOKIE)?.value);
    if (token && (await verifiedSuperAdmin(token))) return withStagingRobots(NextResponse.next());
  }
  // Keep the rewrite on the Node HTTP server. Caddy sets x-forwarded-proto=https,
  // and an https rewrite target is network-proxied and 500s with EPROTO.
  const notFoundUrl = req.nextUrl.clone();
  notFoundUrl.pathname = '/__not-found';
  notFoundUrl.search = '';
  notFoundUrl.protocol = 'http:';
  return withStagingRobots(NextResponse.rewrite(notFoundUrl));
}

export const config = {
  // Every page path: the admin host must see all of them. Skips Next internals, /api and static files.
  matcher: ['/((?!_next/|api/|.*\\.[^/]+$).*)'],
};
