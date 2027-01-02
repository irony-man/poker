'use client';

import { useCallback, useEffect, useRef } from 'react';
import type {
  CourtpiecePublicView,
  CourtpieceYou,
  LudoLegalMove,
  LudoPublicView,
  LudoYou,
  MemoryPublicView,
  MemoryYou,
  SnakesPublicView,
  SnakesYou,
} from '@poker/protocol';
import type {
  ContestView,
  FriendGroup,
  FriendProfile,
  IncomingCrewInvite,
  OutgoingChallenge,
  OutgoingRequest,
  PendingChallenge,
  PendingRequest,
  PublicTableSummary,
} from '@/lib/api';
import { WS_URL, refreshTicket } from '@/lib/api';
import { emitSocketMessage } from './socketMessages';
import { isSeatActionLabel } from '@/lib/seatAction';
import { expireSession } from './sessionAuth';
import { readStoredSession, writeStoredSession } from './session';
import {
  useSession,
  type PrivateView,
  type PublicTable,
  type TeenpattiTableView,
  type TeenpattiYouView,
} from './store';
import { useNotifications } from './notifications';
import { useDms } from './dmsStore';
import type { DmConversation, DmMessage, NotificationDto } from '@poker/protocol';

const RECONNECT_DELAY_MS = 2_000;
const PING_MS = 20_000;

/** Shared session WebSocket: one connection for lobby, table, and contest. */
let sharedWs: WebSocket | null = null;
let sharedTicket: string | null = null;
let authSentForTicket: string | null = null;
let intentionalClose = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let emojiClearTimer: ReturnType<typeof setTimeout> | null = null;
/** How many React roots hold the session socket open. */
let holdCount = 0;
/** Avoid parallel /api/ticket storms after bad_auth. */
let recoveringAuth = false;

function clearTimers(): void {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (pingTimer) {
    clearInterval(pingTimer);
    pingTimer = null;
  }
}

