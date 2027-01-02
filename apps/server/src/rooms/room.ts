import { randomBytes } from 'node:crypto';
import { nanoid } from 'nanoid';
import {
  applyAction,
  applyTimeout,
  cardToString,
  createEmptyTable,
  returnToWaiting,
  sitDown,
  sitIn,
  sitOut,
  standUp,
  leaveSeat,
  startHand,
  topUp,
  toPrivateView,
  toPublicView,
  type EngineEvent,
  type HandState,
  type TableConfig,
} from '@poker/engine';
import type { KvStore } from '../kv/kv.store.js';
import type { HandHistoryStore } from '../history/history.store.js';
import type { TableChipStore } from '../table-chips/table-chips.store.js';
import { MemoryTableChipStore } from '../table-chips/table-chips.store.js';
import type { TableStakeStore } from '../table-chips/table-stakes.store.js';
import type { RatedHand } from '../ratings/rating.service.js';
import {
  attributeBotVsHumans,
  personaIdFromBotUserId,
  pickBotPersona,
  preferredPersonalitiesFromStyles,
  resolveAnalyticsPersonaId,
  type BotHandResult,
  type BotPersona,
} from '../bot/bot-personas.js';
import {
  TABLE_GAME_MIN_HANDS,
  TABLE_GAME_WHUFFIES,
  type TableGameRules,
  type WalletStore,
} from '../wallet/wallet.constants.js';
import { UnlimitedWalletStore, WalletError } from '../wallet/wallet.store.js';
import { avatarIdFromUserId, clampAvatarId } from '../avatars.js';
import {
  botThinkDelayMs,
  botBanterDelayMs,
  chooseBotAction,
  isBotUserId,
  makeBotUserId,
  personalityForBot,
  pickBotName,
  pickBotBanterLine,
  pickReactingBot,
  resolveBotPersonalityId,
  isBotDifficulty,
  type BotDifficulty,
  resolveChatReplyBot,
  shouldAttemptBotBanter,
} from '../bot.js';
import type {
  BotStyleOptions,
  BotBanterContext,
  BotBanterTrigger,
  BotDecisionContext,
  HandResultPayload,
  PersonalityKnobOverrides,
  PlayerTendencySnapshot,
  TendencyCounters,
} from '@poker/engine';
import {
  mergeHandIntoCounters,
  snapshotFromTendencyCounters,
  tendencyCountersFromHands,
} from '@poker/engine';
import type { BotBanterLlmService } from '../bot/bot-banter-llm.service.js';
import type { PlayerExploitLlmService } from '../bot/player-exploit-llm.service.js';
import {
  DEFAULT_PUBLIC_TABLE_TIMINGS_MS,
  type PublicTableTimingsMs,
} from '../site-config/site-config.types.js';
import { shouldUseStreamingDeal } from './streaming-deal.js';

export interface TournamentTableRules {
  contestId: string;
  mode: 'rounds' | 'chips';
  /** When true, no more hands will be dealt on this table. */
  frozen?: boolean;
  /** Rounds contests allow rebuys to the table buy-in. */
  allowTopUp?: boolean;
  /** Completed hands (updated after each hand ends). */
  handsPlayed?: number;
  /** Fixed hand budget for rounds mode; null/undefined for freezeouts. */
  handLimit?: number | null;
}

export interface TableMeta {
  id: string;
  inviteCode: string;
  name: string;
  hostUserId: string;
  isPrivate: boolean;
  /** Public tables formed by the matchmaking queue (auto-deal, system bots). */
  matchmade?: boolean;
  /** Stake preset of a matchmade table (queues and backfill are per stake). */
  stakeId?: string;
  /** Matchmade timings snapshotted from admin settings at creation (also cached in KV). */
  timings?: PublicTableTimingsMs;
  config: TableConfig;
  createdAt: number;
  /** Present when this room is owned by a tournament contest. */
  tournament?: TournamentTableRules;
  /**
   * Legacy free-play flag. Cash tables now charge the chip wallet even when bots are seated.
   * Contest tables still keep stacks off the wallet.
   */
  playMoney?: boolean;
  /** Hosted pre-game lobby: nothing deals until the host starts the game. */
  lobby?: boolean;
  /** Crew that started this table; members can join while anyone is still seated. */
  crewGroupId?: string;
}

/** Largest table the engine and UI support. */
export const MAX_TABLE_SEATS = 9;

type GameSeat = { userId: string | null; stack: number; status: string };

/**
 * Humans whose table game just ended: everyone dealt in who is now out of chips, plus the
 * last player holding chips when this hand knocked someone out.
 */
export function completedTableGames(players: readonly GameSeat[], dealtIn: ReadonlySet<string>): string[] {
  const seated = players.filter((p) => p.userId && p.status !== 'empty');
  const busted = seated.filter((p) => dealtIn.has(p.userId!) && p.stack <= 0);
  if (busted.length === 0) return [];
  const withChips = seated.filter((p) => p.stack > 0);
  const winner =
    withChips.length === 1 && dealtIn.has(withChips[0]!.userId!) ? withChips[0]! : null;
  return [...busted, ...(winner ? [winner] : [])]
    .map((p) => p.userId!)
    .filter((userId) => !isBotUserId(userId));
}

const DEFAULT_TABLE_GAME_RULES: TableGameRules = {
  whuffies: TABLE_GAME_WHUFFIES,
  minHands: TABLE_GAME_MIN_HANDS,
};

/** Called after a tournament table hand reaches payout (before next-hand scheduling). */
export type TournamentHandEndedHook = (room: Room) => void;
/** Fired after a contest seat's stack changes outside a hand (top-up). */
export type TournamentStacksChangedHook = (room: Room) => void;
/** Fired when it becomes a human player's turn (for closed-tab push alerts). */
export type HandRatingHook = (hand: RatedHand) => void;

export type TurnHook = (info: { userId: string; tableId: string; handId: string; tableName: string }) => void;

export interface ConnectionContext {
  userId: string;
  name: string;
  avatarId: number;
  avatarUrl: string | null;
  send: (msg: unknown) => void;
}

type RateBucket = { count: number; resetAt: number };

/** Keep seated players through brief disconnects; vacate if they don't reconnect in time. */
const DISCONNECT_GRACE_MS = 120_000;

/** Close cash/public rooms with no humans after this long. Tournament tables are exempt. */
export const ROOM_INACTIVITY_MS = 15 * 60 * 1000;
/** After the last human leaves (and disconnect grace), crew tables close shortly after. */
export const CREW_TABLE_EMPTY_CLOSE_MS = 60_000;
/** How often RoomManager checks idle rooms. */
export const ROOM_IDLE_SWEEP_MS = 30_000;
/** Same lifetime as the `table:{id}` snapshot; refreshed on every persist. */
const TABLE_KV_TTL_SECONDS = 3600;

export function tableTimingsKey(tableId: string): string {
  return `table:${tableId}:timings`;
}

export class Room {
  meta: TableMeta;
  state: HandState;
  private timers = new Map<string, NodeJS.Timeout>();
  private turnTimer: NodeJS.Timeout | null = null;
  /** Epoch ms when the current human turn expires; null for bots / idle. */
  private turnEndsAt: number | null = null;
  private connections = new Map<string, ConnectionContext>(); // userId -> conn
  private spectators = new Set<string>();
  private disconnectTimers = new Map<string, NodeJS.Timeout>();
  private rateLimits = new Map<string, RateBucket>();
  /** Users in the table voice channel (userId → display name). */
  private voiceParticipants = new Map<string, string>();
  /** Preset avatar index per seated/connected user (incl. bots). */
  private avatarByUser = new Map<string, number>();
  private avatarUrlByUser = new Map<string, string>();
  /** Cash: humans who have opted in for the next hand. */
  private readyUserIds = new Set<string>();
  /** Bots that have auto-readied for the next hand (UI; deal gating treats all bots as ready). */
  private botReadyUserIds = new Set<string>();
  private botReadyTimers = new Map<string, NodeJS.Timeout>();
  /** Bot table-chat anti-spam. */
  private lastBotBanterAt = 0;
  private lastBotBanterByUser = new Map<string, number>();
  private botBanterTimers = new Set<NodeJS.Timeout>();
  /** Cash: sit out after the current hand finishes (still finish this hand). */
  private pendingSitOutUserIds = new Set<string>();
  private kv: KvStore;
  private history: HandHistoryStore;
  private chips: TableChipStore;
  private wallet: WalletStore;
  /** In-flight bot buy-in ledger writes, awaited before cash-out. */
  private botFunds = new Map<string, Promise<void>>();
  private stakes: TableStakeStore | null = null;
  /** Orders stake writes so a late hold can never land after the release that ends it. */
  private stakeChain: Promise<unknown> = Promise.resolve();
  private tableGameRules: () => TableGameRules = () => DEFAULT_TABLE_GAME_RULES;
  /** Players dealt into the current hand (game-completion Whuffies). */
  private dealtIn = new Set<string>();
  /** Hands each player has been dealt since their game started (buy-in, top-up, or last finish). */
  private gameHands = new Map<string, number>();
  /** One game-completion check per hand. */
  private lastGameCheckedHandId: string | null = null;
  private handStartedAt = 0;
  private tournamentHook: TournamentHandEndedHook | null = null;
  private tournamentStacksHook: TournamentStacksChangedHook | null = null;
  private turnHook: TurnHook | null = null;
  private handRatingHook: HandRatingHook | null = null;
  private botHandHook: ((hand: BotHandResult) => void) | null = null;
  private botPersonaSource: (() => readonly BotPersona[]) | null = null;
  private occupiedPersonaIds: (() => ReadonlySet<string>) | null = null;
  /** One bot-ledger write per hand. */
  private lastBotLedgerHandId: string | null = null;
  /** Seat → player dealt into the current hand; `left` holds chips committed by a mid-hand leaver. */
  private handSeats = new Map<number, { userId: string; left: number | null }>();
  /** Last handId for which the turn hook fired per user (edge detection). */
  private lastTurnNotified = new Map<string, string>();
  private autoStartTimer: NodeJS.Timeout | null = null;
  /** Matchmade tables: deal timer between hands (no Ready gate). */
  private autoDealTimer: NodeJS.Timeout | null = null;
  private nextHandAt: number | null = null;
  /** Tournament: one hand → payout transition already notified. */
  private lastNotifiedHandId: string | null = null;
  /** History: one hand → payout already persisted. */
  private lastRecordedHandId: string | null = null;
  private handActions: Array<EngineEvent & { at: number }> = [];
  private handChat: Array<{ at: number; userId: string; name: string; text: string }> = [];
  /**
   * Epoch ms when the table last became free of humans (connected, seated, or disconnect-grace).
   * Null while any human is present. Set at create when empty.
   */
  private idleSince: number | null = null;
  private closed = false;
  /** Serialize seat & stack mutations (autoSit, sit, topUp, kick) FIFO per room. */
  private sitChain: Promise<void> = Promise.resolve();
  /** Seats currently awaiting buy-in I/O inside sitUnlocked (blocks sync bot/invite steals). */
  private pendingSeats = new Set<number>();
  /** Fired when public table seated count changes (lobby push). */
  private onSeatingChange: (() => void) | null = null;
  private lastLobbySeats = -1;
  /** Name pool from an admin bot group; sticks for later seats on this table. */
  private botNamePool: string[] | null = null;
  /** Style map from an admin bot group; sticks with the name pool. */
  private botStyles: BotStyleOptions | null = null;
  /** Default Easy/Medium/Hard applied to bots seated from now on. */
  private defaultBotDifficulty: BotDifficulty = 'hard';
  private botDifficultyByUser = new Map<string, BotDifficulty>();
  /** Epoch ms when each seated user sat down (JUST JOINED badge). */
  private seatedAtByUser = new Map<string, number>();
  /** Reserved lobby seats for outstanding friend invites. */
  private invitedSeatByUser = new Map<string, number>();
  /** Host 3-2-1 start countdown (lobby only). */
  private startCountdownEndsAt: number | null = null;
  private startCountdownTimer: ReturnType<typeof setTimeout> | null = null;
  static readonly START_COUNTDOWN_MS = 3_000;
  /** Optional in-house LLM for elaborate banter (null → templates only). */
  private banterLlm: BotBanterLlmService | null = null;
  private exploitLlm: PlayerExploitLlmService | null = null;
  /** True when this user has streaming mode on (allowlisted accounts only). */
  private streamingEnabled: (userId: string) => boolean = () => false;
  /** Optional private-table seat veto. Returns an error string, or null to allow. */
  private seatGuard: ((userId: string) => string | null) | null = null;
  /** Admin bot group id (e.g. station-crushers) for adaptive exploit + LLM refresh. */
  private botGroupId: string | null = null;
  private exploitCounters = new Map<string, TendencyCounters>();
  private exploitLlmOverrides = new Map<string, PersonalityKnobOverrides>();
  /** Seat count to grow to once the current hand ends (invites sent mid-hand). */
  private pendingMaxSeats: number | null = null;
  /** Invited friends to seat as soon as a seat exists for them. */
  private invitedUserIds = new Set<string>();

  /** Resolved name pool used for bots on this room (or null if not set). */
  getBotNamePool(): string[] | null {
    return this.botNamePool ? [...this.botNamePool] : null;
  }

  getBotStyles(): BotStyleOptions | null {
    return this.botStyles
      ? {
          defaultPersonality: this.botStyles.defaultPersonality ?? null,
          namePersonalities: { ...(this.botStyles.namePersonalities ?? {}) },
        }
      : null;
  }

  constructor(
    meta: TableMeta,
    kv: KvStore,
    history: HandHistoryStore,
    tournamentHook: TournamentHandEndedHook | null = null,
    chips: TableChipStore = new MemoryTableChipStore(),
    wallet: WalletStore = new UnlimitedWalletStore(),
    onSeatingChange: (() => void) | null = null,
    banterLlm: BotBanterLlmService | null = null,
    exploitLlm: PlayerExploitLlmService | null = null,
  ) {
    this.meta = meta;
    this.state = createEmptyTable(meta.config);
    this.kv = kv;
    this.history = history;
    this.chips = chips;
    this.wallet = wallet;
    this.tournamentHook = tournamentHook;
    this.onSeatingChange = onSeatingChange;
    this.banterLlm = banterLlm;
    this.exploitLlm = exploitLlm;
    this.lastLobbySeats = this.seatedCount();
    // Empty until a human joins — age from creation.
    this.idleSince = meta.createdAt;
    if (meta.matchmade && !meta.timings) void this.hydrateTimings();
  }

