import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
  type ExecutionContext,
} from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AdminController } from './admin/admin.controller.js';
import { AuthStore } from './auth/auth.store.js';
import type { User } from './auth/auth.types.js';
import { AdminGuard } from './common/admin.guard.js';
import { SESSION_USER_KEY } from './common/session-auth.guard.js';
import { MemoryKv } from './kv/kv.store.js';
import { memoryHistoryStore, type HandHistoryStore } from './history/history.store.js';
import { RoomManager } from './rooms/room.js';
import { SiteConfigStore } from './site-config/site-config.store.js';
import { MemoryTableChipStore } from './table-chips/table-chips.store.js';
import { TournamentManager } from './contests/tournament.js';
import { AuthWalletStore } from './wallet/wallet.store.js';
import {
  MAX_TABLE_GAME_MIN_HANDS,
  STARTING_CHIP_GRANT,
  STARTING_WHUFFIE_GRANT,
  TABLE_GAME_MIN_HANDS,
  TABLE_GAME_WHUFFIES,
  WalletError,
} from './wallet/wallet.constants.js';

function memoryHistory(): HandHistoryStore {
  return memoryHistoryStore();
}

describe('AdminGuard', () => {
  function ctx(user: Partial<User> | undefined): ExecutionContext {
    const req = { [SESSION_USER_KEY]: user };
    return { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
  }

  it('allows users flagged is_admin', () => {
    expect(new AdminGuard().canActivate(ctx({ id: 'u1', isAdmin: true }))).toBe(true);
  });

  it('rejects non-admins and anonymous requests', () => {
    expect(() => new AdminGuard().canActivate(ctx({ id: 'u1', isAdmin: false }))).toThrow(
      ForbiddenException,
    );
    expect(() => new AdminGuard().canActivate(ctx(undefined))).toThrow(UnauthorizedException);
  });
});

describe('legacy admin backfill', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'admin-backfill-'));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('promotes former allowlisted usernames once when no admin exists', async () => {
    const auth = new AuthStore(dir);
    await auth.init();
    const shivam = await auth.seedUser('u1', 'Shivam', 'password1');
    await auth.seedUser('u2', 'alice', 'password1');
    expect(shivam.isAdmin).toBe(false);

    const reloaded = new AuthStore(dir);
    await reloaded.init();
    expect(reloaded.getUser('u1')?.isAdmin).toBe(true);
    expect(reloaded.getUser('u2')?.isAdmin).toBe(false);
  });
});

