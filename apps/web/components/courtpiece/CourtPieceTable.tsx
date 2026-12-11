'use client';
import { Button } from '@/components/ui';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type {
  CourtpieceBotDifficulty,
  CourtpieceMatchLength,
  CourtpiecePlayerView,
  CourtpieceRulesPatch,
  CourtpieceRulesVariant,
  CourtpieceSuit,
} from '@poker/protocol';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { TextField } from '@/components/ui';
import { useSfxMuted } from '@/lib/useSfxMuted';
import { fetchCourtpieceChat } from '@/lib/api';
import { fetchCourtpieceStats, swapCourtpiecePartners, updateCourtpieceRules } from '@/lib/api/courtpiece';
import { cn } from '@/lib/cn';
import { buildCourtpieceJoinLink, buildCourtpieceJoinShareText } from '@/lib/courtpieceLink';
import { shareOrCopy } from '@/lib/share';
import {
  BOT_DIFFICULTIES,
  CP_SUITS,
  DIFFICULTY_LABEL,
  HOST_VARIANTS,
  MATCH_LENGTHS,
  MATCH_LENGTH_SHORT,
  STAKE_OPTIONS,
  SUIT_NAME,
  SUIT_SYMBOL,
  TEAM_NAME,
  TRICKS_TO_WIN_DEAL,
  TURN_OPTIONS,
  countBySuit,
  courtText,
  currentTrickNumber,
  dealGoalText,
  formatChips,
  isCourt,
  isRedSuit,
  matchLengthText,
  mustFollowSuit,
  rankLabel,
  recordDeal,
  seatPosition,
  sortHandCodes,
  teamOfSeat,
  teamTricks,
  turnLabel,
  turnTimeText,
  variantLabel,
  type CpTeam,
  type DealRecord,
  type SeatPosition,
} from '@/lib/courtpieceUi';
import { useSession } from '@/lib/store';
import { useCourtpieceSocket } from '@/lib/ws';
import { CpCard, CpCardBack } from './CpCard';
import { CpHandFan } from './CpHandFan';
import { DealResultDialog, HowToPlayDialog, MatchOverDialog, useSecondsLeft } from './CpDialogs';
import s from './courtpiece.module.css';

type LastTrick = { plays: { seat: number; card: string | null }[]; winnerSeat: number };
type SideTab = 'score' | 'chat' | 'rules';

const POS_SLOT: Record<SeatPosition, string> = {
  bottom: s.slotBottom,
  top: s.slotTop,
  left: s.slotLeft,
  right: s.slotRight,
};

function displayName(p: CourtpiecePlayerView | undefined, mySeat: number | null): string {
  if (!p) return 'Open seat';
  const base = p.name ?? `Seat ${p.seat + 1}`;
  return p.seat === mySeat ? `${base} (you)` : base;
}

/** Server system lines still say NS / EW; the redesign names the teams Gold / Teal. */
function teamifySystemText(text: string): string {
  return text.replace(/\bNS\b/g, 'Gold').replace(/\bEW\b/g, 'Teal');
}