  /** Matchmade timings for this table (snapshot, else defaults). */
  timings(): PublicTableTimingsMs {
    return this.meta.timings ?? DEFAULT_PUBLIC_TABLE_TIMINGS_MS;
  }

  private async hydrateTimings(): Promise<void> {
    try {
      const raw = await this.kv.get(tableTimingsKey(this.meta.id));
      if (!raw || this.meta.timings) return;
      const parsed = JSON.parse(raw) as Partial<PublicTableTimingsMs>;
      this.meta.timings = { ...DEFAULT_PUBLIC_TABLE_TIMINGS_MS, ...parsed };
    } catch (err) {
      console.error('[rooms] failed to load table timings', err);
    }
  }

  /** Public matchmade tables deal on a timer instead of waiting for Ready. */
  isAutoDeal(): boolean {
    return Boolean(this.meta.matchmade) && !this.isTournament() && !this.isLobby();
  }

  isSeated(userId: string): boolean {
    return this.seatOf(userId) !== null;
  }

  emptySeatCount(): number {
    return this.state.players.filter((p) => p.status === 'empty').length;
  }

  isClosed(): boolean {
    return this.closed;
  }

  isLobby(): boolean {
    return Boolean(this.meta.lobby);
  }

  /** Host leaves the pre-game lobby; the first hand deals without a Ready round. */
  startGame(userId: string): { ok: boolean; error?: string } {
    if (!this.isLobby()) return { ok: false, error: 'Game already started' };
    if (userId !== this.meta.hostUserId) {
      return { ok: false, error: 'Only the host can start the game' };
    }
    if (this.startCountdownEndsAt) {
      return { ok: false, error: 'Start already in progress' };
    }
    const eligible = this.eligibleForNextHand();
    if (eligible.length < 2 || !eligible.some((e) => e.human)) {
      return { ok: false, error: 'Need at least 2 players to start' };
    }
    this.startCountdownEndsAt = Date.now() + Room.START_COUNTDOWN_MS;
    this.startCountdownTimer = setTimeout(() => {
      this.finishStartCountdown();
    }, Room.START_COUNTDOWN_MS);
    this.systemChat('Dealer', 'Game starting in 3…');
    void this.afterStateChange();
    return { ok: true };
  }

  /** Host aborts the 3-2-1 lobby start countdown. */
  cancelStart(userId: string): { ok: boolean; error?: string } {
    if (userId !== this.meta.hostUserId) {
      return { ok: false, error: 'Only the host can cancel the start' };
    }
    if (!this.startCountdownEndsAt) {
      return { ok: false, error: 'No start in progress' };
    }
    this.clearStartCountdown();
    this.systemChat('Dealer', 'Start cancelled');
    void this.afterStateChange();
    return { ok: true };
  }

  isStartCountdownPending(): boolean {
    return this.startCountdownEndsAt !== null;
  }

  private clearStartCountdown(): void {
    if (this.startCountdownTimer) {
      clearTimeout(this.startCountdownTimer);
      this.startCountdownTimer = null;
    }
    this.startCountdownEndsAt = null;
  }

  private maybeCancelCountdownForSeats(): void {
    if (!this.startCountdownEndsAt) return;
    const eligible = this.eligibleForNextHand();
    if (eligible.length >= 2 && eligible.some((e) => e.human)) return;
    this.clearStartCountdown();
    this.systemChat('Dealer', 'Start cancelled — need at least 2 players');
    void this.afterStateChange();
  }

  private finishStartCountdown(): void {
    this.startCountdownTimer = null;
    this.startCountdownEndsAt = null;
    if (!this.isLobby()) return;
    const eligible = this.eligibleForNextHand();
    if (eligible.length < 2 || !eligible.some((e) => e.human)) {
      this.systemChat('Dealer', 'Start cancelled — need at least 2 players');
      void this.afterStateChange();
      return;
    }
    this.meta.lobby = false;
    this.systemChat('Dealer', 'Game started');
    const result = this.dealHand();
    if (!result.ok) {
      this.meta.lobby = true;
      void this.afterStateChange();
      return;
    }
  }

  /** Lobby only: change the seat count, packing seated players into the first seats. */
  resizeSeats(userId: string, maxSeats: number): { ok: boolean; error?: string } {
    if (!this.isLobby()) return { ok: false, error: 'Seats can only change before the game starts' };
    if (this.startCountdownEndsAt != null) {
      return { ok: false, error: 'Seats are locked while the game is starting' };
    }
    if (userId !== this.meta.hostUserId) {
      return { ok: false, error: 'Only the host can change seats' };
    }
    const target = Math.floor(maxSeats);
    if (target < 2 || target > MAX_TABLE_SEATS) {
      return { ok: false, error: `Seats must be between 2 and ${MAX_TABLE_SEATS}` };
    }
    const occupied = this.state.players.filter((p) => p.status !== 'empty');
    if (target < occupied.length) {
      return { ok: false, error: `${occupied.length} players are seated` };
    }
    if (target === this.config.maxSeats) return { ok: true };
    const config = { ...this.config, maxSeats: target };
    const empty = createEmptyTable(config).players;
    const players = empty.map((seat, i) => {
      const p = occupied[i];
      return p ? { ...p, seat: i } : seat;
    });
    this.meta.config = config;
    this.state = { ...this.state, players, version: this.state.version + 1 };
    this.systemChat('Dealer', `Table now has ${target} seats`);
    void this.afterStateChange();
    return { ok: true };
  }

  /**
   * Make room for invited friends (never past MAX_TABLE_SEATS). New seats are appended so
   * existing seat numbers never move; mid-hand growth waits until the hand ends.
   */
  growSeatsForInvites(invitedUserIds: readonly string[]): { added: number; deferred: boolean } {
    for (const id of invitedUserIds) this.invitedUserIds.add(id);
    const base = this.pendingMaxSeats ?? this.config.maxSeats;
    const free = this.emptySeatCount() + (base - this.config.maxSeats);
    const needed = invitedUserIds.length - free;
    const add = Math.min(needed, MAX_TABLE_SEATS - base);
    if (add <= 0) return { added: 0, deferred: false };
    const target = base + add;
    if (this.isBetweenHands()) {
      this.applySeatGrowth(target);
      void this.afterStateChange();
      return { added: add, deferred: false };
    }
    this.pendingMaxSeats = target;
    return { added: add, deferred: true };
  }

  private isBetweenHands(): boolean {
    return this.state.street === 'waiting' || this.state.street === 'payout';
  }

  private applySeatGrowth(target: number): void {
    this.pendingMaxSeats = null;
    const current = this.state.players.length;
    if (target <= current) return;
    const config = { ...this.config, maxSeats: target };
    const extra = createEmptyTable(config).players.slice(current);
    this.meta.config = config;
    this.state = {
      ...this.state,
      players: [...this.state.players, ...extra],
      version: this.state.version + 1,
    };
    this.systemChat('Dealer', `Table now has ${target} seats`);
    this.seatInvitedSpectators();
  }

  /** Seat invited friends who are already watching once a seat is free for them. */
  private seatInvitedSpectators(): void {
    let free = this.emptySeatCount();
    for (const userId of [...this.invitedUserIds]) {
      if (free <= 0) return;
      if (this.seatOf(userId) !== null) {
        this.invitedUserIds.delete(userId);
        continue;
      }
      const conn = this.connections.get(userId);
      if (!conn) continue;
      this.invitedUserIds.delete(userId);
      free -= 1;
      void this.autoSit(userId, conn.name);
    }
  }

  setBanterLlm(llm: BotBanterLlmService | null): void {
    this.banterLlm = llm;
  }

  setExploitLlm(llm: PlayerExploitLlmService | null): void {
    this.exploitLlm = llm;
  }

  setStreamingEnabled(enabled: (userId: string) => boolean): void {
    this.streamingEnabled = enabled;
  }

  setSeatGuard(guard: ((userId: string) => string | null) | null): void {
    this.seatGuard = guard;
  }

  private usesAdaptiveExploit(): boolean {
    return (
      this.botGroupId === 'station-crushers' ||
      this.botStyles?.defaultPersonality === 'exploiter'
    );
  }

  private shouldUseExploitLlm(): boolean {
    return this.usesAdaptiveExploit() && this.exploitLlm != null;
  }

  private parseStoredHandResult(resultJson: string): HandResultPayload | null {
    try {
      return JSON.parse(resultJson) as HandResultPayload;
    } catch {
      return null;
    }
  }

  private onHumanSeated(userId: string): void {
    if (isBotUserId(userId) || !this.usesAdaptiveExploit()) return;
    void this.refreshExploitProfile(userId);
  }

  private async refreshExploitProfile(userId: string): Promise<void> {
    if (isBotUserId(userId)) return;
    try {
      const rows = await this.history.listHandsForUser(userId, 150);
      const hands: HandResultPayload[] = [];
      for (const row of rows) {
        const parsed = this.parseStoredHandResult(row.resultJson);
        if (parsed) hands.push(parsed);
      }
      const counters = tendencyCountersFromHands(hands, userId);
      if (counters) this.exploitCounters.set(userId, counters);
      if (this.shouldUseExploitLlm() && counters) {
        const snap = snapshotFromTendencyCounters(counters);
        void this.refreshExploitLlm(userId, snap, hands.slice(0, 25));
      }
    } catch (err) {
      console.error('[exploit] refreshExploitProfile failed', err);
    }
  }

  private async refreshExploitLlm(
    userId: string,
    snapshot: PlayerTendencySnapshot,
    recentHands: HandResultPayload[],
  ): Promise<void> {
    const llm = this.exploitLlm;
    if (!llm) return;
    try {
      const result = await llm.suggestKnobs({
        userId,
        botName: 'StationCrusher',
        personalityId: 'exploiter',
        snapshot,
        recentHands,
      });
      if (result?.knobOverrides) {
        this.exploitLlmOverrides.set(userId, result.knobOverrides);
      }
    } catch (err) {
      console.error('[exploit] LLM knob refresh failed', err);
    }
  }

  private mergeRecordedHandIntoExploit(hand: HandResultPayload): void {
    if (!this.usesAdaptiveExploit()) return;
    for (const p of hand.players ?? []) {
      const uid = p.userId;
      if (!uid || isBotUserId(uid)) continue;
      const next = mergeHandIntoCounters(this.exploitCounters.get(uid) ?? null, hand, uid);
      if (next) this.exploitCounters.set(uid, next);
    }
  }

  private buildBotDecisionContext(): BotDecisionContext {
    const opponentTendencies = new Map<string, PlayerTendencySnapshot>();
    for (const p of this.state.players) {
      if (!p.userId || isBotUserId(p.userId)) continue;
      const c = this.exploitCounters.get(p.userId);
      if (c) opponentTendencies.set(p.userId, snapshotFromTendencyCounters(c));
    }
    let primaryHumanUserId: string | null = null;
    let personalityKnobOverrides: PersonalityKnobOverrides | null = null;
    for (const p of this.state.players) {
      if (p.userId && !isBotUserId(p.userId) && p.status !== 'empty') {
        primaryHumanUserId = p.userId;
        personalityKnobOverrides = this.exploitLlmOverrides.get(p.userId) ?? null;
        break;
      }
    }
    return { opponentTendencies, primaryHumanUserId, personalityKnobOverrides };
  }

  setSeatingChangeHandler(handler: (() => void) | null): void {
    this.onSeatingChange = handler;
  }

  private notifyLobbySeatingIfChanged(): void {
    if (!this.meta.matchmade) return;
    const n = this.seatedCount();
    if (n === this.lastLobbySeats) return;
    this.lastLobbySeats = n;
    this.onSeatingChange?.();
  }

  /** Notify this user of chip and/or Whuffie balances when connected. */
  notifyWallet(
    userId: string,
    update: number | { chipBalance?: number; whuffieBalance?: number },
  ): void {
    if (isBotUserId(userId)) return;
    const payload =
      typeof update === 'number'
        ? { type: 'wallet_update' as const, chipBalance: update }
        : {
            type: 'wallet_update' as const,
            ...(update.chipBalance !== undefined ? { chipBalance: update.chipBalance } : {}),
            ...(update.whuffieBalance !== undefined
              ? { whuffieBalance: update.whuffieBalance }
              : {}),
          };
    this.connections.get(userId)?.send(payload);
  }

  setTableGameRules(provider: () => TableGameRules): void {
    this.tableGameRules = provider;
  }

  /** Host-created cash tables (incl. friend challenges) — not matchmade or contest tables. */
  isHostedTable(): boolean {
    return !this.meta.matchmade && !this.isTournament();
  }

  /** Cash tables debit/credit human wallets. Contests keep stacks off the wallet. */
  private usesWallet(userId: string): boolean {
    return !this.isTournament() && !isBotUserId(userId);
  }

  /** Bot chip totals are analysis-only and never block sitting or rebuy. */
  private usesBotLedger(userId: string): boolean {
    return !this.isTournament() && isBotUserId(userId);
  }

  private tracksChips(userId: string): boolean {
    return this.usesWallet(userId) || this.usesBotLedger(userId);
  }

  setStakeStore(store: TableStakeStore | null): void {
    this.stakes = store;
  }

  private queueStake<T>(op: (store: TableStakeStore) => Promise<T>): Promise<T | null> {
    const store = this.stakes;
    if (!store) return Promise.resolve(null);
    const run = this.stakeChain.then(() => op(store));
    this.stakeChain = run.catch((err) => {
      console.error('[wallet] table stake write failed', this.meta.id, err);
    });
    return run.catch(() => null);
  }

  /** Durably record a wallet player's stack so a crash refunds it on the next boot. */
  private recordStake(userId: string, stack: number): void {
    if (!this.usesWallet(userId)) return;
    void this.queueStake((store) => store.hold(this.meta.id, userId, stack));
  }

  /** At hand end: snapshot every wallet stack (a crash mid-hand refunds these, voiding it). */
  private recordStakes(): void {
    for (const p of this.state.players) {
      if (p.userId && p.status !== 'empty') this.recordStake(p.userId, p.stack);
    }
  }

