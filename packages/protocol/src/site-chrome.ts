import {
  DEFAULT_GAME_CATALOG,
  GAME_CATALOG_IDS,
  isGameCatalogId,
  type GameCatalogConfig,
  type GameCatalogId,
} from './game-catalog.js';
import {
  DEFAULT_LOBBY_NAV,
  DEFAULT_MOBILE_TAB_BAR,
  isLobbyNavId,
  isMobileTabId,
  MAX_MOBILE_TABS,
  type LobbyNavConfig,
  type LobbyNavId,
  type MobileTabBarConfig,
  type MobileTabId,
} from './lobby-nav.js';

/** `players` shows the item and leaves its page reachable. `hidden` removes it and 404s the page for players. */
export type SiteChromeAccess = 'players' | 'hidden';

export const SITE_CHROME_PAGE_KEYS = [
  'host',
  'join',
  'public',
  'contests',
  'friends',
  'messages',
  'chat',
  'solo',
  'games',
  'analysis',
  'learn',
  'ludo',
  'snakes',
  'memory',
  'courtpiece',
  'teenpatti',
  'gadha',
  'signIn',
  'signUp',
] as const;

export type SiteChromePageKey = (typeof SITE_CHROME_PAGE_KEYS)[number];

export interface SiteChromePage {
  heading: string;
  subtitle: string;
}

export type SiteChromePages = Record<SiteChromePageKey, SiteChromePage>;

export type SiteChromeSidebarId = 'home' | LobbyNavId;

export interface SiteChromeSidebarItem {
  id: SiteChromeSidebarId;
  label: string;
  access: SiteChromeAccess;
}

export type SiteChromeMobileId = 'home' | 'profile' | MobileTabId;

export interface SiteChromeMobileItem {
  id: SiteChromeMobileId;
  label: string;
  shortLabel: string;
  access: SiteChromeAccess;
}

export interface SiteChromeGameItem {
  id: GameCatalogId;
  access: SiteChromeAccess;
}

export interface SiteChromeConfig {
  pages: SiteChromePages;
  sidebar: SiteChromeSidebarItem[];
  mobileBottomBar: SiteChromeMobileItem[];
  games: SiteChromeGameItem[];
}

const MAX_HEADING = 200;
const MAX_SUBTITLE = 2000;
const MAX_LABEL = 40;

export const DEFAULT_SITE_CHROME: SiteChromeConfig = {
  pages: {
    host: {
      heading: 'Host a private poker table',
      subtitle: "Free play-money Hold'em for friends. Share a room code and fill empty seats with bots.",
    },
    join: {
      heading: 'Join a private poker game',
      subtitle: "Enter your host's room code to join a free play-money table.",
    },
    public: {
      heading: "Sit in when you're ready.",
      subtitle: 'Free public poker tables online. Play money only, and spectating needs no chips.',
    },
    contests: {
      heading: 'Play-money poker contests',
      subtitle: 'Free play-money poker tournaments with chip buy-ins.',
    },
    friends: {
      heading: 'Your table crew',
      subtitle:
        'Create a free account to add friends, see when they are online, and challenge them to a table.',
    },
    messages: {
      heading: 'Chats',
      subtitle: 'Private chats with friends.',
    },
    chat: {
      heading: 'Your poker sparring partner',
      subtitle: 'Poker hands and strategy only — pick a starter or describe a line you took.',
    },
    solo: {
      heading: 'Practice poker against bots.',
      subtitle: '100% free solo practice with play money. Pick a bot lineup and your progress saves on this device.',
    },
    games: {
      heading: 'Games',
      subtitle:
        'Ludo, card games and quick party games — with the same friends and chips as your poker table.',
    },
    analysis: {
      heading: 'Every hand, replayed.',
      subtitle:
        'See your equity street by street, where you gained chips, and what the coach would play differently.',
    },
    learn: {
      heading: 'Learn poker in\nabout 10 minutes.',
      subtitle: 'Meera walks you through it — no account needed.',
    },
    ludo: {
      heading: 'Ludo',
      subtitle:
        'A side quest — race four tokens home with friends or bots. No stakes, no wallet, just a 2–4 player board and a code you share.',
    },
    snakes: {
      heading: 'Snakes & Ladders',
      subtitle:
        'Climb ladders, dodge snakes, and race to 100. Dice luck, optional bots, and a code you share — no stakes.',
    },
    memory: {
      heading: 'Memory Match',
      subtitle:
        'Flip cards, find pairs, and outscore the table on a 4×4 or 6×6 grid. Friends or bots, no stakes.',
    },
    courtpiece: {
      heading: 'Court Piece',
      subtitle: 'Rang · 4 players in 2 teams — partners sit opposite. Win 7 of 13 tricks to take the deal.',
    },
    teenpatti: {
      heading: 'Teen Patti',
      subtitle:
        '3 cards, 3–6 players, play blind or seen. Play money only. Practice chips stay on the table.',
    },
    gadha: {
      heading: 'Gadha Ladan',
      subtitle: 'Bhabhi / Thulla. The ace of spades leads. The last player holding cards is the Gadha.',
    },
    signIn: {
      heading: 'Sign in',
      subtitle: "Welcome back. Your seat's warm.",
    },
    signUp: {
      heading: 'Create free account',
      subtitle: 'Pick your character, then pull up a seat.',
    },
  },
  sidebar: [
    { id: 'home', label: 'Home', access: 'players' },
    { id: 'host', label: 'Private Tables', access: 'players' },
    { id: 'join', label: 'Join with code', access: 'players' },
    { id: 'public', label: 'Public tables', access: 'players' },
    { id: 'solo', label: 'You vs bots', access: 'players' },
    { id: 'games', label: 'Games', access: 'players' },
    { id: 'contests', label: 'Contests', access: 'players' },
    { id: 'friends', label: 'Friends', access: 'players' },
    { id: 'crew', label: 'Crew', access: 'players' },
    { id: 'messages', label: 'Messages', access: 'players' },
    { id: 'chat', label: 'Chat', access: 'hidden' },
    { id: 'analysis', label: 'Analysis', access: 'players' },
    { id: 'learn', label: 'Learn poker', access: 'players' },
  ],
  mobileBottomBar: [
    { id: 'home', label: 'Home', shortLabel: 'Home', access: 'players' },
    { id: 'public', label: 'Public tables', shortLabel: 'Tables', access: 'players' },
    { id: 'contests', label: 'Contests', shortLabel: 'Contests', access: 'players' },
    { id: 'messages', label: 'Messages', shortLabel: 'Messages', access: 'players' },
    { id: 'play', label: 'Host or join', shortLabel: 'Play', access: 'hidden' },
    { id: 'friends', label: 'Friends', shortLabel: 'Friends', access: 'hidden' },
    { id: 'chat', label: 'Chat', shortLabel: 'Chat', access: 'hidden' },
    { id: 'offline', label: 'Offline', shortLabel: 'Offline', access: 'hidden' },
    { id: 'games', label: 'Games', shortLabel: 'Games', access: 'hidden' },
    { id: 'analysis', label: 'Hand analysis', shortLabel: 'Analysis', access: 'hidden' },
    { id: 'learn', label: 'Learn poker', shortLabel: 'Learn', access: 'hidden' },
    { id: 'profile', label: 'More', shortLabel: 'More', access: 'players' },
  ],
  games: DEFAULT_GAME_CATALOG.map((game) => ({ id: game.id, access: 'players' as const })),
};

