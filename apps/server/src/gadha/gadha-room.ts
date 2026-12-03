import { nanoid } from 'nanoid';
import {
  chooseBotCard,
  cloneState,
  coverSeat,
  createMatch,
  difficultyForBot,
  isCard,
  legalCards,
  playMatchCard,
  reclaimSeat,
  releaseCover,
  safeHumanIds,
  setPaused,
  setReady,
  sit,
  stand,
  startMatch,
  type BotDifficulty,
  type BotLevel,
  type GadhaMatchState,
  type RosterSeat,
} from '@poker/gadha-engine';
import type { GadhaPublicView, GadhaYou } from '@poker/protocol';
import { avatarIdFromUserId, clampAvatarId } from '../avatars.js';
import {
  isBotUserId,
  makeBotUserId,
  pickBotName,
  resolveBotPersonalityId,
  type BotStyleOptions,
} from '../bot.js';

export const GADHA_INACTIVITY_MS = 15 * 60 * 1000;
export const GADHA_IDLE_SWEEP_MS = 30_000;
/** A disconnected human can take the seat back for this long. */
export const GADHA_RECLAIM_MS = 48_000;
const CHAT_BUFFER = 80;
const BOT_TURN_MIN_MS = 450;
const BOT_TURN_MAX_MS = 1100;
export const GADHA_TURN_MS = 20_000;

export interface GadhaRoomHooks {
  /** Credit +1 Whuffie to each human who is safe at the end of the deal. */
  creditSafe?: (matchId: string, userIds: string[]) => void;
}

export interface GadhaMeta {
  id: string;
  inviteCode: string;
  name: string;
  hostUserId: string;
  maxSeats: 4;
  createdAt: number;
  botLevel: BotLevel;
}

export interface GadhaConnection {
  userId: string;
  name: string;
  avatarId: number;
  avatarUrl: string | null;
  send: (msg: unknown) => void;
}

export interface GadhaChatRow {
  userId: string;
  name: string;
  text: string;
  at: number;
}

type RateBucket = { count: number; resetAt: number };

function matchStatus(phase: GadhaMatchState['phase']): GadhaPublicView['status'] {
  if (phase === 'finished') return 'finished';
  if (phase === 'lobby') return 'waiting';
  return 'playing';
}

export class GadhaRoom {
  meta: GadhaMeta;
  state: GadhaMatchState;
  private connections = new Map<string, GadhaConnection>();
  private disconnectTimers = new Map<string, NodeJS.Timeout>();
  private turnTimer: NodeJS.Timeout | null = null;
  private turnEndsAt: number | null = null;
  private rateLimits = new Map<string, RateBucket>();
  private avatarByUser = new Map<string, number>();
  private avatarUrlByUser = new Map<string, string>();
  private chatLog: GadhaChatRow[] = [];
  private botNamePool: string[] | null = null;
  private botStyles: BotStyleOptions | null = null;
  private botOrdinal = 0;
  private idleSince: number | null;
  private closed = false;
  private whuffieSent = false;
  private hooks: GadhaRoomHooks = {};

  constructor(meta: GadhaMeta, turnTimeMs: number = GADHA_TURN_MS) {
    this.meta = meta;
    this.state = createMatch({
      matchId: meta.id,
      turnTimeMs,
      botLevel: meta.botLevel,
    });
    this.idleSince = meta.createdAt;
  }

  setHooks(hooks: GadhaRoomHooks): void {
    this.hooks = hooks;
  }

  isClosed(): boolean {
    return this.closed;
  }

  attach(conn: GadhaConnection): void {
    if (this.closed) {
      conn.send({ type: 'error', message: 'Table closed due to inactivity', code: 'room_closed' });
      return;
    }
    this.cancelDisconnect(conn.userId);
    this.connections.set(conn.userId, conn);
    this.avatarByUser.set(conn.userId, clampAvatarId(conn.avatarId));
    if (conn.avatarUrl) this.avatarUrlByUser.set(conn.userId, conn.avatarUrl);
    else this.avatarUrlByUser.delete(conn.userId);
    const covered = this.state.roster.find((seat) => seat.coveredUserId === conn.userId);
    if (covered) {
      const result = reclaimSeat(this.state, covered.seat, conn.userId, conn.name);
      if (result.ok) {
        this.systemChat(`${conn.name} is back`);
        this.commit(result.state);
        return;
      }
    }
    this.refreshIdleClock();
    this.pushTo(conn.userId);
  }

