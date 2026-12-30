import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { ADMIN_PREVIEW_COOKIE, readAdminPreviewToken } from '@/lib/adminPreviewCookie';
import { adminHostRoute, requestHost } from '@/lib/adminHost';
import { isHiddenFromPlayers, isNavGatedPath } from '@/lib/navGate';
import { BUNDLED_SITE_CHROME, chromeShell } from '@/lib/siteChrome';
import { isDevEnvironment } from '@/lib/site';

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
    return NextResponse.redirect(route.url, route.permanent ? 308 : 307);
  }
  if (route.kind === 'rewrite') {
    return NextResponse.next();
  }

  if (!isNavGatedPath(req.nextUrl.pathname, req.nextUrl.search)) return NextResponse.next();
  if (!isHiddenFromPlayers(chromeGate.lobbyNav, chromeGate.gameCatalog, req.nextUrl.pathname, req.nextUrl.search)) {
    return NextResponse.next();
  }
  if (isDevEnvironment()) {
    const token = readAdminPreviewToken(req.cookies.get(ADMIN_PREVIEW_COOKIE)?.value);
    if (token && (await verifiedSuperAdmin(token))) return NextResponse.next();
  }
  // Keep the rewrite on the Node HTTP server. Caddy sets x-forwarded-proto=https,
  // and an https rewrite target is network-proxied and 500s with EPROTO.
  const notFoundUrl = req.nextUrl.clone();
  notFoundUrl.pathname = '/__not-found';
  notFoundUrl.search = '';
  notFoundUrl.protocol = 'http:';
  return NextResponse.rewrite(notFoundUrl);
}

export const config = {
  // Every page path: the admin host must see all of them. Skips Next internals, /api and static files.
  matcher: ['/((?!_next/|api/|.*\\.[^/]+$).*)'],
};