export function isSiteChromePageKey(value: unknown): value is SiteChromePageKey {
  return typeof value === 'string' && (SITE_CHROME_PAGE_KEYS as readonly string[]).includes(value);
}

export function cloneSiteChrome(config: SiteChromeConfig = DEFAULT_SITE_CHROME): SiteChromeConfig {
  return {
    pages: Object.fromEntries(
      SITE_CHROME_PAGE_KEYS.map((key) => [key, { ...config.pages[key] }]),
    ) as SiteChromePages,
    sidebar: config.sidebar.map((item) => ({ ...item })),
    mobileBottomBar: config.mobileBottomBar.map((item) => ({ ...item })),
    games: config.games.map((item) => ({ ...item })),
  };
}

function clip(value: unknown, max: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, max);
}

function readAccess(raw: Record<string, unknown>, fallback: SiteChromeAccess): SiteChromeAccess {
  if (raw.access === 'hidden' || raw.access === 'players') return raw.access;
  if (raw.visible === false) return 'hidden';
  if (raw.visible === true) return 'players';
  return fallback;
}

function isSidebarId(value: unknown): value is SiteChromeSidebarId {
  return value === 'home' || isLobbyNavId(value);
}

function isMobileChromeId(value: unknown): value is SiteChromeMobileId {
  return value === 'home' || value === 'profile' || isMobileTabId(value);
}

function normalizePages(raw: unknown): SiteChromePages {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const pages = {} as SiteChromePages;
  for (const key of SITE_CHROME_PAGE_KEYS) {
    const fallback = DEFAULT_SITE_CHROME.pages[key];
    const entry = source[key];
    const row =
      entry && typeof entry === 'object' && !Array.isArray(entry)
        ? (entry as Record<string, unknown>)
        : {};
    pages[key] = {
      heading: clip(row.heading ?? row.title, MAX_HEADING, fallback.heading),
      subtitle: clip(row.subtitle, MAX_SUBTITLE, fallback.subtitle),
    };
  }
  return pages;
}

function normalizeSidebar(raw: unknown): SiteChromeSidebarItem[] {
  const defaults = DEFAULT_SITE_CHROME.sidebar;
  if (!Array.isArray(raw)) return defaults.map((item) => ({ ...item }));
  const out: SiteChromeSidebarItem[] = [];
  const seen = new Set<SiteChromeSidebarId>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const o = entry as Record<string, unknown>;
    if (!isSidebarId(o.id) || seen.has(o.id)) continue;
    seen.add(o.id);
    const fallback = defaults.find((item) => item.id === o.id)!;
    out.push({
      id: o.id,
      label: clip(o.label, MAX_LABEL, fallback.label),
      access: o.id === 'home' ? 'players' : readAccess(o, fallback.access),
    });
  }
  for (const item of defaults) {
    if (!seen.has(item.id)) out.push({ ...item });
  }
  return out;
}