function dispatchMessage(msg: { type?: string; [key: string]: unknown }): void {
  emitSocketMessage(msg);
  const s = useSession.getState();

  switch (msg.type) {
    case 'auth_ok': {
      s.setConnection('open');
      if (typeof msg.chipBalance === 'number') {
        s.setChipBalance(msg.chipBalance);
      }
      if (typeof msg.whuffieBalance === 'number') {
        s.setWhuffieBalance(msg.whuffieBalance);
      }
      break;
    }
    case 'wallet_update': {
      if (typeof msg.chipBalance === 'number') {
        s.setChipBalance(msg.chipBalance);
      }
      if (typeof msg.whuffieBalance === 'number') {
        s.setWhuffieBalance(msg.whuffieBalance);
      }
      break;
    }
    case 'public_tables_sync': {
      s.applyPublicTables((msg.tables as PublicTableSummary[]) ?? []);
      break;
    }
    case 'public_contests_sync': {
      s.applyPublicContests((msg.contests as ContestView[]) ?? []);
      break;
    }
    case 'my_contests_sync': {
      s.applyMyContests((msg.contests as ContestView[]) ?? []);
      break;
    }
    case 'social_sync': {
      s.applySocial({
        friends: (msg.friends as FriendProfile[]) ?? [],
        incoming: (msg.incoming as PendingRequest[]) ?? [],
        outgoing: ((msg as { outgoing?: OutgoingRequest[] }).outgoing) ?? [],
        pendingChallenges: (msg.pendingChallenges as PendingChallenge[]) ?? [],
        outgoingChallenges:
          ((msg as { outgoingChallenges?: OutgoingChallenge[] }).outgoingChallenges) ?? [],
        groups: (msg.groups as FriendGroup[]) ?? [],
        incomingCrewInvites:
          ((msg as { incomingCrewInvites?: IncomingCrewInvite[] }).incomingCrewInvites) ?? [],
      });
      break;
    }
    case 'notifications_sync': {
      useNotifications.getState().applySync(
        (msg.notifications as NotificationDto[]) ?? [],
        typeof msg.unreadCount === 'number' ? msg.unreadCount : 0,
      );
      break;
    }
    case 'notification_created': {
      const notification = msg.notification as NotificationDto | undefined;
      if (notification?.id) {
        useNotifications
          .getState()
          .applyCreated(
            notification,
            typeof msg.unreadCount === 'number'
              ? msg.unreadCount
              : useNotifications.getState().unreadCount + (notification.readAt ? 0 : 1),
          );
      }
      break;
    }
    case 'dm_message': {
      const message = msg.message as DmMessage | undefined;
      const conversation = msg.conversation as DmConversation | undefined;
      if (message?.id && conversation?.id) {
        useDms.getState().applyMessage(message, conversation);
      }
      break;
    }
    case 'state_sync': {
      const table = msg.table as PublicTable;
      if (table?.tableId && s.boundTableId && table.tableId !== s.boundTableId) return;
      s.applyStateSync(table, (msg.private as PrivateView) ?? null);
      break;
    }
    case 'chat':
      s.pushChat({
        userId: String(msg.userId ?? ''),
        name: String(msg.name ?? ''),
        text: String(msg.text ?? ''),
        at: typeof msg.at === 'number' ? msg.at : Date.now(),
      });
      break;
    case 'emoji':
      s.setEmoji({
        emoji: String(msg.emoji ?? ''),
        name: String(msg.name ?? ''),
        at: typeof msg.at === 'number' ? msg.at : Date.now(),
      });
      if (emojiClearTimer) clearTimeout(emojiClearTimer);
      emojiClearTimer = setTimeout(() => s.setEmoji(null), 1800);
      break;
    case 'seat_action': {
      const label =
        typeof msg.label === 'string' ? msg.label : String(msg.action ?? '');
      if (isSeatActionLabel(label)) {
        const actionRaw = typeof msg.action === 'string' ? msg.action : undefined;
        const action =
          actionRaw === 'fold' ||
          actionRaw === 'check' ||
          actionRaw === 'call' ||
          actionRaw === 'bet' ||
          actionRaw === 'raise' ||
          actionRaw === 'allin'
            ? actionRaw
            : undefined;
        s.setActionBurst({
          seat: typeof msg.seat === 'number' ? msg.seat : 0,
          label,
          at: typeof msg.at === 'number' ? msg.at : Date.now(),
          action,
        });
      }
      break;
    }
    case 'contest_sync': {
      if (msg.contest && typeof msg.contest === 'object') {
        s.applyContestSync(msg.contest as ContestView);
      }
      break;
    }
    case 'contest_event': {
      s.applyContestEvent({
        contestId: String(msg.contestId ?? ''),
        event: String(msg.event ?? ''),
        tableId: typeof msg.tableId === 'string' ? msg.tableId : undefined,
        message: typeof msg.message === 'string' ? msg.message : undefined,
        place: typeof msg.place === 'number' ? msg.place : undefined,
      });
      break;
    }
    case 'ludo_state_sync': {
      if (msg.ludo && typeof msg.ludo === 'object') {
        const you =
          msg.you && typeof msg.you === 'object'
            ? (msg.you as LudoYou)
            : { seat: null };
        const legalMoves = Array.isArray(msg.legalMoves)
          ? (msg.legalMoves as LudoLegalMove[])
          : undefined;
        s.applyLudoStateSync(msg.ludo as LudoPublicView, you, legalMoves);
      }
      break;
    }
    case 'ludo_chat': {
      if (s.boundLudoId && msg.ludoId && String(msg.ludoId) !== s.boundLudoId) break;
      s.pushChat({
        userId: String(msg.userId ?? ''),
        name: String(msg.name ?? ''),
        text: String(msg.text ?? ''),
        at: typeof msg.at === 'number' ? msg.at : Date.now(),
      });
      break;
    }
    case 'snakes_state_sync': {
      if (msg.snakes && typeof msg.snakes === 'object') {
        const you =
          msg.you && typeof msg.you === 'object'
            ? (msg.you as SnakesYou)
            : { seat: null };
        s.applySnakesStateSync(msg.snakes as SnakesPublicView, you);
      }
      break;
    }
    case 'snakes_chat': {
      if (s.boundSnakesId && msg.snakesId && String(msg.snakesId) !== s.boundSnakesId) break;
      s.pushChat({
        userId: String(msg.userId ?? ''),
        name: String(msg.name ?? ''),
        text: String(msg.text ?? ''),
        at: typeof msg.at === 'number' ? msg.at : Date.now(),
      });
      break;
    }
    case 'memory_state_sync': {
      if (msg.memory && typeof msg.memory === 'object') {
        const you =
          msg.you && typeof msg.you === 'object'
            ? (msg.you as MemoryYou)
            : { seat: null };
        s.applyMemoryStateSync(msg.memory as MemoryPublicView, you);
      }
      break;
    }
    case 'memory_chat': {
      if (s.boundMemoryId && msg.memoryId && String(msg.memoryId) !== s.boundMemoryId) break;
      s.pushChat({
        userId: String(msg.userId ?? ''),
        name: String(msg.name ?? ''),
        text: String(msg.text ?? ''),
        at: typeof msg.at === 'number' ? msg.at : Date.now(),
      });
      break;
    }
    case 'courtpiece_state_sync': {
      if (msg.courtpiece && typeof msg.courtpiece === 'object') {
        const you =
          msg.you && typeof msg.you === 'object'
            ? (msg.you as CourtpieceYou)
            : { seat: null };
        s.applyCourtpieceStateSync(msg.courtpiece as CourtpiecePublicView, you);
      }
      break;
    }
    case 'courtpiece_chat': {
      if (
        s.boundCourtpieceId &&
        msg.courtpieceId &&
        String(msg.courtpieceId) !== s.boundCourtpieceId
      ) {
        break;
      }
      s.pushChat({
        userId: String(msg.userId ?? ''),
        name: String(msg.name ?? ''),
        text: String(msg.text ?? ''),
        at: typeof msg.at === 'number' ? msg.at : Date.now(),
      });
      break;
    }
    case 'teenpatti_state_sync': {
      if (msg.teenpatti && typeof msg.teenpatti === 'object') {
        const you =
          msg.you && typeof msg.you === 'object'
            ? (msg.you as TeenpattiYouView)
            : ({
                seat: null,
                seen: false,
                hand: null,
                stack: null,
                legal: {
                  look: false,
                  blind: false,
                  chaal: false,
                  pack: false,
                  sideshow: false,
                  show: false,
                  answerSideshow: false,
                  blindCost: 0,
                  chaalCost: 0,
                  showCost: 0,
                  sideshowCost: 0,
                  sideshowTarget: null,
                },
              } satisfies TeenpattiYouView);
        s.applyTeenpattiStateSync(msg.teenpatti as TeenpattiTableView, you);
      }
      break;
    }
    case 'teenpatti_chat': {
      if (s.boundTeenpattiId && msg.teenpattiId && String(msg.teenpattiId) !== s.boundTeenpattiId) {
        break;
      }
      s.pushChat({
        userId: String(msg.userId ?? ''),
        name: String(msg.name ?? ''),
        text: String(msg.text ?? ''),
        at: typeof msg.at === 'number' ? msg.at : Date.now(),
      });
      break;
    }
    case 'error': {
      const code = typeof msg.code === 'string' ? msg.code : null;
      s.setError(
        typeof msg.message === 'string' ? msg.message : 'Error',
        code,
      );
      if (code === 'account_deleted') {
        expireSession();
      }
      if (code === 'bad_auth') {
        void recoverBadAuth();
      }
      break;
    }
    default:
      break;
  }
}

