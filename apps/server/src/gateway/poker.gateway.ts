import { Logger } from '@nestjs/common';
import {
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayDisconnect,
  WebSocketGateway,
} from '@nestjs/websockets';
import { ClientMessageSchema, type ClientMessage } from '@poker/protocol';
import type { RawData, WebSocket } from 'ws';
import { AuthService } from '../auth/auth.service.js';
import { errorText } from '../common/error-text.js';
import { GENERIC_ERROR_MESSAGE } from '../common/public-error.js';
import { ContestsService } from '../contests/contests.service.js';
import { FriendsService } from '../friends/friends.service.js';
import { LudoRoomsService } from '../ludo/ludo.service.js';
import { MemoryRoomsService } from '../memory/memory.service.js';
import { SnakesRoomsService } from '../snakes/snakes.service.js';
import { CourtpieceRoomsService } from '../courtpiece/courtpiece.service.js';
import { GadhaGatewayHandler } from '../gadha/gadha.gateway-handler.js';
import { TeenpattiGatewayHandler } from '../teenpatti/teenpatti.gateway-handler.js';
import { MatchmakingService } from '../matchmaking/matchmaking.service.js';
import { PresenceService } from '../presence/presence.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import { WalletService } from '../wallet/wallet.service.js';

type SocketState = {
  userId: string | null;
  name: string | null;
  tableId: string | null;
  contestId: string | null;
  ludoId: string | null;
  snakesId: string | null;
  memoryId: string | null;
  courtpieceId: string | null;
  gadhaId: string | null;
  /** In-flight ticket check; later messages wait on it so they see `userId`. */
  authPending: Promise<unknown> | null;
  /** Per-socket FIFO chain so back-to-back WS messages never interleave across awaits. */
  messageChain: Promise<void>;
  send: (msg: unknown) => void;
};

type LudoPlayMessage = Extract<
  ClientMessage,
  {
    type:
      | 'ludo_sit'
      | 'ludo_stand'
      | 'ludo_set_ready'
      | 'ludo_roll'
      | 'ludo_move'
      | 'ludo_add_bot'
      | 'ludo_remove_bot'
      | 'ludo_chat';
  }
>;

type SnakesPlayMessage = Extract<
  ClientMessage,
  {
    type:
      | 'snakes_sit'
      | 'snakes_stand'
      | 'snakes_set_ready'
      | 'snakes_roll'
      | 'snakes_add_bot'
      | 'snakes_remove_bot'
      | 'snakes_chat';
  }
>;

type MemoryPlayMessage = Extract<
  ClientMessage,
  {
    type:
      | 'memory_sit'
      | 'memory_stand'
      | 'memory_set_ready'
      | 'memory_flip'
      | 'memory_add_bot'
      | 'memory_remove_bot'
      | 'memory_chat';
  }
>;

type CourtpiecePlayMessage = Extract<
  ClientMessage,
  {
    type:
      | 'courtpiece_sit'
      | 'courtpiece_stand'
      | 'courtpiece_set_ready'
      | 'courtpiece_set_trump'
      | 'courtpiece_play'
      | 'courtpiece_add_bot'
      | 'courtpiece_remove_bot'
      | 'courtpiece_chat';
  }
>;

