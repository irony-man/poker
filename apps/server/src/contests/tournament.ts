import { nanoid } from 'nanoid';
import {
  buildBlindSchedule,
  contestChipPayouts,
  contestPayoutTable,
  contestWhuffieForPlace,
  resolveHandLimit,
  type BlindLevel,
  type ContestBlindInfo,
  type ContestEntrant,
  type ContestMode,
  type ContestPendingInvite,
  type ContestPlacement,
  type ContestPlayerAssignment,
  type ContestStatus,
  type ContestView,
  validateContestFieldSize,
} from '@poker/protocol';
import { isBotUserId } from '../bot.js';
import { Room, RoomManager } from '../rooms/room.js';
import { WalletError, type WalletStore } from '../wallet/wallet.constants.js';
import type { ContestPersistence, PersistedContest } from './contest.store.js';
import { UnlimitedWalletStore } from '../wallet/wallet.store.js';
import type { RatedContest, RatingDelta } from '../ratings/rating.service.js';

export type ContestRatingHook = (contest: RatedContest) => Promise<Map<string, RatingDelta>>;

export interface CreateContestOpts {
  name: string;
  mode: ContestMode;
  hostUserId: string;
  hostName: string;
  fieldSize: number;
  startingStack: number;
  smallBlind: number;
  bigBlind: number;
  turnTimeMs: number;
  /** Wallet chips each entrant pays (0 = free). */
  entryFee?: number;
  /** Deprecated; ignored — contests are humans-only. */
  botCount: number;
  isPrivate: boolean;
  inviteCode?: string;
  autoStart: boolean;
  handLimit?: number;
  startsAt?: number | null;
}

export interface ContestEntrantInternal extends ContestEntrant {
  isBot: boolean;
}

export interface ContestState {
  id: string;
  inviteCode: string;
  name: string;
  mode: ContestMode;
  status: ContestStatus;
  hostUserId: string;
  fieldSize: number;
  /** Always 0 — contests are humans-only (field kept for wire/state shape). */
  botFillMax: number;
  startingStack: number;
  smallBlind: number;
  bigBlind: number;
  turnTimeMs: number;
  /** Wallet chips each entrant pays (0 = free). */
  entryFee: number;
  isPrivate: boolean;
  autoStart: boolean;
  /** Fixed hands for rounds mode; null for chips. */
  handLimit: number | null;
  handsPlayed: number;
  entrants: ContestEntrantInternal[];
  /** Invited friends awaiting registration. */
  pendingInvites: ContestPendingInvite[];
  placements: ContestPlacement[];
  tableId: string | null;
  levelIndex: number;
  handsAtLevel: number;
  schedule: BlindLevel[];
  createdAt: number;
  startedAt: number | null;
  completedAt: number | null;
  startsAt: number | null;
  /** userId → current table. */
  activeTableByUser: Map<string, string>;
  /** Tables owned by this contest. */
  tableIds: Set<string>;
  /**
   * Humans whose wallet entry is held by this contest: `entryFee` for paid contests, or
   * `startingStack` for legacy snapshots saved before contests went free (refunded on restore).
   */
  entryPaid: Set<string>;
  /** userId → stack after the last finished hand / top-up; used to refund if a restart interrupts play. */
  lastStacks: Map<string, number>;
  /** userId → tie key for rating draws (same knockout hand or equal final stack). */
  ratingTies?: Map<string, string>;
}

type SendFn = (msg: unknown) => void;

export class TournamentManager {
  private contests = new Map<string, ContestState>();
  private byInvite = new Map<string, string>();
  private watchers = new Map<string, Map<string, SendFn>>(); // contestId → userId → send
  private rooms: RoomManager;
  private wallet: WalletStore;
  /** Humans whose legacy chip buy-in has been refunded. */
  private walletSettled = new Map<string, Set<string>>(); // contestId → userIds
  /** Humans who already received their completion Whuffies for this contest. */
  private prizeSettled = new Map<string, Set<string>>(); // contestId → userIds
  /** Fan-out public + mine contest lists (set by ContestsService). */
  private onListChange: ((c: ContestState) => void) | null = null;
  private persistence: ContestPersistence | null = null;
  /** Serializes snapshot writes so a slow save never overwrites a newer one. */
  private saveChain: Promise<void> = Promise.resolve();
  /** Per-contest FIFO queue for register / unregister / start / cancel. */
  private contestChains = new Map<string, Promise<void>>();

  constructor(rooms: RoomManager, wallet: WalletStore = new UnlimitedWalletStore()) {
    this.rooms = rooms;
    this.wallet = wallet;
    rooms.setTournamentHook((room) => this.onRoomHandEnded(room));
    rooms.setTournamentStacksHook((room) => this.onRoomStacksChanged(room));
  }

  setListChangeHandler(handler: ((c: ContestState) => void) | null): void {
    this.onListChange = handler;
  }

  private ratingHook: ContestRatingHook | null = null;

  setRatingHook(hook: ContestRatingHook | null): void {
    this.ratingHook = hook;
  }

  setPersistence(persistence: ContestPersistence | null): void {
    this.persistence = persistence;
  }

  private notifyListChange(c: ContestState): void {
    this.persist(c);
    this.onListChange?.(c);
  }