describe('site config + runtime economy', () => {
  let dir: string;
  let site: SiteConfigStore;
  let auth: AuthStore;
  let wallet: AuthWalletStore;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'admin-'));
    site = new SiteConfigStore(dir);
    await site.init();
    auth = new AuthStore(dir);
    auth.setEconomyProvider(() => site.getEconomy());
    await auth.init();
    wallet = new AuthWalletStore(auth);
    wallet.setEconomyProvider(() => site.getEconomy());
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('defaults match wallet constants', () => {
    const eco = site.getEconomy();
    expect(eco.startingChipGrant).toBe(STARTING_CHIP_GRANT);
    expect(eco.startingWhuffieGrant).toBe(STARTING_WHUFFIE_GRANT);
    expect(eco.tableGameWhuffies).toBe(TABLE_GAME_WHUFFIES);
  });

  it('persists Whuffies per completed table game, including 0', async () => {
    expect((await site.setEconomy({ tableGameWhuffies: 3 })).tableGameWhuffies).toBe(3);
    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getEconomy().tableGameWhuffies).toBe(3);

    expect((await site.setEconomy({ tableGameWhuffies: 0 })).tableGameWhuffies).toBe(0);
    expect(site.getEconomy().startingChipGrant).toBe(STARTING_CHIP_GRANT);
  });

  it('persists the minimum hands per table game, clamped to the max', async () => {
    expect(site.getEconomy().tableGameMinHands).toBe(TABLE_GAME_MIN_HANDS);
    expect((await site.setEconomy({ tableGameMinHands: 25 })).tableGameMinHands).toBe(25);
    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getEconomy().tableGameMinHands).toBe(25);

    expect((await site.setEconomy({ tableGameMinHands: 0 })).tableGameMinHands).toBe(0);
    expect((await site.setEconomy({ tableGameMinHands: 99_999 })).tableGameMinHands).toBe(
      MAX_TABLE_GAME_MIN_HANDS,
    );
  });

  it('signup uses configured starting grants', async () => {
    await site.setEconomy({ startingChipGrant: 42_000, startingWhuffieGrant: 100 });
    const session = await auth.signup('newbie', 'password12');
    expect(session.chipBalance).toBe(42_000);
    expect(session.whuffieBalance).toBe(100);
    expect(wallet.getBalance(session.userId)).toBe(42_000);
    expect(wallet.getWhuffieBalance(session.userId)).toBe(100);
  });

  it('refill respects configured threshold and grant', async () => {
    await auth.seedUser('u1', 'alice', 'password1');
    await site.setEconomy({ refillThreshold: 2_000, refillGrant: 7_000 });
    await wallet.debit('u1', STARTING_CHIP_GRANT - 1_500, 'buy_in');
    expect(wallet.getBalance('u1')).toBe(1_500);
    expect(wallet.refillInfo('u1').eligible).toBe(true);
    const after = await wallet.claimRefill('u1');
    expect(after.balance).toBe(1_500 + 7_000);
  });

  it('admin_credit increases balance', async () => {
    await auth.seedUser('u1', 'alice', 'password1');
    const before = wallet.getBalance('u1');
    const res = await wallet.credit('u1', 500, 'admin_credit');
    expect(res.balance).toBe(before + 500);
  });

  it('rejects claim above runtime threshold', async () => {
    await auth.seedUser('u1', 'alice', 'password1');
    await site.setEconomy({ refillThreshold: 100 });
    await expect(wallet.claimRefill('u1')).rejects.toBeInstanceOf(WalletError);
  });

  it('persists announcement to file', async () => {
    await site.setAnnouncement({ enabled: true, text: 'Hello players' });
    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getAnnouncement()).toEqual({ enabled: true, text: 'Hello players' });
  });

  it('persists home landing features', async () => {
    const features = site.getHomeFeatures();
    expect(features.length).toBeGreaterThanOrEqual(5);
    features[0] = { ...features[0]!, title: 'Edited Contests' };
    await site.setHomeFeatures(features);
    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getHomeFeatures()[0]!.title).toBe('Edited Contests');
  });

  it('persists pages copy', async () => {
    const pages = site.getPages();
    pages.host = {
      title: 'Host now',
      subtitle: 'Custom host blurb',
      image: 'https://cdn.example.com/uploads/images/host/pic.png',
      imageAlt: 'Custom host art',
    };
    await site.setPages(pages);
    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getPages().host.title).toBe('Host now');
    expect(reloaded.getPages().host.image).toBe(
      'https://cdn.example.com/uploads/images/host/pic.png',
    );
    expect(reloaded.getPages().host.imageAlt).toBe('Custom host art');
  });

  it('persists avatar preset overrides and ignores invalid URLs', async () => {
    const defaults = site.getAvatarPresets();
    expect(defaults.urls).toHaveLength(8);

    const custom = 'https://cdn.example.com/uploads/images/avatarPreset/custom.png';
    const urls = [...defaults.urls];
    urls[0] = custom;
    urls[1] = 'not-a-valid-url!!!';
    await site.setAvatarPresets({ urls });

    const saved = site.getAvatarPresets();
    expect(saved.urls[0]).toBe(custom);
    expect(saved.urls[1]).toBe(defaults.urls[1]);

    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getAvatarPresets().urls[0]).toBe(custom);
  });

  it('seeds arcade copy from classic when by-theme keys are missing', async () => {
    await writeFile(
      path.join(dir, 'site-config.json'),
      JSON.stringify({
        pages: {
          host: { title: 'Custom Classic Host', subtitle: 'Classic host blurb' },
        },
        homeFeatures: [
          {
            title: 'Classic Contests',
            body: 'Classic body',
            cta: 'Go',
            href: '/contests',
            image: '/home-knockout.webp',
            imageAlt: 'alt',
            imageFirst: true,
          },
        ],
      }),
    );
    const seeded = new SiteConfigStore(dir);
    await seeded.init();
    expect(seeded.getPages('v1').host.title).toBe('Custom Classic Host');
    expect(seeded.getPages('v2').host.title).toBe('Custom Classic Host');
    expect(seeded.getPages('v1').chat.title).toBe('Chat with Bots');
    expect(seeded.getHomeFeatures('v1')[0]!.title).toBe('Classic Contests');
    expect(seeded.getHomeFeatures('v2')[0]!.title).toBe('Classic Contests');
  });

  it('theme-scoped pages PATCH does not overwrite the other look', async () => {
    const classic = site.getPages('v1');
    classic.host = { title: 'Classic host', subtitle: 'Classic blurb' };
    await site.setPages(classic, 'v1');

    const arcade = site.getPages('v2');
    arcade.host = { title: 'Arcade host', subtitle: 'Arcade blurb' };
    await site.setPages(arcade, 'v2');

    expect(site.getPages('v1').host.title).toBe('Classic host');
    expect(site.getPages('v2').host.title).toBe('Arcade host');
    expect(site.getPages().host.title).toBe('Classic host');

    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getPages('v1').host.title).toBe('Classic host');
    expect(reloaded.getPages('v2').host.title).toBe('Arcade host');
  });

  it('theme-scoped home-features PATCH does not overwrite the other look', async () => {
    const classic = site.getHomeFeatures('v1');
    classic[0] = { ...classic[0]!, title: 'Classic Contests' };
    await site.setHomeFeatures(classic, 'v1');

    const arcade = site.getHomeFeatures('v2');
    arcade[0] = { ...arcade[0]!, title: 'Arcade Contests' };
    await site.setHomeFeatures(arcade, 'v2');

    expect(site.getHomeFeatures('v1')[0]!.title).toBe('Classic Contests');
    expect(site.getHomeFeatures('v2')[0]!.title).toBe('Arcade Contests');
    expect(site.getHomeFeatures()[0]!.title).toBe('Classic Contests');

    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getHomeFeatures('v1')[0]!.title).toBe('Classic Contests');
    expect(reloaded.getHomeFeatures('v2')[0]!.title).toBe('Arcade Contests');
  });

  it('persists room inactivity minutes', async () => {
    await site.setRoomSettings({ inactivityMinutes: 45 });
    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getRoomSettings().inactivityMinutes).toBe(45);
  });

  it('clamps the daily analysis allowance', async () => {
    expect(site.getRoomSettings().analysisDailyLimit).toBe(30);
    expect((await site.setRoomSettings({ analysisDailyLimit: 7 })).analysisDailyLimit).toBe(7);
    expect((await site.setRoomSettings({ analysisDailyLimit: 9_999 })).analysisDailyLimit).toBe(200);
    expect((await site.setRoomSettings({ analysisDailyLimit: -3 })).analysisDailyLimit).toBe(0);
  });

  it('defaults and persists the analysis coach prompt', async () => {
    const before = site.getRoomSettings().analysisCoachPrompt;
    expect(before).toContain("Texas Hold'em coach");
    const custom = 'You are a custom coach.\nReply with JSON only.';
    expect((await site.setRoomSettings({ analysisCoachPrompt: custom })).analysisCoachPrompt).toBe(
      custom,
    );
    expect((await site.setRoomSettings({ analysisCoachPrompt: '   ' })).analysisCoachPrompt).toBe(
      before,
    );
    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getRoomSettings().analysisCoachPrompt).toBe(before);
  });

  it('defaults, merges, clamps, and persists public table timings', async () => {
    expect(site.getRoomSettings().publicTable).toEqual({
      botFillSeconds: 15,
      nextHandSeconds: 10,
      turnSeconds: 20,
      idleCloseSeconds: 60,
    });
    await site.setRoomSettings({ publicTable: { nextHandSeconds: 5 } });
    await site.setRoomSettings({ publicTable: { botFillSeconds: 1, idleCloseSeconds: 99_999 } });
    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getRoomSettings().publicTable).toEqual({
      botFillSeconds: 3,
      nextHandSeconds: 5,
      turnSeconds: 20,
      idleCloseSeconds: 3600,
    });
  });

  it('defaults and persists bot name groups', async () => {
    const groups = site.getBotGroups();
    expect(groups.length).toBeGreaterThanOrEqual(3);
    expect(groups.some((g) => g.isDefault)).toBe(true);
    expect(groups.find((g) => g.isDefault)?.id).toBe('medium');
    expect(groups.filter((g) => g.labelId === 'level').map((g) => g.id).sort()).toEqual([
      'easy',
      'hard',
      'medium',
    ]);
    expect(site.getBotGroupLabels()).toEqual([
      { id: 'level', name: 'Level' },
      { id: 'groups', name: 'Groups' },
      { id: 'movies', name: 'Movies' },
    ]);
    expect(site.getBotNamePool().length).toBeGreaterThan(0);

    await site.setBotGroups(
      [
        {
          id: 'friends',
          name: 'Friendly table',
          names: ['Buddy', 'Pal', 'Mate'],
          isDefault: true,
          labelId: 'groups',
          description: 'Friendly crew',
          defaultPersonality: 'passive',
          namePersonalities: { Buddy: 'aggro' },
        },
        {
          id: 'villains',
          name: 'Villains',
          names: ['BluffKing', 'RiverGod'],
          isDefault: false,
          labelId: 'groups',
          description: '',
          defaultPersonality: 'maniac',
          namePersonalities: {},
        },
      ],
      [
        { id: 'level', name: 'Difficulty' },
        { id: 'groups', name: 'Packs' },
        { id: 'movies', name: 'Cinema' },
      ],
    );
    const after = site.getBotGroups();
    expect(after).toHaveLength(2);
    expect(after.map((g) => g.id).sort()).toEqual(['friends', 'villains']);
    expect(site.getBotGroupLabels()).toEqual([
      { id: 'level', name: 'Difficulty' },
      { id: 'groups', name: 'Packs' },
      { id: 'movies', name: 'Cinema' },
    ]);
    expect(site.getBotNamePool()).toEqual(['Buddy', 'Pal', 'Mate']);
    expect(site.getBotNamePool('villains')).toEqual(['BluffKing', 'RiverGod']);
    expect(site.getBotSeatingConfig().defaultPersonality).toBe('passive');
    expect(site.getBotSeatingConfig().namePersonalities.Buddy).toBe('aggro');
    expect(site.getBotSeatingConfig('villains').defaultPersonality).toBe('maniac');

    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getBotGroups()).toHaveLength(2);
    expect(reloaded.getBotNamePool('friends')[0]).toBe('Buddy');
    expect(reloaded.getBotSeatingConfig('friends').namePersonalities.Buddy).toBe('aggro');
    expect(reloaded.getBotGroupLabels()).toEqual([
      { id: 'level', name: 'Difficulty' },
      { id: 'groups', name: 'Packs' },
      { id: 'movies', name: 'Cinema' },
    ]);
  });

  it('defaults and persists named table bots', async () => {
    expect(site.getBotPersonas().some((p) => p.name === 'Ayush')).toBe(true);
    await site.setBotPersonas([
      { id: 'nina', name: 'Nina', personality: 'tight', enabled: true },
      { id: 'omar', name: 'Omar', personality: 'lag', enabled: false },
    ]);
    expect(site.getBotPersonas()).toEqual([
      { id: 'nina', name: 'Nina', personality: 'tight', enabled: true },
      { id: 'omar', name: 'Omar', personality: 'lag', enabled: false },
    ]);
    const reloaded = new SiteConfigStore(dir);
    await reloaded.init();
    expect(reloaded.getBotPersonas().map((p) => p.id)).toEqual(['nina', 'omar']);
  });
});

