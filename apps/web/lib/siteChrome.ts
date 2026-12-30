import {
  DEFAULT_SITE_CHROME,
  normalizeSiteChrome,
  siteChromeGameCatalog,
  siteChromeLobbyNav,
  siteChromeMobileTabBar,
  type SiteChromeConfig,
  type SiteChromeMobileId,
  type SiteChromePage,
  type SiteChromePageKey,
  type SiteChromeSidebarId,
} from '@poker/protocol';
import siteChromeJson from '../../../config/site-chrome.json';

/** Bundled copy of `config/site-chrome.json`. Web chrome reads this file only. */
export const BUNDLED_SITE_CHROME: SiteChromeConfig = normalizeSiteChrome(siteChromeJson);

export function pageHeading(key: SiteChromePageKey, chrome: SiteChromeConfig = BUNDLED_SITE_CHROME): SiteChromePage {
  return chrome.pages[key] ?? DEFAULT_SITE_CHROME.pages[key];
}

export function sidebarLabel(id: SiteChromeSidebarId, chrome: SiteChromeConfig = BUNDLED_SITE_CHROME): string {
  return chrome.sidebar.find((item) => item.id === id)?.label ?? id;
}

export function mobileBarLabel(
  id: SiteChromeMobileId,
  chrome: SiteChromeConfig = BUNDLED_SITE_CHROME,
): { label: string; shortLabel: string } {
  const item = chrome.mobileBottomBar.find((entry) => entry.id === id);
  if (!item) return { label: id, shortLabel: id };
  return { label: item.label, shortLabel: item.shortLabel };
}

export function chromeShell(chrome: SiteChromeConfig = BUNDLED_SITE_CHROME) {
  return {
    lobbyNav: siteChromeLobbyNav(chrome),
    mobileTabBar: siteChromeMobileTabBar(chrome),
    gameCatalog: siteChromeGameCatalog(chrome),
  };
}