  private persist(c: ContestState): void {
    const store = this.persistence;
    if (!store) return;
    const snapshot = this.toPersisted(c);
    this.saveChain = this.saveChain
      .then(() => store.save(snapshot))
      .catch((err) => {
        console.error('[contests] persist failed', c.id, err);
      });
  }

  /** Wait for queued snapshot writes (tests / shutdown). */
  flushPersistence(): Promise<void> {
    return this.saveChain;
  }

  /**
   * Load saved contests on boot. Contests that were mid-game lost their in-memory table,
   * so they are cancelled. Any legacy chip buy-ins are refunded.
   */
  async restore(): Promise<void> {
    if (!this.persistence) return;
    const saved = await this.persistence.loadAll();
    for (const p of saved) {
      if (this.contests.has(p.id)) continue;
      const c = this.fromPersisted(p);
      this.contests.set(c.id, c);
      if (c.status === 'registering' || c.status === 'running') {
        this.byInvite.set(c.inviteCode, c.id);
      }
      if (c.status === 'registering') {
        await this.refundLegacyEntries(c);
      } else if (c.status === 'running') {
        await this.cancelInterrupted(c);
      } else if (c.status === 'completed' && c.entryFee > 0) {
        this.payWinner(c, null);
        this.persist(c);
      }
    }
  }

  /**
   * Return chip buy-ins collected before contests stopped using the wallet.
   * Paid contests (`entryFee > 0`) keep their entries while registering.
   */
  private async refundLegacyEntries(c: ContestState): Promise<void> {
    if (c.entryFee > 0 || c.entryPaid.size === 0) return;
    for (const userId of [...c.entryPaid]) {
      if (isBotUserId(userId)) {
        c.entryPaid.delete(userId);
        continue;
      }
      try {
        await this.wallet.credit(userId, c.startingStack, 'cash_out', c.id);
        c.entryPaid.delete(userId);
      } catch (err) {
        console.error('[wallet] legacy contest entry refund failed', c.id, userId, err);
      }
    }
    this.persist(c);
  }

  private async cancelInterrupted(c: ContestState): Promise<void> {
    const settled = this.walletSettled.get(c.id) ?? new Set<string>();
    this.walletSettled.set(c.id, settled);
    for (const e of c.entrants) {
      if (e.isBot || isBotUserId(e.userId)) continue;
      if (!c.entryPaid.has(e.userId) || settled.has(e.userId)) continue;
      // Paid contests refund the entry; legacy contests refund the last known stack.
      const amount =
        c.entryFee > 0
          ? c.entryFee
          : Math.max(0, Math.floor(c.lastStacks.get(e.userId) ?? c.startingStack));
      try {
        if (amount > 0) await this.wallet.credit(e.userId, amount, 'cash_out', c.id);
        settled.add(e.userId);
      } catch (err) {
        console.error('[wallet] interrupted contest refund failed', c.id, e.userId, err);
      }
    }
    c.status = 'cancelled';
    c.completedAt = Date.now();
    c.activeTableByUser.clear();
    this.byInvite.delete(c.inviteCode);
    this.persist(c);
  }

  private recordStacks(c: ContestState, room: Room): void {
    for (const p of room.state.players) {
      if (!p.userId || p.status === 'empty') continue;
      c.lastStacks.set(p.userId, p.stack);
    }
  }

  private onRoomStacksChanged(room: Room): void {
    const t = room.meta.tournament;
    if (!t) return;
    const c = this.contests.get(t.contestId);
    if (!c || c.status !== 'running') return;
    this.recordStacks(c, room);
    this.persist(c);
  }

  private toPersisted(c: ContestState): PersistedContest {
    return {
      v: 1,
      id: c.id,
      inviteCode: c.inviteCode,
      name: c.name,
      mode: c.mode,
      status: c.status,
      hostUserId: c.hostUserId,
      fieldSize: c.fieldSize,
      startingStack: c.startingStack,
      smallBlind: c.smallBlind,
      bigBlind: c.bigBlind,
      turnTimeMs: c.turnTimeMs,
      entryFee: c.entryFee,
      isPrivate: c.isPrivate,
      autoStart: c.autoStart,
      handLimit: c.handLimit,
      handsPlayed: c.handsPlayed,
      entrants: c.entrants.map((e) => ({ ...e })),
      pendingInvites: c.pendingInvites.map((inv) => ({ ...inv })),
      placements: c.placements.map((p) => ({ ...p })),
      tableId: c.tableId,
      levelIndex: c.levelIndex,
      handsAtLevel: c.handsAtLevel,
      createdAt: c.createdAt,
      startedAt: c.startedAt,
      completedAt: c.completedAt,
      startsAt: c.startsAt,
      activeTableByUser: [...c.activeTableByUser],
      tableIds: [...c.tableIds],
      entryPaid: [...c.entryPaid],
      walletSettled: [...(this.walletSettled.get(c.id) ?? [])],
      prizeSettled: [...(this.prizeSettled.get(c.id) ?? [])],
      lastStacks: Object.fromEntries(c.lastStacks),
    };
  }