  private async cashOut(userId: string, stack: number): Promise<void> {
    if (!this.tracksChips(userId)) return;
    if (this.usesBotLedger(userId)) await this.botFunds.get(userId);
    await this.queueStake((store) => store.release(this.meta.id, userId));
    if (!Number.isFinite(stack) || stack <= 0) {
      this.botFunds.delete(userId);
      return;
    }
    try {
      const result = await this.wallet.credit(userId, stack, 'table_cash_out', this.meta.id);
      this.notifyWallet(userId, result.balance);
    } catch (err) {
      console.error('[wallet] table cash-out failed', this.meta.id, userId, err);
      this.recordStake(userId, stack);
    } finally {
      this.botFunds.delete(userId);
    }
  }

  private async refundBuyIn(userId: string, amount: number): Promise<void> {
    try {
      const result = await this.wallet.credit(userId, amount, 'table_cash_out', this.meta.id);
      this.notifyWallet(userId, result.balance);
    } catch (err) {
      console.error('[wallet] buy-in refund failed', this.meta.id, userId, err);
    }
  }

  /** Debit a bot buy-in onto its analysis ledger. Play is never blocked by the signed total. */
  private fundBotSeat(userId: string): void {
    if (!this.usesBotLedger(userId)) return;
    const run = this.wallet
      .debit(userId, this.config.buyIn, 'buy_in', this.meta.id)
      .then(() => undefined)
      .catch((err) => {
        console.error('[wallet] bot buy-in ledger failed', this.meta.id, userId, err);
      });
    this.botFunds.set(userId, run);
  }

  /**
   * After a hand: Whuffies for every human whose game ended (busted or took every chip),
   * if that game lasted the minimum number of hands. Practice tables are skipped.
   */
  private awardCompletedGames(): void {
    const finished = completedTableGames(this.state.players, this.dealtIn);
    const lasted = new Map(finished.map((userId) => [userId, this.gameHands.get(userId) ?? 0]));
    for (const userId of finished) this.gameHands.set(userId, 0);

    if (this.isTournament() || this.meta.matchmade) return;
    const rules = this.tableGameRules();
    const amount = Math.max(0, Math.floor(rules.whuffies));
    if (amount <= 0) return;
    const minHands = Math.max(0, Math.floor(rules.minHands));
    const label = amount === 1 ? 'Whuffie' : 'Whuffies';
    for (const userId of finished) {
      if ((lasted.get(userId) ?? 0) < minHands) continue;
      const name = this.state.players.find((p) => p.userId === userId)?.name ?? 'Player';
      void this.wallet
        .creditWhuffies(userId, amount, 'table_game', this.meta.id)
        .then((result) => {
          this.notifyWallet(userId, { whuffieBalance: result.balance });
          this.systemChat('Dealer', `${name} completes the game and earns ${amount} ${label}`);
        })
        .catch((err) => {
          console.error('[wallet] table game Whuffies failed', this.meta.id, userId, err);
        });
    }
  }

  /** Practice tables now use the same wallet as other cash tables. */
  private maybeEnablePlayMoneyForBots(): void {
    return;
  }

  setTournamentHook(hook: TournamentHandEndedHook | null): void {
    this.tournamentHook = hook;
  }

  setTournamentStacksHook(hook: TournamentStacksChangedHook | null): void {
    this.tournamentStacksHook = hook;
  }

  setTurnHook(hook: TurnHook | null): void {
    this.turnHook = hook;
  }

  setHandRatingHook(hook: HandRatingHook | null): void {
    this.handRatingHook = hook;
  }

  setBotHandHook(hook: ((hand: BotHandResult) => void) | null): void {
    this.botHandHook = hook;
  }

  setBotPersonaSource(
    source: (() => readonly BotPersona[]) | null,
    occupied: (() => ReadonlySet<string>) | null,
  ): void {
    this.botPersonaSource = source;
    this.occupiedPersonaIds = occupied;
  }

  /** Remember a dealt-in player's committed chips before their seat is vacated mid-hand. */
  private noteHandLeaver(seat: number): void {
    if (this.state.street === 'waiting' || this.state.street === 'payout') return;
    const entry = this.handSeats.get(seat);
    const p = this.state.players[seat];
    if (!entry || entry.left !== null || !p || p.userId !== entry.userId) return;
    entry.left = p.committed;
  }

  private handPlayerNets(): { userId: string; net: number }[] {
    return [...this.handSeats].map(([seat, entry]) => {
      if (entry.left !== null) return { userId: entry.userId, net: -entry.left };
      const awarded = this.state.winners
        .filter((w) => w.seat === seat)
        .reduce((sum, w) => sum + w.amount, 0);
      const committed = this.state.players[seat]?.committed ?? 0;
      return { userId: entry.userId, net: awarded - committed };
    });
  }

  private pickTablePersona(takenNames: ReadonlySet<string>): BotPersona | null {
    const personas = this.botPersonaSource?.() ?? [];
    if (personas.length === 0) return null;
    return pickBotPersona(personas, {
      takenNames,
      occupiedIds: this.occupiedPersonaIds?.() ?? new Set(),
      preferred: preferredPersonalitiesFromStyles(this.botStyles),
    });
  }

  private recordBotHands(): void {
    const hook = this.botHandHook;
    if (!hook || !this.state.handId || this.isTournament()) return;
    if (this.lastBotLedgerHandId === this.state.handId) return;
    this.lastBotLedgerHandId = this.state.handId;
    const players = this.handPlayerNets();
    const vsHumans = attributeBotVsHumans(players);
    const bots = players
      .filter((p) => isBotUserId(p.userId))
      .map((p) => {
        const seatPlayer = this.state.players.find((seat) => seat.userId === p.userId);
        const name = seatPlayer?.name ?? p.userId;
        const personality = personalityForBot(p.userId, name, this.botStyles).id;
        const personaId = resolveAnalyticsPersonaId(
          p.userId,
          name,
          this.botPersonaSource?.() ?? [],
        );
        return {
          personaId,
          userId: p.userId,
          name,
          personality,
          net: p.net,
          vsHumans: vsHumans.get(p.userId) ?? 0,
        };
      })
      .filter((bot) => bot.personaId);
    if (bots.length === 0) return;
    try {
      hook({
        tableId: this.meta.id,
        handId: this.state.handId,
        isPrivate: Boolean(this.meta.isPrivate),
        matchmade: Boolean(this.meta.matchmade),
        bots,
      });
    } catch (err) {
      console.error('[bots] persona ledger failed', this.meta.id, err);
    }
  }

  private rateHand(): void {
    const hook = this.handRatingHook;
    if (!hook || !this.state.handId || this.isTournament()) return;
    const players = this.handPlayerNets();
    try {
      hook({
        tableId: this.meta.id,
        tableName: this.meta.name,
        handId: this.state.handId,
        bigBlind: this.config.bigBlind,
        players,
      });
    } catch (err) {
      console.error('[ratings] hand hook failed', this.meta.id, err);
    }
  }

  isTournament(): boolean {
    return Boolean(this.meta.tournament);
  }

  /** Seat a player without websocket (contest assignment). */
  forceSeat(
    userId: string,
    name: string,
    seat: number,
    stack: number,
  ): { ok: boolean; error?: string } {
    if (this.state.street === 'payout') {
      this.state = returnToWaiting(this.state);
    }
    const result = sitDown(this.state, seat, userId, name, stack);
    if (!result.ok) return { ok: false, error: result.error };
    this.state = result.state;
    this.avatarByUser.set(userId, avatarIdFromUserId(userId));
    this.refreshIdleClock();
    void this.afterStateChange();
    return { ok: true };
  }

  applyBlindLevel(smallBlind: number, bigBlind: number): void {
    this.meta.config = {
      ...this.meta.config,
      smallBlind,
      bigBlind,
    };
  }

  playersWithChips(): { userId: string; name: string | null; seat: number; stack: number }[] {
    return this.state.players
      .filter((p) => p.userId && p.status !== 'empty' && p.stack > 0)
      .map((p) => ({
        userId: p.userId!,
        name: p.name,
        seat: p.seat,
        stack: p.stack,
      }));
  }

  playersBusted(): { userId: string; name: string | null; seat: number }[] {
    return this.state.players
      .filter((p) => p.userId && p.status !== 'empty' && p.stack === 0)
      .map((p) => ({
        userId: p.userId!,
        name: p.name,
        seat: p.seat,
      }));
  }

  seatedPlayersSnapshot(): {
    userId: string;
    name: string | null;
    seat: number;
    stack: number;
  }[] {
    return this.state.players
      .filter((p) => p.userId && p.status !== 'empty')
      .map((p) => ({
        userId: p.userId!,
        name: p.name,
        seat: p.seat,
        stack: p.stack,
      }));
  }

  /** Vacate a busted tournament seat between hands. */
  eliminateSeat(seat: number): void {
    if (this.state.street === 'payout') {
      this.state = returnToWaiting(this.state);
    }
    const p = this.state.players[seat];
    if (!p || p.status === 'empty') return;
    const name = p.name ?? 'Player';
    const result = standUp(this.state, seat);
    if (result.ok) {
      this.state = result.state;
      this.systemChat('Dealer', `${name} is eliminated`);
      void this.afterStateChange();
    }
  }

  freezeTournamentMatch(): void {
    if (this.meta.tournament) {
      this.meta.tournament = { ...this.meta.tournament, frozen: true };
    }
    if (this.autoStartTimer) {
      clearTimeout(this.autoStartTimer);
      this.autoStartTimer = null;
    }
    this.clearBotReadyTimers();
    this.botReadyUserIds.clear();
    this.clearTurnTimer();
    if (this.state.street === 'payout') {
      this.state = returnToWaiting(this.state);
    }
    this.systemChat('Dealer', 'Match over');
    this.broadcast();
  }

  /** Public wrapper for tournament system chat. */
  systemChatPublic(name: string, text: string): void {
    this.systemChat(name, text);
  }

  /**
   * Contests use Ready consensus (same as cash) — no auto-deal between hands.
   * Kept as a no-op for call-site compatibility.
   */
  scheduleTournamentAutoStart(_delayMs = 2200): void {
    // no-op: humans must Ready up before each deal on cash and contest tables
  }

  hostUserId(): string {
    return this.meta.hostUserId;
  }

  seatedUserIds(): string[] {
    return this.state.players
      .filter((p) => p.userId && p.status !== 'empty')
      .map((p) => p.userId as string);
  }

  seatedPlayers(): { userId: string; name: string | null }[] {
    return this.seatedPlayersSnapshot().map((p) => ({ userId: p.userId, name: p.name }));
  }

  get config(): TableConfig {
    return this.meta.config;
  }

  /** Players currently seated (humans or bots). */
  seatedCount(): number {
    return this.state.players.filter((p) => p.status !== 'empty').length;
  }

  /** True while any human is connected, seated, or inside disconnect grace. */
  hasHumanPresence(): boolean {
    for (const userId of this.connections.keys()) {
      if (!isBotUserId(userId)) return true;
    }
    for (const p of this.state.players) {
      if (p.userId && p.status !== 'empty' && !isBotUserId(p.userId)) return true;
    }
    for (const userId of this.disconnectTimers.keys()) {
      if (!isBotUserId(userId)) return true;
    }
    return false;
  }

  /**
   * True when no humans have been present for `ms` (tournament rooms never idle-terminate).
   */
  isIdle(ms: number = ROOM_INACTIVITY_MS, now: number = Date.now()): boolean {
    if (this.closed || this.isTournament()) return false;
    if (this.hasHumanPresence()) return false;
    if (this.idleSince == null) return false;
    return now - this.idleSince >= ms;
  }

  /** Start/clear the idle clock when human presence changes. */
  private refreshIdleClock(now: number = Date.now()): void {
    if (this.hasHumanPresence()) {
      this.idleSince = null;
    } else if (this.idleSince == null) {
      this.idleSince = now;
    }
  }

  /**
   * Tear down the live room: cash out humans, clear timers, notify sockets.
   * RoomManager removes the room from maps after this.
   */
  shutdown(message = 'Table closed due to inactivity'): Promise<void> {
    if (this.closed) return Promise.resolve();
    this.closed = true;

    this.clearTurnTimer();
    this.clearBotReadyTimers();
    for (const timer of this.botBanterTimers) clearTimeout(timer);
    this.botBanterTimers.clear();
    if (this.autoStartTimer) {
      clearTimeout(this.autoStartTimer);
      this.autoStartTimer = null;
    }
    this.clearAutoDeal();
    for (const timer of this.disconnectTimers.values()) clearTimeout(timer);
    this.disconnectTimers.clear();
    for (const timer of this.timers.values()) clearTimeout(timer);
    this.timers.clear();

    if (this.state.street !== 'waiting' && this.state.street !== 'payout') {
      // Void the unfinished hand: everyone still seated gets back what they put in.
      const committed = this.state.players.map((p) => p.committed);
      this.state = returnToWaiting(this.state);
      for (const p of this.state.players) {
        if (p.userId && p.status !== 'empty') p.stack += committed[p.seat] ?? 0;
      }
    } else if (this.state.street === 'payout') {
      this.state = returnToWaiting(this.state);
    }

    const cashOuts: Promise<void>[] = [];
    for (const p of [...this.state.players]) {
      if (!p.userId || p.status === 'empty') continue;
      const userId = p.userId;
      const stack = p.stack;
      const vacated = standUp(this.state, p.seat);
      if (vacated.ok) {
        this.state = vacated.state;
        cashOuts.push(this.cashOut(userId, stack));
      }
    }

    this.readyUserIds.clear();
    this.botReadyUserIds.clear();
    this.pendingSitOutUserIds.clear();
    this.voiceParticipants.clear();

    for (const conn of this.connections.values()) {
      try {
        conn.send({ type: 'error', message, code: 'room_closed' });
      } catch {
        /* ignore */
      }
    }
    this.connections.clear();
    this.spectators.clear();
    return Promise.all(cashOuts).then(() => undefined);
  }

