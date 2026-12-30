'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ActionControls } from './ActionControls';
import { CommunityBoard } from './CommunityBoard';
import { DealerPotZone } from './DealerPotZone';
import { HowToPlayHelp } from './HowToPlayHelp';
import { StreamingModeButton } from './StreamingModeButton';
import { TableSoundMuteButton } from './TableSoundMuteButton';
import { PageSkeleton } from '@/components/skeleton';
import { SeatView } from './SeatView';
import { ShuffleDeckOverlay } from './ShuffleDeckOverlay';
import { CopyRoomLink } from './CopyRoomLink';
import { TableOverflowMenu, type OverflowItem } from './TableOverflowMenu';
import { TableLiveAnnouncer } from './TableLiveAnnouncer';
import { TableShell } from './TableShell';
import { FeltTopBar, streetCaption } from '@/features/table/FeltTopBar';
import { VoiceCallBar } from './VoiceCallBar';
import { MAX_TABLE_SEATS, TableInviteSheet } from './TableInviteFriends';
import { ChatPanel } from './ChatPanel';
import { TableLobby } from './TableLobby';
import { WinHandModal } from './WinHandModal';
import { useShowWinModal } from '@/lib/winModalPref';
import { canNativeShare, shareOrCopy } from '@/lib/share';
import { buildTableJoinLink, buildTableJoinShareText } from '@/lib/tableLink';
import { coerceMoney, formatMoneyAmount } from '@/lib/currency';
import { usePokerSocket } from '@/lib/ws';
import { useSession } from '@/lib/store';
import { useVoiceCall } from '@/hooks/useVoiceCall';
import { useHandPresentation, useHandSummaryChat } from '@/hooks/useHandPresentation';
import { useRevealedWinPct } from '@/hooks/useRevealedWinPct';
import { useTableSounds } from '@/hooks/useTableSounds';
import { seatAnglesForHero, useIsLandscapePhone, useIsNarrow } from '@/lib/tableLayout';
import { useTableColorId } from '@/lib/useTableColorId';
import { useTableLayout } from '@/lib/useTableLayout';
import { useTablePerspective } from '@/lib/useTablePerspective';
import { StackedTableLayout } from '@/components/table-v2/StackedTableLayout';
import { Table3dStage } from '@/components/Table3dFelt';
import { TableSettingsButton } from '@/components/TableSettings';
import { useConfirm } from './ConfirmPopover';
import { Button } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/StatusChip';
import { fetchPublicBotGroupsWithLabels, type BotGroupLabels, type PublicBotGroup } from '@/lib/api';
import { useSfxMuted } from '@/lib/useSfxMuted';
import { useTableHotkeys, type PlayHotkeyHandlers } from '@/lib/useTableHotkeys';
import { rememberStayOnContest } from '@/lib/contestStay';
import { DEFAULT_BOT_DIFFICULTY, type BotDifficulty } from '@/lib/tableLobbyData';

