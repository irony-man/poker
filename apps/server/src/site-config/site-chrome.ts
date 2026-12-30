import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SITE_CHROME,
  normalizeSiteChrome,
  siteChromeGameCatalog,
  siteChromeLobbyNav,
  siteChromeMobileTabBar,
  type GameCatalogConfig,
  type LobbyNavConfig,
  type MobileTabBarConfig,
  type SiteChromeConfig,
} from '@poker/protocol';

let cached: { path: string; mtimeMs: number; chrome: SiteChromeConfig } | null = null;

function candidatePaths(): string[] {
  const fromEnv = process.env.SITE_CHROME_PATH?.trim();
  const cwd = process.cwd();
  return [
    ...(fromEnv ? [path.resolve(fromEnv)] : []),
    path.resolve(cwd, 'config/site-chrome.json'),
    path.resolve(cwd, '../config/site-chrome.json'),
    path.resolve(cwd, '../../config/site-chrome.json'),
    path.resolve(cwd, '../../../config/site-chrome.json'),
  ];
}

export function resolveSiteChromePath(): string | null {
  for (const file of candidatePaths()) {
    try {
      if (statSync(file).isFile()) return file;
    } catch {
      /* try the next candidate */
    }
  }
  return null;
}

/** Reads `config/site-chrome.json`. Re-reads when the file changes. Falls back to defaults. */
export function loadSiteChrome(): SiteChromeConfig {
  const file = resolveSiteChromePath();
  if (!file) return normalizeSiteChrome(DEFAULT_SITE_CHROME);
  try {
    const mtimeMs = statSync(file).mtimeMs;
    if (cached && cached.path === file && cached.mtimeMs === mtimeMs) return cached.chrome;
    const chrome = normalizeSiteChrome(JSON.parse(readFileSync(file, 'utf8')) as unknown);
    cached = { path: file, mtimeMs, chrome };
    return chrome;
  } catch {
    return cached?.chrome ?? normalizeSiteChrome(DEFAULT_SITE_CHROME);
  }
}

export function chromeLobbyNav(): LobbyNavConfig {
  return siteChromeLobbyNav(loadSiteChrome());
}

export function chromeMobileTabBar(): MobileTabBarConfig {
  return siteChromeMobileTabBar(loadSiteChrome());
}

export function chromeGameCatalog(): GameCatalogConfig {
  return siteChromeGameCatalog(loadSiteChrome());
}