  isActiveConnection(userId: string, send: GadhaConnection['send']): boolean {
    return this.connections.get(userId)?.send === send;
  }

  detachIfActive(userId: string, send: GadhaConnection['send']): boolean {
    if (!this.isActiveConnection(userId, send)) return false;
    this.detach(userId);
    return true;
  }

  detach(userId: string): void {
    this.connections.delete(userId);
    this.refreshIdleClock();
  }

  /**
   * During a deal the seat is covered by a bot immediately so the table keeps moving.
   * The human can reclaim it until GADHA_RECLAIM_MS (48s) elapses.
   * In the lobby they are removed after the same window, matching the other rooms' grace timer.
   */
  scheduleDisconnect(userId: string): void {
    this.cancelDisconnect(userId);
    if (this.state.phase === 'playing') {
      const seat = this.seatOf(userId);
      if (seat !== null) this.coverHuman(seat);
    }
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(userId);
      if (this.connections.has(userId)) {
        this.refreshIdleClock();
        return;
      }
      const held = this.coveredSeat(userId);
      if (held !== null) {
        const result = releaseCover(this.state, held);
        if (result.ok) this.commit(result.state);
      }
      if (this.state.phase !== 'playing') this.leave(userId);
    }, GADHA_RECLAIM_MS);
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

  leave(userId: string): { ok: boolean; error?: string } {
    if (this.closed) {
      this.detach(userId);
      return { ok: true };
    }
    this.cancelDisconnect(userId);
    const seat = this.seatOf(userId);
    if (seat !== null && (this.state.phase === 'lobby' || this.state.phase === 'finished')) {
      const name = this.state.roster[seat]?.name ?? 'Player';
      const result = stand(this.state, seat);
      if (result.ok) {
        this.state = result.state;
        this.systemChat(`${name} leaves the table`);
      }
    }
    this.detach(userId);
    this.refreshIdleClock();
    this.broadcast();
    return { ok: true };
  }

  autoSit(userId: string, name: string): { ok: boolean; error?: string } {
    if (this.seatOf(userId) !== null || this.coveredSeat(userId) !== null) return { ok: true };
    const empty = this.state.roster.find((seat) => seat.status === 'empty');
    if (!empty) return { ok: false, error: 'Table full' };
    return this.sit(userId, name, empty.seat);
  }

  sit(userId: string, name: string, seat: number): { ok: boolean; error?: string } {
    if (this.seatOf(userId) === seat) return { ok: true };
    const result = sit(this.state, seat, userId, name);
    if (!result.ok) return { ok: false, error: result.error };
    this.state = result.state;
    const conn = this.connections.get(userId);
    if (conn) this.avatarByUser.set(userId, clampAvatarId(conn.avatarId));
    else if (!this.avatarByUser.has(userId)) this.avatarByUser.set(userId, avatarIdFromUserId(userId));
    this.refreshIdleClock();
    this.systemChat(`${name} sits`);
    this.afterStateChange();
    return { ok: true };
  }

  stand(userId: string, seat: number): { ok: boolean; error?: string } {
    if (this.seatOf(userId) !== seat) return { ok: false, error: 'Not your seat' };
    const name = this.state.roster[seat]?.name ?? 'Player';
    const result = stand(this.state, seat);
    if (!result.ok) return { ok: false, error: result.error };
    this.state = result.state;
    this.refreshIdleClock();
    this.systemChat(`${name} stands`);
    this.afterStateChange();
    return { ok: true };
  }

  setReady(userId: string, ready: boolean): { ok: boolean; error?: string } {
    const seat = this.seatOf(userId);
    if (seat === null) return { ok: false, error: 'Sit first' };
    const before = this.state.phase;
    const result = setReady(this.state, seat, ready);
    if (!result.ok) return { ok: false, error: result.error };
    this.state = result.state;
    const started = this.tryStart();
    if (!started && this.state.phase === before) this.afterStateChange();
    return { ok: true };
  }

  play(userId: string, cardStr: string, seq?: number): { ok: boolean; error?: string } {
    const seat = this.seatOf(userId);
    if (seat === null) return { ok: false, error: 'Sit first' };
    if (this.state.roster[seat]?.isBot) return { ok: false, error: 'A bot is playing this seat' };
    if (!isCard(cardStr)) return { ok: false, error: 'Invalid card' };
    const result = playMatchCard(this.state, seat, cardStr, seq);
    if (!result.ok) return { ok: false, error: result.error };
    this.commit(result.state);
    return { ok: true };
  }

  pause(userId: string, paused?: boolean): { ok: boolean; error?: string } {
    const seat = this.seatOf(userId);
    if (seat === null || this.state.roster[seat]?.isBot) return { ok: false, error: 'Sit first' };
    const next = typeof paused === 'boolean' ? paused : !this.state.paused;
    const result = setPaused(this.state, next);
    if (!result.ok) return { ok: false, error: result.error };
    this.systemChat(result.state.paused ? 'The table is paused' : 'Play resumes');
    this.commit(result.state);
    return { ok: true };
  }

  addBot(
    _requestedBy: string,
    seat?: number,
    count = 1,
    namePool?: readonly string[],
    styles?: BotStyleOptions | null,
    difficulty?: BotDifficulty,
  ): { ok: boolean; error?: string; added?: number } {
    if (namePool && namePool.length > 0) this.botNamePool = [...namePool];
    if (styles) {
      this.botStyles = {
        defaultPersonality: styles.defaultPersonality ?? null,
        namePersonalities: { ...(styles.namePersonalities ?? {}) },
      };
    }
    const toAdd = seat !== undefined ? 1 : Math.max(1, Math.min(3, count));
    let added = 0;
    const joined: string[] = [];
    for (let i = 0; i < toAdd; i++) {
      const emptySeats = this.state.roster
        .filter((s) => s.status === 'empty')
        .map((s) => s.seat);
      if (emptySeats.length === 0) break;
      let nextSeat = emptySeats[0]!;
      if (i === 0 && seat !== undefined) {
        if (!emptySeats.includes(seat)) break;
        nextSeat = seat;
      }
      const taken = new Set(
        this.state.roster.filter((s) => s.name).map((s) => s.name!),
      );
      const name = pickBotName(taken, this.botNamePool ?? undefined);
      const bareId = nanoid(8);
      const personality = resolveBotPersonalityId(name, bareId, this.botStyles);
      const userId = makeBotUserId(bareId, personality);
      const level = difficulty ?? difficultyForBot(this.state.config.botLevel, this.botOrdinal++);
      const result = sit(this.state, nextSeat, userId, name, { bot: true, botDifficulty: level });
      if (!result.ok) break;
      this.state = result.state;
      this.avatarByUser.set(userId, avatarIdFromUserId(userId));
      joined.push(name);
      added += 1;
    }
    if (added === 0) return { ok: false, error: 'Table full' };
    this.systemChat(
      added === 1 ? `${joined[0]} joins as a bot` : `${added} bots join — ${joined.join(', ')}`,
    );
    const started = this.tryStart();
    if (!started) this.afterStateChange();
    return { ok: true, added };
  }

  removeBot(seat: number): { ok: boolean; error?: string } {
    const player = this.state.roster[seat];
    if (!player || player.status === 'empty' || !player.isBot) {
      return { ok: false, error: 'No bot in that seat' };
    }
    const name = player.name ?? 'Bot';
    const result = stand(this.state, seat);
    if (!result.ok) return { ok: false, error: result.error };
    this.state = result.state;
    this.systemChat(`${name} leaves`);
    this.afterStateChange();
    return { ok: true };
  }

  chat(userId: string, name: string, text: string): void {
    const clean = text.trim().slice(0, 280);
    if (!clean) return;
    if (!this.rateLimit(`${userId}:chat`, 10, 5000)) return;
    this.pushChat(userId, name, clean);
  }

  listChat(limit = 80): GadhaChatRow[] {
    const n = Number.isFinite(limit) && limit > 0 ? Math.min(limit, CHAT_BUFFER) : 80;
    return this.chatLog.slice(-n);
  }

  toPublicView(): GadhaPublicView {
    const deal = this.state.deal;
    const playing = this.state.phase === 'playing' || this.state.phase === 'finished';
    return {
      id: this.meta.id,
      inviteCode: this.meta.inviteCode,
      name: this.meta.name,
      hostUserId: this.meta.hostUserId,
      maxSeats: 4,
      status: matchStatus(this.state.phase),
      phase: this.state.phase,
      paused: this.state.paused,
      botLevel: this.state.config.botLevel,
      seats: this.state.roster.map((seat) => this.playerView(seat, playing ? deal : null)),
      toAct: playing && deal?.phase === 'playing' ? deal.turn : null,
      leadSuit: playing ? (deal?.leadSuit ?? null) : null,
      mustLeadAce: playing ? !!deal?.mustLeadAce : false,
      pile: playing
        ? (deal?.plays ?? []).map((play) => ({
            seat: play.seat,
            card: play.card,
            thulla: play.thulla,
          }))
        : [],
      lastRound: deal?.lastRound
        ? {
            round: deal.lastRound.round,
            kind: deal.lastRound.kind,
            winnerSeat: deal.lastRound.winnerSeat,
            thullaSeat: deal.lastRound.thullaSeat,
            summary: deal.lastRound.summary,
          }
        : null,
      gadhaSeat: this.state.phase === 'finished' ? (deal?.gadhaSeat ?? null) : null,
      noGadha: this.state.phase === 'finished' && !!deal?.noGadha,
      round: deal?.round ?? 0,
      log: (deal?.log ?? []).slice(-80),
      seq: this.state.actionSeq,
      turnEndsAt: this.turnEndsAt,
      turnTimeMs: this.state.config.turnTimeMs,
      createdAt: this.meta.createdAt,
    };
  }

  shutdown(message = 'Table closed due to inactivity'): void {
    if (this.closed) return;
    this.closed = true;
    this.clearTurnTimer();
    for (const timer of this.disconnectTimers.values()) clearTimeout(timer);
    this.disconnectTimers.clear();
    for (const conn of this.connections.values()) {
      try {
        conn.send({ type: 'error', message, code: 'room_closed' });
      } catch {
        /* ignore */
      }
    }
    this.connections.clear();
  }

  isIdle(ms: number = GADHA_INACTIVITY_MS, now: number = Date.now()): boolean {
    if (this.closed) return false;
    if (this.hasHumanPresence()) return false;
    if (this.idleSince == null) return false;
    return now - this.idleSince >= ms;
  }

  private playerView(seat: RosterSeat, deal: GadhaMatchState['deal']): GadhaPublicView['seats'][number] {
    const played = deal?.seats[seat.seat];
    const connected = seat.userId ? seat.isBot || this.connections.has(seat.userId) : false;
    return {
      seat: seat.seat,
      userId: seat.userId,
      name: seat.name,
      isBot: seat.isBot,
      ready: seat.ready,
      connected,
      avatarId: seat.userId
        ? (this.avatarByUser.get(seat.userId) ?? avatarIdFromUserId(seat.userId))
        : undefined,
      avatarUrl: seat.userId ? (this.avatarUrlByUser.get(seat.userId) ?? null) : null,
      cardCount: played?.hand.length ?? 0,
      safe: played?.safe ?? false,
      safePlace: played?.safePlace ?? null,
      ...(seat.isBot && seat.botDifficulty ? { botDifficulty: seat.botDifficulty } : {}),
    };
  }

  private youFor(userId: string): GadhaYou {
    const seat = this.seatOf(userId);
    if (seat === null || !this.state.deal) return { seat };
    const hand = this.state.deal.seats[seat]?.hand ?? [];
    return {
      seat,
      hand: [...hand],
      legal: legalCards(this.state.deal, seat),
      safe: this.state.deal.seats[seat]?.safe ?? false,
    };
  }

  private coverHuman(seat: number): void {
    const player = this.state.roster[seat];
    if (!player || player.isBot || player.status !== 'seated') return;
    const taken = new Set(this.state.roster.filter((s) => s.name).map((s) => s.name!));
    const name = pickBotName(taken, this.botNamePool ?? undefined);
    const bareId = nanoid(8);
    const personality = resolveBotPersonalityId(name, bareId, this.botStyles);
    const userId = makeBotUserId(bareId, personality);
    const level = this.state.config.botLevel;
    const difficulty: BotDifficulty = level === 'mixed' ? 'medium' : level;
    const human = player.name ?? 'Player';
    const result = coverSeat(this.state, seat, userId, name, difficulty);
    if (!result.ok) return;
    this.avatarByUser.set(userId, avatarIdFromUserId(userId));
    this.systemChat(`${human} disconnected. ${name} covers the seat`);
    this.commit(result.state);
  }

  private commit(next: GadhaMatchState): void {
    const was = this.state.phase;
    this.state = next;
    if (next.phase === 'playing' && was !== 'playing') this.whuffieSent = false;
    if (was !== 'finished' && next.phase === 'finished') {
      const deal = next.deal;
      const line = deal?.noGadha
        ? 'Everyone is out. There is no Gadha.'
        : `${deal?.seats[deal.gadhaSeat ?? 0]?.name ?? 'Someone'} is the Gadha.`;
      this.systemChat(line);
      if (!this.whuffieSent) {
        this.whuffieSent = true;
        const ids = this.safeCredits(next);
        try {
          this.hooks.creditSafe?.(this.meta.id, ids);
        } catch {
          /* whuffie is best-effort */
        }
      }
    }
    this.afterStateChange();
  }

  private hasHumanPresence(): boolean {
    for (const userId of this.connections.keys()) {
      if (!isBotUserId(userId)) return true;
    }
    for (const seat of this.state.roster) {
      if (seat.userId && seat.status !== 'empty' && !seat.isBot) return true;
      if (seat.coveredUserId && !isBotUserId(seat.coveredUserId)) return true;
    }
    for (const userId of this.disconnectTimers.keys()) {
      if (!isBotUserId(userId)) return true;
    }
    return false;
  }

  private refreshIdleClock(now: number = Date.now()): void {
    if (this.hasHumanPresence()) this.idleSince = null;
    else if (this.idleSince == null) this.idleSince = now;
  }

  /** Safe humans, including someone a bot is still covering. */
  private safeCredits(state: GadhaMatchState): string[] {
    const ids = new Set(safeHumanIds(state).filter((id) => !isBotUserId(id)));
    if (state.deal) {
      for (const seat of state.roster) {
        if (!seat.coveredUserId || isBotUserId(seat.coveredUserId)) continue;
        if (state.deal.seats[seat.seat]?.safe) ids.add(seat.coveredUserId);
      }
    }
    return [...ids];
  }

  private seatOf(userId: string): number | null {
    const seat = this.state.roster.find((s) => s.userId === userId && s.status === 'seated');
    return seat ? seat.seat : null;
  }

  private coveredSeat(userId: string): number | null {
    const seat = this.state.roster.find((s) => s.coveredUserId === userId);
    return seat ? seat.seat : null;
  }

  private tryStart(): boolean {
    if (this.state.phase === 'playing') return false;
    const hasHuman = this.state.roster.some((seat) => seat.status === 'seated' && !seat.isBot);
    if (!hasHuman) return false;
    const result = startMatch(this.state);
    if (!result.ok) return false;
    this.systemChat('Deal started. The ace of spades leads.');
    this.commit(result.state);
    return true;
  }

  private afterStateChange(): void {
    this.armTurnTimer();
    this.refreshIdleClock();
    this.broadcast();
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
    if (this.state.paused || this.state.phase !== 'playing') return;
    const deal = this.state.deal;
    if (!deal || deal.phase !== 'playing' || deal.turn == null) return;
    const seat = deal.turn;
    const actor = this.state.roster[seat];
    if (actor?.isBot) {
      const delay = BOT_TURN_MIN_MS + Math.floor(Math.random() * (BOT_TURN_MAX_MS - BOT_TURN_MIN_MS));
      this.turnEndsAt = Date.now() + delay;
      this.turnTimer = setTimeout(() => this.runBotTurn(seat), delay);
      this.turnTimer.unref?.();
      return;
    }
    const ms = this.state.config.turnTimeMs;
    if (ms <= 0) return;
    this.turnEndsAt = Date.now() + ms;
    this.turnTimer = setTimeout(() => this.onHumanTimeout(seat), ms);
    this.turnTimer.unref?.();
  }

  private runBotTurn(seat: number): void {
    if (this.closed || this.state.paused || this.state.phase !== 'playing') return;
    const deal = this.state.deal;
    if (!deal || deal.turn !== seat) return;
    if (!this.state.roster[seat]?.isBot) return;
    let card;
    try {
      card = chooseBotCard(deal, seat);
    } catch {
      return;
    }
    const result = playMatchCard(this.state, seat, card);
    if (result.ok) this.commit(result.state);
  }

  private onHumanTimeout(seat: number): void {
    if (this.closed || this.state.paused || this.state.phase !== 'playing') return;
    const deal = this.state.deal;
    if (!deal || deal.turn !== seat) return;
    if (this.state.roster[seat]?.isBot) return;
    const look = cloneState(deal);
    look.seats[seat]!.difficulty = 'medium';
    let card;
    try {
      card = chooseBotCard(look, seat);
    } catch {
      return;
    }
    const result = playMatchCard(this.state, seat, card);
    if (result.ok) this.commit(result.state);
  }

  private rateLimit(key: string, max = 20, windowMs = 5000): boolean {
    const now = Date.now();
    let bucket = this.rateLimits.get(key);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      this.rateLimits.set(key, bucket);
    }
    if (bucket.count >= max) return false;
    bucket.count += 1;
    return true;
  }

  private pushChat(userId: string, name: string, text: string): void {
    const at = Date.now();
    this.chatLog.push({ userId, name, text, at });
    if (this.chatLog.length > CHAT_BUFFER) this.chatLog.splice(0, this.chatLog.length - CHAT_BUFFER);
    const msg = {
      type: 'gadha_chat' as const,
      gadhaId: this.meta.id,
      userId,
      name,
      text,
      at,
    };
    for (const conn of this.connections.values()) conn.send(msg);
  }

  private systemChat(text: string): void {
    this.pushChat('system', 'Table', text);
  }

  private pushTo(userId: string): void {
    const conn = this.connections.get(userId);
    if (!conn) return;
    conn.send({
      type: 'gadha_state_sync',
      gadha: this.toPublicView(),
      you: this.youFor(userId),
    });
  }

  private broadcast(): void {
    for (const userId of this.connections.keys()) this.pushTo(userId);
  }
}