/** Re-mint WS ticket from HTTP session after bad_auth; otherwise force sign-in. */
async function recoverBadAuth(): Promise<void> {
  if (recoveringAuth) return;
  recoveringAuth = true;
  authSentForTicket = null;
  try {
    const stored = readStoredSession();
    const sessionToken = stored?.sessionToken ?? useSession.getState().sessionToken;
    if (!sessionToken) {
      expireSession();
      return;
    }
    const fresh = await refreshTicket(sessionToken);
    const next = {
      userId: fresh.userId,
      username: fresh.username,
      name: fresh.name,
      ticket: fresh.ticket,
      sessionToken,
      avatarId: fresh.avatarId ?? stored?.avatarId,
      ...(typeof fresh.chipBalance === 'number' ? { chipBalance: fresh.chipBalance } : {}),
      ...(typeof fresh.whuffieBalance === 'number' ? { whuffieBalance: fresh.whuffieBalance } : {}),
    };
    writeStoredSession({
      userId: next.userId,
      username: next.username,
      name: next.name,
      ticket: next.ticket,
      sessionToken,
      avatarId: next.avatarId,
      ...(typeof next.chipBalance === 'number' ? { chipBalance: next.chipBalance } : {}),
      ...(typeof next.whuffieBalance === 'number' ? { whuffieBalance: next.whuffieBalance } : {}),
    });
    useSession.getState().setSession(next);
    useSession.getState().setError(null);
    sharedTicket = fresh.ticket;
    if (sharedWs && sharedWs.readyState === WebSocket.OPEN) {
      authSentForTicket = fresh.ticket;
      sharedWs.send(JSON.stringify({ type: 'auth', ticket: fresh.ticket }));
    } else if (holdCount > 0) {
      connectShared();
    }
  } catch {
    expireSession();
  } finally {
    recoveringAuth = false;
  }
}

