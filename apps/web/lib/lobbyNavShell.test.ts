import { describe, expect, it } from 'vitest';
import { DEFAULT_LOBBY_NAV, type LobbyNavConfig } from '@poker/protocol';
import { groupedLobbyNav, mobileOverflowNav, mobileTabBar } from './lobbyNav';

describe('groupedLobbyNav', () => {
  it('groups the default sidebar into Play / Compete / Social / Improve', () => {
    const groups = groupedLobbyNav(DEFAULT_LOBBY_NAV);
    expect(groups.map((g) => g.label)).toEqual(['Play', 'Compete', 'Social', 'Improve']);
    expect(groups[0].items.map((i) => i.id)).toEqual(['host', 'join', 'public', 'solo']);
    expect(groups[1].items.map((i) => i.id)).toEqual(['contests']);
    expect(groups[2].items.map((i) => i.id)).toEqual(['friends']);
    expect(groups[3].items.map((i) => i.id)).toEqual(['analysis']);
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
});

describe('mobileTabBar / mobileOverflowNav', () => {
  it('puts Home, Play, Contests, Friends in the tab bar and the rest in More', () => {
    expect(mobileTabBar(DEFAULT_LOBBY_NAV).map((i) => i.id)).toEqual([
      'home',
      'play',
      'contests',
      'friends',
    ]);
    expect(mobileOverflowNav(DEFAULT_LOBBY_NAV).map((i) => i.id)).toEqual([
      'public',
      'offline',
      'analysis',
    ]);
  });

  it('never loses a visible item between the two lists', () => {
    const config: LobbyNavConfig = DEFAULT_LOBBY_NAV.map((c) => ({ ...c, visible: true }));
    const all = [...mobileTabBar(config), ...mobileOverflowNav(config)].map((i) => i.id).sort();
    expect(all).toEqual(['analysis', 'chat', 'contests', 'friends', 'home', 'offline', 'play', 'public']);
  });
});