export type InviteTakenFn = (code: string) => boolean;

export class GadhaRoomManager {
  private rooms = new Map<string, GadhaRoom>();
  private byInvite = new Map<string, string>();
  private externalInviteTaken: InviteTakenFn = () => false;
  private hooks: GadhaRoomHooks = {};

  setExternalInviteTaken(fn: InviteTakenFn): void {
    this.externalInviteTaken = fn;
  }

  setHooks(hooks: GadhaRoomHooks): void {
    this.hooks = hooks;
    for (const room of this.rooms.values()) room.setHooks(hooks);
  }

  create(opts: {
    name: string;
    hostUserId: string;
    inviteCode?: string;
    botLevel?: BotLevel;
    turnTimeMs?: number;
  }): GadhaMeta {
    const inviteCode = opts.inviteCode ?? this.allocateInviteCode();
    if (this.isInviteTaken(inviteCode)) throw new Error('Room code already in use');
    const id = nanoid(10);
    const meta: GadhaMeta = {
      id,
      inviteCode,
      name: opts.name,
      hostUserId: opts.hostUserId,
      maxSeats: 4,
      createdAt: Date.now(),
      botLevel: opts.botLevel ?? 'mixed',
    };
    const room = new GadhaRoom(meta, opts.turnTimeMs ?? GADHA_TURN_MS);
    room.setHooks(this.hooks);
    this.rooms.set(id, room);
    this.byInvite.set(inviteCode, id);
    return meta;
  }

