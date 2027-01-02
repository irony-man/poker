import { describe, expect, it } from 'vitest';
import { DEFAULT_LOBBY_NAV, type LobbyNavConfig } from '@poker/protocol';
import {
  groupedLobbyNav,
  isCourtPieceNavActive,
  isGamesNavActive,
  isGamesSectionPath,
  isMobileMoreActive,
  isMobileNavActive,
  GAMES_NAV_ITEM,
  mobileOverflowNav,
  mobileTabBar,
} from './lobbyNav';

describe('groupedLobbyNav', () => {
  it('groups the default sidebar into Play / Compete / Social / Improve', () => {
    const groups = groupedLobbyNav(DEFAULT_LOBBY_NAV);
    expect(groups.map((g) => g.label)).toEqual(['Play', 'Compete', 'Social', 'Improve']);
    expect(groups[0].items.map((i) => i.id)).toEqual(['host', 'public', 'solo', 'games']);
    expect(groups[1].items.map((i) => i.id)).toEqual(['contests']);
    expect(groups[2].items.map((i) => i.id)).toEqual(['friends', 'crew', 'messages']);
    expect(groups[3].items.map((i) => i.id)).toEqual(['analysis', 'learn']);
  });

  it('keeps admin order inside a group and drops empty groups except Play', () => {
    const config: LobbyNavConfig = [
      { id: 'solo', visible: true },
      { id: 'host', visible: true },
      { id: 'join', visible: false },
      { id: 'public', visible: false },
      { id: 'contests', visible: false },
      { id: 'friends', visible: true },
      { id: 'chat', visible: true },
      { id: 'analysis', visible: false },
    ];
    const groups = groupedLobbyNav(config);
    expect(groups.map((g) => g.id)).toEqual(['play', 'social']);
    expect(groups[0].items.map((i) => i.id)).toEqual(['solo', 'host']);
    expect(groups[1].items.map((i) => i.id)).toEqual(['friends', 'chat']);
  });

  it('keeps Private Tables in Play when only Join is visible', () => {
    const config: LobbyNavConfig = [
      { id: 'host', visible: false, label: 'Private Tables' },
      { id: 'join', visible: true },
      { id: 'public', visible: true },
    ];
    const groups = groupedLobbyNav(config);
    expect(groups[0].items.map((i) => i.id)).toEqual(['host', 'public']);
    expect(groups[0].items[0]).toMatchObject({ id: 'host', href: '/join', label: 'Private Tables' });
  });
});

describe('mobileTabBar / mobileOverflowNav', () => {
  it('puts Home, Tables, Contests, Messages in the tab bar and the rest (incl. Play) in More', () => {
    expect(mobileTabBar(DEFAULT_LOBBY_NAV).map((i) => i.id)).toEqual([
      'home',
      'public',
      'contests',
      'messages',
    ]);
    expect(mobileOverflowNav(DEFAULT_LOBBY_NAV).map((i) => i.id)).toEqual([
      'play',
      'friends',
      'crew',
      'offline',
      'games',
      'analysis',
      'learn',
    ]);
  });

  it('hides Games from the tab bar when the admin turns it off', () => {
    const config: LobbyNavConfig = DEFAULT_LOBBY_NAV.map((c) => ({ ...c, visible: false }));
    expect(mobileTabBar(config).map((i) => i.id)).toEqual(['home']);
    expect(mobileOverflowNav(config)).toEqual([]);
  });

  it('follows the admin-picked mobile tabs and their order', () => {
    expect(mobileTabBar(DEFAULT_LOBBY_NAV, ['friends', 'play', 'analysis']).map((i) => i.id)).toEqual([
      'home',
      'friends',
      'play',
      'analysis',
    ]);
    expect(mobileOverflowNav(DEFAULT_LOBBY_NAV, ['friends', 'play', 'analysis']).map((i) => i.id)).toEqual([
      'public',
      'contests',
      'crew',
      'messages',
      'offline',
      'games',
      'learn',
    ]);
  });

  it('skips picked tabs whose sidebar item is hidden, and allows an empty bar', () => {
    const config: LobbyNavConfig = DEFAULT_LOBBY_NAV.map((c) =>
      c.id === 'games' ? { ...c, visible: false } : c,
    );
    expect(mobileTabBar(config, ['games', 'contests']).map((i) => i.id)).toEqual(['home', 'contests']);
    expect(mobileTabBar(DEFAULT_LOBBY_NAV, []).map((i) => i.id)).toEqual(['home']);
    expect(mobileOverflowNav(DEFAULT_LOBBY_NAV, []).map((i) => i.id)).toContain('games');
  });

  it('lights More on profile and overflow pages, not on tab-bar routes', () => {
    expect(isMobileMoreActive('/profile', DEFAULT_LOBBY_NAV)).toBe(true);
    expect(isMobileMoreActive('/profile/wallet', DEFAULT_LOBBY_NAV)).toBe(true);
    expect(isMobileMoreActive('/solo', DEFAULT_LOBBY_NAV)).toBe(true);
    expect(isMobileMoreActive('/learn', DEFAULT_LOBBY_NAV)).toBe(true);
    expect(isMobileMoreActive('/', DEFAULT_LOBBY_NAV)).toBe(false);
    expect(isMobileMoreActive('/contests', DEFAULT_LOBBY_NAV)).toBe(false);
    expect(isMobileMoreActive('/messages', DEFAULT_LOBBY_NAV)).toBe(false);
    expect(isMobileMoreActive('/games', DEFAULT_LOBBY_NAV)).toBe(true);
    expect(isMobileMoreActive('/ludo/abc', DEFAULT_LOBBY_NAV)).toBe(true);
  });

  it('never loses a visible item between the two lists', () => {
    const config: LobbyNavConfig = DEFAULT_LOBBY_NAV.map((c) => ({ ...c, visible: true }));
    const all = [...mobileTabBar(config), ...mobileOverflowNav(config)].map((i) => i.id).sort();
    expect(all).toEqual([
      'analysis',
      'chat',
      'contests',
      'crew',
      'friends',
      'games',
      'home',
      'learn',
      'messages',
      'offline',
      'play',
      'public',
    ]);
  });
});

describe('Games section routes', () => {
  it('lights the Games tab on the landing page and every game', () => {
    for (const p of ['/games', '/ludo', '/snakes/abc', '/memory', '/court-piece', '/court-piece/xyz', '/courtpiece/old']) {
      expect(isGamesSectionPath(p)).toBe(true);
      expect(isMobileNavActive(p, GAMES_NAV_ITEM)).toBe(true);
    }
    for (const p of ['/', '/play', '/contests', '/gamesx', '/table/1']) {
      expect(isGamesSectionPath(p)).toBe(false);
    }
  });

  it('keeps the sidebar Games and Court Piece items distinct', () => {
    expect(isGamesNavActive('/games')).toBe(true);
    expect(isGamesNavActive('/court-piece')).toBe(false);
    expect(isCourtPieceNavActive('/court-piece')).toBe(true);
    expect(isCourtPieceNavActive('/court-piece/abc')).toBe(true);
    expect(isCourtPieceNavActive('/courtpiece')).toBe(true);
    expect(isCourtPieceNavActive('/games')).toBe(false);
  });
});