  attach(conn: ConnectionContext): void {
    if (this.closed) {
      conn.send({
        type: 'error',
        message: 'Table closed due to inactivity',
        code: 'room_closed',
      });
      return;
    }
    this.cancelDisconnect(conn.userId);
    this.connections.set(conn.userId, conn);
    this.spectators.add(conn.userId);
    this.avatarByUser.set(conn.userId, clampAvatarId(conn.avatarId));
    if (conn.avatarUrl) this.avatarUrlByUser.set(conn.userId, conn.avatarUrl);
    else this.avatarUrlByUser.delete(conn.userId);
    this.refreshIdleClock();
    this.pushTo(conn.userId);
  }

  /** True if `send` is still the room's live connection for this user. */
  isActiveConnection(userId: string, send: ConnectionContext['send']): boolean {
    return this.connections.get(userId)?.send === send;
  }

  /**
   * Seat a newly joined player at the first empty seat (FIFO serialized).
   * Restores reserved chips after a kick when present; otherwise table buy-in.
   * No-op if already seated, spectating, or the table is full.
   */
  autoSit(userId: string, name: string): Promise<{ ok: boolean; error?: string }> {
    return this.enqueueSit(() => this.autoSitUnlocked(userId, name));
  }

  private enqueueSit<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.sitChain.then(fn);
    this.sitChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private async autoSitUnlocked(
    userId: string,
    name: string,
  ): Promise<{ ok: boolean; error?: string }> {
    if (this.closed) return { ok: false, error: 'Table closed' };
    if (this.seatOf(userId) !== null) return { ok: true };
    if (this.isTournament()) return { ok: false, error: 'Tournament seats are assigned' };
    const reserved = this.invitedSeatByUser.get(userId);
    const reservedOpen =
      reserved !== undefined && this.isSeatOpenFor(userId, reserved)
        ? this.state.players[reserved]
        : null;
    const empty =
      reservedOpen ?? this.state.players.find((p) => this.isSeatOpenFor(userId, p.seat));
    if (!empty) return { ok: false, error: 'Table full' };
    return this.sitUnlocked(userId, name, empty.seat, this.config.buyIn);
  }

  /** Reserve open lobby seats for pending table invites (first-fit, no double-book). */
  assignInviteSeats(userIds: readonly string[]): Record<string, number> {
    const reserved = new Set(this.invitedSeatByUser.values());
    const taken = new Set(
      this.state.players
        .filter((p) => p.userId)
        .map((p) => p.seat)
        .concat([...reserved, ...this.pendingSeats]),
    );
    const open = this.state.players
      .filter((p) => p.status === 'empty' && !taken.has(p.seat))
      .map((p) => p.seat);
    const map: Record<string, number> = {};
    let i = 0;
    for (const id of userIds) {
      const existing = this.invitedSeatByUser.get(id);
      if (existing !== undefined && this.state.players[existing]?.status === 'empty') {
        map[id] = existing;
        continue;
      }
      const seat = open[i++];
      if (seat === undefined) break;
      this.invitedSeatByUser.set(id, seat);
      taken.add(seat);
      map[id] = seat;
    }
    return map;
  }

  reservedInviteSeat(userId: string): number | undefined {
    return this.invitedSeatByUser.get(userId);
  }

  /** Free a reserved invite seat after cancel, decline, or expiry. */
  releaseInviteSeat(userId: string): void {
    this.invitedSeatByUser.delete(userId);
    this.invitedUserIds.delete(userId);
  }

  private reservedSeatOwner(seat: number): string | undefined {
    for (const [id, reserved] of this.invitedSeatByUser) {
      if (reserved === seat) return id;
    }
    return undefined;
  }

  private isSeatOpenFor(userId: string, seat: number): boolean {
    const player = this.state.players[seat];
    if (!player || player.status !== 'empty' || this.pendingSeats.has(seat)) return false;
    const owner = this.reservedSeatOwner(seat);
    return owner === undefined || owner === userId;
  }

  /**
   * Drop this user only if `send` is still their active connection.
   * Prevents a late close from an old tab/socket from clearing a newer reconnect.
   */
  detachIfActive(userId: string, send: ConnectionContext['send']): boolean {
    if (!this.isActiveConnection(userId, send)) return false;
    this.detach(userId);
    return true;
  }

  detach(userId: string): void {
    this.leaveVoice(userId);
    this.connections.delete(userId);
    this.spectators.delete(userId);
    this.refreshIdleClock();
  }

