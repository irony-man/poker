import { nanoid } from 'nanoid';
import {
  BUY_IN_BOOTS,
  SEAT_COUNT,
  applySeatAction,
  cardToString,
  chooseTeenpattiBot,
  createMatch,
  deal as dealHand,
  isBootAmount,
  legalActions,
  setReady as markReady,
  sit as seatPlayer,
  stand as clearSeat,
  type BootAmount,
  type BotDifficulty,
  type SeatAction,
  type TeenpattiState,
} from '@poker/teenpatti-engine';

export const TEENPATTI_INACTIVITY_MS = 15 * 60 * 1000;
export const TEENPATTI_IDLE_SWEEP_MS = 30_000;
const DISCONNECT_GRACE_MS = 120_000;
const CHAT_BUFFER = 80;
const BOT_ACT_MS = 700;

const BOT_NAMES = ['Bot Rani', 'Bot Kavi', 'Bot Noor', 'Bot Ishan', 'Bot Tara', 'Bot Dev'] as const;

export interface TeenpattiMeta {
  id: string;
  inviteCode: string;
  name: string;
  hostUserId: string;
  maxSeats: 6;
  boot: BootAmount;
  createdAt: number;
}

export interface TeenpattiConnection {
  userId: string;
  name: string;
  send: (payload: unknown) => void;
}

export interface TeenpattiChatRow {
  userId: string;
  name: string;
  text: string;
  at: number;
}

type Outcome = { ok: boolean; error?: string };
type RateBucket = { count: number; resetAt: number };

export class TeenpattiRoom {
  meta: TeenpattiMeta;
  state: TeenpattiState;
  private connections = new Map<string, TeenpattiConnection>();
  private disconnectTimers = new Map<string, NodeJS.Timeout>();
  private vacateWhenLobby = new Set<string>();
  private turnTimer: NodeJS.Timeout | null = null;
  private turnEndsAt: number | null = null;
  private chatLog: TeenpattiChatRow[] = [];
  private rateLimits = new Map<string, RateBucket>();
  private idleSince: number | null;
  private closed = false;

  constructor(meta: TeenpattiMeta, rules?: { turnTimeMs?: number; botDifficulty?: BotDifficulty }) {
    this.meta = meta;
    this.state = createMatch({
      matchId: meta.id,
      boot: meta.boot,
      turnTimeMs: rules?.turnTimeMs ?? 20_000,
      botDifficulty: rules?.botDifficulty ?? 'medium',
      seed: (Date.now() ^ meta.id.length) >>> 0 || 1,
    });
    this.idleSince = meta.createdAt;
  }

  isClosed(): boolean {
    return this.closed;
  }

  attach(conn: TeenpattiConnection): void {
    if (this.closed) {
      conn.send({ type: 'error', message: 'Table closed due to inactivity', code: 'room_closed' });
      return;
    }
    this.cancelDisconnect(conn.userId);
    this.vacateWhenLobby.delete(conn.userId);
    this.connections.set(conn.userId, conn);
    this.idleSince = null;
    this.pushTo(conn.userId);
  }

  detach(userId: string): void {
    this.connections.delete(userId);
    this.refreshIdle();
  }