  get(id: string): GadhaRoom | undefined {
    return this.rooms.get(id);
  }

  getByInvite(code: string): GadhaRoom | undefined {
    const id = this.byInvite.get(code);
    return id ? this.rooms.get(id) : undefined;
  }

  leaveUser(userId: string): void {
    for (const room of this.rooms.values()) room.leave(userId);
  }

  destroy(id: string, message?: string): boolean {
    const room = this.rooms.get(id);
    if (!room) return false;
    room.shutdown(message);
    this.rooms.delete(id);
    this.byInvite.delete(room.meta.inviteCode);
    return true;
  }

  terminateIdleRooms(now: number = Date.now(), inactivityMs: number = GADHA_INACTIVITY_MS): string[] {
    const closed: string[] = [];
    for (const room of [...this.rooms.values()]) {
      if (!room.isIdle(inactivityMs, now)) continue;
      if (this.destroy(room.meta.id, 'Table closed due to inactivity')) closed.push(room.meta.id);
    }
    return closed;
  }

  private isInviteTaken(code: string): boolean {
    return this.byInvite.has(code) || this.externalInviteTaken(code);
  }

  private allocateInviteCode(): string {
    for (let i = 0; i < 32; i++) {
      const code = String(100_000 + Math.floor(Math.random() * 900_000));
      if (!this.isInviteTaken(code)) return code;
    }
    throw new Error('Could not allocate room code');
  }
}