@WebSocketGateway({ path: '/ws' })
export class PokerGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(PokerGateway.name);
  private readonly states = new WeakMap<WebSocket, SocketState>();

  constructor(
    private readonly auth: AuthService,
    private readonly wallet: WalletService,
    private readonly rooms: RoomsService,
    private readonly ludo: LudoRoomsService,
    private readonly snakes: SnakesRoomsService,
    private readonly memory: MemoryRoomsService,
    private readonly courtpiece: CourtpieceRoomsService,
    private readonly gadha: GadhaGatewayHandler,
    private readonly teenpatti: TeenpattiGatewayHandler,
    private readonly contests: ContestsService,
    private readonly friends: FriendsService,
    private readonly presence: PresenceService,
    private readonly realtime: RealtimeService,
    private readonly site: SiteConfigService,
    private readonly matchmaking: MatchmakingService,
  ) {}

  handleConnection(@ConnectedSocket() client: WebSocket): void {
    const send = (msg: unknown) => {
      if (client.readyState === client.OPEN) {
        client.send(JSON.stringify(msg));
      }
    };
    this.states.set(client, {
      userId: null,
      name: null,
      tableId: null,
      contestId: null,
      ludoId: null,
      snakesId: null,
      memoryId: null,
      courtpieceId: null,
      gadhaId: null,
      authPending: null,
      messageChain: Promise.resolve(),
      send,
    });
    this.realtime.registerSocket(send);
    // Fresh public lobby lists (tables may have just changed while connected clients idle).
    this.realtime.setPublicTables(this.rooms.listPublicLobby());
    this.realtime.setPublicContests(this.contests.listPublic());
    this.realtime.sendPublicLobby(send);
    client.on('message', (raw: RawData) => {
      const st = this.states.get(client);
      if (!st) return;
      st.messageChain = st.messageChain
        .then(() => this.handleMessage(client, raw))
        .catch((err: unknown) => {
          const cur = this.states.get(client);
          this.logger.error(
            `WS message failed (user ${cur?.userId ?? 'anonymous'}): ${errorText(err)}`,
          );
          cur?.send({ type: 'error', message: GENERIC_ERROR_MESSAGE, code: 'server' });
        });
    });
  }

  handleDisconnect(@ConnectedSocket() client: WebSocket): void {
    const st = this.states.get(client);
    if (!st) return;
    const { userId, tableId, contestId, ludoId, snakesId, memoryId, courtpieceId, send } = st;
    if (userId && tableId) {
      const room = this.rooms.get(tableId);
      if (room?.detachIfActive(userId, send)) {
        room.scheduleDisconnect(userId);
      }
    }
    if (userId && ludoId) {
      const board = this.ludo.get(ludoId);
      if (board?.detachIfActive(userId, send)) {
        board.scheduleDisconnect(userId);
      }
    }
    if (userId && snakesId) {
      const board = this.snakes.get(snakesId);
      if (board?.detachIfActive(userId, send)) {
        board.scheduleDisconnect(userId);
      }
    }
    if (userId && memoryId) {
      const board = this.memory.get(memoryId);
      if (board?.detachIfActive(userId, send)) {
        board.scheduleDisconnect(userId);
      }
    }
    if (userId && courtpieceId) {
      const board = this.courtpiece.get(courtpieceId);
      if (board?.detachIfActive(userId, send)) {
        board.scheduleDisconnect(userId);
      }
    }
    if (userId) {
      this.gadha.onSocketClosed(userId, st.gadhaId, send);
      this.teenpatti.disconnect(userId);
    }
    if (userId && contestId) {
      this.contests.detachWatcher(contestId, userId);
    } else if (userId) {
      this.contests.detachWatcherAll(userId);
    }
    const lastSocket = this.realtime.unregisterSocket(send, userId);
    if (userId && lastSocket) {
      this.matchmaking.cancel(userId);
      this.presence.clear(userId);
      void this.realtime.pushSocialToFriendsOf(userId);
    }
    this.states.delete(client);
  }

  private async handleMessage(client: WebSocket, raw: RawData): Promise<void> {
    const st = this.states.get(client);
    if (!st) return;
    const { send } = st;

    let data: unknown;
    try {
      data = JSON.parse(String(raw));
    } catch {
      send({ type: 'error', message: 'Invalid JSON', code: 'bad_json' });
      return;
    }

    const earlyType = messageTypeOf(data);
    if (earlyType.includes('gadha') || earlyType.includes('teenpatti')) {
      if (st.authPending) await st.authPending;
      if (!st.userId || !st.name) {
        send({ type: 'error', message: 'Authenticate first', code: 'auth' });
        return;
      }
      this.presence.touch(st.userId);
      if (earlyType === 'join_gadha' || earlyType === 'join_teenpatti') {
        this.leaveOtherTables(st, earlyType === 'join_gadha' ? 'gadha' : 'teenpatti');
      }
      if (earlyType.includes('gadha')) {
        const session = { gadhaId: st.gadhaId };
        const authUser = this.auth.getUser(st.userId);
        this.gadha.handle({
          userId: st.userId,
          name: st.name,
          avatarId: authUser?.avatarId,
          avatarUrl: authUser?.avatarUrl ?? null,
          send,
          msg: data as {
            type: string;
            gadhaId?: string;
            spectate?: boolean;
            seat?: number;
            ready?: boolean;
            card?: string;
            seq?: number;
            text?: string;
            paused?: boolean;
          },
          session,
        });
        st.gadhaId = session.gadhaId;
        return;
      }
      this.teenpatti.handle(st.userId, st.name, data, send);
      return;
    }

    const parsed = ClientMessageSchema.safeParse(data);
    if (!parsed.success) {
      send({ type: 'error', message: 'Invalid message', code: 'bad_schema' });
      return;
    }
    const msg = parsed.data;

    if (msg.type === 'ping') {
      send({ type: 'pong' });
      if (st.userId) this.presence.touch(st.userId);
      return;
    }

    if (msg.type === 'auth') {
      let wasOnline = false;
      const authDone = (async () => {
        const found = await this.auth.consumeTicket(msg.ticket).catch((err: unknown) => {
          this.logger.error(`WS ticket check failed: ${errorText(err)}`);
          return null;
        });
        if (found) {
          wasOnline = this.presence.isOnline(found.id) || this.realtime.isUserConnected(found.id);
          st.userId = found.id;
          st.name = found.name;
        }
        return found;
      })();
      st.authPending = authDone;
      const user = await authDone;
      if (st.authPending === authDone) st.authPending = null;
      if (!user) {
        send({ type: 'error', message: 'Invalid or expired ticket', code: 'bad_auth' });
        return;
      }
      this.wallet.ensureStartingBalance(user.id).catch((err: unknown) => {
        this.logger.error(`Starting chip balance failed for ${user.id}: ${errorText(err)}`);
      });
      this.wallet.ensureStartingWhuffies(user.id).catch((err: unknown) => {
        this.logger.error(`Starting Whuffies failed for ${user.id}: ${errorText(err)}`);
      });
      this.presence.touch(user.id);
      const firstSocket = this.realtime.registerUser(user.id, send);
      send({
        type: 'auth_ok',
        userId: user.id,
        name: user.name,
        avatarId: user.avatarId,
        avatarUrl: user.avatarUrl,
        chipBalance: this.wallet.getBalance(user.id),
        whuffieBalance: this.wallet.getWhuffieBalance(user.id),
      });
      await this.realtime.sendAuthSnapshots(user.id, send);
      if (firstSocket && !wasOnline) {
        void this.realtime.pushSocialToFriendsOf(user.id);
      }
      return;
    }

    if (st.authPending) await st.authPending;
    if (!st.userId || !st.name) {
      send({ type: 'error', message: 'Authenticate first', code: 'auth' });
      return;
    }

    const userId = st.userId;
    this.presence.touch(userId);
    const name = st.name;

    if (msg.type === 'matchmaking_join') {
      this.matchmaking.join(userId, name, msg.stakeId);
      return;
    }

    if (msg.type === 'matchmaking_cancel') {
      if (!this.matchmaking.cancel(userId)) send({ type: 'matchmaking_cancelled' });
      return;
    }

    if (msg.type === 'join_contest') {
      if (st.contestId && st.contestId !== msg.contestId) {
        this.contests.detachWatcher(st.contestId, userId);
      }
      const ok = this.contests.attachWatcher(msg.contestId, userId, send);
      if (!ok) {
        send({ type: 'error', message: 'Contest not found', code: 'not_found' });
        return;
      }
      st.contestId = msg.contestId;
      return;
    }

    if (msg.type === 'leave_contest') {
      this.contests.detachWatcher(msg.contestId, userId);
      if (st.contestId === msg.contestId) st.contestId = null;
      return;
    }

    if (msg.type === 'join_ludo') {
      const board = this.ludo.get(msg.ludoId);
      if (!board) {
        send({
          type: 'error',
          message: 'Board not found — server may have restarted. Create a new board from the lobby.',
          code: 'not_found',
        });
        return;
      }
      if (st.tableId) {
        this.rooms.get(st.tableId)?.leave(userId);
        st.tableId = null;
      }
      if (st.snakesId) {
        this.snakes.get(st.snakesId)?.leave(userId);
        st.snakesId = null;
      }
      if (st.memoryId) {
        this.memory.get(st.memoryId)?.leave(userId);
        st.memoryId = null;
      }
      if (st.courtpieceId) {
        this.courtpiece.get(st.courtpieceId)?.leave(userId);
        st.courtpieceId = null;
      }
      if (st.ludoId && st.ludoId !== msg.ludoId) {
        this.ludo.get(st.ludoId)?.leave(userId);
      }
      st.ludoId = msg.ludoId;
      const authUser = this.auth.getUser(userId);
      const avatarId = authUser?.avatarId ?? 0;
      const avatarUrl = authUser?.avatarUrl ?? null;
      board.attach({ userId, name, avatarId, avatarUrl, send });
      if (!msg.spectate) {
        const seated = board.autoSit(userId, name);
        if (!seated.ok && seated.error && seated.error !== 'Board full') {
          send({ type: 'error', message: seated.error, code: 'sit_failed' });
        }
      }
      return;
    }

    if (msg.type === 'leave_ludo') {
      this.ludo.get(msg.ludoId)?.leave(userId);
      if (st.ludoId === msg.ludoId) st.ludoId = null;
      return;
    }

    if (
      msg.type === 'ludo_sit' ||
      msg.type === 'ludo_stand' ||
      msg.type === 'ludo_set_ready' ||
      msg.type === 'ludo_roll' ||
      msg.type === 'ludo_move' ||
      msg.type === 'ludo_add_bot' ||
      msg.type === 'ludo_remove_bot' ||
      msg.type === 'ludo_chat'
    ) {
      this.dispatchLudo(userId, name, msg, send);
      return;
    }

    if (msg.type === 'join_snakes') {
      const board = this.snakes.get(msg.snakesId);
      if (!board) {
        send({
          type: 'error',
          message: 'Board not found — server may have restarted. Create a new board from the lobby.',
          code: 'not_found',
        });
        return;
      }
      if (st.tableId) {
        this.rooms.get(st.tableId)?.leave(userId);
        st.tableId = null;
      }
      if (st.ludoId) {
        this.ludo.get(st.ludoId)?.leave(userId);
        st.ludoId = null;
      }
      if (st.memoryId) {
        this.memory.get(st.memoryId)?.leave(userId);
        st.memoryId = null;
      }
      if (st.courtpieceId) {
        this.courtpiece.get(st.courtpieceId)?.leave(userId);
        st.courtpieceId = null;
      }
      if (st.snakesId && st.snakesId !== msg.snakesId) {
        this.snakes.get(st.snakesId)?.leave(userId);
      }
      st.snakesId = msg.snakesId;
      const authUser = this.auth.getUser(userId);
      board.attach({
        userId,
        name,
        avatarId: authUser?.avatarId ?? 0,
        avatarUrl: authUser?.avatarUrl ?? null,
        send,
      });
      if (!msg.spectate) {
        const seated = board.autoSit(userId, name);
        if (!seated.ok && seated.error && seated.error !== 'Board full') {
          send({ type: 'error', message: seated.error, code: 'sit_failed' });
        }
      }
      return;
    }

    if (msg.type === 'leave_snakes') {
      this.snakes.get(msg.snakesId)?.leave(userId);
      if (st.snakesId === msg.snakesId) st.snakesId = null;
      return;
    }

    if (
      msg.type === 'snakes_sit' ||
      msg.type === 'snakes_stand' ||
      msg.type === 'snakes_set_ready' ||
      msg.type === 'snakes_roll' ||
      msg.type === 'snakes_add_bot' ||
      msg.type === 'snakes_remove_bot' ||
      msg.type === 'snakes_chat'
    ) {
      this.dispatchSnakes(userId, name, msg, send);
      return;
    }

    if (msg.type === 'join_memory') {
      const board = this.memory.get(msg.memoryId);
      if (!board) {
        send({
          type: 'error',
          message: 'Board not found — server may have restarted. Create a new board from the lobby.',
          code: 'not_found',
        });
        return;
      }
      if (st.tableId) {
        this.rooms.get(st.tableId)?.leave(userId);
        st.tableId = null;
      }
      if (st.ludoId) {
        this.ludo.get(st.ludoId)?.leave(userId);
        st.ludoId = null;
      }
      if (st.snakesId) {
        this.snakes.get(st.snakesId)?.leave(userId);
        st.snakesId = null;
      }
      if (st.courtpieceId) {
        this.courtpiece.get(st.courtpieceId)?.leave(userId);
        st.courtpieceId = null;
      }
      if (st.memoryId && st.memoryId !== msg.memoryId) {
        this.memory.get(st.memoryId)?.leave(userId);
      }
      st.memoryId = msg.memoryId;
      const authUser = this.auth.getUser(userId);
      board.attach({
        userId,
        name,
        avatarId: authUser?.avatarId ?? 0,
        avatarUrl: authUser?.avatarUrl ?? null,
        send,
      });
      if (!msg.spectate) {
        const seated = board.autoSit(userId, name);
        if (!seated.ok && seated.error && seated.error !== 'Board full') {
          send({ type: 'error', message: seated.error, code: 'sit_failed' });
        }
      }
      return;
    }

    if (msg.type === 'leave_memory') {
      this.memory.get(msg.memoryId)?.leave(userId);
      if (st.memoryId === msg.memoryId) st.memoryId = null;
      return;
    }

    if (
      msg.type === 'memory_sit' ||
      msg.type === 'memory_stand' ||
      msg.type === 'memory_set_ready' ||
      msg.type === 'memory_flip' ||
      msg.type === 'memory_add_bot' ||
      msg.type === 'memory_remove_bot' ||
      msg.type === 'memory_chat'
    ) {
      this.dispatchMemory(userId, name, msg, send);
      return;
    }

    if (msg.type === 'join_courtpiece') {
      const board = this.courtpiece.get(msg.courtpieceId);
      if (!board) {
        send({
          type: 'error',
          message: 'Board not found — server may have restarted. Create a new board from the lobby.',
          code: 'not_found',
        });
        return;
      }
      if (st.tableId) {
        this.rooms.get(st.tableId)?.leave(userId);
        st.tableId = null;
      }
      if (st.ludoId) {
        this.ludo.get(st.ludoId)?.leave(userId);
        st.ludoId = null;
      }
      if (st.snakesId) {
        this.snakes.get(st.snakesId)?.leave(userId);
        st.snakesId = null;
      }
      if (st.memoryId) {
        this.memory.get(st.memoryId)?.leave(userId);
        st.memoryId = null;
      }
      if (st.courtpieceId && st.courtpieceId !== msg.courtpieceId) {
        this.courtpiece.get(st.courtpieceId)?.leave(userId);
      }
      st.courtpieceId = msg.courtpieceId;
      const authUser = this.auth.getUser(userId);
      board.attach({
        userId,
        name,
        avatarId: authUser?.avatarId ?? 0,
        avatarUrl: authUser?.avatarUrl ?? null,
        send,
      });
      if (!msg.spectate) {
        const seated = board.autoSit(userId, name);
        if (!seated.ok && seated.error && seated.error !== 'Board full') {
          send({ type: 'error', message: seated.error, code: 'sit_failed' });
        }
      }
      return;
    }

    if (msg.type === 'leave_courtpiece') {
      this.courtpiece.get(msg.courtpieceId)?.leave(userId);
      if (st.courtpieceId === msg.courtpieceId) st.courtpieceId = null;
      return;
    }

    if (
      msg.type === 'courtpiece_sit' ||
      msg.type === 'courtpiece_stand' ||
      msg.type === 'courtpiece_set_ready' ||
      msg.type === 'courtpiece_set_trump' ||
      msg.type === 'courtpiece_play' ||
      msg.type === 'courtpiece_add_bot' ||
      msg.type === 'courtpiece_remove_bot' ||
      msg.type === 'courtpiece_chat'
    ) {
      this.dispatchCourtpiece(userId, name, msg, send);
      return;
    }

    if (msg.type === 'join_table') {
      this.matchmaking.cancel(userId);
      if (st.ludoId) {
        this.ludo.get(st.ludoId)?.leave(userId);
        st.ludoId = null;
      }
      if (st.snakesId) {
        this.snakes.get(st.snakesId)?.leave(userId);
        st.snakesId = null;
      }
      if (st.memoryId) {
        this.memory.get(st.memoryId)?.leave(userId);
        st.memoryId = null;
      }
      if (st.courtpieceId) {
        this.courtpiece.get(st.courtpieceId)?.leave(userId);
        st.courtpieceId = null;
      }
      const room = this.rooms.get(msg.tableId);
      if (!room) {
        send({
          type: 'error',
          message: 'Table not found — server may have restarted. Create a new table from the lobby.',
          code: 'not_found',
        });
        return;
      }
      if (room.meta.tournament?.frozen) {
        send({
          type: 'error',
          message: 'Contest has ended',
          code: 'contest_ended',
        });
        return;
      }
      if (st.tableId) {
        this.rooms.get(st.tableId)?.detach(userId);
      }
      st.tableId = msg.tableId;
      const authUser = this.auth.getUser(userId);
      const avatarId = authUser?.avatarId ?? 0;
      const avatarUrl = authUser?.avatarUrl ?? null;
      room.attach({ userId, name, avatarId, avatarUrl, send });
      if (!msg.spectate) {
        const seated = await room.autoSit(userId, name);
        if (!seated.ok && seated.error && seated.error !== 'Table full') {
          if (seated.error !== 'Tournament seats are assigned') {
            send({ type: 'error', message: seated.error, code: 'sit_failed' });
          }
        }
      }
      return;
    }

    if (msg.type === 'leave_table') {
      this.rooms.get(msg.tableId)?.leave(userId);
      if (st.tableId === msg.tableId) st.tableId = null;
      return;
    }

    if (!('tableId' in msg)) return;
    const r = this.rooms.get(msg.tableId);
    if (!r) {
      send({ type: 'error', message: 'Table not found', code: 'not_found' });
      return;
    }

    switch (msg.type) {
      case 'sit': {
        const result = await r.sit(userId, name, msg.seat, msg.buyIn);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Sit failed' });
        break;
      }
      case 'stand': {
        const result = r.stand(userId, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Stand failed' });
        break;
      }
      case 'sit_out': {
        const result = r.doSitOut(userId, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Sit out failed' });
        break;
      }
      case 'sit_in': {
        const result = r.doSitIn(userId, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Sit in failed' });
        break;
      }
      case 'top_up': {
        const result = await r.doTopUp(userId, msg.seat, msg.amount);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Top-up failed' });
        break;
      }
      case 'start_hand': {
        const result = r.startHand(userId);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Start failed' });
        break;
      }
      case 'set_ready': {
        const result = r.setReady(userId, msg.ready);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Ready failed' });
        break;
      }
      case 'kick_player': {
        const result = await r.kickPlayer(userId, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Kick failed' });
        break;
      }
      case 'start_game': {
        const result = r.startGame(userId);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Start failed' });
        break;
      }
      case 'cancel_start': {
        const result = r.cancelStart(userId);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Cancel failed' });
        break;
      }
      case 'set_table_seats': {
        const result = r.resizeSeats(userId, msg.maxSeats);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Seat change failed' });
        break;
      }
      case 'action': {
        const result = r.action(userId, msg.handId, msg.seq, msg.action, msg.amount);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Action failed' });
        break;
      }
      case 'chat':
        r.chat(userId, name, msg.text);
        break;
      case 'emoji':
        r.emoji(userId, name, msg.emoji);
        break;
      case 'add_bot': {
        if (r.isTournament()) {
          send({ type: 'error', message: 'Cannot add bots mid-tournament' });
          break;
        }
        // Prefer explicit group; else keep table pool from create; else site default.
        let namePool: string[] | undefined;
        let styles: ReturnType<SiteConfigService['getBotSeatingConfig']> | undefined;
        if (msg.botGroupId) {
          const seating = this.site.getBotSeatingConfig(msg.botGroupId);
          namePool = seating.names;
          styles = seating;
        } else if (!r.getBotNamePool()) {
          const seating = this.site.getBotSeatingConfig();
          namePool = seating.names;
          styles = seating;
        } else if (!r.getBotStyles()) {
          styles = this.site.getBotSeatingConfig();
        }
        const result = r.addBot(
          userId,
          msg.seat,
          msg.buyIn,
          msg.count ?? 1,
          namePool,
          styles,
          msg.botGroupId ?? null,
          msg.difficulty ?? null,
        );
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Add bot failed' });
        break;
      }
      case 'remove_bot': {
        if (r.isTournament()) {
          send({ type: 'error', message: 'Cannot remove bots mid-tournament' });
          break;
        }
        const result = r.removeBot(msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Remove bot failed' });
        break;
      }
      case 'remove_all_bots': {
        if (r.isTournament()) {
          send({ type: 'error', message: 'Cannot remove bots mid-tournament' });
          break;
        }
        const result = r.removeAllBots();
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Remove bots failed' });
        break;
      }
      case 'voice_join': {
        const result = r.joinVoice(userId, name);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Voice join failed' });
        break;
      }
      case 'voice_leave':
        r.leaveVoice(userId);
        break;
      case 'voice_signal': {
        const result = r.relayVoiceSignal(userId, msg.toUserId, msg.signal);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Voice signal failed' });
        break;
      }
      default:
        break;
    }
  }

  private dispatchLudo(
    userId: string,
    name: string,
    msg: LudoPlayMessage,
    send: (msg: unknown) => void,
  ): void {
    const board = this.ludo.get(msg.ludoId);
    if (!board) {
      send({ type: 'error', message: 'Board not found', code: 'not_found' });
      return;
    }

    switch (msg.type) {
      case 'ludo_sit': {
        const result = board.sit(userId, name, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Sit failed' });
        break;
      }
      case 'ludo_stand': {
        const result = board.stand(userId, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Stand failed' });
        break;
      }
      case 'ludo_set_ready': {
        const result = board.setReady(userId, msg.ready);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Ready failed' });
        break;
      }
      case 'ludo_roll': {
        const result = board.roll(userId, msg.seq);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Roll failed' });
        break;
      }
      case 'ludo_move': {
        const result = board.move(userId, msg.tokenIndex, msg.seq);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Move failed' });
        break;
      }
      case 'ludo_add_bot': {
        const seating = this.site.getBotSeatingConfig();
        const result = board.addBot(
          userId,
          msg.seat ?? undefined,
          1,
          seating.names,
          seating,
        );
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Add bot failed' });
        break;
      }
      case 'ludo_remove_bot': {
        const result = board.removeBot(msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Remove bot failed' });
        break;
      }
      case 'ludo_chat':
        board.chat(userId, name, msg.text);
        break;
      default:
        break;
    }
  }

  private dispatchSnakes(
    userId: string,
    name: string,
    msg: SnakesPlayMessage,
    send: (msg: unknown) => void,
  ): void {
    const board = this.snakes.get(msg.snakesId);
    if (!board) {
      send({ type: 'error', message: 'Board not found', code: 'not_found' });
      return;
    }
    switch (msg.type) {
      case 'snakes_sit': {
        const result = board.sit(userId, name, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Sit failed' });
        break;
      }
      case 'snakes_stand': {
        const result = board.stand(userId, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Stand failed' });
        break;
      }
      case 'snakes_set_ready': {
        const result = board.setReady(userId, msg.ready);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Ready failed' });
        break;
      }
      case 'snakes_roll': {
        const result = board.roll(userId, msg.seq);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Roll failed' });
        break;
      }
      case 'snakes_add_bot': {
        const seating = this.site.getBotSeatingConfig();
        const result = board.addBot(userId, msg.seat ?? undefined, 1, seating.names, seating);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Add bot failed' });
        break;
      }
      case 'snakes_remove_bot': {
        const result = board.removeBot(msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Remove bot failed' });
        break;
      }
      case 'snakes_chat':
        board.chat(userId, name, msg.text);
        break;
      default:
        break;
    }
  }

  private dispatchMemory(
    userId: string,
    name: string,
    msg: MemoryPlayMessage,
    send: (msg: unknown) => void,
  ): void {
    const board = this.memory.get(msg.memoryId);
    if (!board) {
      send({ type: 'error', message: 'Board not found', code: 'not_found' });
      return;
    }
    switch (msg.type) {
      case 'memory_sit': {
        const result = board.sit(userId, name, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Sit failed' });
        break;
      }
      case 'memory_stand': {
        const result = board.stand(userId, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Stand failed' });
        break;
      }
      case 'memory_set_ready': {
        const result = board.setReady(userId, msg.ready);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Ready failed' });
        break;
      }
      case 'memory_flip': {
        const result = board.flip(userId, msg.index, msg.seq);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Flip failed' });
        break;
      }
      case 'memory_add_bot': {
        const seating = this.site.getBotSeatingConfig();
        const result = board.addBot(userId, msg.seat ?? undefined, 1, seating.names, seating);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Add bot failed' });
        break;
      }
      case 'memory_remove_bot': {
        const result = board.removeBot(msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Remove bot failed' });
        break;
      }
      case 'memory_chat':
        board.chat(userId, name, msg.text);
        break;
      default:
        break;
    }
  }

  private dispatchCourtpiece(
    userId: string,
    name: string,
    msg: CourtpiecePlayMessage,
    send: (msg: unknown) => void,
  ): void {
    const board = this.courtpiece.get(msg.courtpieceId);
    if (!board) {
      send({ type: 'error', message: 'Board not found', code: 'not_found' });
      return;
    }
    switch (msg.type) {
      case 'courtpiece_sit': {
        const result = board.sit(userId, name, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Sit failed' });
        break;
      }
      case 'courtpiece_stand': {
        const result = board.stand(userId, msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Stand failed' });
        break;
      }
      case 'courtpiece_set_ready': {
        const result = board.setReady(userId, msg.ready);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Ready failed' });
        break;
      }
      case 'courtpiece_set_trump': {
        const result = board.setTrumpSuit(userId, msg.suit, msg.seq);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Trump failed' });
        break;
      }
      case 'courtpiece_play': {
        const result = board.play(userId, msg.card, msg.seq);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Play failed' });
        break;
      }
      case 'courtpiece_add_bot': {
        const seating = this.site.getBotSeatingConfig();
        const result = board.addBot(userId, msg.seat ?? undefined, 1, seating.names, seating);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Add bot failed' });
        break;
      }
      case 'courtpiece_remove_bot': {
        const result = board.removeBot(msg.seat);
        if (!result.ok) send({ type: 'error', message: result.error ?? 'Remove bot failed' });
        break;
      }
      case 'courtpiece_chat':
        board.chat(userId, name, msg.text);
        break;
      default:
        break;
    }
  }

  /** Leave Hold'em and the other board games before sitting at Gadha or Teen Patti. */
  private leaveOtherTables(st: SocketState, keep: 'gadha' | 'teenpatti'): void {
    const userId = st.userId;
    if (!userId) return;
    if (st.tableId) {
      this.rooms.get(st.tableId)?.leave(userId);
      st.tableId = null;
    }
    if (st.ludoId) {
      this.ludo.get(st.ludoId)?.leave(userId);
      st.ludoId = null;
    }
    if (st.snakesId) {
      this.snakes.get(st.snakesId)?.leave(userId);
      st.snakesId = null;
    }
    if (st.memoryId) {
      this.memory.get(st.memoryId)?.leave(userId);
      st.memoryId = null;
    }
    if (st.courtpieceId) {
      this.courtpiece.get(st.courtpieceId)?.leave(userId);
      st.courtpieceId = null;
    }
    if (keep !== 'gadha' && st.gadhaId) {
      this.gadha.handle({
        userId,
        name: st.name ?? '',
        send: st.send,
        msg: { type: 'leave_gadha', gadhaId: st.gadhaId },
        session: { gadhaId: st.gadhaId },
      });
      st.gadhaId = null;
    }
    if (keep !== 'teenpatti') this.teenpatti.disconnect(userId);
  }
}

function messageTypeOf(data: unknown): string {
  if (typeof data !== 'object' || data === null || !('type' in data)) return '';
  const type = (data as { type?: unknown }).type;
  return typeof type === 'string' ? type : '';
}
