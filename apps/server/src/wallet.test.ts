import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthStore } from './auth/auth.store.js';
import { makeBotUserId } from './bot.js';
import { MemoryKv } from './kv/kv.store.js';
import { memoryHistoryStore, type HandHistoryStore } from './history/history.store.js';
import { completedTableGames, type Room, RoomManager } from './rooms/room.js';
import { MemoryTableChipStore } from './table-chips/table-chips.store.js';
import { MemoryTableStakeStore, recoverTableStakes } from './table-chips/table-stakes.store.js';
import type { Queryable } from './database/queryable.js';
import {
  AuthWalletStore,
  decodeTrailCursor,
  encodeTrailCursor,
} from './wallet/wallet.store.js';
import {
  defaultEconomy,
  REFILL_GRANT,
  REFILL_THRESHOLD,
  STARTING_CHIP_GRANT,
  STARTING_WHUFFIE_GRANT,
  TABLE_GAME_WHUFFIES,
  type TableGameRules,
  WalletError,
} from './wallet/wallet.constants.js';

function memoryHistory(): HandHistoryStore {
  return memoryHistoryStore();
}

describe('AuthWalletStore', () => {
  let dir: string;
  let auth: AuthStore;
  let wallet: AuthWalletStore;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'wallet-'));
    auth = new AuthStore(dir);
    await auth.init();
    await auth.seedUser('u1', 'alice', 'password1');
    await auth.seedUser('u2', 'bob', 'password1');
    wallet = new AuthWalletStore(auth);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('grants starting chips on signup/seed', () => {
    expect(wallet.getBalance('u1')).toBe(STARTING_CHIP_GRANT);
    expect(wallet.getWhuffieBalance('u1')).toBe(STARTING_WHUFFIE_GRANT);
  });

  it('credits Whuffies without touching chips', async () => {
    const chipsBefore = wallet.getBalance('u1');
    await wallet.creditWhuffies('u1', 250, 'contest_prize');
    expect(wallet.getWhuffieBalance('u1')).toBe(STARTING_WHUFFIE_GRANT + 250);
    expect(wallet.getBalance('u1')).toBe(chipsBefore);
  });

  it('debits and credits balance', async () => {
    await wallet.debit('u1', 1000, 'buy_in', 't1');
    expect(wallet.getBalance('u1')).toBe(STARTING_CHIP_GRANT - 1000);
    await wallet.credit('u1', 400, 'cash_out', 't1');
    expect(wallet.getBalance('u1')).toBe(STARTING_CHIP_GRANT - 600);
  });

  it('rejects insufficient debit', async () => {
    await expect(wallet.debit('u1', STARTING_CHIP_GRANT + 1, 'buy_in')).rejects.toBeInstanceOf(
      WalletError,
    );
    expect(wallet.getBalance('u1')).toBe(STARTING_CHIP_GRANT);
  });

  it('transfers Whuffies between two players', async () => {
    const result = await wallet.transferWhuffies('u1', 'u2', 2, {
      fromUsername: 'alice',
      toUsername: 'bob',
    });
    expect(result).toEqual({
      ok: true,
      fromBalance: STARTING_WHUFFIE_GRANT - 2,
      toBalance: STARTING_WHUFFIE_GRANT + 2,
    });
    expect(wallet.getWhuffieBalance('u1')).toBe(STARTING_WHUFFIE_GRANT - 2);
    expect(wallet.getWhuffieBalance('u2')).toBe(STARTING_WHUFFIE_GRANT + 2);
  });

  it('rejects a gift larger than the sender balance', async () => {
    await expect(
      wallet.transferWhuffies('u1', 'u2', STARTING_WHUFFIE_GRANT + 1, {
        fromUsername: 'alice',
        toUsername: 'bob',
      }),
    ).rejects.toMatchObject({ code: 'insufficient' });
    expect(wallet.getWhuffieBalance('u1')).toBe(STARTING_WHUFFIE_GRANT);
    expect(wallet.getWhuffieBalance('u2')).toBe(STARTING_WHUFFIE_GRANT);
  });

  it('rejects self, bot, unknown, and invalid gift amounts', async () => {
    const refs = { fromUsername: 'alice', toUsername: 'bob' };
    await expect(wallet.transferWhuffies('u1', 'u1', 1, refs)).rejects.toMatchObject({
      code: 'not_eligible',
    });
    await expect(
      wallet.transferWhuffies('u1', makeBotUserId('seat'), 1, refs),
    ).rejects.toMatchObject({ code: 'not_eligible' });
    await expect(wallet.transferWhuffies('u1', 'missing', 1, refs)).rejects.toMatchObject({
      code: 'unknown_user',
    });
    await expect(wallet.transferWhuffies('u1', 'u2', 0, refs)).rejects.toMatchObject({
      code: 'invalid_amount',
    });
    expect(wallet.getWhuffieBalance('u1')).toBe(STARTING_WHUFFIE_GRANT);
  });

  it('does not overdraft when two gifts race', async () => {
    await auth.seedUser('u3', 'carol', 'password1');
    const refsBob = { fromUsername: 'alice', toUsername: 'bob' };
    const refsCarol = { fromUsername: 'alice', toUsername: 'carol' };
    const results = await Promise.allSettled([
      wallet.transferWhuffies('u1', 'u2', 3, refsBob),
      wallet.transferWhuffies('u1', 'u3', 3, refsCarol),
    ]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled');
    const rejected = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(wallet.getWhuffieBalance('u1')).toBe(STARTING_WHUFFIE_GRANT - 3);
    expect(wallet.getWhuffieBalance('u2') + wallet.getWhuffieBalance('u3')).toBe(
      STARTING_WHUFFIE_GRANT * 2 + 3,
    );
  });

  it('allows free refill only below threshold', async () => {
    await wallet.debit('u1', STARTING_CHIP_GRANT - (REFILL_THRESHOLD - 1), 'buy_in');
    expect(wallet.getBalance('u1')).toBe(REFILL_THRESHOLD - 1);
    expect(wallet.refillInfo('u1').eligible).toBe(true);
    const after = await wallet.claimRefill('u1');
    expect(after.balance).toBe(REFILL_THRESHOLD - 1 + REFILL_GRANT);
    await expect(wallet.claimRefill('u1')).rejects.toBeInstanceOf(WalletError);
  });
});

