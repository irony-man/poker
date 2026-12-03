import {
  DEFAULT_GAME_CATALOG,
  DEFAULT_LOBBY_NAV,
  normalizeGameCatalog,
  normalizeLobbyNavConfig,
  type GameCatalogConfig,
  type LobbyNavConfig,
} from '@poker/protocol';
import { serverApiBase } from '@/lib/legal';

export type SiteNav = { lobbyNav: LobbyNavConfig; games: GameCatalogConfig };

/** Server-side fetch of sidebar + game visibility; falls back to the defaults. */
export async function fetchSiteNav(revalidateSeconds = 300): Promise<SiteNav> {
  try {
    const res = await fetch(`${serverApiBase()}/api/site/nav`, {
      next: { revalidate: revalidateSeconds },
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) {
      return { lobbyNav: DEFAULT_LOBBY_NAV, games: DEFAULT_GAME_CATALOG };
    }
    const body = (await res.json()) as { items?: unknown; games?: unknown };
    return {
      lobbyNav: normalizeLobbyNavConfig(body.items),
      games: normalizeGameCatalog(body.games),
    };
  } catch {
    return { lobbyNav: DEFAULT_LOBBY_NAV, games: DEFAULT_GAME_CATALOG };
  }
}

/** Server-side fetch of the admin sidebar config; falls back to the defaults. */
export async function fetchLobbyNav(revalidateSeconds = 300): Promise<LobbyNavConfig> {
  const { lobbyNav } = await fetchSiteNav(revalidateSeconds);
  return lobbyNav;
}
