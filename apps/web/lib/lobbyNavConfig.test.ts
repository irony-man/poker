import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LOBBY_NAV,
  DEFAULT_MOBILE_TAB_BAR,
  gameIdForPath,
  isGameVisible,
  isHrefHiddenByLobbyNav,
  isLobbyNavVisible,
  lobbyNavIdForPath,
  normalizeGameCatalog,
  normalizeLobbyNavConfig,
  normalizeMobileTabBarConfig,
} from '@poker/protocol';

describe('normalizeLobbyNavConfig', () => {
  it('falls back to defaults for missing or invalid input', () => {
    expect(normalizeLobbyNavConfig(undefined)).toEqual(DEFAULT_LOBBY_NAV);
    expect(normalizeLobbyNavConfig({ host: true })).toEqual(DEFAULT_LOBBY_NAV);
    expect(normalizeLobbyNavConfig([])).toEqual(DEFAULT_LOBBY_NAV);
  });

  it('keeps the given order, drops unknown ids and duplicates, appends missing ids', () => {
    const out = normalizeLobbyNavConfig([
      { id: 'solo', visible: false },
      { id: 'nope', visible: true },
      { id: 'chat', visible: true },
      { id: 'solo', visible: true },
      'junk',
    ]);
    expect(out.map((i) => i.id)).toEqual([
      'solo',
      'chat',
      'host',
      'join',
      'public',
      'contests',
      'friends',
      'crew',
      'messages',
      'games',
      'analysis',
      'learn',
    ]);
    expect(out[0]).toEqual({ id: 'solo', visible: false });
    expect(out[1]).toEqual({ id: 'chat', visible: true });
  });

  it('uses default visibility when the flag is missing', () => {
    const out = normalizeLobbyNavConfig([{ id: 'chat' }, { id: 'host' }]);
    expect(isLobbyNavVisible(out, 'chat')).toBe(false);
    expect(isLobbyNavVisible(out, 'host')).toBe(true);
  });
});

describe('normalizeMobileTabBarConfig', () => {
  it('falls back to the default bar for missing or invalid input', () => {
    expect(normalizeMobileTabBarConfig(undefined)).toEqual(DEFAULT_MOBILE_TAB_BAR);
    expect(normalizeMobileTabBarConfig('games')).toEqual(DEFAULT_MOBILE_TAB_BAR);
    expect(DEFAULT_MOBILE_TAB_BAR).toEqual(['public', 'contests', 'messages']);
    expect(normalizeMobileTabBarConfig(['games', 'contests', 'friends'])).toEqual([
      'public',
      'contests',
      'messages',
    ]);
  });

  it('keeps the given order, drops unknown ids and duplicates, and caps at 3', () => {
    expect(
      normalizeMobileTabBarConfig(['learn', 'nope', 'play', 'learn', 'chat', 'friends']),
    ).toEqual(['learn', 'play', 'chat']);
  });

  it('honours a saved empty bar', () => {
    expect(normalizeMobileTabBarConfig([])).toEqual([]);
  });
});

describe('lobbyNavIdForPath', () => {
  it('maps host and join routes, and legacy /play by mode', () => {
    expect(lobbyNavIdForPath('/host')).toBe('host');
    expect(lobbyNavIdForPath('/join')).toBe('join');
    expect(lobbyNavIdForPath('/play')).toBe('host');
    expect(lobbyNavIdForPath('/play', '?mode=join')).toBe('join');
    expect(lobbyNavIdForPath('/play', 'mode=join&x=1')).toBe('join');
  });

  it('maps lobby routes and their subpaths', () => {
    expect(lobbyNavIdForPath('/public')).toBe('public');
    expect(lobbyNavIdForPath('/contests/')).toBe('contests');
    expect(lobbyNavIdForPath('/friends/requests')).toBe('friends');
    expect(lobbyNavIdForPath('/crew')).toBe('crew');
    expect(lobbyNavIdForPath('/messages')).toBe('messages');
    expect(lobbyNavIdForPath('/messages/abc')).toBe('messages');
    expect(lobbyNavIdForPath('/chat')).toBe('chat');
    expect(lobbyNavIdForPath('/solo')).toBe('solo');
    expect(lobbyNavIdForPath('/offline')).toBe('solo');
    expect(lobbyNavIdForPath('/analysis')).toBe('analysis');
    expect(lobbyNavIdForPath('/analysis/table-1')).toBe('analysis');
    expect(lobbyNavIdForPath('/games')).toBe('games');
    expect(lobbyNavIdForPath('/learn/rankings')).toBe('learn');
    expect(lobbyNavIdForPath('/ludo')).toBeNull();
  });

  it('maps game routes without treating the Games page as a game', () => {
    expect(gameIdForPath('/games')).toBeNull();
    expect(gameIdForPath('/ludo/table')).toBe('ludo');
    expect(gameIdForPath('/snakes')).toBe('snakes-ladders');
    expect(gameIdForPath('/courtpiece/old')).toBe('court-piece');
    expect(gameIdForPath('/teen-patti')).toBe('teen-patti');
    const hidden = normalizeGameCatalog([{ id: 'ludo', visible: false }]);
    expect(isGameVisible(hidden, 'ludo')).toBe(false);
    expect(isGameVisible(hidden, 'memory-match')).toBe(true);
  });

  it('ignores unrelated routes', () => {
    expect(lobbyNavIdForPath('/')).toBeNull();
    expect(lobbyNavIdForPath('/contest/abc')).toBeNull();
    expect(lobbyNavIdForPath('/chatter')).toBeNull();
    expect(lobbyNavIdForPath('/profile')).toBeNull();
  });
});

describe('isHrefHiddenByLobbyNav', () => {
  it('hides hrefs that point at hidden items only', () => {
    const config = normalizeLobbyNavConfig([
      { id: 'join', visible: false },
      { id: 'chat', visible: false },
    ]);
    expect(isHrefHiddenByLobbyNav(config, '/join')).toBe(true);
    expect(isHrefHiddenByLobbyNav(config, '/play?mode=join')).toBe(true);
    expect(isHrefHiddenByLobbyNav(config, '/host')).toBe(false);
    expect(isHrefHiddenByLobbyNav(config, '/play')).toBe(false);
    expect(isHrefHiddenByLobbyNav(config, '/chat')).toBe(true);
    expect(isHrefHiddenByLobbyNav(config, '/friends')).toBe(false);
    expect(isHrefHiddenByLobbyNav(config, 'https://example.com/chat')).toBe(false);
  });
});