  scheduleDisconnect(userId: string): void {
    if (this.seatOf(userId) == null && !this.connections.has(userId)) return;
    this.detach(userId);
    this.cancelDisconnect(userId);
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(userId);
      this.leave(userId);
    }, DISCONNECT_GRACE_MS);
    this.disconnectTimers.set(userId, timer);
    this.refreshIdle();
  }

  leave(userId: string): Outcome {
    this.cancelDisconnect(userId);
    const seat = this.seatOf(userId);
    if (seat != null && this.betweenHands()) {
      const name = this.state.seats[seat]?.name ?? 'Player';
      const result = clearSeat(this.state, seat);
      if (result.ok) this.commit(result.state, `${name} leaves`);
    } else if (seat != null) {
      this.vacateWhenLobby.add(userId);
    }
    this.detach(userId);
    return { ok: true };
  }

  autoSit(userId: string, name: string): Outcome {
    if (this.seatOf(userId) != null) return { ok: true };
    const empty = this.state.seats.find((s) => s.status === 'empty');
    if (!empty) return { ok: false, error: 'Table full' };
    return this.sit(userId, name, empty.seat);
  }

  sit(userId: string, name: string, seat: number): Outcome {
    const result = seatPlayer(this.state, seat, { userId, name, isBot: false });
    if (!result.ok) return { ok: false, error: result.error };
    this.commit(result.state, `${name.trim() || 'Player'} sits`);
    return { ok: true };
  }

  stand(userId: string, seat: number): Outcome {
    if (this.seatOf(userId) !== seat) return { ok: false, error: 'Not your seat' };
    const name = this.state.seats[seat]?.name ?? 'Player';
    const result = clearSeat(this.state, seat);
    if (!result.ok) return { ok: false, error: result.error };
    this.commit(result.state, `${name} stands`);
    return { ok: true };
  }

  setReady(userId: string, ready: boolean): Outcome {
    const seat = this.seatOf(userId);
    if (seat == null) return { ok: false, error: 'Sit first' };
    const result = markReady(this.state, seat, ready);
    if (!result.ok) return { ok: false, error: result.error };
    this.commit(result.state);
    if (
      ready &&
      userId === this.meta.hostUserId &&
      (this.state.phase === 'lobby' || this.state.phase === 'result')
    ) {
      return this.deal(userId);
    }
    return { ok: true };
  }

  deal(userId: string): Outcome {
    if (userId !== this.meta.hostUserId) return { ok: false, error: 'Only the host can deal' };
    const result = dealHand(this.state);
    if (!result.ok) return { ok: false, error: result.error };
    const boot = result.state.config.boot;
    this.commit(result.state, `Boot ${boot} from each player · hand ${result.state.handNumber}`);
    return { ok: true };
  }

  look(userId: string, seq?: number): Outcome {
    return this.act(userId, seq, { type: 'look' });
  }

  blind(userId: string, seq?: number): Outcome {
    return this.act(userId, seq, { type: 'blind' });
  }

  chaal(userId: string, seq?: number): Outcome {
    return this.act(userId, seq, { type: 'chaal' });
  }

  pack(userId: string, seq?: number): Outcome {
    return this.act(userId, seq, { type: 'pack' });
  }

  sideshow(userId: string, seq?: number): Outcome {
    return this.act(userId, seq, { type: 'sideshow' });
  }

  answerSideshow(userId: string, accept: boolean, seq?: number): Outcome {
    return this.act(userId, seq, { type: 'sideshow_answer', accept });
  }

  show(userId: string, seq?: number): Outcome {
    return this.act(userId, seq, { type: 'show' });
  }

  addBot(userId: string, seat?: number, difficulty?: BotDifficulty): Outcome {
    if (userId !== this.meta.hostUserId) return { ok: false, error: 'Only the host can add a bot' };
    if (!this.betweenHands()) return { ok: false, error: 'Wait for the hand to finish' };
    const target = seat ?? this.state.seats.find((s) => s.status === 'empty')?.seat;
    if (target == null) return { ok: false, error: 'Table full' };
    const name = this.nextBotName();
    const result = seatPlayer(this.state, target, {
      userId: `bot:${this.meta.id}:${target}`,
      name,
      isBot: true,
      botDifficulty: difficulty ?? this.state.config.botDifficulty,
    });
    if (!result.ok) return { ok: false, error: result.error };
    this.commit(result.state, `${name} sits`);
    return { ok: true };
  }

  removeBot(userId: string, seat: number): Outcome {
    if (userId !== this.meta.hostUserId) return { ok: false, error: 'Only the host can remove a bot' };
    if (!this.betweenHands()) return { ok: false, error: 'Wait for the hand to finish' };
    const player = this.state.seats[seat];
    if (!player || player.status !== 'seated' || !player.isBot) {
      return { ok: false, error: 'That seat is not a bot' };
    }
    const name = player.name ?? 'Bot';
    const result = clearSeat(this.state, seat);
    if (!result.ok) return { ok: false, error: result.error };
    this.commit(result.state, `${name} leaves`);
    return { ok: true };
  }

  chat(userId: string, name: string, text: string): Outcome {
    const clean = text.trim().slice(0, 280);
    if (!clean) return { ok: false, error: 'Empty message' };
    if (!this.allowChat(userId)) return { ok: false, error: 'Slow down a moment' };
    const seat = this.seatOf(userId);
    const display = seat == null ? name : (this.state.seats[seat]?.name ?? name);
    this.pushChat({ userId, name: display, text: clean, at: Date.now() });
    return { ok: true };
  }

  listChat(limit = 80): TeenpattiChatRow[] {
    const n = Math.max(1, Math.min(CHAT_BUFFER, limit));
    return this.chatLog.slice(-n);
  }

  isIdle(inactivityMs: number, now = Date.now()): boolean {
    if (this.closed || this.connections.size > 0 || this.idleSince == null) return false;
    return now - this.idleSince >= inactivityMs;
  }

  shutdown(message = 'Table closed'): void {
    if (this.closed) return;
    this.closed = true;
    this.clearTurn();
    for (const timer of this.disconnectTimers.values()) clearTimeout(timer);
    this.disconnectTimers.clear();
    const payload = { type: 'error', message, code: 'room_closed' };
    for (const conn of this.connections.values()) conn.send(payload);
    this.connections.clear();
  }

  private act(userId: string, seq: number | undefined, action: SeatAction): Outcome {
    const seat = this.seatOf(userId);
    if (seat == null) return { ok: false, error: 'Sit first' };
    if (seq != null && seq !== this.state.actionSeq) return { ok: false, error: 'That action is out of date' };
    const result = applySeatAction(this.state, seat, action);
    if (!result.ok) return { ok: false, error: result.error };
    const name = result.state.seats[seat]?.name ?? 'Player';
    const label = result.state.seats[seat]?.lastAction ?? action.type;
    this.commit(result.state, `${name} · ${label}`);
    return { ok: true };
  }

  private commit(next: TeenpattiState, line?: string): void {
    const finished = next.phase === 'result' && this.state.phase !== 'result';
    this.state = next;
    if (line) this.systemChat(line);
    if (finished && this.state.result) {
      const pot = this.state.result.pot.toLocaleString('en-US');
      this.systemChat(`${this.state.result.winnerName} wins ${pot}`);
    }
    if (this.betweenHands()) this.vacatePending();
    this.afterChange();
  }

  private afterChange(): void {
    this.scheduleTurn();
    this.broadcast();
    this.refreshIdle();
  }

  private scheduleTurn(): void {
    this.clearTurn();
    const phase = this.state.phase;
    const seat = this.state.toAct;
    const ms = this.state.config.turnTimeMs;
    if ((phase !== 'betting' && phase !== 'sideshow') || seat == null || ms <= 0) {
      this.turnEndsAt = null;
      return;
    }
    const player = this.state.seats[seat];
    this.turnEndsAt = Date.now() + ms;
    const delay = player?.isBot ? Math.min(BOT_ACT_MS, ms) : ms;
    this.turnTimer = setTimeout(() => {
      this.turnTimer = null;
      if (player?.isBot) this.playBot(seat);
      else this.timeoutPack(seat);
    }, delay);
  }

  private playBot(seat: number): void {
    if (this.closed || this.state.toAct !== seat) return;
    const player = this.state.seats[seat];
    if (!player?.isBot) return;
    const action = chooseTeenpattiBot(
      this.state,
      seat,
      player.botDifficulty ?? this.state.config.botDifficulty,
    );
    const result = applySeatAction(this.state, seat, action);
    if (!result.ok) {
      const packed = applySeatAction(this.state, seat, { type: 'pack' });
      if (!packed.ok) return;
      this.commit(packed.state, `${player.name ?? 'Bot'} packs`);
      return;
    }
    const label = result.state.seats[seat]?.lastAction ?? action.type;
    this.commit(result.state, `${player.name ?? 'Bot'} · ${label}`);
  }

  private timeoutPack(seat: number): void {
    if (this.closed || this.state.toAct !== seat) return;
    const name = this.state.seats[seat]?.name ?? 'Player';
    const result = applySeatAction(this.state, seat, { type: 'pack' });
    if (!result.ok) return;
    this.commit(result.state, `${name} timed out and packed`);
  }

  private vacatePending(): void {
    for (const userId of [...this.vacateWhenLobby]) {
      this.vacateWhenLobby.delete(userId);
      const seat = this.seatOf(userId);
      if (seat == null) continue;
      const name = this.state.seats[seat]?.name ?? 'Player';
      const result = clearSeat(this.state, seat);
      if (result.ok) {
        this.state = result.state;
        this.systemChat(`${name} leaves`);
      }
    }
  }

  private betweenHands(): boolean {
    return this.state.phase === 'lobby' || this.state.phase === 'result';
  }

  private seatOf(userId: string): number | null {
    const seat = this.state.seats.find((s) => s.status === 'seated' && s.userId === userId);
    return seat ? seat.seat : null;
  }

  private nextBotName(): string {
    const used = new Set(this.state.seats.map((s) => s.name));
    return BOT_NAMES.find((name) => !used.has(name)) ?? `Bot ${used.size + 1}`;
  }

  private syncFor(userId: string): unknown {
    return {
      type: 'teenpatti_state_sync',
      teenpatti: this.publicView(),
      you: this.youView(userId),
    };
  }

  private publicView(): unknown {
    const st = this.state;
    const status = st.phase === 'lobby' ? 'waiting' : st.phase === 'result' ? 'result' : 'playing';
    return {
      id: this.meta.id,
      inviteCode: this.meta.inviteCode,
      name: this.meta.name,
      hostUserId: this.meta.hostUserId,
      maxSeats: SEAT_COUNT as 6,
      boot: st.config.boot,
      status,
      phase: st.phase,
      seats: st.seats
        .filter((s) => s.status === 'seated')
        .map((s) => ({
          seat: s.seat,
          userId: s.userId,
          name: s.name,
          isBot: s.isBot,
          ready: s.ready,
          connected: s.isBot || (s.userId != null && this.connections.has(s.userId)),
          stack: s.stack,
          seen: s.seen,
          packed: s.packed,
          inHand: s.inHand,
          cardCount: s.inHand && !s.packed ? s.cards.length : 0,
          lastAction: s.lastAction,
          ...(s.botDifficulty ? { botDifficulty: s.botDifficulty } : {}),
        })),
      dealer: st.dealer,
      toAct: st.toAct,
      pot: st.pot,
      stake: st.stake,
      handNumber: st.handNumber,
      sideshow: st.sideshow ? { asker: st.sideshow.asker, target: st.sideshow.target } : null,
      result: st.result
        ? {
            winnerSeat: st.result.winnerSeat,
            winnerName: st.result.winnerName,
            pot: st.result.pot,
            kind: st.result.kind,
            tie: st.result.tie,
            hands:
              st.result.kind === 'show'
                ? st.result.hands.map((hand) => ({
                    seat: hand.seat,
                    name: hand.name,
                    cards: hand.cards.map((card) => cardToString(card)),
                    label: hand.label,
                    winner: hand.winner,
                  }))
                : [],
          }
        : null,
      seq: st.actionSeq,
      turnEndsAt: this.turnEndsAt,
      turnTimeMs: st.config.turnTimeMs,
      createdAt: this.meta.createdAt,
    };
  }

  private youView(userId: string): unknown {
    const seatIndex = this.seatOf(userId);
    const seat = seatIndex == null ? null : this.state.seats[seatIndex]!;
    const legal = legalActions(this.state, seatIndex);
    const showCards = Boolean(seat && seat.seen && seat.cards.length > 0 && seat.inHand);
    return {
      seat: seatIndex,
      seen: seat?.seen ?? false,
      hand: showCards ? seat!.cards.map((card) => cardToString(card)) : null,
      stack: seat?.stack ?? null,
      legal: {
        look: legal.look,
        blind: legal.blind,
        chaal: legal.chaal,
        pack: legal.pack,
        sideshow: legal.sideshow,
        show: legal.show,
        answerSideshow: legal.answerSideshow,
        blindCost: legal.blindCost,
        chaalCost: legal.chaalCost,
        showCost: legal.showCost,
        sideshowCost: legal.sideshowCost,
        sideshowTarget: legal.sideshowTarget,
      },
    };
  }

  private broadcast(): void {
    for (const conn of this.connections.values()) conn.send(this.syncFor(conn.userId));
  }

  private pushTo(userId: string): void {
    this.connections.get(userId)?.send(this.syncFor(userId));
  }

  private systemChat(text: string): void {
    this.pushChat({ userId: 'system', name: 'Table', text, at: Date.now() });
  }

  private pushChat(row: TeenpattiChatRow): void {
    this.chatLog.push(row);
    if (this.chatLog.length > CHAT_BUFFER) this.chatLog.splice(0, this.chatLog.length - CHAT_BUFFER);
    const payload = { type: 'teenpatti_chat', teenpattiId: this.meta.id, ...row };
    for (const conn of this.connections.values()) conn.send(payload);
  }

  private allowChat(userId: string): boolean {
    const now = Date.now();
    const bucket = this.rateLimits.get(userId);
    if (!bucket || now >= bucket.resetAt) {
      this.rateLimits.set(userId, { count: 1, resetAt: now + 10_000 });
      return true;
    }
    if (bucket.count >= 12) return false;
    bucket.count += 1;
    return true;
  }

  private refreshIdle(): void {
    if (this.connections.size === 0) this.idleSince = this.idleSince ?? Date.now();
    else this.idleSince = null;
  }

  private clearTurn(): void {
    if (this.turnTimer) {
      clearTimeout(this.turnTimer);
      this.turnTimer = null;
    }
  }

  private cancelDisconnect(userId: string): void {
    const timer = this.disconnectTimers.get(userId);
    if (!timer) return;
    clearTimeout(timer);
    this.disconnectTimers.delete(userId);
  }
}