  /** Start grace period after socket drop; seat is vacated if player does not reconnect. */
  scheduleDisconnect(userId: string): void {
    this.cancelDisconnect(userId);
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(userId);
      if (!this.connections.has(userId)) {
        this.leave(userId);
      } else {
        this.refreshIdleClock();
      }
    }, DISCONNECT_GRACE_MS);
    this.disconnectTimers.set(userId, timer);
    this.refreshIdleClock();
  }

  private cancelDisconnect(userId: string): void {
    const timer = this.disconnectTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      this.disconnectTimers.delete(userId);
    }
  }

  /** Fold/stand if seated, then detach the websocket — preferred leave path. */
  leave(userId: string): { ok: boolean; error?: string } {
    if (this.closed) {
      this.detach(userId);
      return { ok: true };
    }
    this.cancelDisconnect(userId);
    this.readyUserIds.delete(userId);
    const seat = this.seatOf(userId);
    if (seat !== null) {
      const name = this.state.players[seat]?.name ?? 'Player';
      const stack = this.state.players[seat]?.stack ?? 0;
      const result = leaveSeat(this.state, seat);
      if (result.ok) {
        this.noteHandLeaver(seat);
        this.state = result.state;
        this.announceEngineEvents(result.events);
        this.systemChat('Dealer', `${name} leaves the table`);
        void this.cashOut(userId, stack);
        void this.afterStateChange();
      } else if (result.error?.includes('All-in')) {
        this.systemChat('Dealer', `${name} disconnects (all-in — seat stays until hand ends)`);
        // Keep seat for the runout; just drop the socket below.
      } else {
        // Best-effort: still detach so reconnects aren't blocked.
        this.systemChat('Dealer', `${name} leaves`);
      }
    }
    this.detach(userId);
    this.refreshIdleClock();
    if (userId === this.meta.hostUserId) this.handOffHost(userId);
    return { ok: true };
  }

  /**
   * Host left a private hosted table: promote a seated human (connected first), else a
   * watching human. With nobody to promote the host is kept so they can return.
   */
  private handOffHost(leaverId: string): void {
    if (!this.meta.isPrivate || !this.isHostedTable()) return;
    const seatedHumans = this.state.players.filter(
      (p) =>
        p.userId &&
        p.status !== 'empty' &&
        p.userId !== leaverId &&
        !isBotUserId(p.userId),
    );
    const next =
      seatedHumans.find((p) => this.connections.has(p.userId!))?.userId ??
      seatedHumans[0]?.userId ??
      [...this.connections.keys()].find((id) => id !== leaverId && !isBotUserId(id));
    if (!next) return;
    this.meta.hostUserId = next;
    const name =
      this.state.players.find((p) => p.userId === next)?.name ??
      this.connections.get(next)?.name ??
      'A player';
    this.systemChat('Dealer', `${name} is now the host`);
    this.broadcast();
    void this.persist().catch((err) => console.error('[rooms] persist after host hand-off failed', err));
  }

  private rateLimit(key: string, max = 20, windowMs = 5000): boolean {
    const now = Date.now();
    let b = this.rateLimits.get(key);
    if (!b || now > b.resetAt) {
      b = { count: 0, resetAt: now + windowMs };
      this.rateLimits.set(key, b);
    }
    if (b.count >= max) return false;
    b.count += 1;
    return true;
  }

  private seatOf(userId: string): number | null {
    const p = this.state.players.find((x) => x.userId === userId);
    return p ? p.seat : null;
  }

  private clearTurnTimer(): void {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
    this.turnEndsAt = null;
  }

  private armTurnTimer(): void {
    this.clearTurnTimer();
    if (this.state.toAct === null) return;
    if (
      this.state.street === 'waiting' ||
      this.state.street === 'payout' ||
      this.state.street === 'showdown'
    ) {
      return;
    }

    const seat = this.state.toAct;
    const actor = this.state.players[seat];
    if (actor && isBotUserId(actor.userId)) {
      const delay = botThinkDelayMs(this.state, seat, this.config);
      this.turnEndsAt = Date.now() + delay;
      this.turnTimer = setTimeout(() => this.runBotTurn(seat), delay);
      return;
    }

    this.turnEndsAt = Date.now() + this.config.turnTimeMs;
    this.turnTimer = setTimeout(() => {
      const result = applyTimeout(this.state, this.config);
      if (result.ok) {
        this.state = result.state;
        this.announceEngineEvents(result.events);
        void this.afterStateChange();
      }
    }, this.config.turnTimeMs);
  }

  private runBotTurn(seat: number): void {
    if (this.state.toAct !== seat) return;
    const actor = this.state.players[seat];
    if (!actor || !isBotUserId(actor.userId)) return;

    const userId = actor.userId!;
    const name = actor.name ?? `Seat ${seat}`;
    const style = personalityForBot(userId, name, this.botStyles);
    const exploitCtx = this.usesAdaptiveExploit() ? this.buildBotDecisionContext() : undefined;
    const intent = chooseBotAction(
      this.state,
      seat,
      this.config,
      style,
      exploitCtx,
      this.botStyles,
      this.botDifficultyByUser.get(userId) ?? this.defaultBotDifficulty,
    );
    if (!intent) return;
    const street = this.state.street;

    const result = applyAction(this.state, seat, intent, this.config);
    if (!result.ok) {
      // Safety: never stall the hand
      const fallback = applyTimeout(this.state, this.config);
      if (fallback.ok) {
        this.state = fallback.state;
        this.announceEngineEvents(fallback.events);
        void this.afterStateChange();
      }
      return;
    }
    this.state = result.state;
    this.announceEngineEvents(result.events);
    const banterStreet =
      street === 'preflop' || street === 'flop' || street === 'turn' || street === 'river'
        ? street
        : 'preflop';
    const actionEv = result.events.find(
      (e): e is Extract<EngineEvent, { type: 'action' }> => e.type === 'action',
    );
    this.maybeScheduleBotBanter(
      userId,
      name,
      {
        kind: 'action',
        action: intent.type,
        street: banterStreet,
      },
      {
        street: banterStreet,
        amount: intent.amount ?? actionEv?.amount,
        pot: this.state.pot,
      },
    );
    void this.afterStateChange();
  }

  addBot(
    _requestedBy: string,
    seat?: number,
    buyIn?: number,
    count = 1,
    namePool?: readonly string[],
    styles?: BotStyleOptions | null,
    botGroupId?: string | null,
    difficulty?: BotDifficulty | null,
  ): { ok: boolean; error?: string; added?: number } {
    // Players can't seat bots on public tables; matchmaking uses `seatSystemBots`.
    if (!this.meta.isPrivate) {
      return { ok: false, error: 'Bots are only allowed on private tables' };
    }
    if (this.startCountdownEndsAt != null) {
      return { ok: false, error: 'Seats are locked while the game is starting' };
    }
    const amount = buyIn ?? this.config.buyIn;
    if (amount !== this.config.buyIn) {
      return { ok: false, error: 'Buy-in must match table buy-in' };
    }
    return this.seatBots(seat, count, namePool, styles, botGroupId, difficulty);
  }

  /** Matchmaking: fill seats on a matchmade public table with house bots. */
  seatSystemBots(
    count: number,
    namePool?: readonly string[],
    styles?: BotStyleOptions | null,
  ): { ok: boolean; error?: string; added?: number } {
    if (!this.meta.matchmade) {
      return { ok: false, error: 'Only matchmade tables accept system bots' };
    }
    if (count <= 0) return { ok: true, added: 0 };
    return this.seatBots(undefined, count, namePool, styles, null);
  }

  private seatBots(
    seat: number | undefined,
    count: number,
    namePool?: readonly string[],
    styles?: BotStyleOptions | null,
    botGroupId?: string | null,
    difficulty?: BotDifficulty | null,
  ): { ok: boolean; error?: string; added?: number } {
    // Allowed mid-hand — new bots sit as `seated` and join on the next deal.
    if (this.state.street === 'payout') {
      this.state = returnToWaiting(this.state);
    }
    const amount = this.config.buyIn;

    if (namePool && namePool.length > 0) {
      this.botNamePool = [...namePool];
    }
    if (styles) {
      this.botStyles = {
        defaultPersonality: styles.defaultPersonality ?? null,
        namePersonalities: { ...(styles.namePersonalities ?? {}) },
      };
    }
    if (botGroupId) {
      this.botGroupId = botGroupId;
    }
    if (isBotDifficulty(difficulty)) {
      this.defaultBotDifficulty = difficulty;
    }
    const appliedDifficulty: BotDifficulty = isBotDifficulty(difficulty)
      ? difficulty
      : this.defaultBotDifficulty;

    // Specific seat → always one bot
    const toAdd = seat !== undefined ? 1 : Math.max(1, Math.min(9, count));
    let added = 0;
    const joined: string[] = [];

    for (let i = 0; i < toAdd; i++) {
      const emptySeats = this.state.players
        .filter(
          (p) =>
            p.status === 'empty' &&
            !this.pendingSeats.has(p.seat) &&
            this.reservedSeatOwner(p.seat) === undefined,
        )
        .map((p) => p.seat);
      if (emptySeats.length === 0) break;

      let nextSeat = emptySeats[0]!;
      if (i === 0 && seat !== undefined) {
        if (!emptySeats.includes(seat)) break;
        nextSeat = seat;
      }

      const taken = new Set(this.state.players.filter((p) => p.name).map((p) => p.name!));
      const persona = this.pickTablePersona(taken);
      const name = persona?.name ?? pickBotName(taken, this.botNamePool ?? undefined);
      const bareId = persona?.id ?? nanoid(8);
      const personality = persona?.personality ?? resolveBotPersonalityId(name, bareId, this.botStyles);
      const userId = makeBotUserId(bareId, personality);
      const result = sitDown(this.state, nextSeat, userId, name, amount);
      if (!result.ok) break;
      this.state = result.state;
      this.avatarByUser.set(userId, avatarIdFromUserId(userId));
      this.botDifficultyByUser.set(userId, appliedDifficulty);
      this.seatedAtByUser.set(userId, Date.now());
      this.fundBotSeat(userId);
      joined.push(name);
      added += 1;
    }

    if (added === 0) return { ok: false, error: 'Table full' };

    if (this.usesAdaptiveExploit()) {
      for (const p of this.state.players) {
        if (p.userId && !isBotUserId(p.userId)) this.onHumanSeated(p.userId);
      }
    }

    this.maybeEnablePlayMoneyForBots();

    this.systemChat(
      'Dealer',
      added === 1
        ? `${joined[0]} joins as a bot`
        : `${added} bots join — ${joined.join(', ')}`,
    );
    void this.afterStateChange();
    if (this.state.street === 'waiting') this.maybeAutoStart();
    return { ok: true, added };
  }

  removeBot(seat: number): { ok: boolean; error?: string } {
    if (this.startCountdownEndsAt != null) {
      return { ok: false, error: 'Seats are locked while the game is starting' };
    }
    const p = this.state.players[seat];
    if (!p || !isBotUserId(p.userId)) return { ok: false, error: 'Not a bot seat' };
    if (this.state.street === 'payout') {
      this.state = returnToWaiting(this.state);
    }
    const name = p.name ?? 'Bot';
    const botId = p.userId;
    const stack = p.stack;
    if (p.userId) {
      this.clearBotReady(p.userId);
      this.botDifficultyByUser.delete(p.userId);
      this.seatedAtByUser.delete(p.userId);
    }
    const result = standUp(this.state, seat);
    if (!result.ok) return { ok: false, error: result.error };
    this.noteHandLeaver(seat);
    this.state = result.state;
    if (botId) void this.cashOut(botId, stack);
    this.systemChat('Dealer', `${name} leaves the table`);
    void this.afterStateChange();
    return { ok: true };
  }

  removeAllBots(): { ok: boolean; error?: string; removed?: number } {
    if (this.state.street === 'payout') {
      this.state = returnToWaiting(this.state);
    }
    let removed = 0;
    for (const p of [...this.state.players]) {
      if (!isBotUserId(p.userId)) continue;
      const botId = p.userId;
      const stack = p.stack;
      if (p.userId) this.clearBotReady(p.userId);
      const result = standUp(this.state, p.seat);
      if (result.ok) {
        this.noteHandLeaver(p.seat);
        this.state = result.state;
        if (botId) void this.cashOut(botId, stack);
        removed += 1;
      }
    }
    if (removed === 0) return { ok: false, error: 'No bots available to remove' };
    this.systemChat('Dealer', `Removed ${removed} bot${removed === 1 ? '' : 's'}`);
    void this.afterStateChange();
    return { ok: true, removed };
  }

  private async persist(): Promise<void> {
    const snapshot = {
      meta: this.meta,
      // Never persist undealt deck / hole cards to Redis in MVP public logs —
      // for reconnect we keep a server-local snapshot only via memory.
      version: this.state.version,
      street: this.state.street,
      pot: this.state.pot,
      public: toPublicView(this.meta.id, this.state, this.config),
    };
    await this.kv.set(`table:${this.meta.id}`, JSON.stringify(snapshot), TABLE_KV_TTL_SECONDS);
    if (this.meta.matchmade) {
      await this.kv.expire(tableTimingsKey(this.meta.id), TABLE_KV_TTL_SECONDS);
    }
    await this.kv.publish(`table:${this.meta.id}:events`, JSON.stringify({ version: this.state.version }));
  }

  private enrichPublic() {
    const base = toPublicView(this.meta.id, this.state, this.config);
    const between =
      this.state.street === 'waiting' || this.state.street === 'payout';
    return {
      ...base,
      hostUserId: this.meta.hostUserId,
      isPrivate: this.meta.isPrivate,
      turnEndsAt: this.turnEndsAt,
      autoDeal: this.isAutoDeal(),
      nextHandAt: this.nextHandAt,
      lobby: this.isLobby(),
      startCountdownEndsAt: this.startCountdownEndsAt,
      playMoney: Boolean(this.meta.playMoney),
      name: this.meta.name,
      tournament: this.meta.tournament
        ? {
            contestId: this.meta.tournament.contestId,
            mode: this.meta.tournament.mode,
            matchId: null,
            frozen: Boolean(this.meta.tournament.frozen),
            noTopUp: !this.meta.tournament.allowTopUp,
            handsPlayed: this.meta.tournament.handsPlayed ?? 0,
            handLimit:
              this.meta.tournament.handLimit !== undefined
                ? this.meta.tournament.handLimit
                : null,
          }
        : null,
      players: base.players.map((p) => {
        const eligible =
          between &&
          !!p.userId &&
          p.stack > 0 &&
          p.status !== 'sittingOut' &&
          p.status !== 'empty';
        const ready =
          eligible &&
          !!p.userId &&
          (isBotUserId(p.userId)
            ? this.botReadyUserIds.has(p.userId)
            : this.readyUserIds.has(p.userId));
        return {
          ...p,
          ready: Boolean(ready),
          pendingSitOut: !!p.userId && this.pendingSitOutUserIds.has(p.userId),
          avatarId: p.userId
            ? (this.avatarByUser.get(p.userId) ?? avatarIdFromUserId(p.userId))
            : null,
          avatarUrl: p.userId ? (this.avatarUrlByUser.get(p.userId) ?? null) : null,
          joinedAt: p.userId ? (this.seatedAtByUser.get(p.userId) ?? null) : null,
          botDifficulty:
            p.userId && isBotUserId(p.userId)
              ? (this.botDifficultyByUser.get(p.userId) ?? null)
              : null,
        };
      }),
    };
  }

  private pushTo(userId: string): void {
    const conn = this.connections.get(userId);
    if (!conn) return;
    const seat = this.seatOf(userId);
    const table = this.enrichPublic();
    const priv = seat !== null ? toPrivateView(this.state, seat, this.config) : null;
    conn.send({ type: 'state_sync', table, private: priv });
  }

  broadcast(): void {
    for (const userId of this.connections.keys()) {
      this.pushTo(userId);
    }
    // Edge-detect "your turn" once per action sequence for closed-tab push alerts.
    // Runs even when the acting player has no live connection (that's the point).
    if (this.turnHook && this.state.toAct !== null && this.state.handId) {
      const player = this.state.players[this.state.toAct];
      const userId = player?.userId;
      if (userId && !isBotUserId(userId)) {
        const key = `${this.state.handId}:${this.state.actionSeq}`;
        if (this.lastTurnNotified.get(userId) !== key) {
          this.lastTurnNotified.set(userId, key);
          try {
            this.turnHook({
              userId,
              tableId: this.meta.id,
              handId: this.state.handId,
              tableName: this.meta.name,
            });
          } catch {
            /* hook must never break broadcast */
          }
        }
      }
    }
  }

  private async afterStateChange(): Promise<void> {
    if (this.isLobby()) this.maybeCancelCountdownForSeats();
    if (this.pendingMaxSeats !== null && this.isBetweenHands()) {
      this.applySeatGrowth(this.pendingMaxSeats);
    }
    // After a hand (or when waiting), apply "sit out next" flags.
    if (this.state.street === 'payout' || this.state.street === 'waiting') {
      this.applyPendingSitOuts();
      this.scheduleBotAutoReady();
    }
    if (this.state.street === 'payout') {
      if (this.state.handId && this.state.handId !== this.lastGameCheckedHandId) {
        this.lastGameCheckedHandId = this.state.handId;
        this.recordStakes();
        this.awardCompletedGames();
        this.rateHand();
        this.recordBotHands();
        void this.autoRebuyBrokeSeats();
      }
      if (this.state.handId && this.state.handId !== this.lastRecordedHandId) {
        this.lastRecordedHandId = this.state.handId;
        try {
          const handResult: HandResultPayload = {
            winners: this.state.winners,
            community: this.state.community,
            players: this.state.players.map((p) => ({
              seat: p.seat,
              userId: p.userId,
              name: p.name,
              stack: p.stack,
              revealed: p.revealed,
              holeCards: p.holeCards,
            })),
            actions: this.handActions,
          };
          await this.history.recordHand({
            tableId: this.meta.id,
            handId: this.state.handId,
            contestId: this.meta.tournament?.contestId ?? null,
            source: 'online',
            startedAt: this.handStartedAt,
            endedAt: Date.now(),
            result: {
              ...handResult,
              chat: this.handChat,
            },
          });
          this.mergeRecordedHandIntoExploit(handResult);
        } catch (err) {
          console.error('[history] recordHand failed', err);
        }
      }
      if (
        this.isTournament() &&
        this.tournamentHook &&
        this.state.handId &&
        this.state.handId !== this.lastNotifiedHandId
      ) {
        this.lastNotifiedHandId = this.state.handId;
        try {
          this.tournamentHook(this);
        } catch (err) {
          console.error('[tournament] hand-ended hook failed', err);
        }
      }
      // Cash: stay on payout until Next Hand. Tournament: hook schedules next deal.
    } else if (
      this.state.street === 'waiting' &&
      this.state.players.some((p) => p.userId && p.stack <= 0 && p.status === 'sittingOut')
    ) {
      void this.autoRebuyBrokeSeats();
    }
    if (this.isAutoDeal()) this.scheduleAutoDeal();
    this.armTurnTimer();
    this.broadcast();
    this.notifyLobbySeatingIfChanged();
    await this.persist();
  }

  maybeAutoStart(): void {
    // Private cash and contest tables require every human to ready up.
    if (this.isAutoDeal()) {
      this.scheduleAutoDeal();
      return;
    }
    this.scheduleBotAutoReady();
  }

  private clearAutoDeal(): void {
    if (this.autoDealTimer) {
      clearTimeout(this.autoDealTimer);
      this.autoDealTimer = null;
    }
    this.nextHandAt = null;
  }

  /** Broke bots will be rebought at deal time, so they still count toward a game. */
  private canAutoDeal(): boolean {
    if (this.closed) return false;
    if (this.state.street !== 'waiting' && this.state.street !== 'payout') return false;
    let humans = 0;
    let players = 0;
    for (const p of this.state.players) {
      if (!p.userId || p.status === 'empty') continue;
      // The engine marks busted seats sittingOut; bots are rebought before the deal.
      if (isBotUserId(p.userId)) {
        players += 1;
      } else if (p.stack > 0 && p.status !== 'sittingOut') {
        humans += 1;
        players += 1;
      }
    }
    return humans >= 1 && players >= 2;
  }

  /**
   * Matchmade tables: deal `nextHandMs` after a hand ends (or once a game is possible).
   * Keeps an armed timer across unrelated state changes; clears it when no game is possible.
   */
  private scheduleAutoDeal(): void {
    if (!this.canAutoDeal()) {
      this.clearAutoDeal();
      return;
    }
    if (this.autoDealTimer) return;
    const delay = this.timings().nextHandMs;
    this.nextHandAt = Date.now() + delay;
    this.autoDealTimer = setTimeout(() => {
      this.autoDealTimer = null;
      this.nextHandAt = null;
      if (!this.canAutoDeal()) {
        this.broadcast();
        return;
      }
      void this.autoRebuyBrokeSeats().then(() => {
        const result = this.dealHand();
        if (!result.ok) void this.afterStateChange();
      });
    }, delay);
  }

  private clearBotReadyTimers(): void {
    for (const timer of this.botReadyTimers.values()) clearTimeout(timer);
    this.botReadyTimers.clear();
  }

  private clearBotReady(userId: string): void {
    const timer = this.botReadyTimers.get(userId);
    if (timer) {
      clearTimeout(timer);
      this.botReadyTimers.delete(userId);
    }
    this.botReadyUserIds.delete(userId);
  }

  private resetBotReadyState(): void {
    this.clearBotReadyTimers();
    this.botReadyUserIds.clear();
  }

  /** Stagger bot ready badges between hands (deal gating still treats bots as always ready). */
  private scheduleBotAutoReady(): void {
    if (this.isAutoDeal() || this.isLobby()) return;
    if (this.meta.tournament?.frozen) return;
    if (this.state.street !== 'waiting' && this.state.street !== 'payout') return;

    for (const { userId, human } of this.eligibleForNextHand()) {
      if (human) continue;
      if (this.botReadyUserIds.has(userId) || this.botReadyTimers.has(userId)) continue;

      const delay = 400 + Math.floor(Math.random() * 1200);
      const timer = setTimeout(() => {
        this.botReadyTimers.delete(userId);
        if (this.state.street !== 'waiting' && this.state.street !== 'payout') return;
        const stillEligible = this.eligibleForNextHand().some(
          (e) => e.userId === userId && !e.human,
        );
        if (!stillEligible) return;
        this.botReadyUserIds.add(userId);
        this.broadcast();
      }, delay);
      this.botReadyTimers.set(userId, timer);
    }
  }

  /**
   * Toggle ready. Deals when all eligible humans are ready (cash + contest).
   */
  startHand(userId: string): { ok: boolean; error?: string } {
    const currentlyReady = this.readyUserIds.has(userId);
    return this.setReady(userId, !currentlyReady);
  }

  setReady(userId: string, ready: boolean): { ok: boolean; error?: string } {
    if (this.isLobby()) {
      return { ok: false, error: 'Waiting for the host to start' };
    }
    if (this.isAutoDeal()) {
      return { ok: false, error: 'Hands deal automatically on public tables' };
    }
    if (this.meta.tournament?.frozen) {
      return { ok: false, error: 'Match is over' };
    }
    if (this.state.street !== 'waiting' && this.state.street !== 'payout') {
      return { ok: false, error: 'Hand in progress' };
    }
    if (isBotUserId(userId)) {
      return { ok: false, error: 'Bots are always ready' };
    }
    const seat = this.seatOf(userId);
    if (seat === null) {
      return { ok: false, error: 'Sit down before ready' };
    }
    const me = this.state.players[seat];
    if (!me || me.status === 'sittingOut') {
      return { ok: false, error: 'Sit in before ready' };
    }
    if (me.stack <= 0) {
      return { ok: false, error: 'Top up before ready' };
    }
    if (ready) this.readyUserIds.add(userId);
    else this.readyUserIds.delete(userId);
    void this.afterStateChange();
    this.tryDealIfAllReady();
    return { ok: true };
  }

  private eligibleForNextHand(): { userId: string; human: boolean }[] {
    return this.state.players
      .filter(
        (p) =>
          !!p.userId &&
          p.stack > 0 &&
          p.status !== 'sittingOut' &&
          p.status !== 'empty',
      )
      .map((p) => ({
        userId: p.userId!,
        human: !isBotUserId(p.userId!),
      }));
  }

  private tryDealIfAllReady(): void {
    if (this.isAutoDeal() || this.isLobby()) return;
    if (this.meta.tournament?.frozen) return;
    if (this.state.street !== 'waiting' && this.state.street !== 'payout') return;
    const eligible = this.eligibleForNextHand();
    if (eligible.length < 2) return;
    const humans = eligible.filter((e) => e.human);
    if (humans.length === 0) return;
    for (const h of humans) {
      if (!this.readyUserIds.has(h.userId)) return;
    }
    void this.dealHand();
  }

  /** Actually deal when all eligible humans are ready. */
  private dealHand(): { ok: boolean; error?: string } {
    if (this.meta.tournament?.frozen) {
      return { ok: false, error: 'Match is over' };
    }
    if (this.state.street !== 'waiting' && this.state.street !== 'payout') {
      return { ok: false, error: 'Hand in progress' };
    }
    if (this.state.street === 'payout') {
      this.state = returnToWaiting(this.state);
    }
    const readyCount = this.state.players.filter(
      (p) => p.userId && p.stack > 0 && p.status !== 'sittingOut',
    ).length;
    if (readyCount < 2) {
      return { ok: false, error: 'Need at least 2 players with chips' };
    }
    this.readyUserIds.clear();
    this.resetBotReadyState();
    this.handActions = [];
    this.handChat = [];
    const handId = nanoid(10);
    this.handStartedAt = Date.now();
    const seatedUserIds = this.state.players
      .filter((p) => p.userId && p.stack > 0 && p.status !== 'sittingOut' && p.status !== 'empty')
      .map((p) => p.userId!);
    const streaming = shouldUseStreamingDeal({
      tournament: this.isTournament(),
      matchmade: Boolean(this.meta.matchmade),
      seatedUserIds,
      enabled: (userId) => this.streamingEnabled(userId),
    });
    const result = startHand(this.state, this.config, handId, (n) => randomBytes(n), {
      streaming,
    });
    if (!result.ok) return { ok: false, error: result.error };
    this.state = result.state;
    this.dealtIn = new Set(
      this.state.players.filter((p) => p.userId && p.holeCards).map((p) => p.userId!),
    );
    this.handSeats = new Map(
      this.state.players
        .filter((p) => p.userId && p.holeCards)
        .map((p) => [p.seat, { userId: p.userId!, left: null }]),
    );
    for (const userId of this.dealtIn) {
      this.gameHands.set(userId, (this.gameHands.get(userId) ?? 0) + 1);
    }
    this.announceEngineEvents(result.events);
    void this.afterStateChange();
    return { ok: true };
  }

  /** Host removes a seated player between hands (cash only). */
  kickPlayer(hostId: string, seat: number): Promise<{ ok: boolean; error?: string }> {
    return this.enqueueSit(() => this.kickPlayerUnlocked(hostId, seat));
  }

  private async kickPlayerUnlocked(
    hostId: string,
    seat: number,
  ): Promise<{ ok: boolean; error?: string }> {
    if (this.closed) {
      return { ok: false, error: 'Table closed' };
    }
    if (this.isTournament()) {
      return { ok: false, error: 'Cannot kick in tournament' };
    }
    if (hostId !== this.meta.hostUserId) {
      return { ok: false, error: 'Only the host can kick players' };
    }
    if (this.state.street !== 'waiting' && this.state.street !== 'payout') {
      return { ok: false, error: 'Wait until the hand ends' };
    }
    const target = this.state.players[seat];
    if (!target || target.status === 'empty' || !target.userId) {
      return { ok: false, error: 'Empty seat' };
    }
    if (target.userId === hostId) {
      return { ok: false, error: 'Cannot kick yourself' };
    }
    const kickedName = target.name ?? 'Player';
    const kickedId = target.userId;
    const reservedStack = target.stack;
    this.readyUserIds.delete(kickedId);

    if (isBotUserId(kickedId)) {
      const result = standUp(this.state, seat);
      if (!result.ok) return { ok: false, error: result.error };
      this.noteHandLeaver(seat);
      this.state = result.state;
      this.systemChat('Dealer', `Host removed ${kickedName}`);
      void this.afterStateChange();
      return { ok: true };
    }

    // Human: vacate seat, return or hold the stack, and drop connection if present.
    const result = leaveSeat(this.state, seat);
    if (!result.ok) return { ok: false, error: result.error };
    this.noteHandLeaver(seat);
    this.state = result.state;
    this.announceEngineEvents(result.events);
    if (this.usesWallet(kickedId)) {
      // A table reservation would be lost when the room closes; the wallet is durable.
      await this.cashOut(kickedId, reservedStack);
    } else if (reservedStack > 0) {
      // Only hold a positive stack for rejoin. Zero means busted — next sit does a fresh buy-in.
      try {
        await this.chips.reserve(this.meta.id, kickedId, reservedStack);
      } catch (err) {
        console.error('[chips] failed to reserve kick stack', err);
      }
    }
    if (this.connections.has(kickedId)) {
      const conn = this.connections.get(kickedId)!;
      conn.send({ type: 'error', message: 'You were removed from the table', code: 'kicked' });
      this.detach(kickedId);
    }
    this.systemChat('Dealer', `Host removed ${kickedName}`);
    void this.afterStateChange();
    return { ok: true };
  }

  sit(
    userId: string,
    name: string,
    seat: number,
    buyIn: number,
  ): Promise<{ ok: boolean; error?: string }> {
    // Queue sits so concurrent joins/sits run strictly first-come, first-served.
    return this.enqueueSit(() => this.sitUnlocked(userId, name, seat, buyIn));
  }

  private async sitUnlocked(
    userId: string,
    name: string,
    seat: number,
    buyIn: number,
  ): Promise<{ ok: boolean; error?: string }> {
    if (!this.rateLimit(`${userId}:sit`)) return { ok: false, error: 'Rate limited' };
    if (this.closed) return { ok: false, error: 'Table closed' };
    // Idempotent same-seat retry: server autoSit + client fallback often race on one seat.
    const existingSeat = this.seatOf(userId);
    if (existingSeat !== null) {
      if (existingSeat === seat) return { ok: true };
      return { ok: false, error: 'Already seated' };
    }
    if (this.isTournament()) {
      return { ok: false, error: 'Tournament seats are assigned' };
    }
    const targetSeat = this.state.players[seat];
    if (!targetSeat) {
      return { ok: false, error: 'Invalid seat' };
    }
    if (targetSeat.status !== 'empty' || this.pendingSeats.has(seat)) {
      return { ok: false, error: 'Seat taken' };
    }
    const reservedFor = this.reservedSeatOwner(seat);
    if (reservedFor && reservedFor !== userId) {
      return { ok: false, error: 'Seat reserved' };
    }
    if (this.meta.isPrivate && this.seatGuard) {
      const blocked = this.seatGuard(userId);
      if (blocked) return { ok: false, error: blocked };
    }

    this.pendingSeats.add(seat);
    try {
      let reserved: number | null = null;
      try {
        reserved = await this.chips.take(this.meta.id, userId);
      } catch (err) {
        console.error('[chips] failed to load reserved stack', err);
      }

      // 0 / non-finite holds are not rebuy credits — debit a full table buy-in instead.
      // (NaN fails `<= 0`, so it previously skipped debit and seated stack NaN → UI 0.)
      if (reserved == null || !Number.isFinite(reserved) || reserved <= 0) {
        reserved = null;
      }

      const stack = reserved ?? buyIn;
      if (!Number.isFinite(stack) || stack <= 0) {
        return { ok: false, error: 'Invalid buy-in' };
      }
      if (reserved == null && buyIn !== this.config.buyIn) {
        return { ok: false, error: 'Buy-in must match table buy-in' };
      }

      const paid = reserved == null && this.usesWallet(userId) ? stack : 0;
      if (paid > 0) {
        try {
          const debited = await this.wallet.debit(userId, paid, 'buy_in', this.meta.id);
          this.notifyWallet(userId, debited.balance);
        } catch (err) {
          if (err instanceof WalletError && err.code === 'insufficient') {
            return { ok: false, error: 'Not enough chips for this buy-in' };
          }
          console.error('[wallet] table buy-in failed', this.meta.id, userId, err);
          return { ok: false, error: 'Could not take the buy-in' };
        }
      }

      // Give back whatever this attempt took (reserved stack or wallet buy-in).
      const undoAttempt = async (context: string): Promise<void> => {
        if (reserved != null) {
          try {
            await this.chips.reserve(this.meta.id, userId, reserved);
          } catch (err) {
            console.error(`[chips] failed to restore reserved stack after ${context}`, err);
          }
        }
        if (paid > 0) await this.refundBuyIn(userId, paid);
      };

      if (this.closed) {
        await undoAttempt('table closed');
        return { ok: false, error: 'Table closed' };
      }

      // Re-check after awaits: a queued peer sit may have seated us already.
      const seatedAfterAwait = this.seatOf(userId);
      if (seatedAfterAwait !== null) {
        await undoAttempt('concurrent sit');
        if (seatedAfterAwait === seat) return { ok: true };
        return { ok: false, error: 'Already seated' };
      }

      const result = sitDown(this.state, seat, userId, name, stack);
      if (!result.ok) {
        await undoAttempt('sit failure');
        // Lost a same-seat race to our own sit — treat as success after undoing this attempt.
        if (this.seatOf(userId) === seat) return { ok: true };
        return { ok: false, error: result.error };
      }
      this.state = result.state;
      const conn = this.connections.get(userId);
      if (conn) this.avatarByUser.set(userId, clampAvatarId(conn.avatarId));
      else if (!this.avatarByUser.has(userId)) {
        this.avatarByUser.set(userId, avatarIdFromUserId(userId));
      }
      this.seatedAtByUser.set(userId, Date.now());
      this.invitedSeatByUser.delete(userId);
      this.recordStake(userId, stack);
      this.gameHands.set(userId, 0);
      this.refreshIdleClock();
      this.onHumanSeated(userId);
      void this.afterStateChange();
      this.maybeAutoStart();
      return { ok: true };
    } finally {
      this.pendingSeats.delete(seat);
    }
  }

  stand(userId: string, seat: number): { ok: boolean; error?: string } {
    if (this.seatOf(userId) !== seat) return { ok: false, error: 'Not your seat' };
    this.readyUserIds.delete(userId);
    const stack = this.state.players[seat]?.stack ?? 0;
    const result = standUp(this.state, seat);
    if (!result.ok) return { ok: false, error: result.error };
    this.noteHandLeaver(seat);
    this.state = result.state;
    void this.cashOut(userId, stack);
    this.refreshIdleClock();
    void this.afterStateChange();
    return { ok: true };
  }

  doSitOut(userId: string, seat: number): { ok: boolean; error?: string } {
    if (this.seatOf(userId) !== seat) return { ok: false, error: 'Not your seat' };
    this.readyUserIds.delete(userId);

    // Toggle off a pending “sit out after this hand” request.
    if (this.pendingSitOutUserIds.has(userId)) {
      this.pendingSitOutUserIds.delete(userId);
      void this.afterStateChange();
      return { ok: true };
    }

    const between =
      this.state.street === 'waiting' || this.state.street === 'payout';
    const me = this.state.players[seat];
    if (
      !between &&
      me &&
      (me.status === 'active' || me.status === 'allin')
    ) {
      // Finish this hand, then skip the next deal until sit-in.
      this.pendingSitOutUserIds.add(userId);
      void this.afterStateChange();
      return { ok: true };
    }

    const result = sitOut(this.state, seat);
    if (!result.ok) return { ok: false, error: result.error };
    this.state = result.state;
    this.pendingSitOutUserIds.delete(userId);
    void this.afterStateChange();
    return { ok: true };
  }

  doSitIn(userId: string, seat: number): { ok: boolean; error?: string } {
    if (this.seatOf(userId) !== seat) return { ok: false, error: 'Not your seat' };
    this.pendingSitOutUserIds.delete(userId);
    const result = sitIn(this.state, seat);
    if (!result.ok) return { ok: false, error: result.error };
    this.state = result.state;
    // Sitting in implies ready for the next deal (same as “Play Next Hand”).
    const me = this.state.players[seat];
    if (me && me.stack > 0 && me.status !== 'sittingOut' && me.status !== 'empty') {
      this.readyUserIds.add(userId);
    } else {
      this.readyUserIds.delete(userId);
    }
    void this.afterStateChange();
    this.tryDealIfAllReady();
    return { ok: true };
  }

  /** Apply deferred sit-outs once the hand is over. */
  private applyPendingSitOuts(): void {
    if (this.pendingSitOutUserIds.size === 0) return;
    for (const userId of [...this.pendingSitOutUserIds]) {
      this.pendingSitOutUserIds.delete(userId);
      const seat = this.seatOf(userId);
      if (seat === null) continue;
      const me = this.state.players[seat];
      if (!me || me.status === 'sittingOut' || me.status === 'empty') continue;
      const result = sitOut(this.state, seat);
      if (result.ok) {
        this.state = result.state;
        this.readyUserIds.delete(userId);
      }
    }
  }

  doTopUp(userId: string, seat: number, amount: number): Promise<{ ok: boolean; error?: string }> {
    return this.enqueueSit(() => this.doTopUpUnlocked(userId, seat, amount));
  }

  private async doTopUpUnlocked(
    userId: string,
    seat: number,
    amount: number,
  ): Promise<{ ok: boolean; error?: string }> {
    if (this.closed) {
      return { ok: false, error: 'Table closed' };
    }
    if (this.isTournament() && !this.meta.tournament?.allowTopUp) {
      return { ok: false, error: 'No top-up in this contest' };
    }
    if (this.seatOf(userId) !== seat) return { ok: false, error: 'Not your seat' };

    const n = Math.floor(amount);
    if (!Number.isFinite(n) || n <= 0) {
      return { ok: false, error: 'Invalid top-up amount' };
    }

    const check = topUp(this.state, seat, n, this.config.buyIn);
    if (!check.ok) return { ok: false, error: check.error };

    const paid = this.usesWallet(userId) ? n : 0;
    if (paid > 0) {
      try {
        const debited = await this.wallet.debit(userId, paid, 'top_up', this.meta.id);
        this.notifyWallet(userId, debited.balance);
      } catch (err) {
        if (err instanceof WalletError && err.code === 'insufficient') {
          return { ok: false, error: 'Not enough chips for this top-up' };
        }
        console.error('[wallet] table top-up failed', this.meta.id, userId, err);
        return { ok: false, error: 'Could not take the top-up' };
      }
    }

    // State may have moved on while the wallet debit was awaited.
    const result =
      this.closed || this.seatOf(userId) !== seat
        ? { ok: false as const, error: 'Not your seat' }
        : topUp(this.state, seat, n, this.config.buyIn);
    if (!result.ok) {
      if (paid > 0) await this.refundBuyIn(userId, paid);
      return { ok: false, error: result.error };
    }
    this.state = result.state;
    this.recordStake(userId, this.state.players[seat]?.stack ?? 0);
    this.gameHands.set(userId, 0);
    if (this.isTournament()) this.tournamentStacksHook?.(this);
    void this.afterStateChange();
    return { ok: true };
  }

  /** Between hands: rebuy bots to full buy-in when top-ups are allowed. */
  autoTopUpBrokeBots(): number {
    if (!this.meta.tournament?.allowTopUp && !this.meta.matchmade) return 0;
    void this.autoRebuyBrokeSeats();
    return 0;
  }

  /**
   * Bust-only rebuy between hands. Humans debit the wallet when it covers the buy-in;
   * otherwise they stay seated at 0. Bots always rebuy; their ledger is analysis-only.
   */
  private autoRebuyBrokeSeats(): Promise<void> {
    return this.enqueueSit(() => this.autoRebuyBrokeSeatsUnlocked());
  }

  private async autoRebuyBrokeSeatsUnlocked(): Promise<void> {
    if (this.closed) return;
    if (this.state.street !== 'waiting' && this.state.street !== 'payout') return;
    if (this.isTournament() && !this.meta.tournament?.allowTopUp) return;
    let changed = false;
    for (const p of [...this.state.players]) {
      if (!p.userId || p.status === 'empty' || p.stack > 0) continue;
      const userId = p.userId;
      const buyIn = this.config.buyIn;
      if (this.usesBotLedger(userId) || (this.isTournament() && isBotUserId(userId))) {
        try {
          await this.wallet.debit(userId, buyIn, 'top_up', this.meta.id);
        } catch (err) {
          console.error('[wallet] bot rebuy ledger failed', this.meta.id, userId, err);
        }
      } else if (this.usesWallet(userId)) {
        try {
          const debited = await this.wallet.debit(userId, buyIn, 'top_up', this.meta.id);
          this.notifyWallet(userId, debited.balance);
        } catch (err) {
          if (!(err instanceof WalletError && err.code === 'insufficient')) {
            console.error('[wallet] auto rebuy failed', this.meta.id, userId, err);
          }
          continue;
        }
      } else if (!this.isTournament()) {
        continue;
      }
      const result = topUp(this.state, p.seat, buyIn, buyIn);
      if (!result.ok) {
        if (this.usesWallet(userId) || this.usesBotLedger(userId)) {
          await this.refundBuyIn(userId, buyIn);
        }
        continue;
      }
      this.state = result.state;
      this.recordStake(userId, this.state.players[p.seat]?.stack ?? 0);
      this.gameHands.set(userId, 0);
      changed = true;
    }
    if (changed) {
      this.broadcast();
      this.maybeAutoStart();
    }
  }

  action(
    userId: string,
    handId: string,
    seq: number,
    type: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin',
    amount?: number,
  ): { ok: boolean; error?: string } {
    if (!this.rateLimit(`${userId}:action`, 30, 5000)) return { ok: false, error: 'Rate limited' };
    const seat = this.seatOf(userId);
    if (seat === null) return { ok: false, error: 'Not seated' };
    if (this.state.handId !== handId) return { ok: false, error: 'Wrong hand' };
    if (this.state.toAct !== seat) return { ok: false, error: 'Not your turn' };

    const result = applyAction(this.state, seat, { type, amount, seq }, this.config);
    if (!result.ok) return { ok: false, error: result.error };
    this.state = result.state;
    this.announceEngineEvents(result.events);
    // Human moves: one in-hand bot may react (LLM or templates).
    if (!isBotUserId(userId)) {
      const actorName = this.state.players[seat]?.name ?? 'Player';
      const reactor = pickReactingBot(this.state.players, userId);
      if (reactor) {
        const street = this.state.street;
        const actionStreet =
          street === 'preflop' || street === 'flop' || street === 'turn' || street === 'river'
            ? street
            : 'preflop';
        const actionAmount =
          result.events.find((e) => e.type === 'action')?.amount ?? amount;
        this.maybeScheduleBotBanter(
          reactor.userId,
          reactor.name,
          { kind: 'react', action: type, street: actionStreet },
          {
            street: actionStreet,
            amount: actionAmount,
            pot: this.state.pot,
            actorName,
          },
        );
      }
    }
    void this.afterStateChange();
    return { ok: true };
  }

  private announceEngineEvents(events: EngineEvent[]): void {
    const at = Date.now();
    for (const e of events) {
      this.handActions.push({ ...e, at });
      if (e.type === 'action') {
        const p = this.state.players[e.seat];
        const name = p?.name ?? `Seat ${e.seat}`;
        const line = formatActionLine(e.action, e.amount);
        this.systemChat(name, line);
        const seatAction = {
          type: 'seat_action' as const,
          tableId: this.meta.id,
          seat: e.seat,
          action: e.action,
          amount: e.amount,
          label: formatActionPopup(e.action, e.amount),
          at,
        };
        for (const conn of this.connections.values()) conn.send(seatAction);
      } else if (e.type === 'street') {
        const label = e.street.charAt(0).toUpperCase() + e.street.slice(1);
        this.systemChat('Dealer', `${label} — ${e.cards.map(cardToString).join(' ')}`);
      } else if (e.type === 'hand_ended') {
        if (e.winners.length === 1) {
          const w = e.winners[0]!;
          const winner = this.state.players[w.seat];
          const name = winner?.name ?? `Seat ${w.seat}`;
          const hand =
            w.handName && w.handName !== 'Uncontested' ? ` with ${w.handName}` : '';
          this.systemChat('Dealer', `${name} wins ${w.amount}${hand}`);
          if (winner?.userId && isBotUserId(winner.userId)) {
            this.maybeScheduleBotBanter(winner.userId, name, { kind: 'win' }, {
              winAmount: w.amount,
              handName: w.handName,
              pot: this.state.pot,
            });
          }
        } else if (e.winners.length > 1) {
          const parts = e.winners.map((w) => {
            const name = this.state.players[w.seat]?.name ?? `Seat ${w.seat}`;
            const hand =
              w.handName && w.handName !== 'Uncontested' ? ` (${w.handName})` : '';
            return `${name} ${w.amount}${hand}`;
          });
          this.systemChat('Dealer', `Split pot — ${parts.join(', ')}`);
          for (const w of e.winners) {
            const winner = this.state.players[w.seat];
            if (winner?.userId && isBotUserId(winner.userId)) {
              this.maybeScheduleBotBanter(
                winner.userId,
                winner.name ?? `Seat ${w.seat}`,
                { kind: 'win' },
                {
                  winAmount: w.amount,
                  handName: w.handName,
                  pot: this.state.pot,
                },
              );
            }
          }
        }
      } else if (e.type === 'blinds_posted') {
        const sb = this.state.players[e.sbSeat]?.name ?? `Seat ${e.sbSeat}`;
        const bb = this.state.players[e.bbSeat]?.name ?? `Seat ${e.bbSeat}`;
        this.systemChat('Dealer', `Blinds — ${sb} posts ${e.sb}, ${bb} posts ${e.bb}`);
      }
    }
  }

  private broadcastChat(
    userId: string,
    name: string,
    text: string,
    kind: 'user' | 'system' | 'emoji',
  ): number {
    const at = Date.now();
    const msg = { type: 'chat' as const, tableId: this.meta.id, userId, name, text, at };
    for (const conn of this.connections.values()) conn.send(msg);
    if (this.state.street !== 'waiting' && this.state.handId) {
      this.handChat.push({ at, userId, name, text });
    }
    void this.history
      .recordChat({
        tableId: this.meta.id,
        contestId: this.meta.tournament?.contestId ?? null,
        handId: this.state.street === 'waiting' ? null : this.state.handId || null,
        userId,
        name,
        text,
        at,
        kind,
        source: 'online',
      })
      .catch((err) => console.error('[history] recordChat failed', err));
    return at;
  }

  private systemChat(name: string, text: string): void {
    this.broadcastChat('system', name, text, 'system');
  }

  /**
   * Bot table chat — skips human rate limits; still recorded as user chat.
   * Callers must already have passed cooldown / chance gates.
   */
  private botChat(userId: string, name: string, text: string): void {
    this.broadcastChat(userId, name, text, 'user');
  }

  private maybeScheduleBotBanter(
    userId: string,
    name: string,
    trigger: BotBanterTrigger,
    context?: BotBanterContext,
    scheduleOpts?: { force?: boolean; perBotCooldownMs?: number },
  ): void {
    const now = Date.now();
    if (now - this.lastBotBanterAt < 2500) return;
    const lastMine = this.lastBotBanterByUser.get(userId) ?? 0;
    const perBotMs = scheduleOpts?.perBotCooldownMs ?? 12_000;
    if (now - lastMine < perBotMs) return;

    const style = personalityForBot(userId, name, this.botStyles);
    const opts = { personalityId: style.id, trigger, context };
    if (!scheduleOpts?.force && !shouldAttemptBotBanter(opts)) return;

    // Reserve cooldown immediately so parallel win+action races don't double-post.
    this.lastBotBanterAt = now;
    this.lastBotBanterByUser.set(userId, now);

    const delay = botBanterDelayMs();
    const started = Date.now();

    const post = (line: string) => {
      const wait = Math.max(0, delay - (Date.now() - started));
      const timer = setTimeout(() => {
        this.botBanterTimers.delete(timer);
        this.botChat(userId, name, line);
      }, wait);
      this.botBanterTimers.add(timer);
    };

    const line = pickBotBanterLine(opts);
    if (this.banterLlm?.isConfigured()) {
      void this.banterLlm
        .generateBanter({
          personalityId: style.id,
          botName: name,
          trigger,
          context,
        })
        .then((llmLine) => {
          const text = llmLine ?? line;
          if (text) post(text);
        })
        .catch(() => {
          if (line) post(line);
        });
      return;
    }

    if (line) post(line);
  }

  chat(userId: string, name: string, text: string): void {
    if (!this.rateLimit(`${userId}:chat`, 10, 5000)) return;
    this.broadcastChat(userId, name, text, 'user');
    if (isBotUserId(userId)) return;

    const trimmed = text.trim();
    if (!trimmed) return;

    const target = resolveChatReplyBot(this.state.players, trimmed, userId);
    if (!target) return;

    this.maybeScheduleBotBanter(
      target.userId,
      target.name,
      { kind: 'chat_reply' },
      { actorName: name, message: trimmed },
      { force: target.mentioned, perBotCooldownMs: 8000 },
    );
  }

  emoji(userId: string, name: string, emoji: string): void {
    if (!this.rateLimit(`${userId}:emoji`, 20, 5000)) return;
    const at = this.broadcastChat(userId, name, emoji, 'emoji');
    const react = { type: 'emoji' as const, tableId: this.meta.id, userId, name, emoji, at };
    for (const conn of this.connections.values()) conn.send(react);
  }

  joinVoice(userId: string, name: string): { ok: boolean; error?: string } {
    if (!this.rateLimit(`${userId}:voice`, 8, 5000)) {
      return { ok: false, error: 'Rate limited' };
    }
    if (!this.connections.has(userId)) {
      return { ok: false, error: 'Not connected to table' };
    }
    this.voiceParticipants.set(userId, name);
    this.sendVoiceRoster(userId);
    for (const uid of this.voiceParticipants.keys()) {
      if (uid === userId) continue;
      this.connections.get(uid)?.send({ type: 'voice_peer_joined', userId, name });
    }
    return { ok: true };
  }

  leaveVoice(userId: string): void {
    if (!this.voiceParticipants.delete(userId)) return;
    for (const uid of this.voiceParticipants.keys()) {
      this.connections.get(uid)?.send({ type: 'voice_peer_left', userId });
    }
  }

  relayVoiceSignal(
    fromUserId: string,
    toUserId: string,
    signal: unknown,
  ): { ok: boolean; error?: string } {
    if (!this.rateLimit(`${fromUserId}:voice_signal`, 120, 5000)) {
      return { ok: false, error: 'Rate limited' };
    }
    if (!this.voiceParticipants.has(fromUserId)) {
      return { ok: false, error: 'Join voice first' };
    }
    if (!this.voiceParticipants.has(toUserId)) {
      return { ok: false, error: 'Peer not in voice' };
    }
    const conn = this.connections.get(toUserId);
    if (!conn) return { ok: false, error: 'Peer offline' };
    conn.send({ type: 'voice_signal', fromUserId, signal });
    return { ok: true };
  }

  private sendVoiceRoster(userId: string): void {
    const peers = [...this.voiceParticipants.entries()].map(([id, peerName]) => ({
      userId: id,
      name: peerName,
    }));
    this.connections.get(userId)?.send({ type: 'voice_roster', peers });
  }
}