type LedgerInsert = {
  table: string;
  userId: string;
  tableId: string;
  delta: number;
  reason: string;
  balanceAfter: number;
};

/** Records ledger inserts; answers the opening-entry probe and trail selects. */
class FakeLedgerPool implements Queryable {
  inserts: LedgerInsert[] = [];
  selects: Array<{ text: string; params: unknown[] }> = [];
  trailRows: unknown[] = [];

  async query(text: string, params: unknown[] = []) {
    const insert = /INSERT INTO (\w+)/.exec(text);
    if (insert) {
      const [, userId, tableId, delta, reason, balanceAfter] = params as [
        string,
        string,
        string,
        number,
        string,
        number,
      ];
      this.inserts.push({ table: insert[1]!, userId, tableId, delta, reason, balanceAfter });
      return { rows: [] };
    }
    const probe = /SELECT 1 FROM (\w+)/.exec(text);
    if (probe) {
      const hit = this.inserts.some((r) => r.table === probe[1] && r.userId === params[0]);
      return { rows: hit ? [{ '?column?': 1 }] : [] };
    }
    this.selects.push({ text, params });
    return { rows: this.trailRows };
  }
}

describe('AuthWalletStore ledger trail', () => {
  let dir: string;
  let auth: AuthStore;
  let wallet: AuthWalletStore;
  let pool: FakeLedgerPool;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'wallet-trail-'));
    auth = new AuthStore(dir);
    await auth.init();
    await auth.seedUser('u1', 'alice', 'password1');
    await auth.seedUser('u2', 'bob', 'password1');
    wallet = new AuthWalletStore(auth);
    pool = new FakeLedgerPool();
    wallet.setPool(pool);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('records chip changes with the balance after each change', async () => {
    await wallet.credit('u1', 500, 'admin_credit');
    await wallet.debit('u1', 200, 'admin_reset');
    expect(pool.inserts).toEqual([
      {
        table: 'chip_ledger',
        userId: 'u1',
        tableId: '',
        delta: STARTING_CHIP_GRANT,
        reason: 'opening_balance',
        balanceAfter: STARTING_CHIP_GRANT,
      },
      {
        table: 'chip_ledger',
        userId: 'u1',
        tableId: '',
        delta: 500,
        reason: 'admin_credit',
        balanceAfter: STARTING_CHIP_GRANT + 500,
      },
      {
        table: 'chip_ledger',
        userId: 'u1',
        tableId: '',
        delta: -200,
        reason: 'admin_reset',
        balanceAfter: STARTING_CHIP_GRANT + 300,
      },
    ]);
  });

  it('records Whuffie changes in the Whuffie ledger', async () => {
    await wallet.creditWhuffies('u1', 250, 'contest_prize', 'c1');
    await wallet.debitWhuffies('u1', 100, 'admin_reset');
    expect(pool.inserts.filter((r) => r.table === 'chip_ledger')).toEqual([]);
    expect(pool.inserts).toEqual([
      {
        table: 'whuffie_ledger',
        userId: 'u1',
        tableId: '',
        delta: STARTING_WHUFFIE_GRANT,
        reason: 'opening_balance',
        balanceAfter: STARTING_WHUFFIE_GRANT,
      },
      {
        table: 'whuffie_ledger',
        userId: 'u1',
        tableId: 'c1',
        delta: 250,
        reason: 'contest_prize',
        balanceAfter: STARTING_WHUFFIE_GRANT + 250,
      },
      {
        table: 'whuffie_ledger',
        userId: 'u1',
        tableId: '',
        delta: -100,
        reason: 'admin_reset',
        balanceAfter: STARTING_WHUFFIE_GRANT + 150,
      },
    ]);
  });

  it('records gift_sent and gift_received with the other username', async () => {
    await wallet.transferWhuffies('u1', 'u2', 2, {
      fromUsername: 'alice',
      toUsername: 'bob',
    });
    expect(pool.inserts.filter((r) => r.reason === 'gift_sent' || r.reason === 'gift_received')).toEqual([
      {
        table: 'whuffie_ledger',
        userId: 'u1',
        tableId: 'bob',
        delta: -2,
        reason: 'gift_sent',
        balanceAfter: STARTING_WHUFFIE_GRANT - 2,
      },
      {
        table: 'whuffie_ledger',
        userId: 'u2',
        tableId: 'alice',
        delta: 2,
        reason: 'gift_received',
        balanceAfter: STARTING_WHUFFIE_GRANT + 2,
      },
    ]);
  });

  it('writes the opening entry only once', async () => {
    await wallet.ensureStartingBalance('u1');
    await wallet.ensureStartingBalance('u1');
    const fresh = new AuthWalletStore(auth);
    fresh.setPool(pool);
    await fresh.ensureStartingBalance('u1');
    const openings = pool.inserts.filter((r) => r.reason === 'opening_balance');
    expect(openings).toHaveLength(1);
    expect(openings[0]).toMatchObject({ table: 'chip_ledger', delta: STARTING_CHIP_GRANT });
  });

  it('skips the opening entry for a zero balance', async () => {
    auth.setEconomyProvider(() => ({ ...defaultEconomy(), startingWhuffieGrant: 0 }));
    await auth.seedUser('u0', 'zero', 'password0');
    await wallet.ensureStartingWhuffies('u0');
    expect(pool.inserts.filter((r) => r.table === 'whuffie_ledger')).toEqual([]);
  });

  it('pages the trail newest first with a keyset cursor', async () => {
    const ts = '2026-10-05T12:00:00.123456Z';
    pool.trailRows = [
      {
        id: 'a',
        table_id: 'c1',
        delta: 250,
        reason: 'contest_prize',
        balance_after: 400,
        created_at: new Date('2026-10-05T12:00:01Z'),
        cursor_ts: '2026-10-05T12:00:01.000000Z',
      },
      {
        id: 'b',
        table_id: '',
        delta: '150',
        reason: 'offline_win',
        balance_after: null,
        created_at: '2026-10-05T12:00:00.123Z',
        cursor_ts: ts,
      },
      {
        id: 'c',
        table_id: '',
        delta: 1,
        reason: 'offline_win',
        balance_after: 1,
        created_at: '2026-10-05T11:00:00Z',
        cursor_ts: '2026-10-05T11:00:00.000000Z',
      },
    ];
    const before = encodeTrailCursor('2026-10-06T00:00:00.000000Z', 'z');
    const page = await wallet.listTrail('u1', 'whuffies', { before, limit: 2 });

    const select = pool.selects.at(-1)!;
    expect(select.text).toContain('FROM whuffie_ledger');
    expect(select.text).toContain('(created_at, id) < ($2::timestamptz, $3)');
    expect(select.params).toEqual(['u1', '2026-10-06T00:00:00.000000Z', 'z', 3]);

    expect(page.entries).toEqual([
      {
        id: 'a',
        currency: 'whuffies',
        delta: 250,
        balanceAfter: 400,
        reason: 'contest_prize',
        refId: 'c1',
        createdAt: Date.parse('2026-10-05T12:00:01Z'),
      },
      {
        id: 'b',
        currency: 'whuffies',
        delta: 150,
        balanceAfter: null,
        reason: 'offline_win',
        refId: '',
        createdAt: Date.parse('2026-10-05T12:00:00.123Z'),
      },
    ]);
    expect(decodeTrailCursor(page.nextCursor!)).toEqual({ ts, id: 'b' });
  });

  it('returns no cursor on the last page', async () => {
    pool.trailRows = [];
    const page = await wallet.listTrail('u1', 'chips');
    expect(page).toEqual({ entries: [], nextCursor: null });
    expect(pool.selects.at(-1)!.params).toEqual(['u1', 26]);
  });

  it('rejects a malformed cursor', async () => {
    await expect(
      wallet.listTrail('u1', 'chips', { before: 'not-a-cursor' }),
    ).rejects.toMatchObject({ code: 'invalid_cursor' });
  });

  it('returns an empty trail without a database', async () => {
    const offline = new AuthWalletStore(auth);
    expect(await offline.listTrail('u1', 'chips')).toEqual({ entries: [], nextCursor: null });
  });
});