  private fromPersisted(p: PersistedContest): ContestState {
    if (p.walletSettled.length > 0) this.walletSettled.set(p.id, new Set(p.walletSettled));
    if (p.prizeSettled.length > 0) this.prizeSettled.set(p.id, new Set(p.prizeSettled));
    return {
      id: p.id,
      inviteCode: p.inviteCode,
      name: p.name,
      mode: p.mode,
      status: p.status,
      hostUserId: p.hostUserId,
      fieldSize: p.fieldSize,
      botFillMax: 0,
      startingStack: p.startingStack,
      smallBlind: p.smallBlind,
      bigBlind: p.bigBlind,
      turnTimeMs: p.turnTimeMs,
      entryFee: p.entryFee ?? 0,
      isPrivate: p.isPrivate,
      autoStart: p.autoStart,
      handLimit: p.handLimit,
      handsPlayed: p.handsPlayed,
      entrants: p.entrants.map((e) => ({ ...e })),
      pendingInvites: p.pendingInvites ?? [],
      placements: p.placements ?? [],
      tableId: p.tableId,
      levelIndex: p.levelIndex,
      handsAtLevel: p.handsAtLevel,
      schedule: buildBlindSchedule(p.smallBlind, p.bigBlind),
      createdAt: p.createdAt,
      startedAt: p.startedAt,
      completedAt: p.completedAt,
      startsAt: p.startsAt ?? null,
      activeTableByUser: new Map(p.activeTableByUser ?? []),
      tableIds: new Set(p.tableIds ?? []),
      entryPaid: new Set(p.entryPaid ?? []),
      lastStacks: new Map(Object.entries(p.lastStacks ?? {})),
    };
  }

  async create(opts: CreateContestOpts): Promise<ContestView> {
    const sizeErr = validateContestFieldSize(opts.mode, opts.fieldSize);
    if (sizeErr) throw new Error(sizeErr);
    if (opts.bigBlind < opts.smallBlind) throw new Error('bigBlind must be >= smallBlind');
    const inviteCode = opts.inviteCode ?? this.allocateInviteCode();
    if (this.byInvite.has(inviteCode)) {
      throw new Error('Room code already in use');
    }

    const handLimit = resolveHandLimit(opts.mode, opts.handLimit);
    const id = nanoid(10);
    const entryFee = Math.max(0, Math.floor(opts.entryFee ?? 0));
    const hostCharge = await this.debitEntry(id, entryFee, opts.hostUserId);
    if (!hostCharge.ok) throw new Error(hostCharge.error);
    if (this.byInvite.has(inviteCode)) {
      if (hostCharge.paid) await this.creditEntry(id, entryFee, opts.hostUserId);
      throw new Error('Room code already in use');
    }
    // Contests are humans-only; ignore legacy botCount from older clients.
    const botFillMax = 0;
    const contest: ContestState = {
      id,
      inviteCode,
      name: opts.name,
      mode: opts.mode,
      status: 'registering',
      hostUserId: opts.hostUserId,
      fieldSize: opts.fieldSize,
      botFillMax,
      startingStack: opts.startingStack,
      smallBlind: opts.smallBlind,
      bigBlind: opts.bigBlind,
      turnTimeMs: opts.turnTimeMs,
      entryFee,
      isPrivate: opts.isPrivate,
      autoStart: opts.autoStart,
      handLimit,
      handsPlayed: 0,
      entrants: [],
      pendingInvites: [],
      placements: [],
      tableId: null,
      levelIndex: 0,
      handsAtLevel: 0,
      schedule: buildBlindSchedule(opts.smallBlind, opts.bigBlind),
      createdAt: Date.now(),
      startedAt: null,
      completedAt: null,
      startsAt: opts.startsAt ?? null,
      activeTableByUser: new Map(),
      tableIds: new Set(),
      entryPaid: new Set(),
      lastStacks: new Map(),
    };

    contest.entrants.push({
      userId: opts.hostUserId,
      name: opts.hostName,
      isBot: false,
      registeredAt: Date.now(),
    });
    if (hostCharge.paid) contest.entryPaid.add(opts.hostUserId);

    this.contests.set(id, contest);
    this.byInvite.set(inviteCode, id);

    const view = this.toView(contest);
    this.notifyListChange(contest);
    return view;
  }

  private enqueueContest<T>(contestId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.contestChains.get(contestId) ?? Promise.resolve();
    const run = prev.then(fn);
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    this.contestChains.set(contestId, tail);
    void tail.finally(() => {
      if (this.contestChains.get(contestId) === tail) {
        this.contestChains.delete(contestId);
      }
    });
    return run;
  }

  register(
    contestId: string,
    userId: string,
    name: string,
  ): Promise<{ ok: boolean; error?: string; contest?: ContestView }> {
    return this.enqueueContest(contestId, () => this.registerUnlocked(contestId, userId, name));
  }

