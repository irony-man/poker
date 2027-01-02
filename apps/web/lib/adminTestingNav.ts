import { isGameVisible, type GameCatalogConfig, type GameCatalogId, type LobbyNavConfig, type LobbyNavId } from '@poker/protocol';
import type { ShellIconName } from '@/components/ShellIcon';
import { GAMES } from '@/lib/gamesCatalog';
import { isCourtPieceNavActive, isLobbyNavActive, LOBBY_NAV_ITEMS, type LobbyHref } from '@/lib/lobbyNav';
import { isDevEnvironment } from '@/lib/site';

/** Testing pages (hidden sidebar links & games) are only shown to superadmins on dev. */
export function canShowTestingPages(isSuperAdmin: boolean, isDev: boolean = isDevEnvironment()): boolean {
  return isSuperAdmin && isDev;
}

const NAV_PRESENTATION: Record<LobbyNavId, { label: string; icon: ShellIconName; hint: string }> = {
  host: { label: 'Private Tables', icon: 'host', hint: '/host' },
  join: { label: 'Join with code', icon: 'join', hint: '/join' },
  public: { label: 'Public tables', icon: 'public', hint: '/public' },
  contests: { label: 'Contests', icon: 'contests', hint: '/contests' },
  friends: { label: 'Friends', icon: 'friends', hint: '/friends' },
  crew: { label: 'Crew', icon: 'crew', hint: '/crew' },
  messages: { label: 'Messages', icon: 'chat', hint: '/messages' },
  chat: { label: 'Chat', icon: 'chat', hint: '/chat' },
  solo: { label: 'You vs Bots', icon: 'offline', hint: '/solo' },
  games: { label: 'Games', icon: 'cards', hint: '/games' },
  analysis: { label: 'Analysis', icon: 'analysis', hint: '/analysis' },
  learn: { label: 'Learn', icon: 'help', hint: '/learn' },
};

/** A lobby page or game that site chrome hides from players. */
export type AdminTestingLink = {
  id: string;
  href: string;
  label: string;
  icon: ShellIconName;
  hint: string;
  navId: LobbyNavId | null;
  gameId: GameCatalogId | null;
};

/**
 * Pages hidden by the public sidebar config. Shown only to admins so they can
 * open them without turning them on for everyone else.
 */
export function adminTestingLinks(nav: LobbyNavConfig, games: GameCatalogConfig): AdminTestingLink[] {
  const pages: AdminTestingLink[] = nav
    .filter((item) => !item.visible)
    .map((item) => {
      const entry = LOBBY_NAV_ITEMS[item.id];
      const presentation = NAV_PRESENTATION[item.id];
      return {
        id: `nav:${item.id}`,
        href: entry.href,
        label: presentation.label,
        icon: presentation.icon,
        hint: presentation.hint,
        navId: item.id,
        gameId: null,
      };
    });
  const hiddenGames: AdminTestingLink[] = GAMES.filter((game) => !isGameVisible(games, game.id)).map(
    (game) => ({
      id: `game:${game.id}`,
      href: game.href,
      label: game.title,
      icon: 'cards',
      hint: game.href,
      navId: null,
      gameId: game.id,
    }),
  );
  return [...pages, ...hiddenGames];
}

export function isAdminTestingLinkActive(
  link: AdminTestingLink,
  pathname: string,
  search?: string | null,
): boolean {
  if (link.navId) return isLobbyNavActive(pathname, link.href as LobbyHref, search);
  if (link.gameId === 'court-piece') return isCourtPieceNavActive(pathname);
  return pathname === link.href || pathname.startsWith(`${link.href}/`);
}