describe('Room wallet economy', () => {
  let dir: string;
  let auth: AuthStore;
  let wallet: AuthWalletStore;
  let rooms: RoomManager;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'room-wallet-'));
    auth = new AuthStore(dir);
    await auth.init();
    await auth.seedUser('u1', 'alice', 'password1');
    await auth.seedUser('u2', 'bob', 'password2');
    wallet = new AuthWalletStore(auth);
    rooms = new RoomManager(new MemoryKv(), memoryHistory(), new MemoryTableChipStore(), wallet);
  });

  afterEach(async () => {
    await settle();
    await rm(dir, { recursive: true, force: true });
  });

  function hostedRoom() {
    const meta = rooms.create({
      name: 'Cash',
      hostUserId: 'u1',
      isPrivate: true,
      config: {
        maxSeats: 6,
        smallBlind: 5,
        bigBlind: 10,
        buyIn: 1000,
        turnTimeMs: 20_000,
      },
    });
    return rooms.get(meta.id)!;
  }

  const settle = () => new Promise((r) => setTimeout(r, 20));

  it('hosted table: sit debits the buy-in and standing credits the stack', async () => {
    const room = hostedRoom();
    const before = wallet.getBalance('u1');
    const sit = await room.sit('u1', 'alice', 0, 1000);
    expect(sit.ok).toBe(true);
    expect(wallet.getBalance('u1')).toBe(before - 1000);
    expect(room.state.players[0]!.stack).toBe(1000);

    room.state.players[0]!.stack = 750;
    expect(room.stand('u1', 0).ok).toBe(true);
    await settle();
    expect(wallet.getBalance('u1')).toBe(before - 250);
  });

  it('hosted table: leaving credits the stack', async () => {
    const room = hostedRoom();
    const before = wallet.getBalance('u1');
    await room.sit('u1', 'alice', 0, 1000);
    room.state.players[0]!.stack = 1800;
    expect(room.leave('u1').ok).toBe(true);
    await settle();
    expect(wallet.getBalance('u1')).toBe(before + 800);
  });

  it('hosted table: rejects a sit the bankroll cannot cover', async () => {
    await wallet.debit('u1', STARTING_CHIP_GRANT - 999, 'buy_in');
    const room = hostedRoom();
    const sit = await room.sit('u1', 'alice', 0, 1000);
    expect(sit.ok).toBe(false);
    expect(sit.error).toMatch(/not enough chips/i);
    expect(room.state.players[0]!.status).toBe('empty');
    expect(wallet.getBalance('u1')).toBe(999);
  });

  it('hosted table: refunds the buy-in when the seat is taken', async () => {
    const room = hostedRoom();
    await room.sit('u1', 'alice', 0, 1000);
    const before = wallet.getBalance('u2');
    const sit = await room.sit('u2', 'bob', 0, 1000);
    expect(sit.ok).toBe(false);
    expect(wallet.getBalance('u2')).toBe(before);
  });

  it('hosted table: top-up debits the amount added', async () => {
    const room = hostedRoom();
    const before = wallet.getBalance('u1');
    await room.sit('u1', 'alice', 0, 1000);
    room.state.players[0]!.stack = 0;
    room.state.street = 'waiting';
    const top = await room.doTopUp('u1', 0, 600);
    expect(top.ok).toBe(true);
    expect(room.state.players[0]!.stack).toBe(600);
    expect(wallet.getBalance('u1')).toBe(before - 1600);
  });

  it('hosted table: rejects a top-up the bankroll cannot cover', async () => {
    const room = hostedRoom();
    await room.sit('u1', 'alice', 0, 1000);
    await wallet.debit('u1', wallet.getBalance('u1') - 100, 'buy_in');
    room.state.players[0]!.stack = 0;
    room.state.street = 'waiting';
    const top = await room.doTopUp('u1', 0, 1000);
    expect(top.ok).toBe(false);
    expect(room.state.players[0]!.stack).toBe(0);
    expect(wallet.getBalance('u1')).toBe(100);
  });

  it('hosted table: kick cashes out and rejoining is a fresh buy-in', async () => {
    const room = hostedRoom();
    const before = wallet.getBalance('u2');
    await room.sit('u2', 'bob', 1, 1000);
    room.state.players[1]!.stack = 420;
    const kick = await room.kickPlayer('u1', 1);
    expect(kick.ok).toBe(true);
    expect(wallet.getBalance('u2')).toBe(before - 580);

    const rejoin = await room.sit('u2', 'bob', 2, 1000);
    expect(rejoin.ok).toBe(true);
    expect(room.state.players[2]!.stack).toBe(1000);
    expect(wallet.getBalance('u2')).toBe(before - 1580);
  });

  it('hosted table: server shutdown credits seated stacks', async () => {
    const room = hostedRoom();
    const before = wallet.getBalance('u1');
    await room.sit('u1', 'alice', 0, 1000);
    room.state.players[0]!.stack = 1300;
    await rooms.shutdownAll();
    expect(wallet.getBalance('u1')).toBe(before + 300);
    expect(rooms.get(room.meta.id)).toBeUndefined();
  });

  it('hosted table with bots: sit still debits the human buy-in', async () => {
    const meta = rooms.create({
      name: 'Host',
      hostUserId: 'u1',
      isPrivate: true,
      config: {
        maxSeats: 6,
        smallBlind: 5,
        bigBlind: 10,
        buyIn: 1000,
        turnTimeMs: 20_000,
      },
    });
    const room = rooms.get(meta.id)!;
    expect(room.meta.playMoney).toBeFalsy();
    expect(room.addBot('u1').ok).toBe(true);
    expect(room.meta.playMoney).toBeFalsy();

    const empty = room.state.players.find((p) => p.status === 'empty')!.seat;
    const before = wallet.getBalance('u1');
    const sit = await room.sit('u1', 'alice', empty, 1000);
    expect(sit.ok).toBe(true);
    expect(wallet.getBalance('u1')).toBe(before - 1000);
  });

  it('public matchmade table: sit debits the buy-in and rejects player-added bots', async () => {
    const meta = rooms.create({
      name: 'Public tables',
      hostUserId: 'felt-house',
      isPrivate: false,
      matchmade: true,
      config: {
        maxSeats: 6,
        smallBlind: 5,
        bigBlind: 10,
        buyIn: 1000,
        turnTimeMs: 20_000,
      },
    });
    const room = rooms.get(meta.id)!;
    expect(room.addBot('felt-house', undefined, 1000, 2).ok).toBe(false);
    expect(room.meta.playMoney).toBeFalsy();

    const empty = room.state.players.find((p) => p.status === 'empty')!.seat;
    const before = wallet.getBalance('u1');
    const sit = await room.sit('u1', 'alice', empty, 1000);
    expect(sit.ok).toBe(true);
    expect(wallet.getBalance('u1')).toBe(before - 1000);
    expect(room.state.players[empty]!.stack).toBe(1000);
  });

  it('bot wallets start at 0 and record signed buy-ins without blocking play', async () => {
    const botId = makeBotUserId('ledger');
    expect(wallet.getBalance(botId)).toBe(0);
    await wallet.debit(botId, 1000, 'buy_in', 't1');
    expect(wallet.getBalance(botId)).toBe(-1000);
    await wallet.credit(botId, 1400, 'table_cash_out', 't1');
    expect(wallet.getBalance(botId)).toBe(400);
  });
});