/** Tickets that must never be sent as WebSocket auth. */
function isClientOnlyTicket(ticket: string | null | undefined): boolean {
  return !ticket || ticket === 'offline';
}

function connectShared(): void {
  if (typeof window === 'undefined') return;
  if (holdCount <= 0) return;
  if (
    sharedWs &&
    (sharedWs.readyState === WebSocket.OPEN || sharedWs.readyState === WebSocket.CONNECTING)
  ) {
    if (
      sharedWs.readyState === WebSocket.OPEN &&
      sharedTicket &&
      !isClientOnlyTicket(sharedTicket) &&
      authSentForTicket !== sharedTicket
    ) {
      authSentForTicket = sharedTicket;
      sharedWs.send(JSON.stringify({ type: 'auth', ticket: sharedTicket }));
    }
    return;
  }

  intentionalClose = false;
  useSession.getState().setConnection('connecting');
  const ws = new WebSocket(WS_URL);
  sharedWs = ws;

  ws.onopen = () => {
    if (sharedWs !== ws) return;
    if (sharedTicket && !isClientOnlyTicket(sharedTicket)) {
      authSentForTicket = sharedTicket;
      ws.send(JSON.stringify({ type: 'auth', ticket: sharedTicket }));
    } else {
      useSession.getState().setConnection('open');
      authSentForTicket = null;
    }
  };

  ws.onmessage = (ev) => {
    if (sharedWs !== ws) return;
    let msg: { type?: string; [key: string]: unknown };
    try {
      msg = JSON.parse(String(ev.data)) as { type?: string; [key: string]: unknown };
    } catch {
      return;
    }
    dispatchMessage(msg);
  };

  ws.onclose = () => {
    if (sharedWs === ws) sharedWs = null;
    authSentForTicket = null;
    useSession.getState().setConnection('closed');
    if (!intentionalClose && holdCount > 0) {
      reconnectTimer = setTimeout(connectShared, RECONNECT_DELAY_MS);
    }
  };

  ws.onerror = () => {
    if (sharedWs !== ws) return;
    useSession.getState().setError('WebSocket error');
  };

  if (pingTimer) clearInterval(pingTimer);
  pingTimer = setInterval(() => {
    if (sharedWs && sharedWs.readyState === WebSocket.OPEN) {
      sharedWs.send(JSON.stringify({ type: 'ping' }));
    }
  }, PING_MS);
}

function disconnectShared(): void {
  intentionalClose = true;
  clearTimers();
  if (emojiClearTimer) {
    clearTimeout(emojiClearTimer);
    emojiClearTimer = null;
  }
  if (sharedWs) {
    sharedWs.onclose = null;
    sharedWs.onmessage = null;
    sharedWs.onerror = null;
    sharedWs.onopen = null;
    sharedWs.close();
    sharedWs = null;
  }
  authSentForTicket = null;
  useSession.getState().setConnection('closed');
}

export function sessionSocketSend(payload: unknown): boolean {
  if (sharedWs && sharedWs.readyState === WebSocket.OPEN) {
    sharedWs.send(JSON.stringify(payload));
    return true;
  }
  return false;
}

/**
 * Keep a single app-level WebSocket open (lobby + table + contest).
 * Mount from AppChrome; re-auths when ticket changes.
 */
