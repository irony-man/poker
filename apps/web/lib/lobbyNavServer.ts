import type { GameCatalogConfig, LobbyNavConfig } from '@poker/protocol';
import { BUNDLED_SITE_CHROME, chromeShell } from '@/lib/siteChrome';

export type SiteNav = { lobbyNav: LobbyNavConfig; games: GameCatalogConfig };

/** Sidebar + game visibility from `config/site-chrome.json`. */
export function fetchSiteNav(): SiteNav {
  const shell = chromeShell(BUNDLED_SITE_CHROME);
  return { lobbyNav: shell.lobbyNav, games: shell.gameCatalog };
}

/** Sidebar config from `config/site-chrome.json`. */
export function fetchLobbyNav(): LobbyNavConfig {
  return fetchSiteNav().lobbyNav;
}
