import {
  DEFAULT_MOBILE_TAB_BAR,
  type LobbyNavConfig,
  type LobbyNavId,
  type MobileTabBarConfig,
  type MobileTabId,
} from '@poker/protocol';
import { mobileBarLabel } from '@/lib/siteChrome';

/** Lobby routes shown in the sidebar. Offline play starts at /solo; /offline is the game. */

export type LobbyHref =
  | '/'
  | '/host'
  | '/join'
  | '/public'
  | '/contests'
  | '/solo'
  | '/friends'
  | '/messages'
  | '/chat'
  | '/analysis'
  | '/games'
  | '/learn';

export type LobbyNavEntry = { id: LobbyNavId; href: LobbyHref; label: string };

export const LOBBY_NAV_ITEMS: Record<LobbyNavId, LobbyNavEntry> = {
  host: { id: 'host', href: '/host', label: 'Host' },
  join: { id: 'join', href: '/join', label: 'Join' },
  public: { id: 'public', href: '/public', label: 'Public Tables' },
  contests: { id: 'contests', href: '/contests', label: 'Contests' },
  friends: { id: 'friends', href: '/friends', label: 'Friends' },
  messages: { id: 'messages', href: '/messages', label: 'Messages' },
  chat: { id: 'chat', href: '/chat', label: 'Chat' },
  solo: { id: 'solo', href: '/solo', label: 'Offline' },
  games: { id: 'games', href: '/games', label: 'Games' },
  analysis: { id: 'analysis', href: '/analysis', label: 'Analysis' },
  learn: { id: 'learn', href: '/learn', label: 'Learn' },
};

/** Visible sidebar items in site-chrome order. */
export function orderedLobbyNav(config: LobbyNavConfig): LobbyNavEntry[] {
  return config
    .filter((c) => c.visible)
    .map((c) => ({
      ...LOBBY_NAV_ITEMS[c.id],
      label: c.label?.trim() || LOBBY_NAV_ITEMS[c.id].label,
    }));
}

export type MobileBottomIcon =
  | 'home'
  | 'games'
  | 'play'
  | 'public'
  | 'contests'
  | 'friends'
  | 'messages'
  | 'chat'
  | 'offline'
  | 'analysis'
  | 'learn';

export type MobileBottomNavItem = {
  id: MobileBottomIcon;
  href: LobbyHref;
  label: string;
  shortLabel: string;
  icon: MobileBottomIcon;
};

const MOBILE_SLOTS: Record<Exclude<LobbyNavId, 'host' | 'join'>, MobileBottomNavItem> = {
  public: { id: 'public', href: '/public', label: 'Public tables', shortLabel: 'Tables', icon: 'public' },
  contests: { id: 'contests', href: '/contests', label: 'Contests', shortLabel: 'Contests', icon: 'contests' },
  friends: { id: 'friends', href: '/friends', label: 'Friends', shortLabel: 'Friends', icon: 'friends' },
  messages: {
    id: 'messages',
    href: '/messages',
    label: 'Messages',
    shortLabel: 'Messages',
    icon: 'messages',
  },
  chat: { id: 'chat', href: '/chat', label: 'Chat', shortLabel: 'Chat', icon: 'chat' },
  solo: { id: 'offline', href: '/solo', label: 'Offline', shortLabel: 'Offline', icon: 'offline' },
  games: { id: 'games', href: '/games', label: 'Games', shortLabel: 'Games', icon: 'games' },
  analysis: {
    id: 'analysis',
    href: '/analysis',
    label: 'Hand analysis',
    shortLabel: 'Analysis',
    icon: 'analysis',
  },
  learn: { id: 'learn', href: '/learn', label: 'Learn poker', shortLabel: 'Learn', icon: 'learn' },
};

/** Home, then visible items in admin order; Host and Join share one Play slot. */
export function mobileBottomNav(config: LobbyNavConfig): MobileBottomNavItem[] {
  const homeCopy = mobileBarLabel('home');
  const out: MobileBottomNavItem[] = [
    { id: 'home', href: '/', label: homeCopy.label, shortLabel: homeCopy.shortLabel, icon: 'home' },
  ];
  const hostVisible = config.some((c) => c.id === 'host' && c.visible);
  const joinVisible = config.some((c) => c.id === 'join' && c.visible);
  let playAdded = false;
  for (const c of config) {
    if (!c.visible) continue;
    if (c.id === 'host' || c.id === 'join') {
      if (playAdded) continue;
      playAdded = true;
      const playCopy = mobileBarLabel('play');
      const contextual =
        hostVisible && joinVisible ? playCopy.label : hostVisible ? 'Host' : 'Join';
      out.push({
        id: 'play',
        href: hostVisible ? '/host' : '/join',
        label: contextual,
        shortLabel: playCopy.shortLabel,
        icon: 'play',
      });
      continue;
    }
    out.push(MOBILE_SLOTS[c.id]);
  }
  return out;
}