export function useSessionSocket(): void {
  const ticket = useSession((s) => s.ticket);

  useEffect(() => {
    holdCount += 1;
    connectShared();
    return () => {
      holdCount = Math.max(0, holdCount - 1);
      if (holdCount === 0) {
        disconnectShared();
      }
    };
  }, []);

  useEffect(() => {
    sharedTicket = ticket;
    if (!ticket || isClientOnlyTicket(ticket)) {
      // Logged out / offline practice: reopen as guest so server drops user registration.
      if (sharedWs && authSentForTicket) {
        intentionalClose = true;
        sharedWs.close();
        sharedWs = null;
        authSentForTicket = null;
        intentionalClose = false;
        if (holdCount > 0) connectShared();
      }
      return;
    }
    if (
      sharedWs &&
      sharedWs.readyState === WebSocket.OPEN &&
      authSentForTicket !== ticket
    ) {
      authSentForTicket = ticket;
      sharedWs.send(JSON.stringify({ type: 'auth', ticket }));
    } else if (holdCount > 0) {
      connectShared();
    }
  }, [ticket]);
}

/**
 * Join a cash/public table on the shared session socket.
 * Does not own the connection lifecycle.
 */
export function usePokerSocket(tableId: string | null, opts?: { spectate?: boolean }) {
  const spectate = opts?.spectate ?? false;
  const bindTable = useSession((s) => s.bindTable);
  const setError = useSession((s) => s.setError);
  const connection = useSession((s) => s.connection);
  const lastErrorCode = useSession((s) => s.lastErrorCode);
  const spectateRef = useRef(spectate);
  const joinedRef = useRef<string | null>(null);
  spectateRef.current = spectate;

  const sendJoin = useCallback(
    (id: string, force = false) => {
      if (useSession.getState().connection !== 'open') return;
      if (!force && joinedRef.current === id) return;
      if (
        sessionSocketSend({
          type: 'join_table',
          tableId: id,
          ...(spectateRef.current ? { spectate: true } : {}),
        })
      ) {
        joinedRef.current = id;
      }
    },
    [],
  );

  useEffect(() => {
    if (!tableId) return;
    bindTable(tableId);
    joinedRef.current = null;
    sendJoin(tableId, true);
    const id = window.setInterval(() => sendJoin(tableId), 500);
    return () => {
      window.clearInterval(id);
      if (joinedRef.current === tableId) {
        sessionSocketSend({ type: 'leave_table', tableId });
        joinedRef.current = null;
      }
    };
  }, [tableId, bindTable, sendJoin]);

  // Re-join after socket reconnect (connection open again).
  useEffect(() => {
    if (connection !== 'open' || !tableId) return;
    sendJoin(tableId, true);
  }, [connection, tableId, sendJoin]);

  // Stop retrying join on fatal table codes.
  useEffect(() => {
    if (
      lastErrorCode === 'not_found' ||
      lastErrorCode === 'kicked' ||
      lastErrorCode === 'bad_auth' ||
      lastErrorCode === 'account_deleted'
    ) {
      joinedRef.current = tableId; // mark as joined so interval stops thrashing
    }
  }, [lastErrorCode, tableId]);

  const send = useCallback((payload: unknown): boolean => sessionSocketSend(payload), []);

  const leaveTable = useCallback(() => {
    if (!tableId) return;
    joinedRef.current = null;
    sessionSocketSend({ type: 'leave_table', tableId });
    bindTable(null);
    setError(null);
  }, [tableId, bindTable, setError]);

  return { send, leaveTable };
}

/**
 * Watch a contest on the shared session socket.
 */
export function useContestSocket(contestId: string | null) {
  const connection = useSession((s) => s.connection);
  const ticket = useSession((s) => s.ticket);
  const joinedRef = useRef<string | null>(null);

  useEffect(() => {
    if (!contestId || !ticket) return;

    joinedRef.current = null;
    const tryJoin = () => {
      if (useSession.getState().connection !== 'open') return;
      if (joinedRef.current === contestId) return;
      if (sessionSocketSend({ type: 'join_contest', contestId })) {
        joinedRef.current = contestId;
      }
    };
    tryJoin();
    const id = window.setInterval(tryJoin, 500);
    return () => {
      window.clearInterval(id);
      if (joinedRef.current === contestId) {
        sessionSocketSend({ type: 'leave_contest', contestId });
        joinedRef.current = null;
      }
      useSession.getState().clearContestWatch(contestId);
    };
  }, [contestId, ticket]);

  useEffect(() => {
    if (connection !== 'open' || !contestId || !ticket) return;
    if (sessionSocketSend({ type: 'join_contest', contestId })) {
      joinedRef.current = contestId;
    }
  }, [connection, contestId, ticket]);
}

