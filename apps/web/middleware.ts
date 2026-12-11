import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import {
  normalizeGameCatalog,
  normalizeLobbyNavConfig,
  type GameCatalogConfig,
  type LobbyNavConfig,
} from '@poker/protocol';
import { ADMIN_PREVIEW_COOKIE, readAdminPreviewToken } from '@/lib/adminPreviewCookie';
import { adminHostRoute, requestHost } from '@/lib/adminHost';
import { isHiddenFromPlayers, isNavGatedPath } from '@/lib/navGate';
import { isDevEnvironment } from '@/lib/site';

const NAV_CACHE_TTL_MS = 30_000;

type NavGate = { nav: LobbyNavConfig; games: GameCatalogConfig };

let navCache: { at: number; gate: NavGate } | null = null;
let navInflight: Promise<NavGate | null> | null = null;

function apiBase(): string {
  return (
    process.env.API_REWRITE_TARGET ||
    process.env.NEXT_PUBLIC_API_URL ||
    'http://localhost:4000'
  ).replace(/\/$/, '');
}

/** Last config that loaded, or null if the API has never answered (fail open). */
async function loadNavGate(): Promise<NavGate | null> {
  if (navCache && Date.now() - navCache.at < NAV_CACHE_TTL_MS) return navCache.gate;
  if (navInflight) return navInflight;
  navInflight = (async () => {
    try {
      const res = await fetch(`${apiBase()}/api/site/nav`, {
        cache: 'no-store',
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) return navCache?.gate ?? null;
      const body = (await res.json()) as { items?: unknown; games?: unknown };
      const gate = {
        nav: normalizeLobbyNavConfig(body.items),
        games: normalizeGameCatalog(body.games),
      };
      navCache = { at: Date.now(), gate };
      return gate;
    } catch {
      return navCache?.gate ?? null;
    }
  })().finally(() => {
    navInflight = null;
  });
  return navInflight;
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
 * (Admin → Sidebar) return 404 for players. Signed-in admins can still open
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
  const gate = await loadNavGate();
  if (!gate) return NextResponse.next();
  if (!isHiddenFromPlayers(gate.nav, gate.games, req.nextUrl.pathname, req.nextUrl.search)) {
    return NextResponse.next();
  }
  if (isDevEnvironment()) {
    const token = readAdminPreviewToken(req.cookies.get(ADMIN_PREVIEW_COOKIE)?.value);
    if (token && (await verifiedSuperAdmin(token))) return NextResponse.next();
  }
  return NextResponse.rewrite(new URL('/__not-found', req.url));
}

export const config = {
  // Every page path: the admin host must see all of them. Skips Next internals, /api and static files.
  matcher: ['/((?!_next/|api/|.*\\.[^/]+$).*)'],
};