  private async registerUnlocked(
    contestId: string,
    userId: string,
    name: string,
  ): Promise<{ ok: boolean; error?: string; contest?: ContestView }> {
    const c = this.contests.get(contestId);
    if (!c) return { ok: false, error: 'Contest not found' };
    if (c.status === 'completed') return { ok: false, error: 'Contest has ended' };
    if (c.status === 'cancelled') return { ok: false, error: 'Contest was cancelled' };
    if (c.status !== 'registering') return { ok: false, error: 'Registration closed' };
    if (c.entrants.some((e) => e.userId === userId)) {
      return { ok: true, contest: this.toView(c) };
    }
    if (c.entrants.length >= c.fieldSize) return { ok: false, error: 'Contest full' };

    const charge = await this.debitEntry(c.id, c.entryFee, userId);
    if (!charge.ok) return { ok: false, error: charge.error };
    // State may have changed while the debit was in flight.
    const alreadyIn = c.entrants.some((e) => e.userId === userId);
    const lateError =
      c.status !== 'registering'
        ? 'Registration closed'
        : !alreadyIn && c.entrants.length >= c.fieldSize
          ? 'Contest full'
          : null;
    if (alreadyIn || lateError) {
      if (charge.paid) await this.creditEntry(c.id, c.entryFee, userId);
      return lateError ? { ok: false, error: lateError } : { ok: true, contest: this.toView(c) };
    }
    if (charge.paid) c.entryPaid.add(userId);

    c.entrants.push({
      userId,
      name,
      isBot: isBotUserId(userId),
      registeredAt: Date.now(),
    });
    c.pendingInvites = c.pendingInvites.filter((inv) => inv.userId !== userId);
    this.broadcast(c.id);
    this.notifyListChange(c);

    if (c.autoStart && c.entrants.length >= c.fieldSize) {
      const started = await this.startContest(c);
      if (!started.ok) {
        return { ok: true, contest: this.toView(c), error: started.error };
      }
    }

    return { ok: true, contest: this.toView(c) };
  }

  unregister(
    contestId: string,
    userId: string,
  ): Promise<{ ok: boolean; error?: string; contest?: ContestView }> {
    return this.enqueueContest(contestId, () => this.unregisterUnlocked(contestId, userId));
  }

  private async unregisterUnlocked(
    contestId: string,
    userId: string,
  ): Promise<{ ok: boolean; error?: string; contest?: ContestView }> {
    const c = this.contests.get(contestId);
    if (!c) return { ok: false, error: 'Contest not found' };
    if (c.status !== 'registering') return { ok: false, error: 'Registration closed' };
    if (userId === c.hostUserId) return { ok: false, error: 'Host cannot unregister' };
    if (!c.entrants.some((e) => e.userId === userId)) {
      return { ok: true, contest: this.toView(c) };
    }

    if (c.entryPaid.has(userId)) {
      const refunded = await this.creditEntry(c.id, c.entryFee, userId);
      if (!refunded) {
        return { ok: false, error: 'Could not refund the entry fee. Please try again.' };
      }
      c.entryPaid.delete(userId);
    }
    c.entrants = c.entrants.filter((e) => e.userId !== userId);
    this.broadcast(c.id);
    this.notifyListChange(c);
    return { ok: true, contest: this.toView(c) };
  }

  /** Debit a paid entry; `paid` is false for free contests and bots. */
  private async debitEntry(
    contestId: string,
    entryFee: number,
    userId: string,
  ): Promise<{ ok: true; paid: boolean } | { ok: false; error: string }> {
    if (entryFee <= 0 || isBotUserId(userId)) return { ok: true, paid: false };
    try {
      await this.wallet.debit(userId, entryFee, 'contest_entry', contestId);
      return { ok: true, paid: true };
    } catch (err) {
      if (err instanceof WalletError && err.code === 'insufficient') {
        return { ok: false, error: 'Not enough chips for this entry fee' };
      }
      console.error('[wallet] contest entry debit failed', contestId, userId, err);
      return { ok: false, error: 'Could not take the entry fee' };
    }
  }

  /** Refund one paid entry; returns false (and logs) when the wallet credit fails. */
  private async creditEntry(contestId: string, entryFee: number, userId: string): Promise<boolean> {
    try {
      await this.wallet.credit(userId, entryFee, 'cash_out', contestId);
      return true;
    } catch (err) {
      console.error('[wallet] contest entry refund failed', contestId, userId, err);
      return false;
    }
  }

  /**
   * Account deletion: drop from registering contests; cancel if they hosted.
   * Running tables are vacated separately via RoomManager.leaveUser.
   */
  async removeUser(userId: string): Promise<void> {
    this.detachWatcherAll(userId);
    for (const c of [...this.contests.values()]) {
      const invitesBefore = c.pendingInvites.length;
      c.pendingInvites = c.pendingInvites.filter((inv) => inv.userId !== userId);
      if (c.pendingInvites.length !== invitesBefore) this.persist(c);
      if (c.status !== 'registering') continue;
      if (c.hostUserId === userId) {
        await this.cancelRegistering(c);
      } else if (c.entrants.some((e) => e.userId === userId)) {
        await this.unregister(c.id, userId);
      }
    }
  }

  private cancelRegistering(c: ContestState): Promise<void> {
    return this.enqueueContest(c.id, async () => {
      if (c.status !== 'registering') return;
      c.status = 'cancelled';
      c.completedAt = Date.now();
      await this.refundPaidEntries(c);
      this.broadcastEvent(c.id, {
        type: 'contest_event',
        contestId: c.id,
        event: 'contest_cancelled',
        message: 'Contest cancelled',
      });
      this.broadcast(c.id);
      this.notifyListChange(c);
    });
  }

  /** Refund every paid entry once (tracked in `walletSettled`). */
  private async refundPaidEntries(c: ContestState): Promise<void> {
    if (c.entryFee <= 0) return;
    const settled = this.walletSettled.get(c.id) ?? new Set<string>();
    this.walletSettled.set(c.id, settled);
    for (const userId of [...c.entryPaid]) {
      if (settled.has(userId)) continue;
      settled.add(userId);
      if (!(await this.creditEntry(c.id, c.entryFee, userId))) settled.delete(userId);
    }
  }