/**
 * Join a Ludo board on the shared session socket.
 * Does not own the connection lifecycle.
 */
export function useLudoSocket(ludoId: string | null, opts?: { spectate?: boolean }) {
  const spectate = opts?.spectate ?? false;
  const bindLudo = useSession((s) => s.bindLudo);
  const setError = useSession((s) => s.setError);
  const connection = useSession((s) => s.connection);
  const lastErrorCode = useSession((s) => s.lastErrorCode);
  const spectateRef = useRef(spectate);
  const joinedRef = useRef<string | null>(null);
  spectateRef.current = spectate;

  const sendJoin = useCallback(
    (id: string, force = false) => {
      if (useSession.getState().connection !== 'open') return;
      if (!force && joinedRef.current === id) return;
      if (
        sessionSocketSend({
          type: 'join_ludo',
          ludoId: id,
          ...(spectateRef.current ? { spectate: true } : {}),
        })
      ) {
        joinedRef.current = id;
      }
    },
    [],
  );

  useEffect(() => {
    if (!ludoId) return;
    bindLudo(ludoId);
    joinedRef.current = null;
    sendJoin(ludoId, true);
    const id = window.setInterval(() => sendJoin(ludoId), 500);
    return () => {
      window.clearInterval(id);
      if (joinedRef.current === ludoId) {
        sessionSocketSend({ type: 'leave_ludo', ludoId });
        joinedRef.current = null;
      }
    };
  }, [ludoId, bindLudo, sendJoin]);

  useEffect(() => {
    if (connection !== 'open' || !ludoId) return;
    sendJoin(ludoId, true);
  }, [connection, ludoId, sendJoin]);

  useEffect(() => {
    if (
      lastErrorCode === 'not_found' ||
      lastErrorCode === 'kicked' ||
      lastErrorCode === 'bad_auth' ||
      lastErrorCode === 'account_deleted'
    ) {
      joinedRef.current = ludoId;
    }
  }, [lastErrorCode, ludoId]);

  const send = useCallback((payload: unknown): boolean => sessionSocketSend(payload), []);

  const leaveLudo = useCallback(() => {
    if (!ludoId) return;
    joinedRef.current = null;
    sessionSocketSend({ type: 'leave_ludo', ludoId });
    bindLudo(null);
    setError(null);
  }, [ludoId, bindLudo, setError]);

  return { send, leaveLudo };
}

/**
 * Join a Snakes board on the shared session socket.
 * Does not own the connection lifecycle.
 */
export function useSnakesSocket(snakesId: string | null, opts?: { spectate?: boolean }) {
  const spectate = opts?.spectate ?? false;
  const bindSnakes = useSession((s) => s.bindSnakes);
  const setError = useSession((s) => s.setError);
  const connection = useSession((s) => s.connection);
  const lastErrorCode = useSession((s) => s.lastErrorCode);
  const spectateRef = useRef(spectate);
  const joinedRef = useRef<string | null>(null);
  spectateRef.current = spectate;

  const sendJoin = useCallback(
    (id: string, force = false) => {
      if (useSession.getState().connection !== 'open') return;
      if (!force && joinedRef.current === id) return;
      if (
        sessionSocketSend({
          type: 'join_snakes',
          snakesId: id,
          ...(spectateRef.current ? { spectate: true } : {}),
        })
      ) {
        joinedRef.current = id;
      }
    },
    [],
  );

  useEffect(() => {
    if (!snakesId) return;
    bindSnakes(snakesId);
    joinedRef.current = null;
    sendJoin(snakesId, true);
    const id = window.setInterval(() => sendJoin(snakesId), 500);
    return () => {
      window.clearInterval(id);
      if (joinedRef.current === snakesId) {
        sessionSocketSend({ type: 'leave_snakes', snakesId });
        joinedRef.current = null;
      }
    };
  }, [snakesId, bindSnakes, sendJoin]);

  useEffect(() => {
    if (connection !== 'open' || !snakesId) return;
    sendJoin(snakesId, true);
  }, [connection, snakesId, sendJoin]);

  useEffect(() => {
    if (
      lastErrorCode === 'not_found' ||
      lastErrorCode === 'kicked' ||
      lastErrorCode === 'bad_auth' ||
      lastErrorCode === 'account_deleted'
    ) {
      joinedRef.current = snakesId;
    }
  }, [lastErrorCode, snakesId]);

  const send = useCallback((payload: unknown): boolean => sessionSocketSend(payload), []);

  const leaveSnakes = useCallback(() => {
    if (!snakesId) return;
    joinedRef.current = null;
    sessionSocketSend({ type: 'leave_snakes', snakesId });
    bindSnakes(null);
    setError(null);
  }, [snakesId, bindSnakes, setError]);

  return { send, leaveSnakes };
}