function formatActionLine(
  action: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin',
  amount: number,
): string {
  switch (action) {
    case 'fold':
      return 'folds';
    case 'check':
      return 'checks';
    case 'call':
      return `calls ${amount}`;
    case 'bet':
      return `bets ${amount}`;
    case 'raise':
      return `raises to ${amount}`;
    case 'allin':
      return amount > 0 ? `goes all-in (${amount})` : 'goes all-in';
    default:
      return action;
  }
}

/** Short seat bubble label. */
function formatActionPopup(
  action: 'fold' | 'check' | 'call' | 'bet' | 'raise' | 'allin',
  amount: number,
): string {
  switch (action) {
    case 'fold':
      return 'Fold';
    case 'check':
      return 'Check';
    case 'call':
      return `Call ${amount}`;
    case 'bet':
      return `Bet ${amount}`;
    case 'raise':
      return `Raise ${amount}`;
    case 'allin':
      return amount > 0 ? `All-in ${amount}` : 'All-in';
    default:
      return action;
  }
}

export class RoomManager {
  private rooms = new Map<string, Room>();
  private byInvite = new Map<string, string>();
  private kv: KvStore;
  private history: HandHistoryStore;
  private chips: TableChipStore;
  private wallet: WalletStore;
  private stakes: TableStakeStore | null = null;
  private tableGameRules: () => TableGameRules = () => DEFAULT_TABLE_GAME_RULES;
  private tournamentHook: TournamentHandEndedHook | null = null;
  private tournamentStacksHook: TournamentStacksChangedHook | null = null;
  private turnHook: TurnHook | null = null;
  private handRatingHook: HandRatingHook | null = null;
  private botHandHook: ((hand: BotHandResult) => void) | null = null;
  private botPersonaSource: (() => readonly BotPersona[]) | null = null;
  private onPublicLobbyChange: (() => void) | null = null;
  private banterLlm: BotBanterLlmService | null = null;
  private exploitLlm: PlayerExploitLlmService | null = null;
  private streamingEnabled: (userId: string) => boolean = () => false;
  private seatGuardFor: ((hostUserId: string, seatedUserIds: string[], userId: string) => string | null) | null =
    null;

