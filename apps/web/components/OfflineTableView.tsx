'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  applyAction,
  applyTimeout,
  cardToString,
  botBanterDelayMs,
  botThinkDelayMs,
  chooseBotAction,
  createEmptyTable,
  isBotUserId,
  makeBotUserId,
  personalityForBot,
  pickBotBanterLine,
  pickBotName,
  pickReactingBot,
  resolveBotPersonalityId,
  resolveChatReplyBot,
  aggregatePlayerTendencies,
  type BotDecisionContext,
  returnToWaiting,
  sitDown,
  sitIn,
  sitOut,
  startHand,
  shouldAttemptBotBanter,
  topUp,
  toPrivateView,
  toPublicView,
  type BotBanterContext,
  type BotBanterTrigger,
  type BotStyleOptions,
  type EngineEvent,
  type HandState,
  type TableConfig,
} from '@poker/engine';
import { canUseStreamingMode } from '@poker/protocol';
import { fetchBotBanterLine } from '@/lib/api/botBanter';
import { ActionControls } from './ActionControls';
import { CommunityBoard } from './CommunityBoard';
import { DealerPotZone } from './DealerPotZone';
import { SeatView } from './SeatView';
import { ShuffleDeckOverlay } from './ShuffleDeckOverlay';
import { HowToPlayHelp } from './HowToPlayHelp';
import { StreamingModeButton } from './StreamingModeButton';
import { TableSoundMuteButton } from './TableSoundMuteButton';
import { isSeatActionLabel } from '@/lib/seatAction';
import { TableOverflowMenu, type OverflowItem } from './TableOverflowMenu';
import { TableLiveAnnouncer } from './TableLiveAnnouncer';
import { TableShell } from './TableShell';
import { FeltTopBar, streetCaption } from '@/features/table/FeltTopBar';
import { Button } from '@/components/ui/Button';
import { WinHandModal } from './WinHandModal';
import { useShowWinModal } from '@/lib/winModalPref';
import { avatarIdFromUserId, loadSavedAvatarId } from '@/lib/avatars';
import { useTableColorId } from '@/lib/useTableColorId';
import { coerceMoney, formatMoneyAmount } from '@/lib/currency';
import { isOfflineGameComplete } from '@/lib/offlineGameComplete';
import { useHandPresentation, useHandSummaryChat } from '@/hooks/useHandPresentation';
import { useRevealedWinPct } from '@/hooks/useRevealedWinPct';
import { useTableSounds } from '@/hooks/useTableSounds';
import { useSession, type ChatMessage, type PrivateView, type PublicTable } from '@/lib/store';
import { seatAnglesForHero, useIsLandscapePhone, useIsNarrow } from '@/lib/tableLayout';
import { useTableLayout } from '@/lib/useTableLayout';
import { useTablePerspective } from '@/lib/useTablePerspective';
import { StackedTableLayout } from '@/components/table-v2/StackedTableLayout';
import { Table3dStage } from '@/components/Table3dFelt';
import { TableSettingsButton } from '@/components/TableSettings';
import {
  buildOfflineHandResult,
  flushOfflineHandQueue,
  newOfflineTableId,
  submitOfflineHand,
} from '@/lib/offlineHandHistory';
import {
  clearOfflineSession,
  loadOfflineSession,
  saveOfflineSession,
} from '@/lib/offlineSession';
import { readStoredSession } from '@/lib/session';
import {
  appendOfflineExploitHand,
  listOfflineExploitHands,
} from '@/lib/offlineExploitHands';
import type { ActionType } from '@poker/engine';
import { useSfxMuted } from '@/lib/useSfxMuted';
import { useTableHotkeys, type PlayHotkeyHandlers } from '@/lib/useTableHotkeys';

const HUMAN_ID = 'offline-human';
const BOT_READY_DELAY_MIN_MS = 400;
const BOT_READY_DELAY_RANGE_MS = 1200;

function eligibleForNextHand(p: {
  userId?: string | null;
  stack: number;
  status: string;
}): boolean {
  return (
    !!p.userId &&
    coerceMoney(p.stack) > 0 &&
    p.status !== 'sittingOut' &&
    p.status !== 'empty'
  );
}

function randomBytes(n: number): Uint8Array {
  const buf = new Uint8Array(n);
  crypto.getRandomValues(buf);
  return buf;
}

function formatAction(action: string, amount: number): string {
  switch (action) {
    case 'fold':
      return 'folds';
    case 'check':
      return 'checks';
    case 'call':
      return `calls ${formatMoneyAmount(amount)}`;
    case 'bet':
      return `bets ${formatMoneyAmount(amount)}`;
    case 'raise':
      return `raises to ${formatMoneyAmount(amount)}`;
    case 'allin':
      return amount > 0 ? `goes all-in (${formatMoneyAmount(amount)})` : 'goes all-in';
    default:
      return action;
  }
}

function formatActionPopup(action: string, amount: number): string {
  switch (action) {
    case 'fold':
      return 'Fold';
    case 'check':
      return 'Check';
    case 'call':
      return `Call ${formatMoneyAmount(amount)}`;
    case 'bet':
      return `Bet ${formatMoneyAmount(amount)}`;
    case 'raise':
      return `Raise ${formatMoneyAmount(amount)}`;
    case 'allin':
      return amount > 0 ? `All-in ${formatMoneyAmount(amount)}` : 'All-in';
    default:
      return action;
  }
}