  start(
    contestId: string,
    userId: string,
  ): Promise<{ ok: boolean; error?: string; contest?: ContestView }> {
    return this.enqueueContest(contestId, () => this.startUnlocked(contestId, userId));
  }

  private async startUnlocked(
    contestId: string,
    userId: string,
  ): Promise<{ ok: boolean; error?: string; contest?: ContestView }> {
    const c = this.contests.get(contestId);
    if (!c) return { ok: false, error: 'Contest not found' };
    if (userId !== c.hostUserId) return { ok: false, error: 'Only host can start' };
    if (c.status !== 'registering') return { ok: false, error: 'Already started' };

    if (c.entrants.length < 2) {
      return {
        ok: false,
        error: 'Need at least 2 players to start',
      };
    }
    if (c.entrants.length > 9) return { ok: false, error: 'Contest needs 2–9 entrants' };

    const started = await this.startContest(c);
    if (!started.ok) return { ok: false, error: started.error, contest: this.toView(c) };
    return { ok: true, contest: this.toView(c) };
  }

  get(contestId: string): ContestView | undefined {
    const c = this.contests.get(contestId);
    return c ? this.toView(c) : undefined;
  }

  /**
   * Record friends invited to this contest (host-facing lobby list).
   * Merges by userId; skips anyone already registered.
   */
  recordPendingInvites(
    contestId: string,
    invites: Array<{ userId: string; name: string }>,
  ): ContestView | undefined {
    const c = this.contests.get(contestId);
    if (!c) return undefined;
    if (c.status !== 'registering') return this.toView(c);
    const now = Date.now();
    const seated = new Set(c.entrants.map((e) => e.userId));
    const byId = new Map(c.pendingInvites.map((inv) => [inv.userId, inv]));
    for (const inv of invites) {
      if (seated.has(inv.userId)) continue;
      const existing = byId.get(inv.userId);
      byId.set(inv.userId, {
        userId: inv.userId,
        name: inv.name,
        invitedAt: existing?.invitedAt ?? now,
      });
    }
    c.pendingInvites = [...byId.values()].sort((a, b) => a.invitedAt - b.invitedAt);
    this.broadcast(c.id);
    this.notifyListChange(c);
    return this.toView(c);
  }

  getByInvite(code: string): ContestView | undefined {
    const id = this.byInvite.get(code);
    return id ? this.get(id) : undefined;
  }

  listPublic(): ContestView[] {
    return [...this.contests.values()]
      .filter((c) => !c.isPrivate && c.status === 'registering')
      .map((c) => this.toView(c));
  }

  /** Public contests in every status, newest first. Home still uses `listPublic` for open registration only. */
  listPublicBrowse(): ContestView[] {
    return [...this.contests.values()]
      .filter((c) => !c.isPrivate)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((c) => this.toView(c));
  }

  /** Host cancels a contest that has not started. Paid entries are refunded. */
  async cancelByHost(
    contestId: string,
    userId: string,
  ): Promise<{ ok: true; contest: ContestView } | { ok: false; error: string }> {
    const c = this.contests.get(contestId);
    if (!c) return { ok: false, error: 'Contest not found' };
    if (c.hostUserId !== userId) return { ok: false, error: 'Only the host can cancel' };
    if (c.status === 'running') return { ok: false, error: 'A live contest cannot be cancelled' };
    if (c.status !== 'registering') return { ok: false, error: 'This contest is already finished' };
    await this.cancelRegistering(c);
    return { ok: true, contest: this.toView(c) };
  }

  /** All contests for admin (including private / finished). */
  listAll(): ContestView[] {
    return [...this.contests.values()]
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((c) => this.toView(c));
  }

  /** Contests still open for play (not finished/cancelled). */
  listLive(): ContestView[] {
    return [...this.contests.values()]
      .filter((c) => c.status === 'registering' || c.status === 'running')
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((c) => this.toView(c));
  }

  /** Contests the user hosts or is registered in (active first). */
  listForUser(userId: string): ContestView[] {
    return [...this.contests.values()]
      .filter(
        (c) =>
          c.status !== 'cancelled' &&
          (c.hostUserId === userId || c.entrants.some((e) => e.userId === userId)),
      )
      .sort((a, b) => {
        const rank = (s: ContestStatus) =>
          s === 'registering' ? 0 : s === 'running' ? 1 : 2;
        const d = rank(a.status) - rank(b.status);
        if (d !== 0) return d;
        return b.createdAt - a.createdAt;
      })
      .map((c) => this.toView(c));
  }

  attachWatcher(contestId: string, userId: string, send: SendFn): boolean {
    if (!this.contests.has(contestId)) return false;
    let map = this.watchers.get(contestId);
    if (!map) {
      map = new Map();
      this.watchers.set(contestId, map);
    }
    map.set(userId, send);
    send({ type: 'contest_sync', contest: this.toView(this.contests.get(contestId)!) });
    return true;
  }

  detachWatcher(contestId: string, userId: string): void {
    this.watchers.get(contestId)?.delete(userId);
  }

  detachWatcherAll(userId: string): void {
    for (const map of this.watchers.values()) {
      map.delete(userId);
    }
  }

  /** Test helper: eliminate a user from a chips contest. */
  forceEliminate(contestId: string, userId: string): void {
    const c = this.contests.get(contestId);
    if (!c || c.mode !== 'chips') return;
    this.eliminatePlayers(c, [userId]);
    const alive = this.aliveEntrants(c);
    if (alive.length <= 1) {
      if (alive[0]) this.placePlayer(c, alive[0].userId, 1);
      this.finishContest(c);
    }
  }