describe('Table stake crash recovery', () => {
  let dir: string;
  let auth: AuthStore;
  let wallet: AuthWalletStore;
  let stakes: MemoryTableStakeStore;
  let rooms: RoomManager;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'room-stakes-'));
    auth = new AuthStore(dir);
    await auth.init();
    await auth.seedUser('u1', 'alice', 'password1');
    await auth.seedUser('u2', 'bob', 'password2');
    wallet = new AuthWalletStore(auth);
    stakes = new MemoryTableStakeStore();
    rooms = new RoomManager(new MemoryKv(), memoryHistory(), new MemoryTableChipStore(), wallet);
    rooms.setStakeStore(stakes);
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  const settle = () => new Promise((r) => setTimeout(r, 20));

  function createRoom(playMoney = false) {
    const meta = rooms.create({
      name: 'Cash',
      hostUserId: 'u1',
      isPrivate: true,
      playMoney,
      config: { maxSeats: 6, smallBlind: 5, bigBlind: 10, buyIn: 1000, turnTimeMs: 20_000 },
    });
    return rooms.get(meta.id)!;
  }

  it('tracks the stack from buy-in through hand end, and clears it on leave', async () => {
    const room = createRoom();
    await room.sit('u1', 'alice', 0, 1000);
    await room.sit('u2', 'bob', 1, 1000);
    room.setReady('u1', true);
    room.setReady('u2', true);
    room.state.street = 'payout';
    room.state.players[0]!.stack = 1400;
    room.state.players[1]!.stack = 600;
    await (room as unknown as { afterStateChange(): Promise<void> }).afterStateChange();
    room.leave('u2');
    await settle();

    expect(await stakes.takeAll()).toEqual([{ tableId: room.meta.id, userId: 'u1', stack: 1400 }]);
  });

  it('refunds stakes left by a crash at the next boot, exactly once', async () => {
    const room = createRoom();
    const before = wallet.getBalance('u1');
    await room.sit('u1', 'alice', 0, 1000);
    room.state.players[0]!.stack = 0;
    room.state.street = 'waiting';
    await room.doTopUp('u1', 0, 700);
    await settle();
    expect(wallet.getBalance('u1')).toBe(before - 1700);

    // Crash: the process dies, so the room is never shut down.
    expect(await recoverTableStakes(stakes, wallet)).toEqual({ refunded: 1, chips: 700, failed: 0 });
    expect(wallet.getBalance('u1')).toBe(before - 1000);
    expect(await recoverTableStakes(stakes, wallet)).toEqual({ refunded: 0, chips: 0, failed: 0 });
  });

  it('keeps a stake whose refund fails so the next boot retries it', async () => {
    await stakes.hold('t1', 'ghost', 500);
    expect(await recoverTableStakes(stakes, wallet)).toEqual({ refunded: 0, chips: 0, failed: 1 });
    expect(await stakes.takeAll()).toEqual([{ tableId: 't1', userId: 'ghost', stack: 500 }]);
  });

  it('shutting down mid-hand voids the hand and returns every bet', async () => {
    const room = createRoom();
    const before1 = wallet.getBalance('u1');
    const before2 = wallet.getBalance('u2');
    await room.sit('u1', 'alice', 0, 1000);
    await room.sit('u2', 'bob', 1, 1000);
    room.setReady('u1', true);
    room.setReady('u2', true);
    expect(room.state.pot).toBeGreaterThan(0);

    await rooms.shutdownAll();
    expect(wallet.getBalance('u1')).toBe(before1);
    expect(wallet.getBalance('u2')).toBe(before2);
    expect(await stakes.takeAll()).toEqual([]);
  });

  it('records stakes for hosted tables that used to be practice', async () => {
    const room = createRoom(true);
    await room.sit('u1', 'alice', 0, 1000);
    await settle();
    expect(await stakes.takeAll()).toEqual([{ tableId: room.meta.id, userId: 'u1', stack: 1000 }]);
  });
});

