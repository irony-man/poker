/** Admin-controlled lobby sidebar: item order and visibility. Hidden items' pages 404 for players; admins can still open them. */
export type LobbyNavId =
  | 'host'
  | 'join'
  | 'public'
  | 'contests'
  | 'friends'
  | 'crew'
  | 'messages'
  | 'chat'
  | 'solo'
  | 'games'
  | 'analysis'
  | 'learn';

export interface LobbyNavItemConfig {
  id: LobbyNavId;
  visible: boolean;
  /** Sidebar label from site chrome JSON. */
  label?: string;
}

export type LobbyNavConfig = LobbyNavItemConfig[];

export const LOBBY_NAV_IDS: readonly LobbyNavId[] = [
  'host',
  'join',
  'public',
  'contests',
  'friends',
  'crew',
  'messages',
  'chat',
  'solo',
  'games',
  'analysis',
  'learn',
] as const;

export const DEFAULT_LOBBY_NAV: LobbyNavConfig = [
  { id: 'host', visible: true },
  { id: 'join', visible: true },
  { id: 'public', visible: true },
  { id: 'contests', visible: true },
  { id: 'friends', visible: true },
  { id: 'crew', visible: true },
  { id: 'messages', visible: true },
  { id: 'chat', visible: false },
  { id: 'solo', visible: true },
  { id: 'games', visible: true },
  { id: 'analysis', visible: true },
  { id: 'learn', visible: true },
];

export function isLobbyNavId(value: unknown): value is LobbyNavId {
  return typeof value === 'string' && (LOBBY_NAV_IDS as readonly string[]).includes(value);
}

export function cloneLobbyNavConfig(config: LobbyNavConfig): LobbyNavConfig {
  return config.map((item) => ({ ...item }));
}

/** Drops unknown ids and duplicates; ids missing from `raw` are appended with their default visibility. */
export function normalizeLobbyNavConfig(raw: unknown): LobbyNavConfig {
  if (!Array.isArray(raw)) return cloneLobbyNavConfig(DEFAULT_LOBBY_NAV);
  const out: LobbyNavConfig = [];
  const seen = new Set<LobbyNavId>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const o = entry as Record<string, unknown>;
    if (!isLobbyNavId(o.id) || seen.has(o.id)) continue;
    seen.add(o.id);
    const fallback = DEFAULT_LOBBY_NAV.find((d) => d.id === o.id)!;
    const label = typeof o.label === 'string' ? o.label.trim().slice(0, 40) : '';
    out.push({
      id: o.id,
      visible: typeof o.visible === 'boolean' ? o.visible : fallback.visible,
      ...(label ? { label } : {}),
    });
  }
  for (const d of DEFAULT_LOBBY_NAV) {
    if (!seen.has(d.id)) out.push({ ...d });
  }
  return out;
}

/* —— Mobile bottom bar (config/site-chrome.json) —— */

/**
 * Lobby shortcuts that can sit in the mobile tab bar, between the fixed Home
 * (first) and More (last) slots. `play` merges Host + Join and
 * `offline` is the `solo` sidebar item, matching the phone shell's slots.
 */
export type MobileTabId =
  | 'play'
  | 'public'
  | 'contests'
  | 'friends'
  | 'messages'
  | 'chat'
  | 'offline'
  | 'games'
  | 'analysis'
  | 'learn';

export const MOBILE_TAB_IDS: readonly MobileTabId[] = [
  'play',
  'public',
  'contests',
  'friends',
  'messages',
  'chat',
  'offline',
  'games',
  'analysis',
  'learn',
] as const;

/** Home + More are fixed, so at most 3 shortcuts keep the bar at 5 slots. */
export const MAX_MOBILE_TABS = 3;

/** Ordered shortcuts shown in the mobile tab bar (config/site-chrome.json). */
export type MobileTabBarConfig = MobileTabId[];

export const DEFAULT_MOBILE_TAB_BAR: MobileTabBarConfig = ['public', 'contests', 'messages'];

/** Previous product default; saved copies of this bar move to the redesign default. */
export const LEGACY_DEFAULT_MOBILE_TAB_BAR: MobileTabBarConfig = ['games', 'contests', 'friends'];

export function isMobileTabId(value: unknown): value is MobileTabId {
  return typeof value === 'string' && (MOBILE_TAB_IDS as readonly string[]).includes(value);
}

export function cloneMobileTabBarConfig(config: MobileTabBarConfig): MobileTabBarConfig {
  return [...config];
}

/**
 * Drops unknown ids and duplicates and caps the bar at MAX_MOBILE_TABS.
 * A saved empty array is honoured (Home + More only); anything that is
 * not an array — e.g. snapshots saved before this field existed — falls back
 * to the default bar.
 */
export function normalizeMobileTabBarConfig(raw: unknown): MobileTabBarConfig {
  if (!Array.isArray(raw)) return cloneMobileTabBarConfig(DEFAULT_MOBILE_TAB_BAR);
  const out: MobileTabId[] = [];
  for (const entry of raw) {
    if (!isMobileTabId(entry) || out.includes(entry)) continue;
    out.push(entry);
    if (out.length >= MAX_MOBILE_TABS) break;
  }
  if (
    out.length === LEGACY_DEFAULT_MOBILE_TAB_BAR.length &&
    out.every((id, i) => id === LEGACY_DEFAULT_MOBILE_TAB_BAR[i])
  ) {
    return cloneMobileTabBarConfig(DEFAULT_MOBILE_TAB_BAR);
  }
  return out;
}

export function isLobbyNavVisible(config: LobbyNavConfig, id: LobbyNavId): boolean {
  const item = config.find((c) => c.id === id);
  return item ? item.visible : (DEFAULT_LOBBY_NAV.find((d) => d.id === id)?.visible ?? true);
}

function underPath(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`);
}

/** Nav item that owns a route (`search` may include the leading `?`), or null for unrelated routes. */
export function lobbyNavIdForPath(pathname: string, search = ''): LobbyNavId | null {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  if (underPath(path, '/join')) return 'join';
  if (underPath(path, '/host')) return 'host';
  if (underPath(path, '/play')) {
    const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
    return params.get('mode') === 'join' ? 'join' : 'host';
  }
  if (underPath(path, '/public')) return 'public';
  if (underPath(path, '/contests')) return 'contests';
  if (underPath(path, '/crew')) return 'crew';
  if (underPath(path, '/friends')) return 'friends';
  if (underPath(path, '/messages')) return 'messages';
  if (underPath(path, '/chat')) return 'chat';
  if (underPath(path, '/solo') || underPath(path, '/offline')) return 'solo';
  if (underPath(path, '/games')) return 'games';
  if (underPath(path, '/analysis')) return 'analysis';
  if (underPath(path, '/learn')) return 'learn';
  return null;
}

/** Whether a site-relative href (e.g. a home feature CTA) points at a hidden nav item. */
export function isHrefHiddenByLobbyNav(config: LobbyNavConfig, href: string): boolean {
  if (!href.startsWith('/') || href.startsWith('//')) return false;
  const [pathAndQuery] = href.split('#');
  const q = pathAndQuery!.indexOf('?');
  const pathname = q >= 0 ? pathAndQuery!.slice(0, q) : pathAndQuery!;
  const search = q >= 0 ? pathAndQuery!.slice(q) : '';
  const id = lobbyNavIdForPath(pathname || '/', search);
  return id !== null && !isLobbyNavVisible(config, id);
}