  /** Test helper: run post-hand contest bookkeeping as if a room hand ended. */
  forceHandEnded(contestId: string): void {
    const c = this.contests.get(contestId);
    if (!c?.tableId) return;
    const room = this.rooms.get(c.tableId);
    if (!room) return;
    this.onRoomHandEnded(room);
  }

  private async startContest(c: ContestState): Promise<{ ok: boolean; error?: string }> {
    if (c.status !== 'registering') return { ok: false, error: 'Already started' };

    c.status = 'running';
    c.startedAt = Date.now();
    this.broadcastEvent(c.id, {
      type: 'contest_event',
      contestId: c.id,
      event: 'contest_started',
      message: 'Contest started',
    });
    this.openTable(c);
    this.broadcast(c.id);
    this.notifyListChange(c);
    return { ok: true };
  }

  private openTable(c: ContestState): void {
    const n = c.entrants.length;
    const level = c.schedule[0]!;
    // Paid contests play the stake everyone bought; top-ups would bypass the entry fee.
    const allowTopUp = c.mode === 'rounds' && c.entryFee === 0;
    const meta = this.rooms.create({
      name: `${c.name} — Table`,
      hostUserId: c.hostUserId,
      isPrivate: true,
      config: {
        maxSeats: n,
        smallBlind: level.smallBlind,
        bigBlind: level.bigBlind,
        buyIn: c.startingStack,
        turnTimeMs: c.turnTimeMs,
      },
      tournament: {
        contestId: c.id,
        mode: c.mode,
        allowTopUp,
        handsPlayed: 0,
        handLimit: c.mode === 'rounds' ? c.handLimit : null,
      },
    });
    c.tableId = meta.id;
    c.tableIds.add(meta.id);
    const room = this.rooms.get(meta.id)!;
    c.entrants.forEach((e, i) => {
      room.forceSeat(e.userId, e.name, i, c.startingStack);
      c.activeTableByUser.set(e.userId, meta.id);
      c.lastStacks.set(e.userId, c.startingStack);
    });
    this.emitMatchAssigned(c, meta.id, c.entrants.map((e) => e.userId));
    room.scheduleTournamentAutoStart();
  }

  private onRoomHandEnded(room: Room): void {
    const t = room.meta.tournament;
    if (!t) return;
    const c = this.contests.get(t.contestId);
    if (!c || c.status !== 'running') return;

    c.handsPlayed += 1;
    c.handsAtLevel += 1;
    if (room.meta.tournament) {
      room.meta.tournament = {
        ...room.meta.tournament,
        handsPlayed: c.handsPlayed,
        handLimit: c.mode === 'rounds' ? c.handLimit : room.meta.tournament.handLimit ?? null,
      };
    }
    const level = c.schedule[c.levelIndex];
    if (level && c.handsAtLevel >= level.durationHands && c.levelIndex < c.schedule.length - 1) {
      c.levelIndex += 1;
      c.handsAtLevel = 0;
      const next = c.schedule[c.levelIndex]!;
      room.applyBlindLevel(next.smallBlind, next.bigBlind);
    } else if (level) {
      room.applyBlindLevel(
        c.schedule[c.levelIndex]!.smallBlind,
        c.schedule[c.levelIndex]!.bigBlind,
      );
    }

    this.recordStacks(c, room);
    if (c.mode === 'chips') {
      this.processChipsHand(c, room);
    } else {
      this.processRoundsHand(c, room);
    }
    this.broadcast(c.id);
    this.persist(c);
  }

  private processChipsHand(c: ContestState, room: Room): void {
    const busted = room.playersBusted();
    if (busted.length > 0) {
      const ordered = [...busted].sort((a, b) => a.seat - b.seat);
      for (const p of ordered) this.markRatingTie(c, p.userId, `hand:${c.handsPlayed}`);
      this.eliminatePlayers(
        c,
        ordered.map((p) => p.userId),
      );
      for (const p of ordered) {
        room.eliminateSeat(p.seat);
      }
    }

    const alive = room.playersWithChips();
    if (alive.length <= 1) {
      if (alive[0]) {
        this.placePlayer(c, alive[0].userId, 1);
        room.systemChatPublic('Dealer', `${alive[0].name ?? 'Player'} wins the contest!`);
      }
      room.freezeTournamentMatch();
      this.finishContest(c, room);
      return;
    }

    room.scheduleTournamentAutoStart();
  }

  private processRoundsHand(c: ContestState, room: Room): void {
    // Bots rebuy automatically so the session keeps moving.
    room.autoTopUpBrokeBots();

    const limit = c.handLimit ?? 0;
    if (c.handsPlayed >= limit) {
      this.finishByChipLeader(c, room);
      return;
    }

    const withChips = room.playersWithChips();
    // Not enough funded players and hand budget remains — end by stack order.
    if (withChips.length < 2) {
      this.finishByChipLeader(c, room);
      return;
    }

    room.scheduleTournamentAutoStart();
  }