describe('completedTableGames', () => {
  const seat = (userId: string | null, stack: number, status = 'seated') => ({
    userId,
    stack,
    status,
  });

  it('is empty when nobody busted', () => {
    const players = [seat('u1', 500), seat('u2', 1500)];
    expect(completedTableGames(players, new Set(['u1', 'u2']))).toEqual([]);
  });

  it('awards the busted player and the last one holding chips', () => {
    const players = [seat('u1', 2000), seat('u2', 0), seat(null, 0, 'empty')];
    expect(completedTableGames(players, new Set(['u1', 'u2']))).toEqual(['u2', 'u1']);
  });

  it('skips the winner while others still have chips, and skips bots', () => {
    const players = [seat('u1', 1200), seat('u2', 0), seat('bot:x', 800)];
    expect(completedTableGames(players, new Set(['u1', 'u2', 'bot:x']))).toEqual(['u2']);
    const botBust = [seat('u1', 2000), seat('bot:x', 0)];
    expect(completedTableGames(botBust, new Set(['u1', 'bot:x']))).toEqual(['u1']);
  });

  it('ignores players who were not dealt into the hand', () => {
    const players = [seat('u1', 2000), seat('u2', 0)];
    expect(completedTableGames(players, new Set(['u1']))).toEqual([]);
  });
});