export function CourtPieceTable({
  courtpieceId,
  inviteCode,
  initialSpectate = false,
  autostart = false,
}: {
  courtpieceId: string;
  inviteCode?: string | null;
  initialSpectate?: boolean;
  /** Quick play: ready up (and fill empty seats with bots) as soon as we're seated. */
  autostart?: boolean;
}) {
  const router = useRouter();
  const userId = useSession((st) => st.userId);
  const sessionToken = useSession((st) => st.sessionToken);
  const connection = useSession((st) => st.connection);
  const board = useSession((st) => st.courtpiece);
  const you = useSession((st) => st.courtpieceYou);
  const lastError = useSession((st) => st.lastError);
  const lastErrorCode = useSession((st) => st.lastErrorCode);
  const boundId = useSession((st) => st.boundCourtpieceId);
  const setError = useSession((st) => st.setError);
  const clearCourtpiece = useSession((st) => st.clearCourtpiece);
  const pushChat = useSession((st) => st.pushChat);
  const chat = useSession((st) => st.chat);
  const [spectating, setSpectating] = useState(initialSpectate);
  const { send, leaveCourtpiece } = useCourtpieceSocket(courtpieceId, { spectate: spectating });
  const { muted, setMuted } = useSfxMuted();

  const [sideTab, setSideTab] = useState<SideTab>('score');
  const [sideOpen, setSideOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const [deals, setDeals] = useState<DealRecord[]>([]);
  const [dealDismissed, setDealDismissed] = useState<number | null>(null);
  const [matchDismissed, setMatchDismissed] = useState(false);
  const [lastTrick, setLastTrick] = useState<LastTrick | null>(null);
  const [trickToast, setTrickToast] = useState<string | null>(null);
  const [raised, setRaised] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const prevRef = useRef<{ trick: { seat: number; card: string }[]; perSeat: number[]; hand: number } | null>(
    null,
  );
  const myLastPlay = useRef<string | null>(null);

  /* chat backlog */
  useEffect(() => {
    let cancelled = false;
    void fetchCourtpieceChat(courtpieceId, sessionToken ? { sessionToken } : undefined)
      .then((data) => {
        if (cancelled || !data.messages?.length) return;
        if (useSession.getState().chat.length > 0) return;
        for (const line of data.messages) {
          pushChat({ userId: line.userId, name: line.name, text: line.text, at: line.at });
        }
      })
      .catch(() => {
        /* optional */
      });
    return () => {
      cancelled = true;
    };
  }, [courtpieceId, sessionToken, pushChat]);

  /* board gone → home */
  useEffect(() => {
    if (lastErrorCode !== 'not_found' && lastErrorCode !== 'kicked' && lastErrorCode !== 'account_deleted') return;
    if (boundId && boundId !== courtpieceId) return;
    leaveCourtpiece();
    clearCourtpiece();
    setError(null);
    router.replace('/court-piece');
  }, [lastErrorCode, boundId, courtpieceId, leaveCourtpiece, clearCourtpiece, setError, router]);

  const seats = useMemo<CourtpiecePlayerView[]>(() => {
    const bySeat = new Map((board?.seats ?? []).map((p) => [p.seat, p]));
    return Array.from(
      { length: 4 },
      (_, seat) =>
        bySeat.get(seat) ?? {
          seat,
          userId: null,
          name: null,
          isBot: false,
          ready: false,
          cardCount: 0,
          tricksThisHand: 0,
          team: teamOfSeat(seat),
        },
    );
  }, [board]);

  const mySeat = you?.seat ?? seats.find((p) => p.userId && p.userId === userId)?.seat ?? null;
  const myPlayer = mySeat !== null ? seats[mySeat] : undefined;
  const myTeam: CpTeam | null = mySeat !== null ? teamOfSeat(mySeat) : null;
  const isHost = Boolean(board && userId && board.hostUserId === userId);
  const status = board?.status ?? 'waiting';
  const phase = board?.phase ?? 'lobby';
  const waiting = status === 'waiting';
  const finished = status === 'finished';
  const betweenHands = phase === 'between_hands';
  const isMyTurn = status === 'playing' && board?.toAct != null && board.toAct === mySeat;
  const choosingTrump = phase === 'choosing_trump';
  const iCallTrump = choosingTrump && isMyTurn;
  const canPlay = phase === 'playing' && isMyTurn;
  const hand = useMemo(() => sortHandCodes(you?.hand ?? []), [you?.hand]);
  const legalList = you?.legal ?? [];
  const legal = useMemo(() => new Set(legalList), [legalList]);
  const tricks = useMemo(() => teamTricks(seats), [seats]);
  const pile = board?.pile ?? 0;
  const trickNo = currentTrickNumber(tricks, phase, pile);
  const displayCode = inviteCode || board?.inviteCode || '';
  const humans = seats.filter((p) => p.userId && !p.isBot);
  const readyHumans = humans.filter((p) => p.ready);
  const emptySeats = seats.filter((p) => !p.userId);
  const seatedCount = 4 - emptySeats.length;
  const secondsLeft = useSecondsLeft(
    phase === 'playing' || phase === 'choosing_trump' ? board?.turnEndsAt ?? null : null,
  );
  const trump = board?.trump ?? null;
  const followSuit = canPlay ? mustFollowSuit(hand, legalList, board?.currentTrick ?? []) : null;
  const playableCount = canPlay ? (legal.size === 0 ? hand.length : legal.size) : 0;

  /* record deals + last trick from successive snapshots */
  useEffect(() => {
    if (!board) return;
    const perSeat = seats.map((p) => p.tricksThisHand);
    const prev = prevRef.current;
    if (prev && prev.hand === board.handNumber) {
      const before = prev.perSeat.reduce((a, b) => a + b, 0);
      const after = perSeat.reduce((a, b) => a + b, 0);
      if (after === before + 1) {
        const winnerSeat = perSeat.findIndex((n, i) => n > (prev.perSeat[i] ?? 0));
        const known = new Map(prev.trick.map((p) => [p.seat, p.card]));
        if (mySeat !== null && !known.has(mySeat) && myLastPlay.current) known.set(mySeat, myLastPlay.current);
        const leader = prev.trick[0]?.seat ?? (winnerSeat >= 0 ? winnerSeat : 0);
        const plays = Array.from({ length: 4 }, (_, i) => {
          const seat = (leader + i) % 4;
          return { seat, card: known.get(seat) ?? null };
        });
        if (winnerSeat >= 0) {
          setLastTrick({ plays, winnerSeat });
          const w = seats[winnerSeat];
          if (board.lastTrick === undefined) {
            setTrickToast(
              `${w?.seat === mySeat ? 'You' : (w?.name ?? `Seat ${winnerSeat + 1}`)} won trick ${after} · Team ${
                TEAM_NAME[teamOfSeat(winnerSeat)]
              }`,
            );
          }
        }
      }
    } else if (prev && prev.hand !== board.handNumber) {
      setLastTrick(null);
    }
    prevRef.current = { trick: board.currentTrick.map((p) => ({ ...p })), perSeat, hand: board.handNumber };

    if ((betweenHands || finished) && board.lastHand) {
      const caller = board.trumpSetter;
      setDeals((h) =>
        recordDeal(h, {
          handNumber: board.handNumber,
          trump: board.trump ?? null,
          callerSeat: caller,
          callerName: caller != null ? (seats[caller]?.name ?? null) : null,
          tricks: [board.lastHand!.tricks[0], board.lastHand!.tricks[1]],
          winningTeam: board.lastHand!.winningTeam,
          handsAwarded: board.lastHand!.handsAwarded,
          court: isCourt(board.lastHand!.tricks),
        }),
      );
    }
  }, [board, seats, mySeat, betweenHands, finished]);

  /* server last trick → toast (2 in a row / pile / plain) */
  const srvLast = board?.lastTrick ?? null;
  const lastTrickKey = srvLast
    ? `${board?.handNumber}:${srvLast.winner}:${srvLast.plays.map((p) => p.card).join('')}`
    : '';
  const trickKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!board) return;
    const prevKey = trickKeyRef.current;
    trickKeyRef.current = lastTrickKey;
    if (prevKey === null || !srvLast || prevKey === lastTrickKey) return;
    const w = srvLast.winner;
    const who = w === mySeat ? 'You' : (seats[w]?.name ?? `Seat ${w + 1}`);
    const card = srvLast.plays.find((p) => p.seat === w)?.card ?? '';
    const cardTxt = card ? `${rankLabel(card[0]!.toUpperCase())}${SUIT_SYMBOL[card[1]!.toLowerCase() as CourtpieceSuit]}` : '';
    const team = TEAM_NAME[teamOfSeat(w)];
    if (board.rulesVariant === 'double_sir') {
      if (srvLast.collected >= 2) {
        setTrickToast(`${who} ${w === mySeat ? 'win' : 'wins'} with ${cardTxt} — 2 in a row! Team ${team} collects ${srvLast.collected} tricks`);
      } else if (srvLast.collected === 1) {
        setTrickToast(`${who} ${w === mySeat ? 'take' : 'takes'} the last trick · Team ${team} collects 1`);
      } else {
        const waiting = board.pile ?? 0;
        setTrickToast(`${who} ${w === mySeat ? 'win' : 'wins'} with ${cardTxt} · ${waiting} trick${waiting === 1 ? '' : 's'} waiting in the middle`);
      }
    } else {
      const done = seats.reduce((a, p) => a + p.tricksThisHand, 0);
      setTrickToast(`${who} won trick ${Math.max(1, done)} with ${cardTxt} · Team ${team}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastTrickKey, board != null]);

  /* career courts for the court dialog */
  const [careerCourts, setCareerCourts] = useState<number | null>(null);
  useEffect(() => {
    if (!sessionToken) return;
    let cancelled = false;
    fetchCourtpieceStats(sessionToken)
      .then((st) => {
        if (!cancelled) setCareerCourts(st.courts);
      })
      .catch(() => {
        /* optional */
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  useEffect(() => {
    if (!trickToast) return;
    const id = window.setTimeout(() => setTrickToast(null), 2800);
    return () => window.clearTimeout(id);
  }, [trickToast]);

  useEffect(() => {
    if (!finished) setMatchDismissed(false);
  }, [finished]);

  useEffect(() => {
    if (status === 'waiting') setDeals([]);
  }, [status]);

  /* `?` opens How to play */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === '?') {
        e.preventDefault();
        setHowOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const leaveRoom = useCallback(
    (to = '/court-piece') => {
      leaveCourtpiece();
      clearCourtpiece();
      setError(null);
      router.push(to);
    },
    [leaveCourtpiece, clearCourtpiece, setError, router],
  );

  const sitAt = (seat: number) => {
    setSpectating(false);
    send({ type: 'courtpiece_sit', courtpieceId, seat });
  };
  const addBot = (seat?: number) => send({ type: 'courtpiece_add_bot', courtpieceId, ...(seat != null ? { seat } : {}) });
  const removeBot = (seat: number) => send({ type: 'courtpiece_remove_bot', courtpieceId, seat });
  const setReady = (ready: boolean) => send({ type: 'courtpiece_set_ready', courtpieceId, ready });
  const toggleReady = () => setReady(!myPlayer?.ready);
  const chooseTrump = (suit: CourtpieceSuit) => {
    if (!board) return;
    send({ type: 'courtpiece_set_trump', courtpieceId, suit, seq: board.seq });
  };
  const playCard = (card: string) => {
    if (!board || !canPlay) return;
    if (legal.size > 0 && !legal.has(card)) return;
    myLastPlay.current = card;
    send({ type: 'courtpiece_play', courtpieceId, card, seq: board.seq });
  };
  const startGame = () => {
    if (isHost) for (const p of emptySeats) addBot(p.seat);
    if (!myPlayer?.ready) setReady(true);
  };
  const autostarted = useRef(false);
  useEffect(() => {
    if (!autostart || autostarted.current || !board || !waiting || mySeat === null || !myPlayer) return;
    autostarted.current = true;
    if (isHost) {
      for (const p of seats) if (!p.userId) send({ type: 'courtpiece_add_bot', courtpieceId, seat: p.seat });
    }
    if (!myPlayer.ready) send({ type: 'courtpiece_set_ready', courtpieceId, ready: true });
  }, [autostart, board, waiting, mySeat, myPlayer, isHost, seats, send, courtpieceId]);

  const copyCode = async () => {
    if (!displayCode) return;
    try {
      await navigator.clipboard.writeText(buildCourtpieceJoinShareText(courtpieceId, displayCode));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore */
    }
  };
  const shareLink = async () => {
    if (!displayCode) return;
    const url = buildCourtpieceJoinLink(courtpieceId, displayCode);
    const text = buildCourtpieceJoinShareText(courtpieceId, displayCode);
    const result = await shareOrCopy({ title: 'POKR Court Piece', text, url });
    if (result === 'copied') {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    }
  };

  /* ---------- status screens ---------- */
  if (lastErrorCode === 'not_found' || lastErrorCode === 'kicked') {
    return (
      <div className={cn(s.root, s.center, 'bg-chrome text-on-chrome [--on-chrome:255_255_255]')}>
        <p>This table is gone.</p>
        <Button variant="unstyled" type="button" className="btn-primary" onClick={() => router.push('/court-piece')}>
          Back to Court Piece
        </Button>
      </div>
    );
  }
  if (!board && (lastErrorCode === 'bad_auth' || connection === 'closed')) {
    return (
      <div className={cn(s.root, s.center, 'bg-chrome text-on-chrome [--on-chrome:255_255_255]')}>
        <p>{lastErrorCode === 'bad_auth' ? 'Session expired' : "Can't reach the table"}</p>
        <div style={{ display: 'flex', gap: 10 }}>
          <Button variant="unstyled" type="button" className="btn-primary" onClick={() => window.location.reload()}>
            Retry
          </Button>
          <Button variant="unstyled" type="button" className="btn-ghost" onClick={() => router.push('/court-piece')}>
            Back to Court Piece
          </Button>
        </div>
      </div>
    );
  }
  if (!board) {
    return (
      <div className={cn(s.root, s.center, 'bg-chrome text-on-chrome [--on-chrome:255_255_255]')}>
        <p style={{ opacity: 0.75 }}>{connection === 'open' ? 'Syncing table…' : 'Connecting…'}</p>
      </div>
    );
  }

  const variant = board.rulesVariant;
  const doubleSir = variant === 'double_sir';
  const caller = board.trumpSetter != null ? seats[board.trumpSetter] : undefined;
  const allDeals: DealRecord[] = board.deals
    ? board.deals.map((d) => ({
        handNumber: d.handNumber,
        trump: d.trump,
        callerSeat: d.callerSeat,
        callerName: d.callerSeat != null ? (seats[d.callerSeat]?.name ?? null) : null,
        tricks: [d.tricks[0], d.tricks[1]],
        winningTeam: d.winningTeam,
        handsAwarded: d.handsAwarded,
        court: d.court,
        stakeMultiplier: d.stakeMultiplier,
      }))
    : deals;
  const latestDeal = allDeals[allDeals.length - 1];
  const courts: [number, number] = board.courts
    ? [board.courts[0], board.courts[1]]
    : [allDeals.filter((d) => d.court && d.winningTeam === 0).length, allDeals.filter((d) => d.court && d.winningTeam === 1).length];
  const shownLastTrick: LastTrick | null = board.lastTrick
    ? { plays: board.lastTrick.plays.map((p) => ({ seat: p.seat, card: p.card })), winnerSeat: board.lastTrick.winner }
    : board.lastTrick === null
      ? null
      : lastTrick;
  const lastCut = (() => {
    if (!shownLastTrick || !trump) return null;
    const led = shownLastTrick.plays[0]?.card;
    const win = shownLastTrick.plays.find((p) => p.seat === shownLastTrick.winnerSeat)?.card;
    if (!led || !win) return null;
    const winSuit = win[1]!.toLowerCase();
    return winSuit === trump && led[1]!.toLowerCase() !== trump ? win : null;
  })();
  const stakePerDeal = board.stakePerDeal ?? 0;
  const stakesLive = Boolean(board.stakesLive);
  const myPriorCourts =
    myTeam !== null ? allDeals.slice(0, -1).filter((d) => d.court && d.winningTeam === myTeam).length : 0;
  const streakSeat = doubleSir && phase === 'playing' && (board.streakCount ?? 0) > 0 ? (board.streakSeat ?? null) : null;
  const rulesForPanel = {
    variant,
    matchLength: board.matchLength ?? null,
    handsToWin: board.handsToWin,
    turnTimeMs: board.turnTimeMs ?? 30_000,
    stakePerDeal,
    stakesLive,
    botDifficulty: board.botDifficulty ?? 'medium',
    visibility: board.visibility ?? 'private',
    hasBots: seats.some((p) => p.isBot),
  } satisfies RulesInfo;
  const changeRules = async (patch: CourtpieceRulesPatch) => {
    if (!sessionToken) return;
    try {
      await updateCourtpieceRules(sessionToken, courtpieceId, patch);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the rules');
    }
  };
  const swapAndRematch = async () => {
    if (!sessionToken) return;
    try {
      await swapCourtpiecePartners(sessionToken, courtpieceId);
      if (!myPlayer?.ready) setReady(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not swap partners');
    }
  };
  const showDeal =
    betweenHands && latestDeal && latestDeal.handNumber === board.handNumber && dealDismissed !== board.handNumber;
  const showMatch = finished && board.winnerTeam != null && !matchDismissed;
  const canReady = mySeat !== null && !myPlayer?.isBot;

  /* ---------- seat rendering ---------- */
  const seatStatus = (p: CourtpiecePlayerView): { label: string; cls: string } | null => {
    if (waiting) {
      if (!p.userId) return null;
      if (p.isBot) return { label: 'Bot · ready', cls: s.statusReady };
      if (p.ready) return { label: p.userId === board.hostUserId ? 'Ready · host' : 'Ready', cls: s.statusReady };
      return { label: 'Not ready', cls: s.statusMuted };
    }
    if (betweenHands || finished) {
      if (p.isBot || p.ready) return { label: 'Ready', cls: s.statusReady };
      return null;
    }
    if (board.toAct === p.seat) {
      if (choosingTrump) return { label: 'Calling…', cls: s.statusGold };
      return { label: p.seat === mySeat ? 'Your turn' : 'Next', cls: s.statusGold };
    }
    const led = board.currentTrick[0];
    if (led && led.seat === p.seat) return { label: `Led ${SUIT_SYMBOL[led.card[1]!.toLowerCase() as CourtpieceSuit]}`, cls: s.statusChip };
    if (p.seat === board.dealer) return { label: variant === 'hokm' && board.hakem === p.seat ? 'Hakem' : 'Dealer', cls: s.statusChip };
    if (choosingTrump) return { label: 'Waiting…', cls: s.statusMuted };
    return null;
  };

  const renderSeat = (p: CourtpiecePlayerView, pos: SeatPosition) => {
    const posCls = pos === 'top' ? s.seatTop : pos === 'left' ? s.seatLeft : pos === 'right' ? s.seatRight : s.seatBottom;
    const team = teamOfSeat(p.seat);
    if (!p.userId) {
      return (
        <div key={p.seat} className={cn(s.seat, posCls)}>
          {waiting && mySeat === null ? (
            <Button variant="unstyled" type="button" className={s.openSeat} onClick={() => sitAt(p.seat)} aria-label={`Sit in seat ${p.seat + 1}`}>
              +
            </Button>
          ) : (
            <span className={s.openSeat} aria-hidden>
              +
            </span>
          )}
          <span className={s.nameTag}>
            <span>Open seat</span>
            <span className={team === 0 ? s.nameTagGold : s.nameTagTeal}>Team {TEAM_NAME[team]}</span>
          </span>
          {waiting ? (
            <span className={s.seatActions}>
              {isHost ? (
                <Button variant="unstyled" type="button" className={cn('btn-ghost', s.btnSm)} onClick={() => addBot(p.seat)}>
                  Bot
                </Button>
              ) : null}
              {mySeat === null ? (
                <Button variant="unstyled" type="button" className={cn('btn-primary', s.btnSm)} onClick={() => sitAt(p.seat)}>
                  Sit
                </Button>
              ) : displayCode ? (
                <Button variant="unstyled" type="button" className={cn('btn-primary', s.btnSm)} onClick={() => void shareLink()}>
                  Invite
                </Button>
              ) : null}
            </span>
          ) : null}
        </div>
      );
    }
    const st = seatStatus(p);
    const turn = board.toAct === p.seat && (phase === 'playing' || phase === 'choosing_trump');
    return (
      <div key={p.seat} className={cn(s.seat, posCls)}>
        <span className={cn(s.avatarRing, team === 0 ? s.ringGold : s.ringTeal, turn && s.ringTurn)}>
          <PlayerAvatar
            avatarId={p.avatarId}
            avatarUrl={p.avatarUrl}
            userId={p.userId}
            size={pos === 'bottom' ? 46 : 44}
          />
        </span>
        <span style={{ display: 'flex', flexDirection: 'column', alignItems: pos === 'bottom' ? 'flex-start' : 'center', gap: 4 }}>
          <span className={s.nameTag}>
            <span>{displayName(p, mySeat)}</span>
            <span className={team === 0 ? s.nameTagGold : s.nameTagTeal}>Team {TEAM_NAME[team]}</span>
          </span>
          <span className={s.seatMeta}>
            {pos !== 'bottom' && status === 'playing' ? <span className={s.cardCount}>{p.cardCount}</span> : null}
            {pos === 'bottom' && turn && secondsLeft != null ? (
              <span className={s.statusChip}>{secondsLeft}s</span>
            ) : st ? (
              <span className={st.cls}>{st.label}</span>
            ) : null}
            {streakSeat === p.seat ? (
              <span className={s.streakChip}>
                {board.streakCount} in a row ★
              </span>
            ) : null}
            {waiting && isHost && p.isBot ? (
              <Button variant="unstyled" type="button" className={cn('btn-ghost', s.btnSm)} style={{ minHeight: 24, padding: '0 8px', fontSize: 11 }} onClick={() => removeBot(p.seat)}>
                Remove
              </Button>
            ) : null}
          </span>
        </span>
      </div>
    );
  };

  const bySeatPos = (pos: SeatPosition) => seats.find((p) => seatPosition(p.seat, mySeat) === pos)!;
  const bottom = bySeatPos('bottom');

  /* ---------- felt centre ---------- */
  let feltCenter: ReactNode = null;
  if (waiting) {
    feltCenter = (
      <div className={s.waitBox}>
        <span className={s.waitChip}>
          <span className={s.dotGold} /> {seatedCount < 4 ? 'Waiting for players' : 'Waiting for ready'}
        </span>
        <span className={s.waitTitle}>{seatedCount} of 4 seated</span>
        <span className={s.waitSub}>
          Partners sit opposite. <b style={{ color: '#f3d98f' }}>Gold</b> is seats 1 + 3, <b style={{ color: '#8fd9cf' }}>Teal</b> is seats 2 + 4.
        </span>
        {mySeat === null && emptySeats.length > 0 ? (
          <Button variant="unstyled" type="button" className="btn-primary" onClick={() => sitAt(emptySeats[0]!.seat)}>
            Take a seat
          </Button>
        ) : null}
      </div>
    );
  } else if (choosingTrump && !iCallTrump) {
    feltCenter = (
      <div className={s.waitBox}>
        <span className={s.waitChip}>Calling trump</span>
        <span className={s.waitTitle} style={{ fontSize: 20 }}>
          {caller ? `${displayName(caller, mySeat)} is choosing trump` : 'Choosing trump…'}
        </span>
        {secondsLeft != null ? <span className={s.waitSub}>{secondsLeft}s left</span> : null}
      </div>
    );
  }

  const trickPlays = board.currentTrick;

  const trumpPanel = iCallTrump ? (
    <TrumpSelect
      hand={hand}
      secondsLeft={secondsLeft}
      totalMs={board.turnTimeMs ?? 20_000}
      variant={variant}
      onPick={chooseTrump}
    />
  ) : null;

  /* ---------- banners ---------- */
  let banner: ReactNode = null;
  if (canPlay) {
    banner = (
      <span className={s.turnBanner} role="status">
        Your turn
        {followSuit ? ` · must follow ${SUIT_SYMBOL[followSuit]}` : ''} — {playableCount} playable card
        {playableCount === 1 ? '' : 's'}
      </span>
    );
  } else if (trickToast) {
    banner = (
      <span className={s.hintBanner} role="status">
        {trickToast}
      </span>
    );
  } else if (phase === 'playing' && board.toAct != null && mySeat !== null) {
    banner = <span className={s.waitBanner}>Waiting for {displayName(seats[board.toAct], mySeat)}</span>;
  } else if (mySeat === null && !waiting) {
    banner = (
      <span className={s.waitBanner}>
        Watching
        {emptySeats.length > 0 ? ' · ' : ''}
        {emptySeats.length > 0 ? (
          <Button variant="unstyled" type="button" className={cn('btn-primary', s.btnSm)} style={{ minHeight: 24 }} onClick={() => sitAt(emptySeats[0]!.seat)}>
            Sit
          </Button>
        ) : null}
      </span>
    );
  }

  const topPills = (
    <>
      {waiting ? (
        displayCode ? <span className={cn(s.topPill, s.topPillHideSm)}>Room {displayCode}</span> : null
      ) : (
        <>
          <span className={cn(s.topPill, s.topPillHideSm)}>
            Deal {Math.max(1, board.handNumber)} · {matchLengthText(board.matchLength, board.handsToWin)}
          </span>
          <span className={cn(s.topPill, s.topPillHideSm)}>
            {choosingTrump ? 'Calling trump' : betweenHands ? 'Deal over' : finished ? 'Match over' : `Trick ${trickNo} of 13`}
          </span>
        </>
      )}
    </>
  );

  const sidePanel = (
    <aside className={cn(s.side, sideOpen && s.sideOpen)} aria-label={waiting ? 'Waiting room' : 'Table panel'}>
      {waiting ? (
        <WaitingRoomPanel
          code={displayCode}
          copied={copied}
          onCopy={() => void copyCode()}
          onShare={() => void shareLink()}
          rules={rulesForPanel}
          onChangeRules={isHost ? (patch) => void changeRules(patch) : undefined}
          isHost={isHost}
          seated={mySeat !== null}
          ready={Boolean(myPlayer?.ready)}
          emptyCount={emptySeats.length}
          readyCount={readyHumans.length}
          humanCount={humans.length}
          onFillBot={() => addBot()}
          onStart={startGame}
          onToggleReady={toggleReady}
          onStand={mySeat !== null ? () => send({ type: 'courtpiece_stand', courtpieceId, seat: mySeat }) : undefined}
          chat={chat}
          onSend={(text) => send({ type: 'courtpiece_chat', courtpieceId, text })}
        />
      ) : (
        <>
          <div className={s.tabs} role="tablist">
            {(['score', 'chat', 'rules'] as const).map((t) => (
              <Button variant="unstyled" key={t} type="button" role="tab" aria-selected={sideTab === t} className={s.tab} onClick={() => setSideTab(t)}>
                {t === 'score' ? 'Score' : t === 'chat' ? `Chat${chat.length ? ` · ${chat.filter((c) => c.userId !== 'system').length}` : ''}` : 'Rules'}
              </Button>
            ))}
          </div>
          {sideTab === 'score' ? (
            <div className={s.sideBody}>
              <ScorePanel
                teamHands={board.teamHands}
                handsToWin={board.handsToWin}
                matchLength={board.matchLength ?? null}
                variant={variant}
                pile={pile}
                tricks={tricks}
                lastTrick={shownLastTrick}
                lastCut={lastCut}
                seats={seats}
                mySeat={mySeat}
                courts={courts}
                timeline={
                  choosingTrump
                    ? [
                        `${displayName(seats[board.dealer], mySeat)} dealt`,
                        caller ? `${displayName(caller, mySeat)} calls trump` : 'Trump caller chooses',
                        variant === 'hokm' || variant === 'single_sir' || variant === 'double_sir'
                          ? 'The caller sees 5 cards, then everyone gets 13'
                          : 'Everyone holds 13 cards',
                        'The caller leads the first trick',
                      ]
                    : null
                }
              />
            </div>
          ) : null}
          {sideTab === 'chat' ? (
            <div className={s.sideBody}>
              <ChatPane chat={chat} onSend={(text) => send({ type: 'courtpiece_chat', courtpieceId, text })} />
            </div>
          ) : null}
          {sideTab === 'rules' ? (
            <div className={s.sideBody}>
              <RulesPane rules={rulesForPanel} onHow={() => setHowOpen(true)} />
            </div>
          ) : null}
        </>
      )}
    </aside>
  );

  return (
    <div className={cn(s.root, s.table, 'bg-chrome text-on-chrome [--on-chrome:255_255_255]')}>
      <div className={s.stage}>
        <header className={s.topBar}>
          <Button variant="unstyled" type="button" className={cn('btn-ghost', s.leaveBtn)} onClick={() => leaveRoom()} aria-label="Leave table">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden>
              <path d="m15 18-6-6 6-6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className={s.leaveLabel}>Leave</span>
          </Button>
          <span className={s.topTitle}>Court Piece · {variantLabel(variant)}</span>
          {topPills}
          <span className={s.topSpacer} />
          {trump ? (
            <span className={s.trumpPill} aria-label={`Trump: ${SUIT_NAME[trump]}`}>
              <span className={isRedSuit(trump) ? s.trumpBadgeRed : s.trumpBadge}>{SUIT_SYMBOL[trump]}</span>
              Trump
            </span>
          ) : null}
          <Button variant="unstyled"
            type="button"
            className={s.iconBtn}
            aria-pressed={muted}
            aria-label={muted ? 'Unmute table sounds' : 'Mute table sounds'}
            onClick={() => setMuted(!muted)}
          >
            <SpeakerIcon muted={muted} />
          </Button>
          <Button variant="unstyled" type="button" className={s.iconBtn} aria-label="How to play" onClick={() => setHowOpen(true)}>
            ?
          </Button>
          <Button variant="unstyled"
            type="button"
            className={cn(s.iconBtn, s.mobileOnlyBtn)}
            aria-label={waiting ? 'Waiting room' : 'Score and chat'}
            onClick={() => setSideOpen(true)}
          >
            <ChatIcon />
          </Button>
        </header>

        {!waiting ? (
          <div className={s.mobileScore}>
            <span className={s.teamGoldDark}>Gold</span>
            <span>
              <b>{tricks[0]}</b> / {TRICKS_TO_WIN_DEAL}
            </span>
            <span className={s.muted}>
              Deals {board.teamHands[0]}–{board.teamHands[1]}
              {doubleSir && pile > 0 ? ` · ${pile} in middle` : ''}
            </span>
            <span>
              <b>{tricks[1]}</b> / {TRICKS_TO_WIN_DEAL}
            </span>
            <span className={s.teamTealDark}>Teal</span>
          </div>
        ) : null}

        <div className={s.arena}>
          {renderSeat(bySeatPos('top'), 'top')}
          {renderSeat(bySeatPos('left'), 'left')}
          <div className={s.felt}>
            {phase === 'playing' && trickPlays.length === 0 && shownLastTrick && !(doubleSir && pile > 0) ? (
              <p className={s.feltNote}>
                {displayName(seats[shownLastTrick.winnerSeat], mySeat)} won the last trick and leads.
              </p>
            ) : null}
            {doubleSir && phase === 'playing' && pile > 0 ? (
              <>
                <div className={s.pileWrap} aria-label={`${pile} tricks waiting in the middle`}>
                  <span className={s.pileStack}>
                    {Array.from({ length: Math.min(pile, 5) }, (_, i) => (
                      <span key={i} className={s.pileCard} style={{ '--i': i } as CSSProperties}>
                        <CpCardBack w={30} h={42} />
                      </span>
                    ))}
                  </span>
                  <span className={s.pileBadge}>{pile}</span>
                </div>
                <div className={s.pileExplain} role="status">
                  <b>
                    {pile} trick{pile === 1 ? '' : 's'} waiting in the middle
                  </b>
                  <span>
                    {streakSeat !== null
                      ? `${displayName(seats[streakSeat], mySeat)} won trick ${Math.max(1, trickNo - 1)} (1 in a row). If ${
                          streakSeat === mySeat ? 'you win' : 'they win'
                        } this trick too, ${TEAM_NAME[teamOfSeat(streakSeat)]} takes all ${pile + 1} — ${
                          TEAM_NAME[(1 - teamOfSeat(streakSeat)) as CpTeam]
                        } needs to break the streak.`
                      : 'Win 2 tricks in a row to collect the pile.'}
                  </span>
                </div>
              </>
            ) : null}
            {trump ? (
              <span className={cn(s.trumpPill, s.feltTrump)}>
                <span className={isRedSuit(trump) ? s.trumpBadgeRed : s.trumpBadge}>{SUIT_SYMBOL[trump]}</span>
                Trump
              </span>
            ) : null}
            <div className={s.trickZone} aria-label="Current trick" role="group">
              {phase === 'playing'
                ? (['bottom', 'left', 'top', 'right'] as const).map((pos) => (
                    <span key={pos} className={cn(s.trickSlot, POS_SLOT[pos])} aria-hidden />
                  ))
                : null}
              {trickPlays.map((p) => {
                const pos = seatPosition(p.seat, mySeat);
                return (
                  <span key={`${p.seat}-${p.card}`} className={cn(s.trickCard, POS_SLOT[pos])}>
                    <CpCard code={p.card} size="sm" />
                  </span>
                );
              })}
            </div>
            {feltCenter ? <div className={s.feltInner}>{feltCenter}</div> : null}
            {trumpPanel}
          </div>
          {renderSeat(bySeatPos('right'), 'right')}
        </div>

        <div className={s.handArea}>
          {lastError ? (
            <span className={cn(s.hintBanner, 'text-danger')} role="alert">
              {lastError}
            </span>
          ) : null}
          {banner}
          {canPlay && raised ? (
            <span className={s.hintBanner}>
              {raised[0] === 'T' ? '10' : raised[0]}
              {SUIT_SYMBOL[raised[1]!.toLowerCase() as CourtpieceSuit]} raised · tap again to play
            </span>
          ) : null}
          {hand.length > 0 && !iCallTrump ? (
            <CpHandFan hand={hand} legal={legal} canPlay={canPlay} onPlay={playCard} onRaisedChange={setRaised} />
          ) : null}
          {iCallTrump ? (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              {hand.slice(0, 13).map((c, i) => (
                <span key={c} style={{ marginLeft: i ? -28 : 0 }}>
                  <CpCard code={c} size="sm" />
                </span>
              ))}
            </div>
          ) : null}
          <div className={s.mobileBar}>{renderSeat(bottom, 'bottom')}</div>
        </div>
        <div className={s.seatDesktopOnly}>{renderSeat(bottom, 'bottom')}</div>
      </div>

      {sideOpen ? <Button variant="unstyled" type="button" className={s.sheetBackdrop} aria-label="Close panel" onClick={() => setSideOpen(false)} /> : null}
      {sidePanel}

      <HowToPlayDialog open={howOpen} onClose={() => setHowOpen(false)} />
      {showDeal && latestDeal ? (
        <DealResultDialog
          open
          deal={latestDeal}
          seats={seats}
          teamHands={board.teamHands}
          handsToWin={board.handsToWin}
          variant={variant}
          matchLength={board.matchLength ?? null}
          myTeam={myTeam}
          stakePerDeal={stakePerDeal}
          stakesLive={stakesLive}
          careerCourts={careerCourts != null ? careerCourts + myPriorCourts : null}
          nextDealAt={board.nextDealAt ?? null}
          canReady={canReady}
          isReady={Boolean(myPlayer?.ready)}
          readyCount={readyHumans.length}
          readyTotal={humans.length}
          onReady={() => {
            if (!myPlayer?.ready) setReady(true);
          }}
          onLeave={() => leaveRoom()}
          onClose={() => setDealDismissed(board.handNumber)}
        />
      ) : null}
      {showMatch ? (
        <MatchOverDialog
          open
          winnerTeam={board.winnerTeam as CpTeam}
          teamHands={board.teamHands}
          handsToWin={board.handsToWin}
          variant={variant}
          matchLength={board.matchLength ?? null}
          deals={allDeals}
          seats={seats}
          mySeat={mySeat}
          stats={board.stats}
          stakesLive={stakesLive}
          isHost={isHost}
          historyHref={board.historyId ? `/analysis/court-piece/${encodeURIComponent(board.historyId)}` : null}
          onSwapRematch={() => void swapAndRematch()}
          canReady={canReady}
          isReady={Boolean(myPlayer?.ready)}
          readyCount={readyHumans.length}
          readyTotal={humans.length}
          onRematch={() => {
            if (!myPlayer?.ready) setReady(true);
          }}
          onBack={() => leaveRoom()}
          onClose={() => setMatchDismissed(true)}
        />
      ) : null}
    </div>
  );
}

/* ---------------- sub-panels ---------------- */

function TrumpSelect({
  hand,
  secondsLeft,
  totalMs,
  variant,
  onPick,
}: {
  hand: string[];
  secondsLeft: number | null;
  totalMs: number;
  variant: string;
  onPick: (suit: CourtpieceSuit) => void;
}) {
  const counts = countBySuit(hand);
  const best = CP_SUITS.reduce((a, b) => (counts[b] > counts[a] ? b : a), 's' as CourtpieceSuit);
  const pct = secondsLeft != null ? Math.max(0, Math.min(100, (secondsLeft * 1000 * 100) / totalMs)) : 100;
  return (
    <div className={cn(s.trumpPanel, 'lobby-paper border-line bg-panel text-primary')} role="dialog" aria-labelledby="cp-trump-title">
      {secondsLeft != null ? (
        <span className={s.countdown} style={{ '--pct': `${pct}%` } as CSSProperties}>
          <span>{secondsLeft}s</span>
        </span>
      ) : null}
      <p className={s.kicker}>You&apos;re the trump caller</p>
      <h2 id="cp-trump-title" className={s.trumpTitle}>
        Choose the trump suit (rang)
      </h2>
      <div className={s.suitGrid}>
        {CP_SUITS.map((suit) => (
          <Button variant="unstyled"
            key={suit}
            type="button"
            className={cn(s.suitTile, suit === best && counts[suit] > 0 && s.suitTileOn)}
            onClick={() => onPick(suit)}
          >
            <span className={isRedSuit(suit) ? s.suitGlyphRed : s.suitGlyph}>{SUIT_SYMBOL[suit]}</span>
            <span>{SUIT_NAME[suit]}</span>
            <span className={s.suitCount}>{counts[suit]} in hand</span>
          </Button>
        ))}
      </div>
      <p className={s.tip}>
        <span aria-hidden>✦</span>
        <span>
          {counts[best] > 0
            ? `Tip: you hold ${counts[best]} ${SUIT_NAME[best].toLowerCase()} — your longest suit. `
            : ''}
          {variant === 'hokm' ? 'You see 5 cards now; the rest are dealt after you call. ' : ''}
          Your cards stay hidden from everyone else.
        </span>
      </p>
    </div>
  );
}

type RulesInfo = {
  variant: CourtpieceRulesVariant;
  matchLength: CourtpieceMatchLength | null;
  handsToWin: number;
  turnTimeMs: number;
  stakePerDeal: number;
  stakesLive: boolean;
  botDifficulty: CourtpieceBotDifficulty;
  visibility: 'private' | 'public';
  hasBots: boolean;
};

function stakesText(r: RulesInfo): string {
  if (r.stakePerDeal <= 0) return 'None · practice';
  if (r.hasBots && !r.stakesLive) return `${formatChips(r.stakePerDeal)} a deal · practice while bots sit`;
  return `${formatChips(r.stakePerDeal)} chips a deal · court 4×`;
}

function ScorePanel({
  teamHands,
  handsToWin,
  matchLength,
  variant,
  pile,
  tricks,
  lastTrick,
  lastCut,
  seats,
  mySeat,
  courts,
  timeline,
}: {
  teamHands: [number, number];
  handsToWin: number;
  matchLength: CourtpieceMatchLength | null;
  variant: string;
  pile: number;
  tricks: [number, number];
  lastTrick: LastTrick | null;
  lastCut: string | null;
  seats: CourtpiecePlayerView[];
  mySeat: number | null;
  courts: [number, number];
  timeline: string[] | null;
}) {
  const goal = matchLength === 'first_to_court' ? 'first to a court' : `first to ${handsToWin}`;
  const cutTxt = lastCut ? `${rankLabel(lastCut[0]!.toUpperCase())}${SUIT_SYMBOL[lastCut[1]!.toLowerCase() as CourtpieceSuit]}` : null;
  return (
    <>
      <div className={s.panel}>
        <div className={s.panelRow}>
          <span className={s.muted}>Match · deals won</span>
          <span className={s.muted}>{goal}</span>
        </div>
        <div className={s.panelRow} style={{ marginTop: 8 }}>
          <span className={s.teamGoldDark}>
            <span className={s.dotGold} /> Gold
          </span>
          <span className={s.scoreBig}>{teamHands[0]}</span>
          <span className={s.muted}>—</span>
          <span className={s.scoreBig}>{teamHands[1]}</span>
          <span className={s.teamTealDark}>
            <span className={s.dotTeal} /> Teal
          </span>
        </div>
        <p className={s.muted} style={{ marginTop: 8 }}>
          Courts this match: Gold {courts[0]} · Teal {courts[1]}
        </p>
      </div>
      {timeline ? (
        <div>
          <p className={s.kicker} style={{ color: 'rgba(255,255,255,.66)', marginBottom: 10 }}>
            This deal
          </p>
          <ul className={s.timeline}>
            {timeline.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      ) : (
        <>
          <p className={s.kicker} style={{ color: 'rgba(255,255,255,.66)' }}>
            {variant === 'double_sir' ? 'Collected tricks · first to 7' : 'Tricks this deal · first to 7'}
          </p>
          {([0, 1] as const).map((team) => (
            <div key={team}>
              <div className={s.panelRow}>
                <span className={team === 0 ? s.teamGoldDark : s.teamTealDark}>Team {TEAM_NAME[team]}</span>
                <span>
                  <b className={s.display} style={{ fontSize: 20 }}>
                    {tricks[team]}
                  </b>
                  <span className={s.muted}> / {TRICKS_TO_WIN_DEAL}</span>
                </span>
              </div>
              <div className={s.bars}>
                {Array.from({ length: TRICKS_TO_WIN_DEAL }, (_, i) => (
                  <span key={i} className={i < tricks[team] ? (team === 0 ? s.barGold : s.barTeal) : s.bar} />
                ))}
              </div>
            </div>
          ))}
          {variant === 'double_sir' && pile > 0 ? (
            <div className={cn(s.panel, s.pileNote)}>
              <span className={s.pileMini} aria-hidden>
                <CpCardBack w={16} h={22} />
                <CpCardBack w={16} h={22} />
              </span>
              <span>
                <b>
                  {pile} trick{pile === 1 ? '' : 's'} in the middle
                </b>{' '}
                · win 2 in a row to collect (Double Sir)
              </span>
            </div>
          ) : null}
        </>
      )}
      {lastTrick ? (
        <div className={s.panel}>
          <div className={s.panelRow}>
            <b style={{ fontSize: 13 }}>Last trick</b>
            <span className={s.muted}>
              {lastTrick.winnerSeat === mySeat ? 'You' : (seats[lastTrick.winnerSeat]?.name ?? `Seat ${lastTrick.winnerSeat + 1}`)}
              {cutTxt ? ` · cut with ${cutTxt}` : ' won'}
            </span>
          </div>
          <div className={s.lastTrick}>
            {lastTrick.plays.map((p) => (
              <span key={p.seat} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                {p.card ? <CpCard code={p.card} size="xs" /> : <CpCardBack w={26} h={36} />}
                <span className={p.seat === lastTrick.winnerSeat ? s.lastTrickWinner : s.muted}>
                  {p.seat === mySeat ? 'you' : (seats[p.seat]?.name ?? `Seat ${p.seat + 1}`)}
                </span>
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </>
  );
}

function RulesRows({ rules }: { rules: RulesInfo }) {
  return (
    <dl className={s.rulesTable}>
      <div>
        <dt>Variant</dt>
        <dd>{variantLabel(rules.variant)}</dd>
      </div>
      <div>
        <dt>Match</dt>
        <dd>{matchLengthText(rules.matchLength, rules.handsToWin).replace(/^./, (c) => c.toUpperCase())}</dd>
      </div>
      <div>
        <dt>Deal</dt>
        <dd>{dealGoalText(rules.variant)}</dd>
      </div>
      <div>
        <dt>Court</dt>
        <dd>{courtText(rules.variant).replace(/^Court = /, '').replace(/\.$/, '')}</dd>
      </div>
      <div>
        <dt>Turn timer</dt>
        <dd>{rules.turnTimeMs > 0 ? `${Math.round(rules.turnTimeMs / 1000)}s` : 'Off'}</dd>
      </div>
      <div>
        <dt>Stakes</dt>
        <dd>{stakesText(rules)}</dd>
      </div>
      {rules.hasBots ? (
        <div>
          <dt>Bots</dt>
          <dd>{DIFFICULTY_LABEL[rules.botDifficulty]}</dd>
        </div>
      ) : null}
    </dl>
  );
}

function RulesEditor({ rules, onChange }: { rules: RulesInfo; onChange: (patch: CourtpieceRulesPatch) => void }) {
  const turnSec = Math.round(rules.turnTimeMs / 1000);
  const row = <T extends string | number>(
    label: string,
    options: readonly T[],
    value: T,
    text: (v: T) => string,
    pick: (v: T) => void,
  ) => (
    <div className={s.ruleEditRow}>
      <span className={s.ruleEditLabel}>{label}</span>
      <div className={cn(s.segDark, s.segTiny)} role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <Button variant="unstyled" key={String(o)} type="button" role="radio" aria-checked={o === value} className={s.segItem} onClick={() => o !== value && pick(o)}>
            {text(o)}
          </Button>
        ))}
      </div>
    </div>
  );
  return (
    <div className={s.ruleEdit}>
      {row('Variant', HOST_VARIANTS, rules.variant, (v) => variantLabel(v), (v) => onChange({ rulesVariant: v }))}
      {row('Match', MATCH_LENGTHS, rules.matchLength ?? 'best_of_7', (v) => (v === 'first_to_court' ? 'Court' : MATCH_LENGTH_SHORT[v].replace('Best of ', 'Bo')), (v) => onChange({ matchLength: v }))}
      {row('Stake', STAKE_OPTIONS, (STAKE_OPTIONS as readonly number[]).includes(rules.stakePerDeal) ? (rules.stakePerDeal as (typeof STAKE_OPTIONS)[number]) : 250, (v) => formatChips(v), (v) => onChange({ stakePerDeal: v }))}
      {row('Timer', TURN_OPTIONS, ((TURN_OPTIONS as readonly number[]).includes(turnSec) ? turnSec : 30) as (typeof TURN_OPTIONS)[number], (v) => turnLabel(v), (v) => onChange({ turnSeconds: v }))}
      {rules.hasBots ? row('Bots', BOT_DIFFICULTIES, rules.botDifficulty, (v) => DIFFICULTY_LABEL[v], (v) => onChange({ botDifficulty: v })) : null}
      {row('Listing', ['private', 'public'] as const, rules.visibility, (v) => (v === 'public' ? 'Public' : 'Private'), (v) => onChange({ visibility: v }))}
    </div>
  );
}

function RulesPane({ rules, onHow }: { rules: RulesInfo; onHow: () => void }) {
  return (
    <>
      <RulesRows rules={rules} />
      <p className={s.muted} style={{ margin: 0 }}>
        {turnTimeText(rules.turnTimeMs)} · {courtText(rules.variant)}
      </p>
      <Button variant="unstyled" type="button" className="btn-ghost" onClick={onHow}>
        How to play
      </Button>
    </>
  );
}

const QUICK_EMOJI = ['👏', '😂', '🔥', '😮', '🤝'];

function ChatPane({
  chat,
  onSend,
}: {
  chat: { userId: string; name: string; text: string; at: number }[];
  onSend: (text: string) => void;
}) {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [chat.length]);
  return (
    <div className={s.chat}>
      <ul ref={listRef} className={s.chatList} aria-live="polite">
        {chat.length === 0 ? <li className={s.chatSystem}>Talk trump and tricks.</li> : null}
        {chat.map((m, i) =>
          m.userId === 'system' ? (
            <li key={`${m.at}-${i}`} className={s.chatSystem}>
              {teamifySystemText(m.text)}
            </li>
          ) : (
            <li key={`${m.at}-${i}`} className={s.chatLine}>
              <span className={s.chatName}>{m.name}</span>
              {m.text}
            </li>
          ),
        )}
      </ul>
      <div className={s.emojiRow} style={{ marginBottom: 8 }}>
        {QUICK_EMOJI.map((e) => (
          <Button variant="unstyled" key={e} type="button" className={s.emojiBtn} onClick={() => onSend(e)} aria-label={`Send ${e}`}>
            {e}
          </Button>
        ))}
      </div>
      <form
        className={s.chatForm}
        onSubmit={(e) => {
          e.preventDefault();
          const text = draft.trim();
          if (!text) return;
          onSend(text.slice(0, 280));
          setDraft('');
        }}
      >
        <TextField
          variant="unstyled"
          className={s.chatInput}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message the table…"
          maxLength={280}
          aria-label="Message the table"
        />
        <Button variant="unstyled" type="submit" className={s.sendBtn} aria-label="Send">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden>
            <path d="M22 2 11 13M22 2l-7 20-4-9-9-4z" strokeLinejoin="round" />
          </svg>
        </Button>
      </form>
    </div>
  );
}

function WaitingRoomPanel({
  code,
  copied,
  onCopy,
  onShare,
  rules,
  onChangeRules,
  isHost,
  seated,
  ready,
  emptyCount,
  readyCount,
  humanCount,
  onFillBot,
  onStart,
  onToggleReady,
  onStand,
  chat,
  onSend,
}: {
  code: string;
  copied: boolean;
  onCopy: () => void;
  onShare: () => void;
  rules: RulesInfo;
  onChangeRules?: (patch: CourtpieceRulesPatch) => void;
  isHost: boolean;
  seated: boolean;
  ready: boolean;
  emptyCount: number;
  readyCount: number;
  humanCount: number;
  onFillBot: () => void;
  onStart: () => void;
  onToggleReady: () => void;
  onStand?: () => void;
  chat: { userId: string; name: string; text: string; at: number }[];
  onSend: (text: string) => void;
}) {
  return (
    <>
      <div className={s.tabs}>
        <b style={{ paddingBottom: 12, fontSize: 15 }}>Waiting room</b>
      </div>
      <div className={s.sideBody}>
        {code ? (
          <div className={s.panel}>
            <p className={s.kicker} style={{ color: 'rgba(255,255,255,.66)' }}>
              Room code
            </p>
            <div className={s.panelRow}>
              <span className={s.roomCode}>{code}</span>
              <span style={{ display: 'flex', gap: 6 }}>
                <Button variant="unstyled" type="button" className={s.iconBtn} onClick={onCopy} aria-label="Copy invite link">
                  {copied ? '✓' : <CopyIcon />}
                </Button>
                <Button variant="unstyled" type="button" className={s.iconBtn} onClick={onShare} aria-label="Share invite link">
                  <ShareIcon />
                </Button>
              </span>
            </div>
            <p className={s.muted} style={{ marginTop: 6 }}>
              {copied ? 'Invite link copied' : 'Friends join with this code or link (sign-in required).'}
            </p>
          </div>
        ) : null}
        <div>
          <p className={s.kicker} style={{ color: 'rgba(255,255,255,.66)', marginBottom: 8 }}>
            Table rules
          </p>
          {onChangeRules ? <RulesEditor rules={rules} onChange={onChangeRules} /> : <RulesRows rules={rules} />}
          {onChangeRules ? (
            <p className={s.muted} style={{ marginTop: 6 }}>
              {dealGoalText(rules.variant)} · {courtText(rules.variant)}
            </p>
          ) : null}
        </div>
        <ChatPane chat={chat} onSend={onSend} />
      </div>
      <div className={s.sideFoot}>
        {isHost && emptyCount > 0 ? (
          <Button variant="unstyled" type="button" className="btn-ghost" onClick={onFillBot}>
            Fill empty seat with a bot
          </Button>
        ) : null}
        {seated ? (
          isHost ? (
            <Button variant="unstyled" type="button" className="btn-primary" onClick={ready ? onToggleReady : onStart}>
              {ready
                ? humanCount > 1
                  ? `Ready · ${readyCount}/${humanCount} — tap to unready`
                  : 'Starting… tap to unready'
                : 'Start game'}
            </Button>
          ) : (
            <Button variant="unstyled" type="button" className={ready ? 'btn-ghost' : 'btn-primary'} onClick={onToggleReady}>
              {ready ? 'Not ready' : 'Ready'}
            </Button>
          )
        ) : null}
        {seated && onStand ? (
          <Button variant="unstyled" type="button" className={cn('btn-ghost', s.btnSm)} onClick={onStand}>
            Stand up
          </Button>
        ) : null}
        <p className={s.sideFootNote}>
          {isHost
            ? 'Empty seats are filled with bots when you start.'
            : 'The match starts when all four seats are filled and everyone is ready.'}
        </p>
      </div>
    </>
  );
}

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
      <path d="M4.5 9.5h3.2L12 6.2v11.6L7.7 14.5H4.5A1.5 1.5 0 0 1 3 13V11a1.5 1.5 0 0 1 1.5-1.5Z" strokeLinejoin="round" />
      {muted ? (
        <path d="M15.2 9.2 20 14m0-4.8-4.8 4.8" strokeLinecap="round" />
      ) : (
        <path d="M15.4 9.2a4.2 4.2 0 0 1 0 5.6M17.8 7a7.2 7.2 0 0 1 0 10" strokeLinecap="round" />
      )}
    </svg>
  );
}

function ChatIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-6.4A8 8 0 1 1 21 12Z" strokeLinejoin="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="9" y="9" width="12" height="12" rx="2" />
      <path d="M5 15V5a2 2 0 0 1 2-2h10" />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4" />
    </svg>
  );
}