describe('AdminController userTrail', () => {
  function makeController(listTrail: (...args: unknown[]) => unknown) {
    const auth = { getUser: (id: string) => (id === 'u1' ? { id: 'u1' } : undefined) };
    const wallet = { listTrail };
    const none = {} as never;
    return new AdminController(
      none,
      auth as never,
      wallet as never,
      none,
      none,
      none,
      none,
      none,
      none,
      none,
      none,
      none,
    );
  }

  it('returns 404 for an unknown user', () => {
    const controller = makeController(async () => ({ entries: [], nextCursor: null }));
    expect(() => controller.userTrail('ghost', {})).toThrow(NotFoundException);
  });

  it('passes currency and cursor through to the wallet', async () => {
    const calls: unknown[][] = [];
    const controller = makeController(async (...args: unknown[]) => {
      calls.push(args);
      return { entries: [], nextCursor: null };
    });
    await controller.userTrail('u1', { currency: 'whuffies', before: 'abc', limit: '10' });
    expect(calls).toEqual([['u1', 'whuffies', { before: 'abc', limit: 10 }]]);
  });

  it('rejects an unknown currency', async () => {
    const controller = makeController(async () => ({ entries: [], nextCursor: null }));
    await expect(controller.userTrail('u1', { currency: 'gold' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

describe('admin live games listing', () => {
  it('lists private rooms and all contests', async () => {
    const rooms = new RoomManager(
      new MemoryKv(),
      memoryHistory(),
      new MemoryTableChipStore(),
    );
    const meta = rooms.create({
      name: 'Private Game',
      hostUserId: 'host1',
      isPrivate: true,
      config: {
        smallBlind: 5,
        bigBlind: 10,
        buyIn: 1000,
        turnTimeMs: 20_000,
        maxSeats: 6,
      },
    });
    const publicMeta = rooms.create({
      name: 'Public tables',
      hostUserId: 'house',
      isPrivate: false,
      matchmade: true,
      config: {
        smallBlind: 5,
        bigBlind: 10,
        buyIn: 1000,
        turnTimeMs: 20_000,
        maxSeats: 6,
      },
    });
    const all = rooms.listAllAdmin();
    expect(all.some((t) => t.tableId === meta.id && t.isPrivate)).toBe(true);
    expect(all.some((t) => t.tableId === publicMeta.id && t.matchmade && !t.isPrivate)).toBe(true);

    const tm = new TournamentManager(rooms);
    await tm.create({
      name: 'Cup',
      mode: 'chips',
      hostUserId: 'host1',
      hostName: 'Host',
      fieldSize: 4,
      startingStack: 1000,
      smallBlind: 5,
      bigBlind: 10,
      turnTimeMs: 20_000,
      botCount: 0,
      isPrivate: true,
      autoStart: false,
    });
    const contests = tm.listAll();
    expect(contests).toHaveLength(1);
    expect(contests[0]!.isPrivate).toBe(true);
    expect(tm.listPublic()).toHaveLength(0);
    expect(tm.listLive()).toHaveLength(1);
  });
});
