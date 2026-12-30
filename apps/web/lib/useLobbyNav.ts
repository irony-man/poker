import {
  isLobbyNavVisible,
  type GameCatalogConfig,
  type LobbyNavConfig,
  type LobbyNavId,
  type MobileTabBarConfig,
  type SiteChromeConfig,
} from '@poker/protocol';
import { BUNDLED_SITE_CHROME, chromeShell } from '@/lib/siteChrome';

const shell = chromeShell(BUNDLED_SITE_CHROME);

/** Sidebar order, labels, and access from `config/site-chrome.json`. */
export function useLobbyNav(): LobbyNavConfig {
  return shell.lobbyNav;
}

export function useLobbyNavVisible(id: LobbyNavId): boolean {
  return isLobbyNavVisible(useLobbyNav(), id);
}

/** Mobile tab-bar shortcuts from `config/site-chrome.json`. */
export function useMobileTabBar(): MobileTabBarConfig {
  return shell.mobileTabBar;
}

/** Game catalog access from `config/site-chrome.json`. */
export function useGameCatalog(): GameCatalogConfig {
  return shell.gameCatalog;
}

export function useSiteChrome(): SiteChromeConfig {
  return BUNDLED_SITE_CHROME;
}
