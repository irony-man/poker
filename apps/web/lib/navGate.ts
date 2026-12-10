import {
  gameIdForPath,
  isGameVisible,
  isLobbyNavVisible,
  lobbyNavIdForPath,
  type GameCatalogConfig,
  type LobbyNavConfig,
} from '@poker/protocol';

/** True when this route is one Admin → Sidebar can hide. */
export function isNavGatedPath(pathname: string, search = ''): boolean {
  return lobbyNavIdForPath(pathname, search) != null || gameIdForPath(pathname) != null;
}

/**
 * Whether Admin → Sidebar hides this route from players.
 * Admins are not blocked here; the caller decides that separately.
 */
export function isHiddenFromPlayers(
  nav: LobbyNavConfig,
  games: GameCatalogConfig,
  pathname: string,
  search = '',
): boolean {
  const id = lobbyNavIdForPath(pathname, search);
  if (id && !isLobbyNavVisible(nav, id)) return true;
  const gameId = gameIdForPath(pathname);
  return gameId != null && !isGameVisible(games, gameId);
}