  constructor(
    kv: KvStore,
    history: HandHistoryStore,
    chips: TableChipStore = new MemoryTableChipStore(),
    wallet: WalletStore = new UnlimitedWalletStore(),
  ) {
    this.kv = kv;
    this.history = history;
    this.chips = chips;
    this.wallet = wallet;
  }

  /** Durable stake records for hosted wallet tables (crash recovery). */
  setStakeStore(store: TableStakeStore | null): void {
    this.stakes = store;
    for (const room of this.rooms.values()) {
      room.setStakeStore(store);
    }
  }

  /** Admin-configured table-game Whuffie rules (read live on each award). */
  setTableGameRules(provider: () => TableGameRules): void {
    this.tableGameRules = provider;
    for (const room of this.rooms.values()) {
      room.setTableGameRules(provider);
    }
  }

  setTournamentHook(hook: TournamentHandEndedHook | null): void {
    this.tournamentHook = hook;
    for (const room of this.rooms.values()) {
      room.setTournamentHook(hook);
    }
  }

  setTournamentStacksHook(hook: TournamentStacksChangedHook | null): void {
    this.tournamentStacksHook = hook;
    for (const room of this.rooms.values()) {
      room.setTournamentStacksHook(hook);
    }
  }

  setHandRatingHook(hook: HandRatingHook | null): void {
    this.handRatingHook = hook;
    for (const room of this.rooms.values()) {
      room.setHandRatingHook(hook);
    }
  }