function normalizeMobileBottomBar(raw: unknown): SiteChromeMobileItem[] {
  const defaults = DEFAULT_SITE_CHROME.mobileBottomBar;
  if (!Array.isArray(raw)) return defaults.map((item) => ({ ...item }));
  const out: SiteChromeMobileItem[] = [];
  const seen = new Set<SiteChromeMobileId>();
  let visibleShortcuts = 0;
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const o = entry as Record<string, unknown>;
    if (!isMobileChromeId(o.id) || seen.has(o.id)) continue;
    seen.add(o.id);
    const fallback = defaults.find((item) => item.id === o.id)!;
    let access = readAccess(o, fallback.access);
    if (o.id === 'home' || o.id === 'profile') access = 'players';
    if (o.id !== 'home' && o.id !== 'profile' && access === 'players') {
      if (visibleShortcuts >= MAX_MOBILE_TABS) access = 'hidden';
      else visibleShortcuts += 1;
    }
    out.push({
      id: o.id,
      label: clip(o.label, MAX_LABEL, fallback.label),
      shortLabel: clip(o.shortLabel ?? o.label, MAX_LABEL, fallback.shortLabel),
      access,
    });
  }
  for (const item of defaults) {
    if (!seen.has(item.id)) out.push({ ...item });
  }
  const home = out.find((item) => item.id === 'home')!;
  const profile = out.find((item) => item.id === 'profile')!;
  const middle = out.filter((item) => item.id !== 'home' && item.id !== 'profile');
  return [home, ...middle, profile];
}

function normalizeGames(raw: unknown): SiteChromeGameItem[] {
  const defaults = DEFAULT_SITE_CHROME.games;
  if (!Array.isArray(raw)) return defaults.map((item) => ({ ...item }));
  const out: SiteChromeGameItem[] = [];
  const seen = new Set<GameCatalogId>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const o = entry as Record<string, unknown>;
    if (!isGameCatalogId(o.id) || seen.has(o.id)) continue;
    seen.add(o.id);
    const fallback = defaults.find((item) => item.id === o.id)!;
    out.push({ id: o.id, access: readAccess(o, fallback.access) });
  }
  for (const id of GAME_CATALOG_IDS) {
    if (!seen.has(id)) out.push({ ...defaults.find((item) => item.id === id)! });
  }
  return out;
}

/** Drops unknown ids and fills missing pages, sidebar items, bar slots, and games from the defaults. */
export function normalizeSiteChrome(raw: unknown): SiteChromeConfig {
  const source =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  return {
    pages: normalizePages(source.pages),
    sidebar: normalizeSidebar(source.sidebar),
    mobileBottomBar: normalizeMobileBottomBar(source.mobileBottomBar),
    games: normalizeGames(source.games),
  };
}

export function siteChromeLobbyNav(config: SiteChromeConfig): LobbyNavConfig {
  const items: LobbyNavConfig = [];
  for (const item of config.sidebar) {
    if (item.id === 'home' || !isLobbyNavId(item.id)) continue;
    items.push({
      id: item.id,
      visible: item.access === 'players',
      label: item.label,
    });
  }
  for (const fallback of DEFAULT_LOBBY_NAV) {
    if (!items.some((item) => item.id === fallback.id)) {
      items.push({ ...fallback });
    }
  }
  return items;
}

export function siteChromeMobileTabBar(config: SiteChromeConfig): MobileTabBarConfig {
  const tabs: MobileTabId[] = [];
  for (const item of config.mobileBottomBar) {
    if (item.access !== 'players' || !isMobileTabId(item.id)) continue;
    tabs.push(item.id);
    if (tabs.length >= MAX_MOBILE_TABS) break;
  }
  return tabs.length > 0 || config.mobileBottomBar.some((item) => isMobileTabId(item.id))
    ? tabs
    : [...DEFAULT_MOBILE_TAB_BAR];
}

export function siteChromeGameCatalog(config: SiteChromeConfig): GameCatalogConfig {
  return config.games.map((game) => ({ id: game.id, visible: game.access === 'players' }));
}

export function siteChromeSidebarLabel(config: SiteChromeConfig, id: SiteChromeSidebarId): string {
  return config.sidebar.find((item) => item.id === id)?.label ?? id;
}

export function siteChromeMobileLabel(
  config: SiteChromeConfig,
  id: SiteChromeMobileId,
): { label: string; shortLabel: string } {
  const item = config.mobileBottomBar.find((entry) => entry.id === id);
  if (!item) return { label: id, shortLabel: id };
  return { label: item.label, shortLabel: item.shortLabel };
}