function isPlayPath(pathname: string): boolean {
  return (
    pathname === '/play' ||
    pathname.startsWith('/play/') ||
    pathname === '/host' ||
    pathname.startsWith('/host/') ||
    pathname === '/join' ||
    pathname.startsWith('/join/')
  );
}

function playModeFromSearch(search?: string | null): 'host' | 'join' {
  if (!search) return 'host';
  const params = new URLSearchParams(
    search.startsWith('?') ? search.slice(1) : search,
  );
  return params.get('mode') === 'join' ? 'join' : 'host';
}

export function isLobbyNavActive(
  pathname: string,
  href: LobbyHref,
  search?: string | null,
): boolean {
  if (href === '/') return pathname === '/';
  if (href === '/friends') {
    return pathname === '/friends' || pathname.startsWith('/friends/');
  }
  if (href === '/messages') {
    return pathname === '/messages' || pathname.startsWith('/messages/');
  }
  if (href === '/chat') {
    return pathname === '/chat' || pathname.startsWith('/chat/');
  }
  if (href === '/host') {
    if (pathname === '/host' || pathname.startsWith('/host/')) return true;
    if (pathname === '/play' || pathname.startsWith('/play/')) {
      return playModeFromSearch(search) !== 'join';
    }
    return false;
  }
  if (href === '/join') {
    if (pathname === '/join' || pathname.startsWith('/join/')) return true;
    if (pathname === '/play' || pathname.startsWith('/play/')) {
      return playModeFromSearch(search) === 'join';
    }
    return false;
  }
  if (href === '/solo') {
    if (pathname !== '/solo' && !pathname.startsWith('/solo/')) {
      if (pathname !== '/offline' && !pathname.startsWith('/offline/')) return false;
    }
    const params = new URLSearchParams(
      search?.startsWith('?') ? search.slice(1) : (search ?? ''),
    );
    return !params.get('botGroup');
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function hotOfflineSoloHref(groupId: string): string {
  return `/solo?botGroup=${encodeURIComponent(groupId)}`;
}

export function isHotOfflineNavActive(
  pathname: string,
  groupId: string,
  search?: string | null,
): boolean {
  if (
    pathname !== '/solo' &&
    !pathname.startsWith('/solo/') &&
    pathname !== '/offline' &&
    !pathname.startsWith('/offline/')
  ) {
    return false;
  }
  const params = new URLSearchParams(
    search?.startsWith('?') ? search.slice(1) : (search ?? ''),
  );
  return params.get('botGroup') === groupId;
}

export function isMobileNavActive(pathname: string, item: MobileBottomNavItem): boolean {
  if (item.id === 'play') return isPlayPath(pathname);
  if (item.id === 'games') return isGamesSectionPath(pathname);
  return isLobbyNavActive(pathname, item.href);
}

/* —— Redesign shell (2026): grouped sidebar + 5-slot mobile tab bar —— */

export type LobbyNavGroupId = 'play' | 'compete' | 'social' | 'improve';

export const LOBBY_NAV_GROUP_LABELS: Record<LobbyNavGroupId, string> = {
  play: 'Play',
  compete: 'Compete',
  social: 'Social',
  improve: 'Improve',
};

const LOBBY_NAV_GROUP_OF: Record<LobbyNavId, LobbyNavGroupId> = {
  host: 'play',
  join: 'play',
  public: 'play',
  solo: 'play',
  games: 'play',
  contests: 'compete',
  friends: 'social',
  messages: 'social',
  chat: 'social',
  analysis: 'improve',
  learn: 'improve',
};

const LOBBY_NAV_GROUP_ORDER: readonly LobbyNavGroupId[] = ['play', 'compete', 'social', 'improve'];

export type LobbyNavGroup = {
  id: LobbyNavGroupId;
  label: string;
  items: LobbyNavEntry[];
};

/**
 * Sidebar sections: Play / Compete / Social / Improve.
 * Site-chrome order and access are kept inside each section.
 * Play is always returned (the shell prepends Home); other empty sections are dropped.
 */
export function groupedLobbyNav(config: LobbyNavConfig): LobbyNavGroup[] {
  const groups: LobbyNavGroup[] = LOBBY_NAV_GROUP_ORDER.map((id) => ({
    id,
    label: LOBBY_NAV_GROUP_LABELS[id],
    items: [],
  }));
  for (const entry of orderedLobbyNav(config)) {
    const group = groups.find((g) => g.id === LOBBY_NAV_GROUP_OF[entry.id]);
    group?.items.push(entry);
  }
  return groups.filter((g) => g.id === 'play' || g.items.length > 0);
}

/* —— Games section (formerly "Arcade") —— */

/** Games tab. Shown only when site chrome leaves the Games item visible. */
export const GAMES_NAV_ITEM: MobileBottomNavItem = {
  id: 'games',
  href: '/games',
  label: 'Games',
  shortLabel: 'Games',
  icon: 'games',
};

const GAMES_SECTION_PREFIXES = ['/games', '/ludo', '/snakes', '/memory', '/court-piece', '/courtpiece', '/gadha-ladan', '/teen-patti'] as const;

/** The Games landing page plus every game hub and table. */
export function isGamesSectionPath(pathname: string): boolean {
  return GAMES_SECTION_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Desktop sidebar Games item: the landing page only (each game has its own entry or lives on the page). */
export function isGamesNavActive(pathname: string): boolean {
  return pathname === '/games' || pathname.startsWith('/games/');
}

/** Learn lives under Improve and follows site-chrome visibility. */
export const LEARN_HREF = '/learn' as const;

export function isLearnNavActive(pathname: string): boolean {
  return pathname === LEARN_HREF || pathname.startsWith(`${LEARN_HREF}/`);
}

/** Sidebar Court Piece item (old /courtpiece links redirect but still count). */
export function isCourtPieceNavActive(pathname: string): boolean {
  return ['/court-piece', '/courtpiece'].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

/** Every shortcut that can sit in the mobile tab bar. */
export const MOBILE_TAB_CANDIDATES: readonly { id: MobileTabId; label: string; href: LobbyHref }[] = [
  { id: 'play', label: 'Host or join', href: '/host' },
  { id: 'public', label: MOBILE_SLOTS.public.label, href: MOBILE_SLOTS.public.href },
  { id: 'contests', label: MOBILE_SLOTS.contests.label, href: MOBILE_SLOTS.contests.href },
  { id: 'friends', label: MOBILE_SLOTS.friends.label, href: MOBILE_SLOTS.friends.href },
  { id: 'messages', label: MOBILE_SLOTS.messages.label, href: MOBILE_SLOTS.messages.href },
  { id: 'chat', label: MOBILE_SLOTS.chat.label, href: MOBILE_SLOTS.chat.href },
  { id: 'offline', label: MOBILE_SLOTS.solo.label, href: MOBILE_SLOTS.solo.href },
  { id: 'games', label: MOBILE_SLOTS.games.label, href: MOBILE_SLOTS.games.href },
  { id: 'analysis', label: MOBILE_SLOTS.analysis.label, href: MOBILE_SLOTS.analysis.href },
  { id: 'learn', label: MOBILE_SLOTS.learn.label, href: MOBILE_SLOTS.learn.href },
];

function withChromeLabels(item: MobileBottomNavItem): MobileBottomNavItem {
  const copy = mobileBarLabel(item.id);
  return { ...item, label: copy.label, shortLabel: copy.shortLabel };
}

/**
 * Mobile tab bar: Home, then the site-chrome shortcuts in their saved order.
 * Profile is appended by the tab bar itself. Picks whose sidebar item is
 * hidden are skipped — hidden pages 404, so they can't be tab destinations.
 */
export function mobileTabBar(
  config: LobbyNavConfig,
  tabs: MobileTabBarConfig = DEFAULT_MOBILE_TAB_BAR,
): MobileBottomNavItem[] {
  const all = mobileBottomNav(config).map(withChromeLabels);
  const home = all.filter((item) => item.id === 'home');
  const byId = new Map(all.map((item) => [item.id, item]));
  const picked = tabs
    .map((id) => byId.get(id))
    .filter((item): item is MobileBottomNavItem => item != null);
  return [...home, ...picked];
}

/** Visible lobby items not in the tab bar — listed in the mobile More sheet. */
export function mobileOverflowNav(
  config: LobbyNavConfig,
  tabs: MobileTabBarConfig = DEFAULT_MOBILE_TAB_BAR,
): MobileBottomNavItem[] {
  const inBar = new Set<MobileBottomIcon>(['home', ...tabs]);
  return mobileBottomNav(config)
    .map(withChromeLabels)
    .filter((item) => !inBar.has(item.id));
}