function announceEvents(
  state: HandState,
  events: EngineEvent[],
  push: (m: ChatMessage) => void,
  onSeatAction?: (seat: number, label: string, action: ActionType) => void,
) {
  for (const e of events) {
    if (e.type === 'action') {
      const name = state.players[e.seat]?.name ?? `Seat ${e.seat}`;
      push({ userId: 'system', name, text: formatAction(e.action, e.amount), at: Date.now() });
      onSeatAction?.(e.seat, formatActionPopup(e.action, e.amount), e.action);
    } else if (e.type === 'street') {
      const label = e.street.charAt(0).toUpperCase() + e.street.slice(1);
      push({
        userId: 'system',
        name: 'Dealer',
        text: `${label} — ${e.cards.map(cardToString).join(' ')}`,
        at: Date.now(),
      });
    } else if (e.type === 'hand_ended') {
      if (e.winners.length === 1) {
        const w = e.winners[0]!;
        const name = state.players[w.seat]?.name ?? `Seat ${w.seat}`;
        const hand =
          w.handName && w.handName !== 'Uncontested' ? ` with ${w.handName}` : '';
        push({
          userId: 'system',
          name: 'Dealer',
          text: `${name} wins ${formatMoneyAmount(w.amount)}${hand}`,
          at: Date.now(),
        });
      } else if (e.winners.length > 1) {
        const parts = e.winners.map((w) => {
          const name = state.players[w.seat]?.name ?? `Seat ${w.seat}`;
          const hand =
            w.handName && w.handName !== 'Uncontested' ? ` (${w.handName})` : '';
          return `${name} ${formatMoneyAmount(w.amount)}${hand}`;
        });
        push({
          userId: 'system',
          name: 'Dealer',
          text: `Split pot — ${parts.join(', ')}`,
          at: Date.now(),
        });
      }
    } else if (e.type === 'blinds_posted') {
      const sb = state.players[e.sbSeat]?.name ?? 'SB';
      const bb = state.players[e.bbSeat]?.name ?? 'BB';
      push({
        userId: 'system',
        name: 'Dealer',
        text: `Blinds — ${sb} posts ${formatMoneyAmount(e.sb)}, ${bb} posts ${formatMoneyAmount(e.bb)}`,
        at: Date.now(),
      });
    }
  }
}

