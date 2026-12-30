import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { NotFoundException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_LOBBY_NAV,
  DEFAULT_MOBILE_TAB_BAR,
  normalizeSiteChrome,
  siteChromeLobbyNav,
  siteChromeMobileTabBar,
} from '@poker/protocol';
import { BotChatController } from '../bot/bot-chat.controller.js';
import { SiteConfigStore } from './site-config.store.js';
import { loadSiteChrome } from './site-chrome.js';
import { normalizeSiteConfig } from './site-config.types.js';

describe('lobby nav site config', () => {
  let dir: string;
  let site: SiteConfigStore;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'site-lobby-nav-'));
    site = new SiteConfigStore(dir);
    await site.init();
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('seeds defaults for snapshots saved before the field existed', () => {
    expect(normalizeSiteConfig({ announcement: { enabled: false, text: '' } }).lobbyNav).toEqual(
      DEFAULT_LOBBY_NAV,
    );
    expect(normalizeSiteConfig({ announcement: { enabled: false, text: '' } }).mobileTabBar).toEqual(
      DEFAULT_MOBILE_TAB_BAR,
    );
    expect(site.isLobbyNavVisible('chat')).toBe(false);
    expect(site.getMobileTabBar()).toEqual(DEFAULT_MOBILE_TAB_BAR);
  });
});

describe('site chrome JSON', () => {
  const previous = process.env.SITE_CHROME_PATH;
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'site-chrome-'));
  });

  afterEach(async () => {
    if (previous === undefined) delete process.env.SITE_CHROME_PATH;
    else process.env.SITE_CHROME_PATH = previous;
    await rm(dir, { recursive: true, force: true });
  });

  it('loads headings, sidebar access, and mobile bar order from the JSON file', async () => {
    const file = path.join(dir, 'site-chrome.json');
    await writeFile(
      file,
      JSON.stringify({
        pages: { host: { heading: 'Open a room', subtitle: 'Share the code.' } },
        sidebar: [
          { id: 'chat', label: 'Banter', access: 'players' },
          { id: 'contests', label: 'Cups', access: 'hidden' },
        ],
        mobileBottomBar: [
          { id: 'home', label: 'Home', shortLabel: 'Home', access: 'players' },
          { id: 'play', label: 'Play', shortLabel: 'Play', access: 'players' },
          { id: 'chat', label: 'Banter', shortLabel: 'Chat', access: 'players' },
          { id: 'profile', label: 'You', shortLabel: 'You', access: 'players' },
        ],
        games: [{ id: 'ludo', access: 'hidden' }],
      }),
    );
    process.env.SITE_CHROME_PATH = file;
    const chrome = loadSiteChrome();
    expect(chrome.pages.host.heading).toBe('Open a room');
    expect(chrome.sidebar[0]).toEqual({ id: 'chat', label: 'Banter', access: 'players' });
    const nav = siteChromeLobbyNav(chrome);
    expect(nav[0]).toEqual({ id: 'chat', visible: true, label: 'Banter' });
    expect(nav.find((item) => item.id === 'contests')?.visible).toBe(false);
    expect(siteChromeMobileTabBar(chrome)).toEqual(['play', 'chat', 'public']);
    expect(chrome.games.find((game) => game.id === 'ludo')?.access).toBe('hidden');
    expect(chrome.games.find((game) => game.id === 'teen-patti')?.access).toBe('players');
  });

  it('caps visible mobile shortcuts at 3 and keeps home and profile', () => {
    const chrome = normalizeSiteChrome({
      mobileBottomBar: [
        { id: 'learn', access: 'players' },
        { id: 'play', access: 'players' },
        { id: 'chat', access: 'players' },
        { id: 'friends', access: 'players' },
      ],
    });
    expect(siteChromeMobileTabBar(chrome)).toEqual(['learn', 'play', 'chat']);
    expect(chrome.mobileBottomBar[0]?.id).toBe('home');
    expect(chrome.mobileBottomBar.at(-1)?.id).toBe('profile');
  });
});

describe('BotChatController when chat is hidden', () => {
  function controller(chatVisible: boolean): BotChatController {
    const chat = { listProviders: () => ['cohere'] };
    const site = {
      isLobbyNavVisible: (id: string) => (id === 'chat' ? chatVisible : true),
      getBotChatStarters: () => [],
    };
    return new BotChatController(chat as never, site as never);
  }

  it('returns 404 from providers and create', async () => {
    const c = controller(false);
    expect(() => c.listProviders({} as never)).toThrow(NotFoundException);
    await expect(c.create({} as never, {}, {} as never)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('serves providers when chat is visible', () => {
    expect(controller(true).listProviders({} as never).providers).toEqual(['cohere']);
  });

  it('lets an admin load chat while it is hidden from players', () => {
    expect(controller(false).listProviders({ isAdmin: true } as never).providers).toEqual(['cohere']);
  });
});
