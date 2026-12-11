import { describe, expect, it } from 'vitest';
import { DEFAULT_GAME_CATALOG, DEFAULT_LOBBY_NAV, type GameCatalogConfig } from '@poker/protocol';
import { readAdminPreviewToken } from './adminPreviewCookie';
import { adminTestingLinks, canShowTestingPages, isAdminTestingLinkActive } from './adminTestingNav';
import { isHiddenFromPlayers, isNavGatedPath } from './navGate';
import { isDevEnvironment } from './site';

describe('adminTestingLinks', () => {
  it('lists pages and games the public sidebar hides', () => {
    const games: GameCatalogConfig = DEFAULT_GAME_CATALOG.map((game) =>
      game.id === 'ludo' ? { ...game, visible: false } : game,
    );
    const links = adminTestingLinks(DEFAULT_LOBBY_NAV, games);
    expect(links.map((link) => link.href)).toEqual(['/chat', '/ludo']);
    expect(links.map((link) => link.label)).toEqual(['Chat', 'Ludo']);
  });

  it('is empty when every sidebar item is visible', () => {
    const nav = DEFAULT_LOBBY_NAV.map((item) => ({ ...item, visible: true }));
    expect(adminTestingLinks(nav, DEFAULT_GAME_CATALOG)).toEqual([]);
  });
});

describe('isAdminTestingLinkActive', () => {
  it('matches join mode and a hidden game route', () => {
    const [chat, ludo] = adminTestingLinks(DEFAULT_LOBBY_NAV, [
      { id: 'ludo', visible: false },
    ]);
    expect(chat && isAdminTestingLinkActive(chat, '/chat')).toBe(true);
    expect(ludo && isAdminTestingLinkActive(ludo, '/ludo/room-1')).toBe(true);
    expect(ludo && isAdminTestingLinkActive(ludo, '/games')).toBe(false);
  });
});

describe('nav gate', () => {
  it('hides configured pages from players and ignores unrelated routes', () => {
    expect(isNavGatedPath('/chat')).toBe(true);
    expect(isNavGatedPath('/profile')).toBe(false);
    expect(isHiddenFromPlayers(DEFAULT_LOBBY_NAV, DEFAULT_GAME_CATALOG, '/chat')).toBe(true);
    expect(isHiddenFromPlayers(DEFAULT_LOBBY_NAV, DEFAULT_GAME_CATALOG, '/learn')).toBe(false);
    expect(
      isHiddenFromPlayers(
        DEFAULT_LOBBY_NAV,
        DEFAULT_GAME_CATALOG.map((game) => (game.id === 'ludo' ? { ...game, visible: false } : game)),
        '/ludo',
      ),
    ).toBe(true);
  });
});

describe('readAdminPreviewToken', () => {
  it('accepts a session token and rejects anything else', () => {
    const token = 'a'.repeat(64);
    expect(readAdminPreviewToken(token)).toBe(token);
    expect(readAdminPreviewToken(encodeURIComponent(token))).toBe(token);
    expect(readAdminPreviewToken('admin')).toBeNull();
    expect(readAdminPreviewToken('')).toBeNull();
  });
});

describe('isDevEnvironment & canShowTestingPages', () => {
  it('detects local dev and dev.* hosts, and rejects production', () => {
    expect(isDevEnvironment('development', 'pokr.site')).toBe(true);
    expect(isDevEnvironment('production', 'dev.pokr.site')).toBe(true);
    expect(isDevEnvironment('production', 'localhost:3000')).toBe(true);
    expect(isDevEnvironment('production', '127.0.0.1:3000')).toBe(true);
    expect(isDevEnvironment('production', 'pokr.site')).toBe(false);
  });

  it('only allows testing pages for superadmins on dev', () => {
    expect(canShowTestingPages(true, true)).toBe(true);
    expect(canShowTestingPages(true, false)).toBe(false);
    expect(canShowTestingPages(false, true)).toBe(false);
    expect(canShowTestingPages(false, false)).toBe(false);
  });
});