  /** Rank remaining seated stacks; higher chip count places better. */
  private finishByChipLeader(c: ContestState, room: Room): void {
    if (c.status !== 'running') return;
    const seated = room.seatedPlayersSnapshot();
    seated.sort((a, b) => b.stack - a.stack || a.seat - b.seat);
    seated.forEach((p, i) => {
      this.markRatingTie(c, p.userId, `stack:${p.stack}`);
      this.placePlayer(c, p.userId, i + 1);
    });
    const winner = seated[0];
    if (winner) {
      room.systemChatPublic(
        'Dealer',
        `${winner.name ?? 'Player'} wins with ${winner.stack} chips!`,
      );
    }
    room.freezeTournamentMatch();
    this.finishContest(c, room);
  }

  private eliminatePlayers(c: ContestState, userIds: string[]): void {
    for (const userId of userIds) {
      if (c.placements.some((p) => p.userId === userId)) continue;
      // First elim among N → place N; second → N-1; …
      const already = c.placements.length;
      const elimPlace = c.entrants.length - already;
      this.placePlayer(c, userId, Math.max(2, elimPlace));
      c.activeTableByUser.delete(userId);
      const p = c.placements.find((x) => x.userId === userId);
      this.broadcastEvent(c.id, {
        type: 'contest_event',
        contestId: c.id,
        event: 'eliminated',
        message: p
          ? `Eliminated in ${p.place}${this.ordinalSuffix(p.place)} place`
          : 'Eliminated',
        place: p?.place,
      });
    }
  }

  private placePlayer(c: ContestState, userId: string, place: number): void {
    if (c.placements.some((p) => p.userId === userId)) return;
    const entrant = c.entrants.find((e) => e.userId === userId);
    c.placements.push({
      userId,
      name: entrant?.name ?? 'Player',
      place,
    });
    c.placements.sort((a, b) => a.place - b.place);
  }

  /** House-funded Whuffies for every human who finished the contest, regardless of place. */
  private payCompletionWhuffies(c: ContestState, room: Room | null): void {
    let paid = this.prizeSettled.get(c.id);
    if (!paid) {
      paid = new Set();
      this.prizeSettled.set(c.id, paid);
    }
    for (const p of c.placements) {
      if (isBotUserId(p.userId)) continue;
      const amount = contestWhuffieForPlace(p.place);
      p.prizeWhuffies = amount;
      if (paid.has(p.userId)) continue;
      paid.add(p.userId);
      void this.wallet
        .creditWhuffies(p.userId, amount, 'contest_prize', c.id)
        .then((result) => {
          room?.notifyWallet(p.userId, { whuffieBalance: result.balance });
        })
        .catch((err) => {
          console.error('[wallet] contest completion Whuffies failed', err);
          paid!.delete(p.userId);
        });
    }
    room?.systemChatPublic('Dealer', 'Contest complete — Whuffies awarded by finish');
  }

  /**
   * Paid contests: the whole pot goes to first place, once (tracked in `walletSettled`).
   * With no first place the entries are refunded instead.
   */
  private payWinner(c: ContestState, room: Room | null): void {
    const pot = this.prizePool(c);
    if (pot <= 0) return;
    const winner = c.placements.find((p) => p.place === 1);
    if (!winner) {
      void this.refundPaidEntries(c).then(() => this.persist(c));
      return;
    }
    const payouts = contestChipPayouts(pot, c.placements.length);
    const settled = this.walletSettled.get(c.id) ?? new Set<string>();
    this.walletSettled.set(c.id, settled);
    for (const placement of c.placements) {
      const chips = payouts[placement.place - 1] ?? 0;
      placement.prizeChips = chips;
      if (chips <= 0 || isBotUserId(placement.userId) || settled.has(placement.userId)) continue;
      settled.add(placement.userId);
      void this.wallet
        .credit(placement.userId, chips, 'contest_payout', c.id)
        .then((result) => room?.notifyWallet(placement.userId, result.balance))
        .catch((err) => {
          console.error('[wallet] contest payout failed', c.id, placement.userId, err);
          settled.delete(placement.userId);
          this.persist(c);
        });
    }
    room?.systemChatPublic(
      'Dealer',
      `${winner.name} wins ${((winner.prizeChips ?? 0)).toLocaleString('en-US')} chips from the pot!`,
    );
  }

  private markRatingTie(c: ContestState, userId: string, key: string): void {
    if (c.placements.some((p) => p.userId === userId)) return;
    c.ratingTies ??= new Map();
    c.ratingTies.set(userId, key);
  }

  private rateContest(c: ContestState): void {
    const hook = this.ratingHook;
    if (!hook || c.handsPlayed === 0) return;
    const bots = new Set(c.entrants.filter((e) => e.isBot).map((e) => e.userId));
    const finishes = c.placements
      .filter((p) => !bots.has(p.userId))
      .map((p) => ({ userId: p.userId, place: p.place, tieKey: c.ratingTies?.get(p.userId) ?? null }));
    void Promise.resolve()
      .then(() => hook({ contestId: c.id, name: c.name, finishes }))
      .then((deltas) => {
        if (deltas.size === 0) return;
        for (const p of c.placements) {
          const d = deltas.get(p.userId);
          if (!d) continue;
          p.ratingBefore = d.before;
          p.ratingAfter = d.after;
        }
        this.broadcast(c.id);
        this.notifyListChange(c);
      })
      .catch((err) => {
        console.error('[ratings] contest rating failed', c.id, err);
      });
  }