  setBotHandHook(hook: ((hand: BotHandResult) => void) | null): void {
    this.botHandHook = hook;
    for (const room of this.rooms.values()) {
      room.setBotHandHook(hook);
    }
  }

  setBotPersonaSource(source: (() => readonly BotPersona[]) | null): void {
    this.botPersonaSource = source;
    for (const room of this.rooms.values()) {
      room.setBotPersonaSource(source, () => this.seatedPersonaIds());
    }
  }

  private seatedPersonaIds(): Set<string> {
    const ids = new Set<string>();
    const roster = new Set((this.botPersonaSource?.() ?? []).map((p) => p.id));
    for (const room of this.rooms.values()) {
      for (const player of room.seatedPlayers()) {
        const personaId = personaIdFromBotUserId(player.userId);
        if (personaId && roster.has(personaId)) ids.add(personaId);
      }
    }
    return ids;
  }

  setTurnHook(hook: TurnHook | null): void {
    this.turnHook = hook;
    for (const room of this.rooms.values()) {
      room.setTurnHook(hook);
    }
  }

  setBanterLlm(llm: BotBanterLlmService | null): void {
    this.banterLlm = llm;
    for (const room of this.rooms.values()) {
      room.setBanterLlm(llm);
    }
  }

  setExploitLlm(llm: PlayerExploitLlmService | null): void {
    this.exploitLlm = llm;
    for (const room of this.rooms.values()) {
      room.setExploitLlm(llm);
    }
  }

  setStreamingEnabled(enabled: (userId: string) => boolean): void {
    this.streamingEnabled = enabled;
    for (const room of this.rooms.values()) {
      room.setStreamingEnabled(enabled);
    }
  }

  setSeatGuard(
    guard: ((hostUserId: string, seatedUserIds: string[], userId: string) => string | null) | null,
  ): void {
    this.seatGuardFor = guard;
    for (const room of this.rooms.values()) {
      room.setSeatGuard(this.guardFor(room));
    }
  }

  private guardFor(room: Room): ((userId: string) => string | null) | null {
    if (!this.seatGuardFor) return null;
    return (userId: string) => {
      return this.seatGuardFor!(room.hostUserId(), room.seatedUserIds(), userId);
    };
  }

  setPublicLobbyChangeHandler(handler: (() => void) | null): void {
    this.onPublicLobbyChange = handler;
    for (const room of this.rooms.values()) {
      room.setSeatingChangeHandler(handler);
    }
  }

  private firePublicLobbyChange(): void {
    this.onPublicLobbyChange?.();
  }

  create(opts: {
    name: string;
    hostUserId: string;
    config: TableConfig;
    isPrivate: boolean;
    /** Public matchmaking table (auto-deal; timings cached in KV). */
    matchmade?: boolean;
    stakeId?: string;
    timings?: PublicTableTimingsMs;
    /** Optional custom numerical invite code. */
    inviteCode?: string;
    tournament?: TournamentTableRules;
    /** Free practice chips (private host + bots). */
    playMoney?: boolean;
    /** Private hosted tables only: wait in a lobby until the host starts. */
    lobby?: boolean;
    /** When set, this is a crew table that members can join mid-session. */
    crewGroupId?: string;
  }): TableMeta {
    const inviteCode = opts.inviteCode ?? this.allocateInviteCode();
    if (this.byInvite.has(inviteCode)) {
      throw new Error('Room code already in use');
    }
    const id = nanoid(10);
    const meta: TableMeta = {
      id,
      inviteCode,
      name: opts.name,
      hostUserId: opts.hostUserId,
      isPrivate: opts.isPrivate,
      matchmade: opts.matchmade || undefined,
      stakeId: opts.matchmade ? opts.stakeId : undefined,
      timings: opts.matchmade
        ? { ...(opts.timings ?? DEFAULT_PUBLIC_TABLE_TIMINGS_MS) }
        : undefined,
      config: opts.config,
      createdAt: Date.now(),
      tournament: opts.tournament,
      playMoney: opts.playMoney || undefined,
      lobby:
        opts.lobby && opts.isPrivate && !opts.matchmade && !opts.tournament ? true : undefined,
      crewGroupId: opts.crewGroupId || undefined,
    };
    if (meta.timings) {
      void this.kv
        .set(tableTimingsKey(id), JSON.stringify(meta.timings), TABLE_KV_TTL_SECONDS)
        .catch((err) => console.error('[rooms] failed to cache table timings', err));
    }
    const room = new Room(
      meta,
      this.kv,
      this.history,
      this.tournamentHook,
      this.chips,
      this.wallet,
      this.onPublicLobbyChange,
      this.banterLlm,
      this.exploitLlm,
    );
    room.setTournamentStacksHook(this.tournamentStacksHook);
    room.setTurnHook(this.turnHook);
    room.setHandRatingHook(this.handRatingHook);
    room.setBotHandHook(this.botHandHook);
    room.setBotPersonaSource(this.botPersonaSource, () => this.seatedPersonaIds());
    room.setTableGameRules(this.tableGameRules);
    room.setStakeStore(this.stakes);
    room.setStreamingEnabled(this.streamingEnabled);
    room.setSeatGuard(this.guardFor(room));
    this.rooms.set(id, room);
    this.byInvite.set(inviteCode, id);
    void this.history.recordTable(meta).catch((err) => {
      console.error('[history] recordTable failed', err);
    });
    if (meta.matchmade) {
      this.firePublicLobbyChange();
    }
    return meta;
  }

  /** 6-digit numerical room code, unique among live tables. */
  private allocateInviteCode(): string {
    for (let i = 0; i < 32; i++) {
      const code = String(100_000 + Math.floor(Math.random() * 900_000));
      if (!this.byInvite.has(code)) return code;
    }
    throw new Error('Could not allocate room code');
  }

  /** Fold/stand and detach this user from every live room. */
  leaveUser(userId: string): void {
    for (const room of this.rooms.values()) {
      room.leave(userId);
    }
  }

  get(tableId: string): Room | undefined {
    return this.rooms.get(tableId);
  }

  getByInvite(code: string): Room | undefined {
    const id = this.byInvite.get(code);
    return id ? this.rooms.get(id) : undefined;
  }

  /** Live crew table for a group, if one is still open. */
  findCrewTable(groupId: string): Room | undefined {
    return [...this.rooms.values()].find(
      (room) => room.meta.crewGroupId === groupId && !room.isClosed(),
    );
  }

  /** Every live crew table. */
  listCrewTables(): Room[] {
    return [...this.rooms.values()].filter(
      (room) => Boolean(room.meta.crewGroupId) && !room.isClosed(),
    );
  }

  /** Live matchmade public tables, oldest first. */
  listMatchmade(): Room[] {
    return [...this.rooms.values()]
      .filter((r) => r.meta.matchmade && !r.isClosed())
      .sort((a, b) => a.meta.createdAt - b.meta.createdAt);
  }

  /** Drop a live room immediately. */
  destroy(tableId: string, message?: string): boolean {
    const room = this.rooms.get(tableId);
    if (!room) return false;
    const wasPublic = Boolean(room.meta.matchmade);
    room.shutdown(message);
    this.rooms.delete(tableId);
    this.byInvite.delete(room.meta.inviteCode);
    if (wasPublic) {
      void this.kv.del(tableTimingsKey(tableId)).catch((err) => {
        console.error('[rooms] failed to drop table timings', err);
      });
      this.firePublicLobbyChange();
    }
    return true;
  }

  /** Close every live room and wait for hosted-table stacks to be credited back. */
  async shutdownAll(message = 'Server restarting'): Promise<void> {
    const rooms = [...this.rooms.values()];
    this.rooms.clear();
    this.byInvite.clear();
    await Promise.all(rooms.map((room) => room.shutdown(message)));
  }

  private idleLimitMs(room: Room, inactivityMs: number): number {
    if (room.meta.crewGroupId) return CREW_TABLE_EMPTY_CLOSE_MS;
    return room.meta.matchmade ? room.timings().idleCloseMs : inactivityMs;
  }

  /**
   * Shut down cash rooms idle for `inactivityMs` (matchmade: their own `idleCloseMs`).
   * Returns closed table ids (tournament rooms are never removed here).
   */
  terminateIdleRooms(
    now: number = Date.now(),
    inactivityMs: number = ROOM_INACTIVITY_MS,
  ): string[] {
    const closed: string[] = [];
    for (const room of [...this.rooms.values()]) {
      if (!room.isIdle(this.idleLimitMs(room, inactivityMs), now)) continue;
      const id = room.meta.id;
      if (this.destroy(id, 'Table closed due to inactivity')) {
        closed.push(id);
      }
    }
    return closed;
  }

  listPublicLobby(): {
    tableId: string;
    inviteCode: string;
    name: string;
    stakeId: string | null;
    seatedCount: number;
    maxSeats: number;
    config: TableConfig;
    pot: number;
    players: { userId: string; name: string; avatarId: number; avatarUrl: string | null }[];
  }[] {
    return this.listMatchmade().map((r) => ({
      tableId: r.meta.id,
      inviteCode: r.meta.inviteCode,
      name: r.meta.name,
      stakeId: r.meta.stakeId ?? null,
      seatedCount: r.seatedCount(),
      maxSeats: r.meta.config.maxSeats,
      config: r.meta.config,
      pot: r.state?.pot ?? 0,
      players: r.seatedPlayersSnapshot().map((p) => ({
        userId: p.userId,
        name: p.name ?? 'Player',
        avatarId: 0,
        avatarUrl: null,
      })),
    }));
  }

  /** Live seat for a signed-in player, if they are in a room on this process. */
  locateSeated(userId: string): {
    tableId: string;
    name: string;
    isPrivate: boolean;
    inviteCode: string;
  } | null {
    for (const room of this.rooms.values()) {
      if (!room.isSeated(userId)) continue;
      return {
        tableId: room.meta.id,
        name: room.meta.name,
        isPrivate: room.meta.isPrivate,
        inviteCode: room.meta.inviteCode,
      };
    }
    return null;
  }

  /** Every live room this player is seated at. */
  listSeatedFor(userId: string): Room[] {
    return [...this.rooms.values()].filter((room) => !room.isClosed() && room.isSeated(userId));
  }

  /** Every in-process room for admin (private, matchmade public, contest). */
  listAllAdmin(inactivityMs: number = ROOM_INACTIVITY_MS): {
    tableId: string;
    inviteCode: string;
    name: string;
    isPrivate: boolean;
    matchmade: boolean;
    stakeId: string | null;
    seatedCount: number;
    maxSeats: number;
    hostUserId: string;
    handInProgress: boolean;
    street: string;
    idle: boolean;
    playMoney: boolean;
    contestId: string | null;
    contestFrozen: boolean;
    createdAt: number;
  }[] {
    return [...this.rooms.values()]
      .map((r) => {
        const street = r.state.street;
        const handInProgress = street !== 'waiting' && street !== 'payout';
        return {
          tableId: r.meta.id,
          inviteCode: r.meta.inviteCode,
          name: r.meta.name,
          isPrivate: r.meta.isPrivate,
          matchmade: Boolean(r.meta.matchmade),
          stakeId: r.meta.stakeId ?? null,
          seatedCount: r.seatedCount(),
          maxSeats: r.meta.config.maxSeats,
          hostUserId: r.meta.hostUserId,
          handInProgress,
          street,
          idle: r.isIdle(this.idleLimitMs(r, inactivityMs)),
          playMoney: Boolean(r.meta.playMoney),
          contestId: r.meta.tournament?.contestId ?? null,
          contestFrozen: Boolean(r.meta.tournament?.frozen),
          createdAt: r.meta.createdAt,
        };
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  }
}