/**
 * Join a Memory board on the shared session socket.
 * Does not own the connection lifecycle.
 */
export function useMemorySocket(memoryId: string | null, opts?: { spectate?: boolean }) {
  const spectate = opts?.spectate ?? false;
  const bindMemory = useSession((s) => s.bindMemory);
  const setError = useSession((s) => s.setError);
  const connection = useSession((s) => s.connection);
  const lastErrorCode = useSession((s) => s.lastErrorCode);
  const spectateRef = useRef(spectate);
  const joinedRef = useRef<string | null>(null);
  spectateRef.current = spectate;

  const sendJoin = useCallback(
    (id: string, force = false) => {
      if (useSession.getState().connection !== 'open') return;
      if (!force && joinedRef.current === id) return;
      if (
        sessionSocketSend({
          type: 'join_memory',
          memoryId: id,
          ...(spectateRef.current ? { spectate: true } : {}),
        })
      ) {
        joinedRef.current = id;
      }
    },
    [],
  );

  useEffect(() => {
    if (!memoryId) return;
    bindMemory(memoryId);
    joinedRef.current = null;
    sendJoin(memoryId, true);
    const id = window.setInterval(() => sendJoin(memoryId), 500);
    return () => {
      window.clearInterval(id);
      if (joinedRef.current === memoryId) {
        sessionSocketSend({ type: 'leave_memory', memoryId });
        joinedRef.current = null;
      }
    };
  }, [memoryId, bindMemory, sendJoin]);

  useEffect(() => {
    if (connection !== 'open' || !memoryId) return;
    sendJoin(memoryId, true);
  }, [connection, memoryId, sendJoin]);

  useEffect(() => {
    if (
      lastErrorCode === 'not_found' ||
      lastErrorCode === 'kicked' ||
      lastErrorCode === 'bad_auth' ||
      lastErrorCode === 'account_deleted'
    ) {
      joinedRef.current = memoryId;
    }
  }, [lastErrorCode, memoryId]);

  const send = useCallback((payload: unknown): boolean => sessionSocketSend(payload), []);

  const leaveMemory = useCallback(() => {
    if (!memoryId) return;
    joinedRef.current = null;
    sessionSocketSend({ type: 'leave_memory', memoryId });
    bindMemory(null);
    setError(null);
  }, [memoryId, bindMemory, setError]);

  return { send, leaveMemory };
}

/**
 * Join a Court Piece board on the shared session socket.
 * Does not own the connection lifecycle.
 */