export type InviteTakenFn = (code: string) => boolean;

export class TeenpattiRoomManager {
  private rooms = new Map<string, TeenpattiRoom>();
  private byInvite = new Map<string, string>();
  private externalInviteTaken: InviteTakenFn = () => false;

  setExternalInviteTaken(fn: InviteTakenFn): void {
    this.externalInviteTaken = fn;
  }

  create(opts: {
    name: string;
    hostUserId: string;
    boot?: BootAmount;
    inviteCode?: string;
    turnTimeMs?: number;
    botDifficulty?: BotDifficulty;
  }): TeenpattiMeta {
    const boot = opts.boot ?? 10;
    if (!isBootAmount(boot)) throw new Error('Boot must be 10, 20, 50, or 100');
    const inviteCode = opts.inviteCode ?? this.allocateInviteCode();
    if (this.isInviteTaken(inviteCode)) throw new Error('Room code already in use');
    const meta: TeenpattiMeta = {
      id: nanoid(10),
      inviteCode,
      name: opts.name.trim() || 'Teen Patti',
      hostUserId: opts.hostUserId,
      maxSeats: 6,
      boot,
      createdAt: Date.now(),
    };
    const room = new TeenpattiRoom(meta, {
      turnTimeMs: opts.turnTimeMs,
      botDifficulty: opts.botDifficulty,
    });
    this.rooms.set(meta.id, room);
    this.byInvite.set(inviteCode, meta.id);
    return meta;
  }

  get(id: string): TeenpattiRoom | undefined {
    return this.rooms.get(id);
  }

  getByInvite(code: string): TeenpattiRoom | undefined {
    const id = this.byInvite.get(code);
    return id ? this.rooms.get(id) : undefined;
  }

  disconnect(userId: string): void {
    for (const room of this.rooms.values()) room.scheduleDisconnect(userId);
  }

  destroy(id: string, message?: string): boolean {
    const room = this.rooms.get(id);
    if (!room) return false;
    room.shutdown(message);
    this.rooms.delete(id);
    this.byInvite.delete(room.meta.inviteCode);
    return true;
  }

  terminateIdleRooms(now = Date.now(), inactivityMs = TEENPATTI_INACTIVITY_MS): string[] {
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

export const TEENPATTI_BUY_IN_BOOTS = BUY_IN_BOOTS;