export function TableView({
  tableId,
  inviteCode: inviteCodeProp,
  initialSpectate = false,
  contestId: contestIdProp = null,
}: {
  tableId: string;
  inviteCode?: string | null;
  initialSpectate?: boolean;
  /** Prefer table.tournament.contestId; URL ?contest= as fallback. */
  contestId?: string | null;
}) {
  const table = useSession((s) => s.table);
  const confirm = useConfirm();
  const priv = useSession((s) => s.private);
  const userId = useSession((s) => s.userId);
  const connection = useSession((s) => s.connection);
  const lastError = useSession((s) => s.lastError);
  const lastErrorCode = useSession((s) => s.lastErrorCode);
  const boundTableId = useSession((s) => s.boundTableId);
  const setError = useSession((s) => s.setError);
  const clearTable = useSession((s) => s.clearTable);
  const { send, leaveTable } = usePokerSocket(tableId, { spectate: initialSpectate });
  const voice = useVoiceCall(tableId, userId, send);
  const router = useRouter();
  const narrow = useIsNarrow();
  const landscape = useIsLandscapePhone();
  const tableLayout = useTableLayout();
  const tablePerspective = useTablePerspective();
  const stacked = tableLayout === 'v2' && narrow && !landscape;
  const botAddCount = 3;
  const [spectating, setSpectating] = useState(initialSpectate);
  const tableColorId = useTableColorId();
  const [botGroups, setBotGroups] = useState<PublicBotGroup[]>([]);
  const [botGroupLabels, setBotGroupLabels] = useState<BotGroupLabels | null>(null);
  const [botGroupId, setBotGroupId] = useState<string | null>(null);
  const [botDifficulty, setBotDifficulty] = useState<BotDifficulty>(DEFAULT_BOT_DIFFICULTY);

  useEffect(() => {
    let cancelled = false;
    void fetchPublicBotGroupsWithLabels().then(({ groups, labels }) => {
      if (cancelled) return;
      setBotGroups(groups);
      setBotGroupLabels(labels);
      setBotGroupId((cur) => {
        if (cur && groups.some((g) => g.id === cur)) return cur;
        return groups.find((g) => g.isDefault)?.id ?? groups[0]?.id ?? null;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  function sendAddBot(opts: { seat?: number; count?: number; botGroupId?: string | null }) {
    if (!table) return;
    const chosenGroupId = opts.botGroupId !== undefined ? opts.botGroupId : botGroupId;
    if (opts.botGroupId) setBotGroupId(opts.botGroupId);
    send({
      type: 'add_bot',
      tableId,
      buyIn: table.config.buyIn,
      ...(opts.seat !== undefined ? { seat: opts.seat } : {}),
      ...(opts.count !== undefined ? { count: opts.count } : {}),
      ...(chosenGroupId ? { botGroupId: chosenGroupId } : {}),
      ...(botDifficulty ? { difficulty: botDifficulty } : {}),
    });
  }
  const [chatOpen, setChatOpen] = useState(false);
  const [dismissedWinHandId, setDismissedWinHandId] = useState<string | null>(null);
  const winModalEnabled = useShowWinModal();
  const [chatFocusRequestId, setChatFocusRequestId] = useState(0);
  const [helpOpen, setHelpOpen] = useState(false);
  const [focusedSeat, setFocusedSeat] = useState<number | null>(null);
  const playHotkeysRef = useRef<PlayHotkeyHandlers | null>(null);
  const { muted: sfxMuted, setMuted: setSfxMutedPref } = useSfxMuted();
  const autoSitSent = useRef(false);

  useTableSounds(table);

  useEffect(() => {
    if (
      lastErrorCode !== 'not_found' &&
      lastErrorCode !== 'kicked' &&
      lastErrorCode !== 'account_deleted'
    ) {
      return;
    }
    // Only leave if the error is for *this* table (guards against stale socket races).
    if (boundTableId && boundTableId !== tableId) return;
    voice.leaveVoice();
    leaveTable();
    clearTable();
    setError(null);
    const contestFallback = contestIdProp || null;
    if (contestFallback) {
      rememberStayOnContest(contestFallback);
      router.replace(`/contest/${contestFallback}?from=table`);
      return;
    }
    router.replace('/');
  }, [
    lastErrorCode,
    boundTableId,
    tableId,
    contestIdProp,
    voice.leaveVoice,
    leaveTable,
    clearTable,
    setError,
    router,
  ]);

  const mySeat = table?.players.find((p) => p.userId === userId)?.seat;
  const myPlayer = mySeat !== undefined ? table?.players[mySeat] : undefined;
  const sessionHandIdsRef = useRef<Set<string>>(new Set());
  const myStatus = myPlayer?.status;
  const currentHandId = table?.handId ?? null;

  useEffect(() => {
    if (!currentHandId) return;
    if (myStatus === 'active' || myStatus === 'allin' || myStatus === 'folded') {
      sessionHandIdsRef.current.add(currentHandId);
    }
  }, [currentHandId, myStatus]);

  /** Analysis of every hand at this table, or null when no hand was dealt to us. */
  const sessionAnalysisHref = (): string | null => {
    if (sessionHandIdsRef.current.size === 0) return null;
    return `/analysis/${encodeURIComponent(tableId)}`;
  };

  useEffect(() => {
    if (lastErrorCode !== 'room_closed') return;
    if (boundTableId && boundTableId !== tableId) return;
    if (contestIdProp || table?.tournament) return;
    const href = sessionAnalysisHref();
    if (!href) return;
    voice.leaveVoice();
    leaveTable();
    clearTable();
    setError(null);
    router.replace(href);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sessionAnalysisHref reads refs only
  }, [lastErrorCode, boundTableId, tableId, contestIdProp]);
  const isSpectating = spectating && mySeat === undefined;
  const chipBalance = useSession((s) => s.chipBalance);
  const walletChips = coerceMoney(chipBalance);
  const isTournament = Boolean(table?.tournament);
  const contestOver = Boolean(table?.tournament?.frozen);
  /** Cash rooms: free rebuy to full buy-in. Contests: bankroll-funded (partial OK). */
  const topUpAmount =
    table == null
      ? 0
      : !isTournament
        ? table.config.buyIn
        : walletChips > 0
          ? Math.min(table.config.buyIn, walletChips)
          : 0;
  const sitAtFirstOpenSeat = () => {
    if (!table || isSpectating) return false;
    const empty = table.players.find((p) => p.status === 'empty');
    if (!empty) return false;
    send({
      type: 'sit',
      tableId,
      seat: empty.seat,
      buyIn: table.config.buyIn,
    });
    return true;
  };

  useEffect(() => {
    autoSitSent.current = false;
  }, [tableId]);

  // Reset so a reconnect / manual sit can retry if the first attempt was dropped.
  useEffect(() => {
    if (connection !== 'open') autoSitSent.current = false;
  }, [connection]);

  // Server auto-sits on join_table; client only sits via explicit Sit controls.
  // (A parallel client auto-sit raced the server and produced "Seat taken" toasts.)

  const angles = useMemo(
    () => seatAnglesForHero(table?.config.maxSeats ?? 6, mySeat),
    [table?.config.maxSeats, mySeat],
  );

  useEffect(() => {
    if (mySeat !== undefined && spectating) setSpectating(false);
  }, [mySeat, spectating]);

  const {
    winBySeat,
    winLines,
    handNameBySeat,
    winningCards,
    highlightMode,
    showWinModal,
    youWon,
  } = useHandPresentation(table, userId, dismissedWinHandId, priv?.holeCards);

  useHandSummaryChat(table, winLines);
  const winPctBySeat = useRevealedWinPct(
    table?.players,
    table?.community,
    Boolean(
      table &&
        (table.street === 'payout' ||
          table.street === 'showdown' ||
          table.players.some((p) => p.holeCards)),
    ),
  );
  useEffect(() => {
    if (!isSpectating) setFocusedSeat(null);
  }, [isSpectating]);
  useEffect(() => {
    setFocusedSeat(null);
  }, [table?.handId]);
  const betweenHands = table?.street === 'waiting' || table?.street === 'payout';
  const myStack = coerceMoney(myPlayer?.stack);
  const brokeAtTable =
    !table?.tournament?.noTopUp &&
    mySeat !== undefined &&
    !!myPlayer &&
    myStack === 0 &&
    betweenHands;
  const canTopUp = brokeAtTable && topUpAmount > 0;
  const brokeNoWallet = isTournament && brokeAtTable && topUpAmount <= 0 && chipBalance !== null;
  const needChips = isTournament && brokeAtTable && topUpAmount <= 0;

  /** Cash: free table rebuy. Contest: funded from global bankroll (partial OK). */
  const doTopUp = () => {
    if (!table || mySeat === undefined || !canTopUp || topUpAmount <= 0) return;
    send({
      type: 'top_up',
      tableId,
      seat: mySeat,
      amount: topUpAmount,
    });
  };

  const canSitOut =
    !isTournament &&
    mySeat !== undefined &&
    !!myPlayer &&
    myPlayer.status !== 'empty' &&
    myPlayer.status !== 'sittingOut' &&
    !myPlayer.pendingSitOut &&
    (betweenHands ||
      myPlayer.status === 'folded' ||
      myPlayer.status === 'seated' ||
      myPlayer.status === 'active' ||
      myPlayer.status === 'allin');
  const canCancelSitOutNext =
    !isTournament &&
    mySeat !== undefined &&
    !!myPlayer?.pendingSitOut &&
    myPlayer.status !== 'sittingOut';
  /** Seat stays; you’ll be dealt starting next hand (works mid-hand while sitting out). */
  const canSitIn =
    !isTournament &&
    mySeat !== undefined &&
    myPlayer?.status === 'sittingOut' &&
    myStack > 0;
  const sitOutNextHand =
    canSitOut &&
    !betweenHands &&
    (myPlayer?.status === 'active' || myPlayer?.status === 'allin');
  const sitOutLabel = sitOutNextHand
    ? 'Sit out next hand'
    : canCancelSitOutNext
      ? 'Stay in (cancel sit-out)'
      : 'Sit out';
  const sitInLabel = betweenHands ? 'Sit in' : 'Sit in — next hand';

  const emptySeats = table?.players.filter((p) => p.status === 'empty').length ?? 0;
  const botSeats = table?.players.filter((p) => p.userId?.startsWith('bot:')).length ?? 0;
  const isHost = !!userId && table?.hostUserId === userId;
  /** Public tables get house bots from matchmaking; players add bots only on private tables. */
  const botsAllowed = table?.isPrivate === true && !isTournament;
  /** Room codes are for private tables; public seats come from matchmaking. */
  const inviteCode = table?.isPrivate === false ? null : inviteCodeProp;
  /** Hosted pre-game lobby: no felt or action dock until the host starts. */
  const inLobby = table?.lobby === true;
  const seatedPlayers = table?.players.filter((p) => p.userId) ?? [];
  const seatedHumanIds = seatedPlayers
    .filter((p) => !p.userId!.startsWith('bot:'))
    .map((p) => p.userId!);
  const canInviteFriends =
    isHost &&
    !inLobby &&
    table?.isPrivate === true &&
    !isTournament &&
    seatedPlayers.length < MAX_TABLE_SEATS;
  const [inviteSheetOpen, setInviteSheetOpen] = useState(false);
  /** Public matchmade tables deal on a timer — no Ready step. */
  const autoDeal = table?.autoDeal === true;
  const nextHandAt = autoDeal && betweenHands ? (table?.nextHandAt ?? null) : null;
  /** Humans + bots eligible for next cash hand. */
  const eligiblePlayers =
    table?.players.filter(
      (p) => p.userId && coerceMoney(p.stack) > 0 && p.status !== 'sittingOut' && p.status !== 'empty',
    ) ?? [];
  const readyCount = eligiblePlayers.filter((p) => p.ready).length;
  const myReady = !!myPlayer?.ready;
  /**
   * Seated with chips between hands → can mark ready (“Play Next Hand”).
   * Contests and cash both require Ready consensus (except frozen contests).
   */
  const canReady =
    !autoDeal &&
    !contestOver &&
    betweenHands &&
    mySeat !== undefined &&
    !!myPlayer &&
    myPlayer.status !== 'sittingOut' &&
    myPlayer.status !== 'empty' &&
    myStack > 0;
  const readyLabel = myReady ? 'Not ready' : 'Play Next Hand';

  useTableHotkeys({
    playRef: playHotkeysRef,
    chrome: {
      voiceToggle: () => {
        if (voice.inVoice) voice.leaveVoice();
        else void voice.joinVoice();
      },
      micMute: () => {
        if (voice.inVoice) voice.toggleMute();
      },
      chat: () => {
        setChatOpen(true);
        setChatFocusRequestId((n) => n + 1);
      },
      sfxMute: () => setSfxMutedPref(!sfxMuted),
      help: () => setHelpOpen((v) => !v),
      ready: () => {
        if (!canReady) return;
        send({ type: 'set_ready', tableId, ready: !myReady });
      },
      sitOut: () => {
        if ((!canSitOut && !canCancelSitOutNext) || mySeat === undefined) return;
        send({ type: 'sit_out', tableId, seat: mySeat });
      },
      sitIn: () => {
        if (!canSitIn || mySeat === undefined) return;
        send({ type: 'sit_in', tableId, seat: mySeat });
      },
      emote: () => send({ type: 'emoji', tableId, emoji: '👏' }),
      showCards: () => {
        if (table?.handId) router.push(`/analysis/${encodeURIComponent(tableId)}?hand=${encodeURIComponent(table.handId)}`);
      },
      handHistory: () => router.push(`/analysis/${encodeURIComponent(tableId)}`),
      niceHand: () => send({ type: 'chat', tableId, text: 'Nice hand' }),
      leave: () => {
        void leaveRoom();
      },
    },
  });

  /** Seated humans + eligible bots for the Actions dock ready strip. */
  const readyRosterPlayers =
    eligiblePlayers.map((p) => ({
      seat: p.seat,
      name: p.name ?? `Seat ${p.seat}`,
      userId: p.userId,
      avatarId: p.avatarId,
      avatarUrl: p.avatarUrl,
      ready: !!p.ready,
      isSelf: p.userId === userId,
      sittingOut: p.status === 'sittingOut',
    }));
  const showDockReadyRoster =
    !autoDeal && !contestOver && betweenHands && readyRosterPlayers.length > 0;
  const dockReadyHeading =
    table?.street === 'waiting' && readyCount === 0
      ? 'Players'
      : table?.street === 'waiting'
        ? 'Ready to start'
        : 'Ready for next hand';

  const onAction = (action: string, amount?: number) => {
    if (!table) return;
    if (connection !== 'open') {
      setError('Disconnected — wait for reconnect, then try again');
      return;
    }
    const ok = send({
      type: 'action',
      tableId,
      handId: table.handId,
      seq: table.actionSeq,
      action,
      amount,
    });
    if (!ok) {
      setError('Could not send action — connection lost');
    }
  };

  const leaveRoom = async (to: string = '/') => {
    const softLeave = to.startsWith('/contest/');
    if (!softLeave) {
      const ok = await confirm({
        title: 'Leave this table?',
        description:
          'Your remaining stack returns to your bankroll when you leave between hands.',
        confirmLabel: 'Leave',
        cancelLabel: 'Stay',
        tone: 'danger',
      });
      if (!ok) return false;
    }
    const dest = to === '/' ? (sessionAnalysisHref() ?? to) : to;
    voice.leaveVoice();
    leaveTable();
    clearTable();
    if (softLeave) router.replace(dest);
    else router.push(dest);
    return true;
  };

  const contestId = table?.tournament?.contestId || contestIdProp || null;
  const goToContest = () => {
    if (contestId) {
      rememberStayOnContest(contestId);
      void leaveRoom(`/contest/${contestId}?from=table`);
      return;
    }
    voice.leaveVoice();
    leaveTable();
    clearTable();
    router.push('/contests');
  };

  const isMyTurn = table?.toAct === mySeat && !!priv?.legal?.types.length && !contestOver;
  const potTotal =
    (table?.pot ?? 0) ||
    (table?.sidePots?.reduce((s, p) => s + p.amount, 0) ?? 0);
  const roundHandLabel = (() => {
    const tourney = table?.tournament;
    if (!tourney || tourney.mode !== 'rounds') return null;
    if (typeof tourney.handLimit !== 'number' || tourney.handLimit <= 0) return null;
    const limit = tourney.handLimit;
    const done = Math.max(0, tourney.handsPlayed ?? 0);
    const street = table?.street;
    const current =
      street === 'payout' || street === 'showdown' || tourney.frozen
        ? Math.min(Math.max(done, 1), limit)
        : Math.min(done + 1, limit);
    return `Hand ${current}/${limit}`;
  })();

  if (!table && lastErrorCode === 'not_found') {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-muted">
          {contestIdProp
            ? 'Table closed — opening contest results…'
            : 'Table not found — returning home…'}
        </p>
      </div>
    );
  }

  if (!table && lastErrorCode === 'bad_auth') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-primary">Session expired</p>
        <p className="max-w-sm text-sm text-muted">
          {lastError ?? 'Sign in again, then reopen the table.'}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" onClick={() => window.location.reload()}>
            Retry
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.push('/')}>
            Back to lobby
          </Button>
        </div>
      </div>
    );
  }

  if (!table && (connection === 'connecting' || connection === 'open')) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <PageSkeleton
          variant="compact"
          label={connection === 'connecting' ? 'Connecting…' : 'Loading table…'}
        />
      </div>
    );
  }

  if (!table && connection === 'closed') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-primary">Can&apos;t reach the table</p>
        <p className="max-w-sm text-sm text-muted">
          The connection closed before table data arrived. Check that the server is running, then
          try again.
        </p>
        <Button type="button" onClick={() => router.push('/')}>
          Back to lobby
        </Button>
      </div>
    );
  }

  if (!table) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-muted">Syncing table…</p>
      </div>
    );
  }

  const mobileOverflowItems: OverflowItem[] = [];
  if (narrow) {
    if (inviteCode) {
      mobileOverflowItems.push({
        id: 'copy-link',
        label: canNativeShare() ? `Share · ${inviteCode}` : `Copy link · ${inviteCode}`,
        onClick: () => {
          void shareOrCopy({
            title: 'POKR table',
            text: buildTableJoinShareText(tableId, inviteCode),
            url: buildTableJoinLink(tableId, inviteCode),
          });
        },
        tone: 'accent',
      });
    }
    if (canInviteFriends) {
      mobileOverflowItems.push({
        id: 'invite-friends',
        label: 'Invite friends',
        onClick: () => setInviteSheetOpen(true),
        tone: 'accent',
      });
    }
    mobileOverflowItems.push({
      id: 'chat',
      label: 'Chat',
      onClick: () => setChatOpen(true),
      tone: 'accent',
    });
    if (contestOver) {
      mobileOverflowItems.push({
        id: 'contest-results',
        label: 'Contest results',
        onClick: goToContest,
        tone: 'accent',
      });
    }
    if (!isSpectating && botsAllowed && emptySeats > 0) {
      mobileOverflowItems.push(
        {
          id: 'add-bot',
          label: '+ Bot',
          onClick: () =>
            sendAddBot({
              count: Math.min(Math.max(1, botAddCount), emptySeats),
            }),
        },
        {
          id: 'fill',
          label: 'Fill empty seats',
          onClick: () => sendAddBot({ count: emptySeats }),
        },
      );
    }
    if (!isSpectating && botsAllowed && botSeats > 0) {
      mobileOverflowItems.push({
        id: 'remove-bots',
        label: 'Remove bots',
        onClick: () => send({ type: 'remove_all_bots', tableId }),
        tone: 'danger',
      });
    }
    if (canSitOut || canCancelSitOutNext) {
      mobileOverflowItems.push({
        id: 'sit-out',
        label: sitOutLabel,
        onClick: () => send({ type: 'sit_out', tableId, seat: mySeat! }),
      });
    }
    if (canSitIn) {
      mobileOverflowItems.push({
        id: 'sit-in',
        label: sitInLabel,
        onClick: () => send({ type: 'sit_in', tableId, seat: mySeat! }),
        tone: 'accent',
      });
    }
    if (canTopUp) {
      mobileOverflowItems.push({
        id: 'top-up',
        label: topUpAmount < (table?.config.buyIn ?? 0) ? `Top up ${formatMoneyAmount(topUpAmount)}` : 'Top up',
        onClick: doTopUp,
        tone: 'gold',
      });
    } else if (brokeNoWallet) {
      mobileOverflowItems.push({
        id: 'need-chips',
        label: 'Need chips — Profile',
        onClick: () => {
          void leaveRoom('/profile');
        },
        tone: 'gold',
      });
    }
    mobileOverflowItems.push({
      id: 'leave',
      label: 'Leave table',
      onClick: () => {
        void leaveRoom();
      },
      tone: 'danger',
    });
  }

  const actionControls = (
        <ActionControls
          onAction={onAction}
          spectating={isSpectating}
          bare
          connection={connection}
          onViewContest={contestOver ? goToContest : undefined}
          playHotkeysRef={playHotkeysRef}
          tableTools={{
            canReady,
            readyLabel,
            isReady: myReady,
            readyCount,
            readyTotal: eligiblePlayers.length,
            readyPlayers: showDockReadyRoster ? readyRosterPlayers : undefined,
            readyHeading: dockReadyHeading,
            onReady: () => send({ type: 'set_ready', tableId, ready: !myReady }),
            nextHandAt,
            canSitOut,
            canCancelSitOut: canCancelSitOutNext,
            sitOutLabel,
            sitOutTitle: sitOutNextHand
              ? 'Finish this hand, then skip until you sit back in'
              : canCancelSitOutNext
                ? 'You will keep playing after this hand'
                : 'Skip the next hand(s) — sit back in when ready',
            onSitOut: () => send({ type: 'sit_out', tableId, seat: mySeat! }),
            canSitIn,
            sitInLabel,
            onSitIn: () => send({ type: 'sit_in', tableId, seat: mySeat! }),
            canTopUp,
            topUpLabel:
              table && topUpAmount < table.config.buyIn
                ? `Top up ${formatMoneyAmount(topUpAmount)}`
                : 'Top up',
            onTopUp: doTopUp,
            needChips: brokeNoWallet,
            onNeedChips: () => {
              void leaveRoom('/profile');
            },
            canSitAndPlay: isSpectating,
            onSitAndPlay: () => {
              setSpectating(false);
              if (!sitAtFirstOpenSeat()) autoSitSent.current = false;
              else autoSitSent.current = true;
            },
            canAddBot: !isSpectating && botsAllowed && emptySeats > 0,
            onAddBot: () =>
              sendAddBot({
                count: Math.min(Math.max(1, botAddCount), emptySeats),
              }),
            onFillBots: () => sendAddBot({ count: emptySeats }),
            canRemoveBots: !isSpectating && botsAllowed && botSeats > 0,
            onRemoveBots: () => send({ type: 'remove_all_bots', tableId }),
            botGroups: botsAllowed
              ? botGroups.map((g) => ({ id: g.id, name: g.name }))
              : undefined,
            botGroupId,
            onBotGroupChange: botsAllowed ? setBotGroupId : undefined,
          }}
        />
  );

  return (
    <TableShell
      feltChrome
      lobbyMode={inLobby}
      tableColorId={tableColorId}
      onSend={(text) => send({ type: 'chat', tableId, text })}
      onEmoji={(emoji) => send({ type: 'emoji', tableId, emoji })}
      chatOpen={chatOpen}
      onChatOpenChange={setChatOpen}
      chatFocusRequestId={chatFocusRequestId}
      actionsExpanded={
        !!isMyTurn ||
        contestOver ||
        canReady ||
        canSitIn ||
        isSpectating ||
        showDockReadyRoster ||
        nextHandAt != null
      }
      actions={inLobby ? undefined : actionControls}
      voice={
        <VoiceCallBar
          compact
          inVoice={voice.inVoice}
          state={voice.state}
          muted={voice.muted}
          peers={voice.peers}
          error={voice.error}
          onJoinVoice={voice.joinVoice}
          onLeave={voice.leaveVoice}
          onToggleMute={voice.toggleMute}
        />
      }
    >
      <div className="flex min-h-0 flex-1 flex-col">
        <TableLiveAnnouncer />
        {/* Cohesive play chrome: brand + room tools (hidden in redesigned waiting lobby) */}
        {!inLobby ? (
          <FeltTopBar
            mode={
              contestOver
                ? `${table.name ?? 'Table'} · Completed`
                : connection === 'open'
                  ? (table.name ?? 'Table')
                  : connection === 'connecting'
                    ? `${table.name ?? 'Table'} · Reconnecting`
                    : `${table.name ?? 'Table'} · Disconnected`
            }
            blinds={`Blinds ${table.config.smallBlind} / ${table.config.bigBlind}`}
            handLabel={roundHandLabel}
            badge={isSpectating ? 'Spectating' : null}
            onLeave={() => void leaveRoom()}
            onChat={() => {
              setChatOpen(true);
              setChatFocusRequestId((n) => n + 1);
            }}
            trailing={
              narrow ? (
                <>
                  {inviteCode ? (
                    <CopyRoomLink tableId={tableId} inviteCode={inviteCode} compact />
                  ) : null}
                  <StreamingModeButton
                    applies={Boolean(table.isPrivate) && !table.tournament && !table.autoDeal}
                  />
                  <TableSoundMuteButton />
                  <TableSettingsButton />
                  <HowToPlayHelp open={helpOpen} onOpenChange={setHelpOpen} />
                  <TableOverflowMenu items={mobileOverflowItems} />
                </>
              ) : (
                <>
                  {inviteCode ? <CopyRoomLink tableId={tableId} inviteCode={inviteCode} /> : null}
                  {canInviteFriends ? (
                    <Button type="button" variant="chrome" onClick={() => setInviteSheetOpen(true)}>
                      Invite friends
                    </Button>
                  ) : null}
                  <VoiceCallBar
                    inVoice={voice.inVoice}
                    state={voice.state}
                    muted={voice.muted}
                    peers={voice.peers}
                    error={voice.error}
                    onJoinVoice={voice.joinVoice}
                    onLeave={voice.leaveVoice}
                    onToggleMute={voice.toggleMute}
                  />
                  <StreamingModeButton
                    applies={Boolean(table.isPrivate) && !table.tournament && !table.autoDeal}
                  />
                  <TableSoundMuteButton />
                  <TableSettingsButton />
                  <HowToPlayHelp open={helpOpen} onOpenChange={setHelpOpen} />
                </>
              )
            }
          />
        ) : null}

        {table?.tournament && (
          <div
            className={`${inLobby ? '' : 'felt-tournament-strip '}mb-2 flex flex-wrap items-center gap-2 px-3 text-on-chrome [--on-chrome:255_255_255]`}
          >
            <StatusChip tone="neutral">
              {table.tournament.mode === 'rounds' ? 'Rounds' : 'Knockout'}
              {table.tournament.frozen ? ' · Completed' : ''}
            </StatusChip>
            {table.tournament.mode === 'rounds' &&
            typeof table.tournament.handLimit === 'number' &&
            table.tournament.handLimit > 0 ? (
              <StatusChip tone="brass" className="tabular-nums">
                {(() => {
                  const limit = table.tournament.handLimit!;
                  const done = Math.max(0, table.tournament.handsPlayed ?? 0);
                  const street = table.street;
                  // Payout already counted this hand; live streets / idle = next or current index.
                  const current =
                    street === 'payout' || street === 'showdown' || table.tournament.frozen
                      ? Math.min(Math.max(done, 1), limit)
                      : Math.min(done + 1, limit);
                  return `Hand ${current}/${limit}`;
                })()}
              </StatusChip>
            ) : null}
            <span className="text-xs text-white/75">
              Blinds {table.config.smallBlind}/{table.config.bigBlind}
              {table.tournament.noTopUp ? ' · no rebuy' : ' · top-ups on'}
            </span>
            {contestOver ? (
              <Button
                type="button"
                variant="chromeActive"
                onClick={goToContest}
                className="px-3 py-1 text-[10px]"
              >
                Contest results
              </Button>
            ) : null}
          </div>
        )}

        {contestOver ? (
          <div className="relative z-40 mx-auto mb-2 w-full max-w-md shrink-0 px-2">
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-white/15 bg-chrome/95 px-4 py-3 text-center shadow-[0_12px_32px_rgb(0_0_0/0.4)] sm:flex-row sm:justify-between sm:text-left">
              <div className="min-w-0">
                <p className="font-display text-sm font-bold uppercase tracking-wider text-white">
                  Contest complete
                </p>
                <p className="mt-0.5 text-xs text-white/75">
                  See placements and prizes on the contest page.
                </p>
              </div>
              <Button
                type="button"
                onClick={goToContest}
                className="min-h-10 shrink-0 px-5 text-xs font-display font-bold uppercase tracking-wide"
              >
                View results
              </Button>
            </div>
          </div>
        ) : null}

        {inLobby ? (
          <TableLobby
            table={table}
            userId={userId}
            inviteCode={inviteCode ?? null}
            botGroups={botGroups}
            botGroupLabels={botGroupLabels}
            botGroupId={botGroupId}
            onBotGroupChange={setBotGroupId}
            onAddBot={(seat) => sendAddBot({ seat })}
            onFillBots={() => sendAddBot({ count: emptySeats })}
            onRemoveBot={(seat) => send({ type: 'remove_bot', tableId, seat })}
            onSetSeats={(maxSeats) => send({ type: 'set_table_seats', tableId, maxSeats })}
            onStart={() => send({ type: 'start_game', tableId })}
            onCancelStart={() => send({ type: 'cancel_start', tableId })}
            botDifficulty={botDifficulty}
            onBotDifficultyChange={setBotDifficulty}
            onLeave={() => void leaveRoom()}
            isSpectating={isSpectating}
            voiceControl={
              <VoiceCallBar
                inVoice={voice.inVoice}
                state={voice.state}
                muted={voice.muted}
                peers={voice.peers}
                error={voice.error}
                onJoinVoice={voice.joinVoice}
                onLeave={voice.leaveVoice}
                onToggleMute={voice.toggleMute}
              />
            }
            soundControl={
              <>
                <StreamingModeButton
                  applies={Boolean(table.isPrivate) && !table.tournament && !table.autoDeal}
                />
                <TableSoundMuteButton />
                <TableSettingsButton />
              </>
            }
            helpControl={<HowToPlayHelp open={helpOpen} onOpenChange={setHelpOpen} />}
            desktopChat={
              <ChatPanel
                onSend={(text) => send({ type: 'chat', tableId, text })}
                onEmoji={(emoji) => send({ type: 'emoji', tableId, emoji })}
                emptyHint="Drop a reaction or say hi."
                focusRequestId={chatFocusRequestId}
              />
            }
            onOpenMobileChat={() => setChatOpen(true)}
          />
        ) : (
        <div className="play-table-stage">
          <div className="relative min-h-0 min-w-0 flex-1">
          <Table3dStage perspective={tablePerspective} stacked={stacked} narrow={narrow}>
          {stacked && table ? (
            <StackedTableLayout
              table={table}
              priv={priv}
              userId={userId}
              spectating={isSpectating}
              potTotal={potTotal}
              highlightMode={highlightMode}
              winningCards={winningCards}
              canSit={!isSpectating && !isTournament}
              focusedSeat={focusedSeat}
              onFocusSeat={setFocusedSeat}
              winPctBySeat={winPctBySeat}
              perspective={tablePerspective}
              onSit={(seat) => {
                send({
                  type: 'sit',
                  tableId,
                  seat,
                  buyIn: table.config.buyIn,
                });
              }}
            />
          ) : (
            <>
          <ShuffleDeckOverlay handId={table?.handId} street={table?.street} />

          <div
            className={`absolute left-1/2 z-10 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-1.5 ${
              landscape ? 'top-[40%]' : narrow ? 'top-[36%]' : 'top-[44%]'
            }`}
          >
            <DealerPotZone
              amount={Math.max(potTotal, table?.pot ?? 0)}
              sidePotCount={table?.sidePots?.length ?? 0}
            />
            <CommunityBoard
              cards={table?.community ?? []}
              handId={table?.handId}
              cardSize="sm"
              compact={narrow}
              landscape={landscape}
              highlightMode={highlightMode}
              winningCards={winningCards}
              street={table?.street}
            />
            {(table?.community.length ?? 0) > 0 && streetCaption(table?.street) ? (
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/70">
                {streetCaption(table?.street)}
              </p>
            ) : null}
          </div>

          {table?.players.map((p) => {
            const win = winBySeat.get(p.seat);
            return (
              <SeatView
                key={p.seat}
                player={p}
                angle={angles[p.seat] ?? 90}
                isToAct={table.toAct === p.seat}
                isSelf={p.userId === userId}
                isWinner={table.street === 'payout' && !!win}
                winAmount={win?.amount}
                handName={
                  table.street === 'payout' || table.street === 'showdown'
                    ? handNameBySeat.get(p.seat) ?? null
                    : null
                }
                handId={table.handId}
                myCards={p.seat === mySeat ? priv?.holeCards ?? null : null}
                winningCards={highlightMode ? winningCards : null}
                turnEndsAt={table.toAct === p.seat ? table.turnEndsAt : null}
                turnTotalMs={table.config.turnTimeMs}
                canManageBots={!isSpectating && botsAllowed}
                spectating={isSpectating}
                compact={narrow}
                landscape={landscape}
                isDealer={table.dealerButton === p.seat}
                showReady={betweenHands && !autoDeal && !contestOver && !!p.ready}
                canKick={
                  p.status !== 'empty' &&
                  !!p.userId &&
                  p.userId !== userId &&
                  betweenHands &&
                  !isTournament &&
                  ((botsAllowed && p.userId.startsWith('bot:')) || (isHost && !p.ready))
                }
                botGroups={
                  botsAllowed
                    ? botGroups.map((g) => ({ id: g.id, name: g.name }))
                    : undefined
                }
                selectedBotGroupId={botGroupId}
                winPct={
                  p.holeCards && winPctBySeat.has(p.seat) ? winPctBySeat.get(p.seat)! : null
                }
                focused={isSpectating && focusedSeat === p.seat}
                onFocus={
                  isSpectating && p.status !== 'empty'
                    ? () => setFocusedSeat(p.seat)
                    : undefined
                }
                onSit={
                  isTournament
                    ? undefined
                    : () => {
                        if (!table || isSpectating) return;
                        send({
                          type: 'sit',
                          tableId,
                          seat: p.seat,
                          buyIn: table.config.buyIn,
                        });
                      }
                }
                onAddBot={
                  botsAllowed
                    ? (groupId) => sendAddBot({ seat: p.seat, botGroupId: groupId })
                    : undefined
                }
                onRemoveBot={
                  botsAllowed
                    ? () => send({ type: 'remove_bot', tableId, seat: p.seat })
                    : undefined
                }
                onKick={() => {
                  if (p.userId?.startsWith('bot:')) {
                    send({ type: 'remove_bot', tableId, seat: p.seat });
                  } else {
                    send({ type: 'kick_player', tableId, seat: p.seat });
                  }
                }}
              />
            );
          })}
            </>
          )}
          </Table3dStage>
          </div>

        </div>
        )}

      </div>

          {canInviteFriends ? (
            <TableInviteSheet
              open={inviteSheetOpen}
              onClose={() => setInviteSheetOpen(false)}
              tableId={tableId}
              seatedUserIds={seatedHumanIds}
              seatedCount={seatedPlayers.length}
            />
          ) : null}

          {winModalEnabled && showWinModal && !inLobby && (
            <WinHandModal
              youWon={youWon}
              canStartNext={canReady}
              readyCount={readyCount}
              readyTotal={eligiblePlayers.length}
              isReady={myReady}
              readyPlayers={autoDeal || contestOver ? undefined : readyRosterPlayers}
              nextHandAt={nextHandAt}
              canTopUp={canTopUp}
              canSitOut={canSitOut}
              canSitIn={canSitIn}
              isTournament={isTournament}
              needChips={needChips}
              winners={winLines}
              onNextHand={() => {
                send({ type: 'set_ready', tableId, ready: !myReady });
              }}
              onTopUp={doTopUp}
              onSitOut={() => {
                if (mySeat === undefined) return;
                send({ type: 'sit_out', tableId, seat: mySeat });
              }}
              onSitIn={() => {
                if (mySeat === undefined) return;
                send({ type: 'sit_in', tableId, seat: mySeat });
              }}
              onNeedChips={() => {
                void leaveRoom('/profile');
              }}
              onDismiss={() => setDismissedWinHandId(table.handId)}
            />
          )}
    </TableShell>
  );
}