export function OfflineTableView({
  config,
  playerName,
  botNames,
  botStyles,
  resume = false,
  botGroupId = null,
  winWhuffies = 0,
}: {
  config: TableConfig;
  playerName: string;
  /** Admin bot group names; falls back to built-in engine defaults. */
  botNames?: readonly string[];
  /** Admin bot group styles (group default + per-name). */
  botStyles?: BotStyleOptions | null;
  /** Restore the last localStorage snapshot instead of a fresh table. */
  resume?: boolean;
  botGroupId?: string | null;
  /** Whuffies configured for this bot pack (offline win reward). */
  winWhuffies?: number;
}) {
  const router = useRouter();
  const exploitHumanUserId = readStoredSession()?.userId ?? HUMAN_ID;
  const usesAdaptiveExploit =
    botGroupId === 'station-crushers' || botStyles?.defaultPersonality === 'exploiter';
  const buildOfflineExploitContext = useCallback((): BotDecisionContext | undefined => {
    if (!usesAdaptiveExploit) return undefined;
    const hands = listOfflineExploitHands(exploitHumanUserId);
    const snap = aggregatePlayerTendencies(hands, exploitHumanUserId);
    const opponentTendencies = new Map<string, NonNullable<ReturnType<typeof aggregatePlayerTendencies>>>();
    if (snap) opponentTendencies.set(exploitHumanUserId, snap);
    return { primaryHumanUserId: exploitHumanUserId, opponentTendencies };
  }, [usesAdaptiveExploit, exploitHumanUserId]);
  const pushChat = useSession((s) => s.pushChat);
  const setEmoji = useSession((s) => s.setEmoji);
  const setActionBurst = useSession((s) => s.setActionBurst);
  const narrow = useIsNarrow();
  const landscape = useIsLandscapePhone();
  const tableLayout = useTableLayout();
  const tablePerspective = useTablePerspective();
  const stacked = tableLayout === 'v2' && narrow && !landscape;

  const [state, setState] = useState<HandState>(() => createEmptyTable(config));
  const [bootstrapped, setBootstrapped] = useState(false);
  const [turnEndsAt, setTurnEndsAt] = useState<number | null>(null);
  const [turnTotalMs, setTurnTotalMs] = useState<number>(config.turnTimeMs);
  const [dismissedWinHandId, setDismissedWinHandId] = useState<string | null>(null);
  const winModalEnabled = useShowWinModal();
  const [dismissedGameWonModal, setDismissedGameWonModal] = useState(false);
  const [whuffiesAwardedForGame, setWhuffiesAwardedForGame] = useState<number | null>(
    null,
  );
  const [chatOpen, setChatOpen] = useState(false);
  const [chatFocusRequestId, setChatFocusRequestId] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const playHotkeysRef = useRef<PlayHotkeyHandlers | null>(null);
  const { muted: sfxMuted, setMuted: setSfxMutedPref } = useSfxMuted();
  const tableColorId = useTableColorId();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const botReadyTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const botReadyIdsRef = useRef<Set<string>>(new Set());
  const botBanterTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  const lastBotBanterAtRef = useRef(0);
  const lastBotBanterByUserRef = useRef<Map<string, number>>(new Map());
  const [botReadyVersion, setBotReadyVersion] = useState(0);
  const persistSessionRef = useRef(true);
  const tableIdRef = useRef(newOfflineTableId(readStoredSession()?.userId));
  const handStartedAtRef = useRef(0);
  const handActionsRef = useRef<Array<EngineEvent & { at: number }>>([]);
  const handChatRef = useRef<ChatMessage[]>([]);
  const recordedHandsRef = useRef(new Set<string>());
  const pendingUploadsRef = useRef(new Set<Promise<void>>());
  const wasGameCompleteOnLoadRef = useRef(false);
  const capturedInitialGameCompleteRef = useRef(false);
  const pendingAnnounceRef = useRef<{
    state: HandState;
    events: EngineEvent[];
    extra?: ChatMessage;
  } | null>(null);

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setTurnEndsAt(null);
  };

  const clearBotReadyTimers = useCallback(() => {
    for (const timer of botReadyTimersRef.current.values()) clearTimeout(timer);
    botReadyTimersRef.current.clear();
  }, []);

  const clearBotBanterTimers = useCallback(() => {
    for (const timer of botBanterTimersRef.current) clearTimeout(timer);
    botBanterTimersRef.current.clear();
  }, []);

  const resetBotReady = useCallback(() => {
    clearBotReadyTimers();
    botReadyIdsRef.current.clear();
    setBotReadyVersion((v) => v + 1);
  }, [clearBotReadyTimers]);

  const scheduleBotAutoReady = useCallback((s: HandState) => {
    if (s.street !== 'waiting' && s.street !== 'payout') return;

    for (const p of s.players) {
      if (!p.userId || !isBotUserId(p.userId) || !eligibleForNextHand(p)) continue;
      const uid = p.userId;
      if (botReadyIdsRef.current.has(uid) || botReadyTimersRef.current.has(uid)) continue;

      const delay = BOT_READY_DELAY_MIN_MS + Math.floor(Math.random() * BOT_READY_DELAY_RANGE_MS);
      const timer = setTimeout(() => {
        botReadyTimersRef.current.delete(uid);
        botReadyIdsRef.current.add(uid);
        setBotReadyVersion((v) => v + 1);
      }, delay);
      botReadyTimersRef.current.set(uid, timer);
    }
  }, []);

  const recordChat = useCallback(
    (m: ChatMessage) => {
      handChatRef.current.push(m);
      pushChat(m);
    },
    [pushChat],
  );

  const scheduleBotBanter = useCallback(
    (
      userId: string,
      name: string,
      trigger: BotBanterTrigger,
      context?: BotBanterContext,
      scheduleOpts?: { force?: boolean; perBotCooldownMs?: number },
    ) => {
      const now = Date.now();
      if (now - lastBotBanterAtRef.current < 2500) return;
      const lastMine = lastBotBanterByUserRef.current.get(userId) ?? 0;
      const perBotMs = scheduleOpts?.perBotCooldownMs ?? 12_000;
      if (now - lastMine < perBotMs) return;

      const style = personalityForBot(userId, name, botStyles);
      const opts = { personalityId: style.id, trigger, context };
      if (!scheduleOpts?.force && !shouldAttemptBotBanter(opts)) return;

      lastBotBanterAtRef.current = now;
      lastBotBanterByUserRef.current.set(userId, now);

      const delay = botBanterDelayMs();
      const started = Date.now();
      const post = (line: string) => {
        const wait = Math.max(0, delay - (Date.now() - started));
        const timer = setTimeout(() => {
          botBanterTimersRef.current.delete(timer);
          recordChat({ userId, name, text: line, at: Date.now() });
        }, wait);
        botBanterTimersRef.current.add(timer);
      };

      void (async () => {
        const llmLine = await fetchBotBanterLine({
          personalityId: style.id,
          botName: name,
          trigger,
          context,
          force: true,
        });
        const line = llmLine ?? pickBotBanterLine(opts);
        if (line) post(line);
      })();
    },
    [botStyles, recordChat],
  );

  const persistCompletedHand = useCallback(
    (next: HandState) => {
      if (!next.handId || recordedHandsRef.current.has(next.handId)) return;
      if (!readStoredSession()?.sessionToken) return;
      recordedHandsRef.current.add(next.handId);
      const gameComplete = isOfflineGameComplete(next, HUMAN_ID);
      const payload = {
        tableId: tableIdRef.current,
        handId: next.handId,
        startedAt: handStartedAtRef.current || Date.now(),
        endedAt: Date.now(),
        source: 'offline' as const,
        botGroupId: botGroupId ?? undefined,
        ...(gameComplete ? { gameComplete: true as const } : {}),
        result: buildOfflineHandResult(next, handActionsRef.current, handChatRef.current),
        chat: handChatRef.current,
      };
      appendOfflineExploitHand(exploitHumanUserId, payload.result);
      const upload = submitOfflineHand(payload).then((res) => {
        if (gameComplete && res?.whuffiesAwarded != null && res.whuffiesAwarded > 0) {
          setWhuffiesAwardedForGame(res.whuffiesAwarded);
        }
      });
      pendingUploadsRef.current.add(upload);
      void upload.finally(() => pendingUploadsRef.current.delete(upload));
    },
    [botGroupId, exploitHumanUserId],
  );

  const syncChat = useCallback(
    (next: HandState, events: EngineEvent[]) => {
      const at = Date.now();
      for (const e of events) handActionsRef.current.push({ ...e, at });
      announceEvents(next, events, recordChat, (seat, label, action) => {
        if (!isSeatActionLabel(label)) return;
        setActionBurst({ seat, label, at: Date.now(), action });
      });
      for (const e of events) {
        if (e.type !== 'hand_ended') continue;
        for (const w of e.winners) {
          const winner = next.players[w.seat];
          if (winner?.userId && isBotUserId(winner.userId)) {
            scheduleBotBanter(winner.userId, winner.name ?? `Seat ${w.seat}`, { kind: 'win' }, {
              winAmount: w.amount,
              handName: w.handName,
              pot: next.pot,
            });
          }
        }
      }
      if (events.some((e) => e.type === 'hand_ended') || next.street === 'payout') {
        persistCompletedHand(next);
      }
    },
    [recordChat, setActionBurst, persistCompletedHand, scheduleBotBanter],
  );

  // Seed human + bots once (or restore a saved session).
  // Do not touch ticket/sessionToken — a fake "offline" ticket makes the
  // app-level WebSocket re-auth and the server answers "Invalid or expired ticket".
  useEffect(() => {
    const prior = useSession.getState();
    const restore = {
      userId: prior.userId,
      username: prior.username,
      name: prior.name,
    };
    useSession.setState({
      chat: [],
      table: null,
      private: null,
      lastError: null,
      lastErrorCode: null,
      actionBurst: null,
      userId: HUMAN_ID,
      name: playerName,
    });

    // Restore on refresh / Resume even if the URL omitted resume=1.
    const saved = loadOfflineSession();
    const canResume =
      saved != null &&
      saved.state.players.some((p) => p.userId === HUMAN_ID) &&
      (resume || saved.config.maxSeats === config.maxSeats);

    if (canResume && saved) {
      tableIdRef.current = saved.tableId;
      let s = saved.state;
      if (s.players[0]?.userId === HUMAN_ID && s.players[0].name !== playerName) {
        s = {
          ...s,
          players: s.players.map((p, i) =>
            i === 0 && p.userId === HUMAN_ID ? { ...p, name: playerName } : p,
          ),
        };
      }
      setState(s);
      const bots = s.players.filter((p) => p.userId && p.userId !== HUMAN_ID).length;
      pushChat({
        userId: 'system',
        name: 'Dealer',
        text: `Resumed offline table — you vs ${bots} bot${bots === 1 ? '' : 's'}`,
        at: Date.now(),
      });
      setBootstrapped(true);
    } else {
      let s = createEmptyTable(config);
      const seated = sitDown(s, 0, HUMAN_ID, playerName, config.buyIn);
      if (!seated.ok) return;
      s = seated.state;
      const taken = new Set([playerName]);
      const namePool = botNames && botNames.length > 0 ? botNames : undefined;
      const bots = Math.max(1, config.maxSeats - 1);
      for (let i = 0; i < bots; i++) {
        const empty = s.players.find((p) => p.status === 'empty');
        if (!empty) break;
        const botName = pickBotName(taken, namePool);
        taken.add(botName);
        const bareId = `off-${i}`;
        const personality = resolveBotPersonalityId(botName, bareId, botStyles);
        const r = sitDown(s, empty.seat, makeBotUserId(bareId, personality), botName, config.buyIn);
        if (r.ok) s = r.state;
      }
      setState(s);
      pushChat({
        userId: 'system',
        name: 'Dealer',
        text: `Offline table ready — you vs ${bots} bot${bots === 1 ? '' : 's'}`,
        at: Date.now(),
      });
      setBootstrapped(true);
    }

    return () => {
      clearBotReadyTimers();
      clearBotBanterTimers();
      botReadyIdsRef.current.clear();
      useSession.setState({
        userId: restore.userId,
        username: restore.username,
        name: restore.name,
        table: null,
        private: null,
        chat: [],
        actionBurst: null,
        lastError: null,
        lastErrorCode: null,
      });
    };
  }, [config, playerName, botNames, botStyles, resume, pushChat, clearBotReadyTimers, clearBotBanterTimers]);

  useEffect(() => {
    if (!bootstrapped || capturedInitialGameCompleteRef.current) return;
    capturedInitialGameCompleteRef.current = true;
    wasGameCompleteOnLoadRef.current = isOfflineGameComplete(state, HUMAN_ID);
  }, [bootstrapped, state]);

  useEffect(() => {
    if (!bootstrapped) return;
    const write = () => {
      if (!persistSessionRef.current) return;
      saveOfflineSession({
        playerName,
        seats: config.maxSeats,
        botGroupId,
        config,
        tableId: tableIdRef.current,
        state,
      });
    };
    const timer = window.setTimeout(write, 300);
    return () => {
      window.clearTimeout(timer);
      write();
    };
  }, [bootstrapped, state, config, playerName, botGroupId]);

  useEffect(() => {
    void flushOfflineHandQueue();
  }, []);


  const betweenHands = state.street === 'waiting' || state.street === 'payout';

  useEffect(() => {
    if (!bootstrapped) return;
    if (!betweenHands) {
      resetBotReady();
      return;
    }
    scheduleBotAutoReady(state);
  }, [bootstrapped, betweenHands, state.version, state.street, scheduleBotAutoReady, resetBotReady, state]);

  const publicTable: PublicTable | null = useMemo(() => {
    if (!bootstrapped) return null;
    const view = toPublicView('offline', state, config);
    const humanAvatar = loadSavedAvatarId();
    const between = state.street === 'waiting' || state.street === 'payout';
    return {
      ...view,
      turnEndsAt,
      players: view.players.map((p) => {
        const eligible = between && eligibleForNextHand(p);
        const ready =
          eligible &&
          !!p.userId &&
          isBotUserId(p.userId) &&
          botReadyIdsRef.current.has(p.userId);
        return {
          ...p,
          avatarId:
            p.userId === HUMAN_ID
              ? humanAvatar
              : p.userId
                ? avatarIdFromUserId(p.userId)
                : null,
          ready: Boolean(ready),
        };
      }),
    };
  }, [bootstrapped, state, config, turnEndsAt, botReadyVersion]);

  const priv: PrivateView | null = useMemo(() => {
    if (!bootstrapped) return null;
    const seat = state.players.find((p) => p.userId === HUMAN_ID)?.seat;
    if (seat === undefined) return null;
    return toPrivateView(state, seat, config);
  }, [bootstrapped, state, config]);

  const mySeat = state.players.find((p) => p.userId === HUMAN_ID)?.seat;
  const myPlayer = mySeat !== undefined ? state.players[mySeat] : undefined;
  const canTopUp =
    mySeat !== undefined && !!myPlayer && myPlayer.stack === 0 && betweenHands;
  const canSitOut =
    mySeat !== undefined &&
    betweenHands &&
    !!myPlayer &&
    myPlayer.status !== 'empty' &&
    myPlayer.status !== 'sittingOut';
  const canSitIn =
    mySeat !== undefined && myPlayer?.status === 'sittingOut' && betweenHands;

  const runBotOrTimeout = useCallback(
    (s: HandState) => {
      clearTimer();
      if (s.toAct === null) return;
      if (s.street === 'waiting' || s.street === 'payout' || s.street === 'showdown') return;

      const actor = s.players[s.toAct];
      if (!actor) return;

      if (isBotUserId(actor.userId)) {
        const delay = botThinkDelayMs(s, s.toAct, config);
        setTurnTotalMs(delay);
        setTurnEndsAt(Date.now() + delay);
        const seat = s.toAct;
        const userId = actor.userId!;
        const name = actor.name ?? `Seat ${seat}`;
        const street = s.street;
        timerRef.current = setTimeout(() => {
          setState((curr) => {
            if (curr.toAct === null || curr.toAct !== seat) return curr;
            const botSeat = curr.toAct;
            const botActor = curr.players[botSeat];
            const botStyle = botActor
              ? personalityForBot(botActor.userId, botActor.name, botStyles)
              : undefined;
            const intent = chooseBotAction(
              curr,
              botSeat,
              config,
              botStyle,
              buildOfflineExploitContext(),
              botStyles,
            );
            const result = intent
              ? applyAction(curr, curr.toAct, intent, config)
              : applyTimeout(curr, config);
            if (!result.ok) return curr;
            pendingAnnounceRef.current = { state: result.state, events: result.events };
            if (intent) {
              const banterStreet =
                street === 'preflop' || street === 'flop' || street === 'turn' || street === 'river'
                  ? street
                  : 'preflop';
              const actionEv = result.events.find(
                (e): e is Extract<EngineEvent, { type: 'action' }> => e.type === 'action',
              );
              scheduleBotBanter(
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
                  pot: result.state.pot,
                },
              );
            }
            return result.state;
          });
        }, delay);
        return;
      }

      // Human turn — timeout: check if free, else fold
      setTurnTotalMs(config.turnTimeMs);
      setTurnEndsAt(Date.now() + config.turnTimeMs);
      timerRef.current = setTimeout(() => {
        setState((curr) => {
          if (curr.toAct === null || !curr.players[curr.toAct] || isBotUserId(curr.players[curr.toAct]!.userId)) {
            return curr;
          }
          const actorName = curr.players[curr.toAct]?.name ?? 'Player';
          const result = applyTimeout(curr, config);
          if (!result.ok) return curr;
          pendingAnnounceRef.current = {
            state: result.state,
            events: result.events,
            extra: {
              userId: 'system',
              name: actorName,
              text: 'timed out — folded',
              at: Date.now(),
            },
          };
          return result.state;
        });
      }, config.turnTimeMs);
    },
    [config, scheduleBotBanter],
  );

  useEffect(() => {
    const pending = pendingAnnounceRef.current;
    if (!pending) return;
    pendingAnnounceRef.current = null;
    syncChat(pending.state, pending.events);
    if (pending.extra) recordChat(pending.extra);
  }, [state.version, recordChat, syncChat]);

  useEffect(() => {
    if (!bootstrapped) return;
    runBotOrTimeout(state);
    return clearTimer;
    // Intentionally keyed on version/toAct/street so bots advance after each action.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bootstrapped, state.version, state.toAct, state.street, runBotOrTimeout]);

  useTableSounds(publicTable);

  const onAction = (action: string, amount?: number) => {
    if (mySeat === undefined || state.toAct !== mySeat) return;
    const type = action as ActionType;
    const result = applyAction(
      state,
      mySeat,
      {
        type,
        amount,
        seq: state.actionSeq,
      },
      config,
    );
    if (!result.ok) return;
    syncChat(result.state, result.events);
    const actorName = state.players[mySeat]?.name ?? 'Player';
    const reactor = pickReactingBot(result.state.players, HUMAN_ID);
    if (reactor) {
      const street = result.state.street;
      const actionStreet =
        street === 'preflop' || street === 'flop' || street === 'turn' || street === 'river'
          ? street
          : 'preflop';
      const actionEv = result.events.find(
        (e): e is Extract<EngineEvent, { type: 'action' }> => e.type === 'action',
      );
      scheduleBotBanter(
        reactor.userId,
        reactor.name,
        { kind: 'react', action: type, street: actionStreet },
        {
          street: actionStreet,
          amount: actionEv?.amount ?? amount,
          pot: result.state.pot,
          actorName,
        },
      );
    }
    setState(result.state);
  };

  const seatFreshOfflineTable = useCallback((): HandState | null => {
    let s = createEmptyTable(config);
    const seated = sitDown(s, 0, HUMAN_ID, playerName, config.buyIn);
    if (!seated.ok) return null;
    s = seated.state;
    const taken = new Set([playerName]);
    const namePool = botNames && botNames.length > 0 ? botNames : undefined;
    const bots = Math.max(1, config.maxSeats - 1);
    for (let i = 0; i < bots; i++) {
      const empty = s.players.find((p) => p.status === 'empty');
      if (!empty) break;
      const botName = pickBotName(taken, namePool);
      taken.add(botName);
      const bareId = `off-${i}`;
      const personality = resolveBotPersonalityId(botName, bareId, botStyles);
      const r = sitDown(s, empty.seat, makeBotUserId(bareId, personality), botName, config.buyIn);
      if (r.ok) s = r.state;
    }
    return s;
  }, [config, playerName, botNames, botStyles]);

  const startNextOfflineGame = useCallback(() => {
    resetBotReady();
    clearBotBanterTimers();
    botReadyIdsRef.current.clear();
    tableIdRef.current = newOfflineTableId(readStoredSession()?.userId);
    recordedHandsRef.current.clear();
    handActionsRef.current = [];
    handChatRef.current = [];
    handStartedAtRef.current = 0;
    setDismissedWinHandId(null);
    setDismissedGameWonModal(false);
    setWhuffiesAwardedForGame(null);
    wasGameCompleteOnLoadRef.current = false;
    const s = seatFreshOfflineTable();
    if (!s) return;
    setState(s);
    const bots = Math.max(1, config.maxSeats - 1);
    pushChat({
      userId: 'system',
      name: 'Dealer',
      text: `New game — you vs ${bots} bot${bots === 1 ? '' : 's'}`,
      at: Date.now(),
    });
  }, [
    clearBotBanterTimers,
    config.maxSeats,
    pushChat,
    resetBotReady,
    seatFreshOfflineTable,
  ]);

  const start = () => {
    if (state.street !== 'waiting' && state.street !== 'payout') return;
    resetBotReady();
    let s = state.street === 'payout' ? returnToWaiting(state) : state;
    handActionsRef.current = [];
    handChatRef.current = [];
    handStartedAtRef.current = Date.now();
    setWhuffiesAwardedForGame(null);
    const live = useSession.getState();
    const streaming = live.streamingMode && canUseStreamingMode(live.username);
    const result = startHand(s, config, `off-${Date.now()}`, randomBytes, { streaming });
    if (!result.ok) return;
    syncChat(result.state, result.events);
    setState(result.state);
  };

  const doSitOut = () => {
    if (mySeat === undefined) return;
    const result = sitOut(state, mySeat);
    if (!result.ok) return;
    setState(result.state);
  };

  const doSitIn = () => {
    if (mySeat === undefined) return;
    const result = sitIn(state, mySeat);
    if (!result.ok) return;
    setState(result.state);
  };

  const doTopUp = () => {
    if (mySeat === undefined || !canTopUp) return;
    const result = topUp(state, mySeat, config.buyIn, config.buyIn);
    if (!result.ok) return;
    setState(result.state);
  };

  const offlineGameComplete = isOfflineGameComplete(state, HUMAN_ID);
  const canStartHand =
    betweenHands &&
    !offlineGameComplete &&
    myPlayer?.status !== 'sittingOut' &&
    myPlayer?.status !== 'empty' &&
    coerceMoney(myPlayer?.stack) > 0;

  useTableHotkeys({
    playRef: playHotkeysRef,
    chrome: {
      chat: () => {
        setChatOpen(true);
        setChatFocusRequestId((n) => n + 1);
      },
      sfxMute: () => setSfxMutedPref(!sfxMuted),
      help: () => setHelpOpen((v) => !v),
      ready: () => {
        if (offlineGameComplete) startNextOfflineGame();
        else if (canStartHand) start();
      },
      sitOut: () => {
        if (canSitOut && !offlineGameComplete) doSitOut();
      },
      sitIn: () => {
        if (canSitIn && !offlineGameComplete) doSitIn();
      },
      emote: () => {
        const at = Date.now();
        setEmoji({ emoji: '👏', name: playerName, at });
        window.setTimeout(() => setEmoji(null), 1800);
      },
      niceHand: () => recordChat({ userId: HUMAN_ID, name: playerName, text: 'Nice hand', at: Date.now() }),
      leave: () => leaveOfflineTable(),
    },
  });

  const angles = useMemo(
    () => seatAnglesForHero(config.maxSeats, mySeat),
    [config.maxSeats, mySeat],
  );
  const {
    winBySeat,
    winLines,
    handNameBySeat,
    winningCards,
    highlightMode,
    showWinModal,
    youWon,
  } = useHandPresentation(publicTable, HUMAN_ID, dismissedWinHandId, priv?.holeCards);
  useHandSummaryChat(publicTable, winLines);
  const signedIn = !!readStoredSession()?.sessionToken;
  const showHandWinModal = winModalEnabled && showWinModal;
  const showGameWonModal =
    offlineGameComplete && !dismissedGameWonModal && !showHandWinModal;
  const openWinModal = showHandWinModal || showGameWonModal;
  const showPlayNextGame = offlineGameComplete;
  const whuffiesEarned =
    offlineGameComplete && whuffiesAwardedForGame != null && whuffiesAwardedForGame > 0
      ? whuffiesAwardedForGame
      : null;
  const whuffiesTeaser =
    offlineGameComplete && !signedIn && winWhuffies > 0 ? winWhuffies : undefined;
  const winPctBySeat = useRevealedWinPct(
    publicTable?.players,
    publicTable?.community,
    Boolean(
      publicTable &&
        (publicTable.street === 'payout' ||
          publicTable.street === 'showdown' ||
          publicTable.players.some((p) => p.holeCards)),
    ),
  );

  if (!publicTable || !bootstrapped) {
    return <p className="text-muted">Dealing offline table…</p>;
  }

  const isMyTurn = publicTable.toAct === mySeat && !!(priv?.legal?.types.length);
  const potTotal =
    (publicTable.pot || 0) ||
    (publicTable.sidePots?.reduce((s, p) => s + p.amount, 0) ?? 0);
  const eligiblePlayers = publicTable.players.filter((p) => eligibleForNextHand(p));
  const readyCount = eligiblePlayers.filter((p) => p.ready).length;
  const readyRosterPlayers = eligiblePlayers.map((p) => ({
    seat: p.seat,
    name: p.name ?? `Seat ${p.seat}`,
    userId: p.userId,
    avatarId: p.avatarId,
    ready: !!p.ready,
    isSelf: p.userId === HUMAN_ID,
    sittingOut: p.status === 'sittingOut',
  }));
  const startNewGame = () => {
    persistSessionRef.current = false;
    clearOfflineSession();
    router.push('/solo');
  };

  /** Uploads finish (or time out) first so the analysis page sees the last hands. */
  const openHandAnalysis = async () => {
    const tableId = tableIdRef.current;
    const uploads = Promise.allSettled([
      ...pendingUploadsRef.current,
      flushOfflineHandQueue(),
    ]);
    await Promise.race([uploads, new Promise((resolve) => window.setTimeout(resolve, 3000))]);
    router.push(`/analysis/${encodeURIComponent(tableId)}`);
  };

  const leaveOfflineTable = () => {
    if (signedIn && recordedHandsRef.current.size > 0) {
      void openHandAnalysis();
      return;
    }
    router.push('/');
  };

  const showDockReadyRoster =
    betweenHands && readyRosterPlayers.length > 0 && !offlineGameComplete;
  const dockReadyHeading =
    publicTable.street === 'waiting' && readyCount === 0
      ? 'Players'
      : publicTable.street === 'waiting'
        ? 'Ready to start'
        : 'Ready for next hand';

  const offlineOverflow: OverflowItem[] = [];
  if (narrow) {
    offlineOverflow.push({
      id: 'chat',
      label: 'Chat',
      onClick: () => setChatOpen(true),
      tone: 'accent',
    });
    if (canSitOut && !offlineGameComplete) {
      offlineOverflow.push({
        id: 'sit-out',
        label: 'Sit out',
        onClick: doSitOut,
      });
    }
    if (canSitIn && !offlineGameComplete) {
      offlineOverflow.push({
        id: 'sit-in',
        label: 'Sit in',
        onClick: doSitIn,
        tone: 'accent',
      });
    }
    if (canTopUp) {
      offlineOverflow.push({
        id: 'top-up',
        label: 'Top up',
        onClick: doTopUp,
        tone: 'gold',
      });
    }
    offlineOverflow.push({
      id: 'new-game',
      label: 'New game',
      onClick: startNewGame,
    });
    offlineOverflow.push({
      id: 'lobby',
      label: 'Back to lobby',
      onClick: () => {
        if (signedIn && recordedHandsRef.current.size > 0) {
          void openHandAnalysis();
          return;
        }
        window.location.href = '/';
      },
      tone: 'danger',
    });
  }

  const actionControls = (
        <ActionControls
          onAction={onAction}
          bare
          table={publicTable}
          private={priv}
          userId={HUMAN_ID}
          connection="open"
          playHotkeysRef={playHotkeysRef}
          tableTools={{
            onStart: offlineGameComplete ? startNextOfflineGame : canStartHand ? start : undefined,
            startLabel: offlineGameComplete
              ? 'Next game'
              : publicTable.street === 'waiting'
                ? 'Start hand'
                : 'Next hand',
            readyCount,
            readyTotal: eligiblePlayers.length,
            readyPlayers: showDockReadyRoster ? readyRosterPlayers : undefined,
            readyHeading: dockReadyHeading,
            canSitOut: canSitOut && !offlineGameComplete,
            sitOutLabel: 'Sit out',
            onSitOut: doSitOut,
            canSitIn: canSitIn && !offlineGameComplete,
            sitInLabel: 'Sit in',
            onSitIn: doSitIn,
            canTopUp,
            topUpLabel: 'Top up',
            onTopUp: doTopUp,
            youWonHand: offlineGameComplete,
          }}
        />
  );

  return (
    <TableShell
      feltChrome
      tableColorId={tableColorId}
      onSend={(text) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        recordChat({ userId: HUMAN_ID, name: playerName, text: trimmed, at: Date.now() });
        const target = resolveChatReplyBot(state.players, trimmed, HUMAN_ID);
        if (!target) return;
        scheduleBotBanter(
          target.userId,
          target.name,
          { kind: 'chat_reply' },
          { actorName: playerName, message: trimmed },
          { force: target.mentioned, perBotCooldownMs: 8000 },
        );
      }}
      onEmoji={(emoji) => {
        const at = Date.now();
        setEmoji({ emoji, name: playerName, at });
        recordChat({ userId: HUMAN_ID, name: playerName, text: emoji, at });
        window.setTimeout(() => setEmoji(null), 1800);
      }}
      chatOpen={chatOpen}
      onChatOpenChange={setChatOpen}
      chatFocusRequestId={chatFocusRequestId}
      actionsExpanded={!!isMyTurn || canStartHand || canSitIn || offlineGameComplete}
      actions={actionControls}
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <TableLiveAnnouncer table={publicTable} userId={HUMAN_ID} />
        <FeltTopBar
          mode={
            botGroupId
              ? `Offline · ${botGroupId.charAt(0).toUpperCase()}${botGroupId.slice(1).replace(/-/g, ' ')}`
              : 'Offline · Medium'
          }
          blinds={`Blinds ${config.smallBlind} / ${config.bigBlind}`}
          handLabel={
            recordedHandsRef.current.size > 0 || publicTable.street !== 'waiting'
              ? `Hand #${recordedHandsRef.current.size + (publicTable.street !== 'waiting' ? 1 : 0)}`
              : null
          }
          onLeave={leaveOfflineTable}
          onChat={() => {
            setChatOpen(true);
            setChatFocusRequestId((n) => n + 1);
          }}
          trailing={
            narrow ? (
              <>
                <StreamingModeButton applies />
                <TableSoundMuteButton />
                <TableSettingsButton />
                <HowToPlayHelp open={helpOpen} onOpenChange={setHelpOpen} />
                <TableOverflowMenu items={offlineOverflow} />
              </>
            ) : (
              <>
                <StreamingModeButton applies />
                <TableSoundMuteButton />
                <TableSettingsButton />
                <HowToPlayHelp open={helpOpen} onOpenChange={setHelpOpen} />
                <Button type="button" variant="chrome" onClick={startNewGame}>
                  New game
                </Button>
              </>
            )
          }
        />

        <div className="play-table-stage">
          <div className="relative min-h-0 flex-1">
          <Table3dStage perspective={tablePerspective} stacked={stacked} narrow={narrow}>
          {stacked ? (
            <StackedTableLayout
              table={publicTable}
              priv={priv}
              userId={HUMAN_ID}
              spectating={false}
              potTotal={potTotal}
              highlightMode={highlightMode}
              winningCards={winningCards}
              winPctBySeat={winPctBySeat}
              perspective={tablePerspective}
              turnTotalMs={turnTotalMs}
            />
          ) : (
            <>
          <ShuffleDeckOverlay handId={publicTable.handId} street={publicTable.street} />

          <div
            className={`absolute left-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 ${
              landscape ? 'top-[40%]' : narrow ? 'top-[40%]' : 'top-[44%]'
            }`}
          >
            <DealerPotZone
              amount={Math.max(potTotal, publicTable.pot)}
              sidePotCount={publicTable.sidePots?.length ?? 0}
            />
            <CommunityBoard
              cards={publicTable.community}
              handId={publicTable.handId}
              cardSize="sm"
              compact={narrow}
              landscape={landscape}
              highlightMode={highlightMode}
              winningCards={winningCards}
              street={publicTable.street}
            />
            {publicTable.community.length > 0 && streetCaption(publicTable.street) ? (
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">
                {streetCaption(publicTable.street)}
              </p>
            ) : null}
          </div>

          {publicTable.players.map((p) => {
            const win = winBySeat.get(p.seat);
            return (
              <SeatView
                key={p.seat}
                player={p}
                angle={angles[p.seat] ?? 90}
                isToAct={publicTable.toAct === p.seat}
                isSelf={p.userId === HUMAN_ID}
                isWinner={publicTable.street === 'payout' && !!win}
                winAmount={win?.amount}
                handName={
                  publicTable.street === 'payout' || publicTable.street === 'showdown'
                    ? handNameBySeat.get(p.seat) ?? null
                    : null
                }
                handId={publicTable.handId}
                myCards={p.seat === mySeat ? priv?.holeCards ?? null : null}
                winningCards={highlightMode ? winningCards : null}
                turnEndsAt={publicTable.toAct === p.seat ? turnEndsAt : null}
                turnTotalMs={turnTotalMs}
                canManageBots={false}
                compact={narrow}
                landscape={landscape}
                isDealer={publicTable.dealerButton === p.seat}
                showReady={betweenHands && !!p.ready}
                winPct={
                  p.holeCards && winPctBySeat.has(p.seat) ? winPctBySeat.get(p.seat)! : null
                }
              />
            );
          })}
            </>
          )}
          </Table3dStage>
          </div>
        </div>

      </div>

      {openWinModal && publicTable && (
        <WinHandModal
          youWon={showGameWonModal ? true : youWon}
          whuffiesEarned={whuffiesEarned}
          whuffiesTeaser={whuffiesTeaser}
          whuffieSignInHint={!signedIn && !!whuffiesTeaser}
          offlineGameComplete={offlineGameComplete}
          canStartNext={
            showPlayNextGame ||
            (myPlayer?.status !== 'sittingOut' &&
              myPlayer?.status !== 'empty' &&
              coerceMoney(myPlayer?.stack) > 0)
          }
          nextHandLabel={showPlayNextGame ? 'Play next game' : undefined}
          canTopUp={canTopUp}
          canSitOut={canSitOut && !showPlayNextGame}
          canSitIn={canSitIn && !showPlayNextGame}
          readyCount={readyCount}
          readyTotal={eligiblePlayers.length}
          readyPlayers={readyRosterPlayers}
          winners={
            winLines.length > 0
              ? winLines
              : [
                  {
                    seat: mySeat ?? 0,
                    name: myPlayer?.name ?? playerName,
                    amount: coerceMoney(myPlayer?.stack),
                    isSelf: true,
                    isWinner: true,
                  },
                ]
          }
          onNextHand={() => {
            if (showPlayNextGame) {
              startNextOfflineGame();
              return;
            }
            setDismissedWinHandId(publicTable.handId);
            start();
          }}
          onTopUp={doTopUp}
          onSitOut={doSitOut}
          onSitIn={doSitIn}
          onViewAnalysis={signedIn ? () => void openHandAnalysis() : undefined}
          onDismiss={() => {
            setDismissedWinHandId(publicTable.handId);
            if (offlineGameComplete) setDismissedGameWonModal(true);
          }}
        />
      )}
    </TableShell>
  );
}