describe('Table game Whuffies', () => {
  let dir: string;
  let auth: AuthStore;
  let wallet: AuthWalletStore;
  let rooms: RoomManager;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), 'room-whuffies-'));
    auth = new AuthStore(dir);
    await auth.init();
    await auth.seedUser('u1', 'alice', 'password1');
    await auth.seedUser('u2', 'bob', 'password2');
    wallet = new AuthWalletStore(auth);
    rooms = new RoomManager(new MemoryKv(), memoryHistory(), new MemoryTableChipStore(), wallet);
    rules = { whuffies: TABLE_GAME_WHUFFIES, minHands: 0 };
    rooms.setTableGameRules(() => rules);
  });

  afterEach(async () => {
    await settle();
    await rm(dir, { recursive: true, force: true });
  });

  let rules: TableGameRules;
  const settle = () => new Promise((r) => setTimeout(r, 50));
  const whuffies = (userId: string) => wallet.getWhuffieBalance(userId) - STARTING_WHUFFIE_GRANT;

  async function seatPair(opts: { playMoney?: boolean } = {}) {
    const meta = rooms.create({
      name: 'Cash',
      hostUserId: 'u1',
      isPrivate: true,
      playMoney: opts.playMoney,
      config: { maxSeats: 6, smallBlind: 5, bigBlind: 10, buyIn: 1000, turnTimeMs: 20_000 },
    });
    const room = rooms.get(meta.id)!;
    expect((await room.sit('u1', 'alice', 0, 1000)).ok).toBe(true);
    expect((await room.sit('u2', 'bob', 1, 1000)).ok).toBe(true);
    return room;
  }

  const endHand = async (room: Room) => {
    await (room as unknown as { afterStateChange(): Promise<void> }).afterStateChange();
    await settle();
  };

  /** Deal a real hand, then end it with the given stacks (default: nobody busts). */
  async function playHand(room: Room, stacks: [number, number] = [1000, 1000]) {
    room.setReady('u1', true);
    room.setReady('u2', true);
    expect(room.state.street).not.toBe('waiting');
    room.state.street = 'payout';
    room.state.players[0]!.stack = stacks[0];
    room.state.players[1]!.stack = stacks[1];
    await endHand(room);
  }

  const bust: [number, number] = [2000, 0];

  it('awards both players when a hosted game ends, once per hand', async () => {
    const room = await seatPair();
    await playHand(room, bust);
    await vi.waitFor(() => {
      expect(whuffies('u1')).toBe(TABLE_GAME_WHUFFIES);
      expect(whuffies('u2')).toBe(TABLE_GAME_WHUFFIES);
    });

    await endHand(room);
    expect(whuffies('u1')).toBe(TABLE_GAME_WHUFFIES);
  });

  it('uses the configured amount, and 0 disables the award', async () => {
    rules = { whuffies: 5, minHands: 0 };
    await playHand(await seatPair(), bust);
    await vi.waitFor(() => {
      expect(whuffies('u2')).toBe(5);
    });

    rules = { whuffies: 0, minHands: 0 };
    await playHand(await seatPair(), bust);
    expect(whuffies('u2')).toBe(5);
  });

  it('awards hosted tables that include bots or used to be practice', async () => {
    await playHand(await seatPair({ playMoney: true }), bust);
    await vi.waitFor(() => {
      expect(whuffies('u1')).toBe(TABLE_GAME_WHUFFIES);
      expect(whuffies('u2')).toBe(TABLE_GAME_WHUFFIES);
    });
  });

  it('skips public matchmade tables', async () => {
    const meta = rooms.create({
      name: 'Public',
      hostUserId: 'felt-house',
      isPrivate: false,
      matchmade: true,
      config: { maxSeats: 6, smallBlind: 5, bigBlind: 10, buyIn: 1000, turnTimeMs: 20_000 },
    });
    const room = rooms.get(meta.id)!;
    expect((await room.sit('u1', 'alice', 0, 1000)).ok).toBe(true);
    expect((await room.sit('u2', 'bob', 1, 1000)).ok).toBe(true);
    (room as unknown as { dealHand(): unknown }).dealHand();
    expect(room.state.street).not.toBe('waiting');
    room.state.street = 'payout';
    room.state.players[0]!.stack = bust[0];
    room.state.players[1]!.stack = bust[1];
    await endHand(room);
    expect(whuffies('u1')).toBe(0);
    expect(whuffies('u2')).toBe(0);
  });

  it('pays nothing for a game shorter than the minimum hands', async () => {
    rules = { whuffies: 1, minHands: 3 };
    const room = await seatPair();
    await playHand(room);
    await playHand(room, bust);
    expect(whuffies('u1')).toBe(0);
    expect(whuffies('u2')).toBe(0);
  });

  it('pays once the game has lasted the minimum hands', async () => {
    rules = { whuffies: 1, minHands: 3 };
    const room = await seatPair();
    await playHand(room);
    await playHand(room);
    await playHand(room, bust);
    await vi.waitFor(() => {
      expect(whuffies('u1')).toBe(1);
      expect(whuffies('u2')).toBe(1);
    });
  });

  it('busting again right after a top-up does not pay (no rebuy farming)', async () => {
    rules = { whuffies: 1, minHands: 2 };
    const room = await seatPair();
    await playHand(room);
    await playHand(room, bust);
    expect(whuffies('u2')).toBe(1);

    await vi.waitFor(() => {
      expect(room.state.players[1]!.stack).toBe(1000);
    });
    await playHand(room, [3000, 0]);
    expect(whuffies('u1')).toBe(1);
    expect(whuffies('u2')).toBe(1);
  });
});