  private finishContest(c: ContestState, room: Room | null = null): void {
    if (c.status === 'completed') return;
    c.status = 'completed';
    c.completedAt = Date.now();
    // Ensure all non-placed entrants get a place
    for (const e of c.entrants) {
      if (!c.placements.some((p) => p.userId === e.userId)) {
        const place = c.entrants.length - c.placements.length;
        this.placePlayer(c, e.userId, Math.max(1, place));
      }
    }
    const tableRoom =
      room ?? (c.tableId ? this.rooms.get(c.tableId) ?? null : null);
    this.payCompletionWhuffies(c, tableRoom);
    this.payWinner(c, tableRoom);
    this.rateContest(c);
    // Drop table assignments so clients stop routing back into the finished table.
    c.activeTableByUser.clear();
    if (tableRoom && !tableRoom.meta.tournament?.frozen) {
      tableRoom.freezeTournamentMatch();
    }
    this.broadcastEvent(c.id, {
      type: 'contest_event',
      contestId: c.id,
      event: 'contest_completed',
      message: 'Contest completed',
    });
    this.broadcast(c.id);
    this.notifyListChange(c);
  }

  private aliveEntrants(c: ContestState): ContestEntrantInternal[] {
    const placed = new Set(c.placements.map((p) => p.userId));
    return c.entrants.filter((e) => !placed.has(e.userId));
  }

  private emitMatchAssigned(c: ContestState, tableId: string, userIds: string[]): void {
    for (const userId of userIds) {
      const send = this.watchers.get(c.id)?.get(userId);
      send?.({
        type: 'contest_event',
        contestId: c.id,
        event: 'match_assigned',
        tableId,
        message: 'Your table is ready',
      });
    }
    this.broadcast(c.id);
  }

  private broadcast(contestId: string): void {
    const c = this.contests.get(contestId);
    if (!c) return;
    const view = this.toView(c);
    const map = this.watchers.get(contestId);
    if (!map) return;
    for (const send of map.values()) {
      send({ type: 'contest_sync', contest: view });
    }
  }

  private broadcastEvent(contestId: string, event: unknown): void {
    const map = this.watchers.get(contestId);
    if (!map) return;
    for (const send of map.values()) {
      send(event);
    }
  }

  private toView(c: ContestState): ContestView {
    const lastLevel = c.levelIndex >= c.schedule.length - 1;
    const level = c.schedule[Math.min(c.levelIndex, c.schedule.length - 1)]!;
    const blinds: ContestBlindInfo = {
      levelIndex: c.levelIndex,
      smallBlind: level.smallBlind,
      bigBlind: level.bigBlind,
      handsAtLevel: c.handsAtLevel,
      handsUntilNext: lastLevel ? 0 : Math.max(0, level.durationHands - c.handsAtLevel),
    };

    const assignments: ContestPlayerAssignment[] = c.entrants.map((e) => {
      const placement = c.placements.find((p) => p.userId === e.userId);
      return {
        userId: e.userId,
        tableId: c.activeTableByUser.get(e.userId) ?? null,
        matchId: null,
        eliminated: Boolean(placement) && placement!.place > 1,
        place: placement?.place ?? null,
      };
    });

    return {
      id: c.id,
      inviteCode: c.inviteCode,
      name: c.name,
      mode: c.mode,
      status: c.status,
      hostUserId: c.hostUserId,
      fieldSize: c.fieldSize,
      startingStack: c.startingStack,
      smallBlind: c.smallBlind,
      bigBlind: c.bigBlind,
      turnTimeMs: c.turnTimeMs,
      entryFee: c.entryFee,
      prizePool: this.prizePool(c),
      isPrivate: c.isPrivate,
      entrants: c.entrants.map((e) => ({
        userId: e.userId,
        name: e.name,
        isBot: e.isBot,
        registeredAt: e.registeredAt,
      })),
      pendingInvites: c.pendingInvites.map((inv) => ({
        userId: inv.userId,
        name: inv.name,
        invitedAt: inv.invitedAt,
      })),
      placements: [...c.placements],
      tableId: c.tableId,
      blinds: c.status === 'running' || c.status === 'completed' ? blinds : null,
      handsPlayed: c.handsPlayed,
      handLimit: c.handLimit,
      assignments,
      createdAt: c.createdAt,
      startedAt: c.startedAt,
      completedAt: c.completedAt,
      startsAt: c.startsAt,
      payouts: contestPayoutTable(this.prizePool(c), c.fieldSize),
    };
  }

  async startDueContests(now = Date.now()): Promise<void> {
    for (const c of this.contests.values()) {
      if (c.status !== 'registering' || c.startsAt == null || c.startsAt > now) continue;
      if (c.entrants.length < 2) continue;
      await this.startContest(c);
    }
  }

  private prizePool(c: ContestState): number {
    return c.entryFee > 0 ? c.entryFee * c.entryPaid.size : 0;
  }

  private allocateInviteCode(): string {
    for (let i = 0; i < 32; i++) {
      const code = String(100_000 + Math.floor(Math.random() * 900_000));
      if (!this.byInvite.has(code)) return code;
    }
    throw new Error('Could not allocate invite code');
  }

  private ordinalSuffix(n: number): string {
    const j = n % 10;
    const k = n % 100;
    if (j === 1 && k !== 11) return 'st';
    if (j === 2 && k !== 12) return 'nd';
    if (j === 3 && k !== 13) return 'rd';
    return 'th';
  }
}