export function useCourtpieceSocket(courtpieceId: string | null, opts?: { spectate?: boolean }) {
  const spectate = opts?.spectate ?? false;
  const bindCourtpiece = useSession((s) => s.bindCourtpiece);
  const setError = useSession((s) => s.setError);
  const connection = useSession((s) => s.connection);
  const lastErrorCode = useSession((s) => s.lastErrorCode);
  const spectateRef = useRef(spectate);
  const joinedRef = useRef<string | null>(null);
  spectateRef.current = spectate;

  const sendJoin = useCallback(
    (id: string, force = false) => {
      if (useSession.getState().connection !== 'open') return;
      if (!force && joinedRef.current === id) return;
      if (
        sessionSocketSend({
          type: 'join_courtpiece',
          courtpieceId: id,
          ...(spectateRef.current ? { spectate: true } : {}),
        })
      ) {
        joinedRef.current = id;
      }
    },
    [],
  );

  useEffect(() => {
    if (!courtpieceId) return;
    bindCourtpiece(courtpieceId);
    joinedRef.current = null;
    sendJoin(courtpieceId, true);
    const id = window.setInterval(() => sendJoin(courtpieceId), 500);
    return () => {
      window.clearInterval(id);
      if (joinedRef.current === courtpieceId) {
        sessionSocketSend({ type: 'leave_courtpiece', courtpieceId });
        joinedRef.current = null;
      }
    };
  }, [courtpieceId, bindCourtpiece, sendJoin]);

  useEffect(() => {
    if (connection !== 'open' || !courtpieceId) return;
    sendJoin(courtpieceId, true);
  }, [connection, courtpieceId, sendJoin]);

  useEffect(() => {
    if (
      lastErrorCode === 'not_found' ||
      lastErrorCode === 'kicked' ||
      lastErrorCode === 'bad_auth' ||
      lastErrorCode === 'account_deleted'
    ) {
      joinedRef.current = courtpieceId;
    }
  }, [lastErrorCode, courtpieceId]);

  const send = useCallback((payload: unknown): boolean => sessionSocketSend(payload), []);

  const leaveCourtpiece = useCallback(() => {
    if (!courtpieceId) return;
    joinedRef.current = null;
    sessionSocketSend({ type: 'leave_courtpiece', courtpieceId });
    bindCourtpiece(null);
    setError(null);
  }, [courtpieceId, bindCourtpiece, setError]);

  return { send, leaveCourtpiece };
}

/**
 * Join a Teen Patti table on the shared session socket.
 * Does not own the connection lifecycle.
 */
export function useTeenpattiSocket(teenpattiId: string | null, opts?: { spectate?: boolean }) {
  const spectate = opts?.spectate ?? false;
  const bindTeenpatti = useSession((s) => s.bindTeenpatti);
  const setError = useSession((s) => s.setError);
  const connection = useSession((s) => s.connection);
  const lastErrorCode = useSession((s) => s.lastErrorCode);
  const spectateRef = useRef(spectate);
  const joinedRef = useRef<string | null>(null);
  spectateRef.current = spectate;

  const sendJoin = useCallback(
    (id: string, force = false) => {
      if (useSession.getState().connection !== 'open') return;
      if (!force && joinedRef.current === id) return;
      if (
        sessionSocketSend({
          type: 'join_teenpatti',
          teenpattiId: id,
          ...(spectateRef.current ? { spectate: true } : {}),
        })
      ) {
        joinedRef.current = id;
      }
    },
    [],
  );

  useEffect(() => {
    if (!teenpattiId) return;
    bindTeenpatti(teenpattiId);
    joinedRef.current = null;
    sendJoin(teenpattiId, true);
    const id = window.setInterval(() => sendJoin(teenpattiId), 500);
    return () => {
      window.clearInterval(id);
      if (joinedRef.current === teenpattiId) {
        sessionSocketSend({ type: 'leave_teenpatti', teenpattiId });
        joinedRef.current = null;
      }
    };
  }, [teenpattiId, bindTeenpatti, sendJoin]);

  useEffect(() => {
    if (connection !== 'open' || !teenpattiId) return;
    sendJoin(teenpattiId, true);
  }, [connection, teenpattiId, sendJoin]);

  useEffect(() => {
    if (
      lastErrorCode === 'not_found' ||
      lastErrorCode === 'kicked' ||
      lastErrorCode === 'bad_auth' ||
      lastErrorCode === 'account_deleted'
    ) {
      joinedRef.current = teenpattiId;
    }
  }, [lastErrorCode, teenpattiId]);

  const send = useCallback((payload: unknown): boolean => sessionSocketSend(payload), []);

  const leaveTeenpatti = useCallback(() => {
    if (!teenpattiId) return;
    joinedRef.current = null;
    sessionSocketSend({ type: 'leave_teenpatti', teenpattiId });
    bindTeenpatti(null);
    setError(null);
  }, [teenpattiId, bindTeenpatti, setError]);

  return { send, leaveTeenpatti };
}
