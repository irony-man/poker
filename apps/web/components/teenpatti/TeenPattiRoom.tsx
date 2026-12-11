'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { parseCard, rankHand } from '@poker/teenpatti-engine';
import { CopyRoomLink } from '@/components/CopyRoomLink';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PlayTableLogo } from '@/components/PlayTableLogo';
import { PlayingCard } from '@/components/PlayingCard';
import { TableOverflowMenu, type OverflowItem } from '@/components/TableOverflowMenu';
import { TableShell } from '@/components/TableShell';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatusChip } from '@/components/ui/StatusChip';
import { MoveTimerStrip } from '@/components/TurnTimer';
import { fetchTeenpattiChat } from '@/lib/api/teenpatti';
import { useSession, type TeenpattiTableView } from '@/lib/store';
import { canNativeShare, shareOrCopy } from '@/lib/share';
import { buildTeenpattiJoinLink, buildTeenpattiJoinShareText } from '@/lib/teenpattiLink';
import { useIsNarrow } from '@/lib/tableLayout';
import { useTeenpattiSocket } from '@/lib/ws';

type SeatView = TeenpattiTableView['seats'][number];

function chips(n: number): string {
  return n.toLocaleString('en-US');
}

function seatPoint(index: number, count: number): { left: string; top: string } {
  const angle = Math.PI / 2 + (2 * Math.PI * index) / count;
  const x = 50 + Math.cos(angle) * 38;
  const y = 46 + Math.sin(angle) * 36;
  return { left: `${x}%`, top: `${y}%` };
}

function emptySeat(seat: number): SeatView {
  return {
    seat,
    userId: null,
    name: null,
    isBot: false,
    ready: false,
    connected: false,
    stack: 0,
    seen: false,
    packed: false,
    inHand: false,
    cardCount: 0,
    lastAction: null,
  };
}

function handLabel(codes: readonly string[] | null | undefined): string | null {
  if (!codes || codes.length !== 3) return null;
  try {
    return rankHand(codes.map((code) => parseCard(code))).label;
  } catch {
    return null;
  }
}

export function TeenPattiRoom({
  teenpattiId,
  inviteCode,
}: {
  teenpattiId: string;
  inviteCode?: string | null;
}) {
  const router = useRouter();
  const narrow = useIsNarrow();
  const userId = useSession((s) => s.userId);
  const sessionToken = useSession((s) => s.sessionToken);
  const connection = useSession((s) => s.connection);
  const teenpatti = useSession((s) => s.teenpatti);
  const teenpattiYou = useSession((s) => s.teenpattiYou);
  const lastError = useSession((s) => s.lastError);
  const lastErrorCode = useSession((s) => s.lastErrorCode);
  const boundTeenpattiId = useSession((s) => s.boundTeenpattiId);
  const setError = useSession((s) => s.setError);
  const clearTeenpatti = useSession((s) => s.clearTeenpatti);
  const pushChat = useSession((s) => s.pushChat);
  const [chatOpen, setChatOpen] = useState(false);
  const seenSeq = useRef<number | null>(null);
  const { send, leaveTeenpatti } = useTeenpattiSocket(teenpattiId);

  useEffect(() => {
    let cancelled = false;
    void fetchTeenpattiChat(teenpattiId, sessionToken ? { sessionToken } : undefined)
      .then((data) => {
        if (cancelled || !data.messages?.length) return;
        if (useSession.getState().chat.length > 0) return;
        for (const line of data.messages) {
          pushChat({
            userId: line.userId,
            name: line.name,
            text: line.text,
            at: line.at,
          });
        }
      })
      .catch(() => {
        /* chat history is optional until the socket is up */
      });
    return () => {
      cancelled = true;
    };
  }, [teenpattiId, sessionToken, pushChat]);

  useEffect(() => {
    if (
      lastErrorCode !== 'not_found' &&
      lastErrorCode !== 'kicked' &&
      lastErrorCode !== 'room_closed' &&
      lastErrorCode !== 'account_deleted'
    ) {
      return;
    }
    if (boundTeenpattiId && boundTeenpattiId !== teenpattiId) return;
    leaveTeenpatti();
    clearTeenpatti();
    setError(null);
    router.replace('/teen-patti');
  }, [lastErrorCode, boundTeenpattiId, teenpattiId, leaveTeenpatti, clearTeenpatti, setError, router]);

  useEffect(() => {
    const seq = teenpatti?.seq;
    if (seq == null) return;
    if (seenSeq.current === seq) return;
    const previous = seenSeq.current;
    seenSeq.current = seq;
    if (previous == null) return;
    const state = useSession.getState();
    if (!state.lastError) return;
    const code = state.lastErrorCode;
    if (
      code === 'not_found' ||
      code === 'kicked' ||
      code === 'room_closed' ||
      code === 'bad_auth' ||
      code === 'account_deleted'
    ) {
      return;
    }
    setError(null);
  }, [teenpatti?.seq, setError]);

  const seats = useMemo<SeatView[]>(() => {
    const max = teenpatti?.maxSeats ?? 6;
    const bySeat = new Map((teenpatti?.seats ?? []).map((seat) => [seat.seat, seat]));
    return Array.from({ length: max }, (_, seat) => bySeat.get(seat) ?? emptySeat(seat));
  }, [teenpatti]);

  const mySeat = teenpattiYou?.seat ?? seats.find((seat) => seat.userId && seat.userId === userId)?.seat ?? null;
  const myPlayer = mySeat !== null ? seats.find((seat) => seat.seat === mySeat) : undefined;
  const isHost = Boolean(teenpatti && userId && teenpatti.hostUserId === userId);
  const between = teenpatti?.status === 'waiting' || teenpatti?.status === 'result';
  const playing = teenpatti?.status === 'playing';
  const legal = teenpattiYou?.legal;
  const emptySeats = seats.filter((seat) => !seat.userId);
  const bots = seats.filter((seat) => seat.isBot);
  const hostMayAddBot = isHost && between && emptySeats.length > 0;
  const hostMayRemoveBot = isHost && between && bots.length > 0;
  const displayCode = teenpatti?.inviteCode || inviteCode || '';
  const myCodes = teenpattiYou?.hand ?? null;
  const myLabel = teenpattiYou?.seen ? handLabel(myCodes) : null;
  const revealed = new Map((teenpatti?.result?.hands ?? []).map((hand) => [hand.seat, hand]));

  const leaveRoom = () => {
    leaveTeenpatti();
    clearTeenpatti();
    setError(null);
    router.push('/teen-patti');
  };

  const sitAt = (seat: number) => {
    send({ type: 'teenpatti_sit', teenpattiId, seat });
  };

  if (lastErrorCode === 'not_found' || lastErrorCode === 'kicked' || lastErrorCode === 'room_closed') {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-on-chrome">This table is gone.</p>
        <Button type="button" onClick={() => router.push('/teen-patti')}>
          Back to Teen Patti
        </Button>
      </div>
    );
  }

  if (!teenpatti && (lastErrorCode === 'bad_auth' || connection === 'closed')) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-on-chrome">
          {lastErrorCode === 'bad_auth' ? 'Session expired' : "Can't reach the table"}
        </p>
        <p className="max-w-sm text-sm text-on-chrome/70">
          {lastError ??
            (lastErrorCode === 'bad_auth'
              ? 'Sign in again, then reopen the table.'
              : 'Check that the server is awake, then try again.')}
        </p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button type="button" onClick={() => window.location.reload()}>
            Retry
          </Button>
          <Button type="button" variant="ghost" onClick={() => router.push('/teen-patti')}>
            Back to Teen Patti
          </Button>
        </div>
      </div>
    );
  }

  if (!teenpatti || !legal) {
    return (
      <div className="flex flex-1 items-center justify-center">
        <p className="text-on-chrome/70">{connection === 'open' ? 'Syncing table…' : 'Connecting…'}</p>
      </div>
    );
  }

  const table = teenpatti;
  const asker =
    table.sideshow != null ? seats.find((seat) => seat.seat === table.sideshow?.asker) : undefined;
  const sideshowTarget =
    legal.sideshowTarget != null ? seats.find((seat) => seat.seat === legal.sideshowTarget) : undefined;
  const toActName =
    table.toAct == null
      ? null
      : table.toAct === mySeat
        ? 'You'
        : seats.find((seat) => seat.seat === table.toAct)?.name ?? 'Player';

  const mobileOverflowItems: OverflowItem[] = [];
  if (narrow) {
    if (displayCode) {
      mobileOverflowItems.push({
        id: 'copy-link',
        label: canNativeShare() ? `Share · ${displayCode}` : `Copy link · ${displayCode}`,
        onClick: () => {
          void shareOrCopy({
            title: 'Teen Patti',
            text: buildTeenpattiJoinShareText(teenpattiId, displayCode),
            url: buildTeenpattiJoinLink(teenpattiId, displayCode),
          });
        },
        tone: 'accent',
      });
    }
    mobileOverflowItems.push({
      id: 'chat',
      label: 'Chat',
      onClick: () => setChatOpen(true),
      tone: 'accent',
    });
    if (hostMayAddBot) {
      mobileOverflowItems.push({
        id: 'add-bot',
        label: 'Add bot',
        onClick: () => send({ type: 'teenpatti_add_bot', teenpattiId }),
      });
    }
    if (hostMayRemoveBot) {
      const bot = bots[0];
      if (bot) {
        mobileOverflowItems.push({
          id: 'remove-bot',
          label: 'Remove bot',
          onClick: () => send({ type: 'teenpatti_remove_bot', teenpattiId, seat: bot.seat }),
          tone: 'danger',
        });
      }
    }
    if (mySeat !== null && between) {
      mobileOverflowItems.push({
        id: 'stand',
        label: 'Stand up',
        onClick: () => send({ type: 'teenpatti_stand', teenpattiId, seat: mySeat }),
      });
    }
    mobileOverflowItems.push({
      id: 'leave',
      label: 'Leave table',
      onClick: leaveRoom,
      tone: 'danger',
    });
  }

  const actions = (
    <div className="flex flex-col gap-2 px-3 py-3">
      <MoveTimerStrip endsAt={playing ? table.turnEndsAt : null} totalMs={table.turnTimeMs} />
      {lastError ? (
        <p className="text-center text-[11px] text-danger" role="alert">
          {lastError}
        </p>
      ) : null}
      {playing && table.toAct === mySeat && !legal.answerSideshow ? (
        <p className="text-center text-[11px] font-display font-semibold uppercase tracking-wider text-primary">
          Your turn
        </p>
      ) : null}
      {playing && table.toAct !== mySeat ? (
        <p className="text-center text-[11px] text-muted">
          {table.phase === 'sideshow' ? 'Side-show in progress' : toActName ? `Waiting for ${toActName}` : 'Waiting…'}
        </p>
      ) : null}
      {between && mySeat === null ? (
        <p className="text-center text-[11px] text-muted">Sit to play. Practice chips stay on this table.</p>
      ) : null}
      {isHost && between && emptySeats.length === 0 && bots.length > 0 ? (
        <p className="text-center text-[11px] text-muted">Remove a bot to free a seat.</p>
      ) : null}
      {between && mySeat !== null && isHost ? (
        <Button
          type="button"
          className="min-h-11 w-full"
          onClick={() => send({ type: 'teenpatti_set_ready', teenpattiId, ready: true })}
        >
          {table.status === 'result' ? 'Deal next hand' : 'Deal'}
        </Button>
      ) : null}
      {between && mySeat !== null && !isHost ? (
        <Button
          type="button"
          variant={myPlayer?.ready ? 'ghost' : 'primary'}
          className="min-h-11 w-full"
          onClick={() =>
            send({ type: 'teenpatti_set_ready', teenpattiId, ready: !myPlayer?.ready })
          }
        >
          {myPlayer?.ready ? 'Not ready' : 'Ready'}
        </Button>
      ) : null}
      {mySeat === null && between && emptySeats.length > 0 ? (
        <Button type="button" className="min-h-11 w-full" onClick={() => sitAt(emptySeats[0]!.seat)}>
          Sit and play
        </Button>
      ) : null}
      {hostMayAddBot ? (
        <Button
          type="button"
          variant="ghost"
          className="min-h-10 w-full"
          onClick={() => send({ type: 'teenpatti_add_bot', teenpattiId })}
        >
          Add bot
        </Button>
      ) : null}
      {hostMayRemoveBot ? (
        <Button
          type="button"
          variant="ghost"
          className="min-h-10 w-full"
          onClick={() => {
            const bot = bots[0];
            if (bot) send({ type: 'teenpatti_remove_bot', teenpattiId, seat: bot.seat });
          }}
        >
          Remove bot
        </Button>
      ) : null}
      {mySeat !== null && between ? (
        <Button
          type="button"
          variant="ghost"
          className="min-h-10 w-full"
          onClick={() => send({ type: 'teenpatti_stand', teenpattiId, seat: mySeat })}
        >
          Stand up
        </Button>
      ) : null}
      {legal.look ? (
        <ActionButton label="See cards" hint="free" onClick={() => send({ type: 'teenpatti_look', teenpattiId, seq: table.seq })} />
      ) : null}
      {legal.blind ? (
        <ActionButton
          label={`Blind ${chips(legal.blindCost)}`}
          hint="1× stake"
          onClick={() => send({ type: 'teenpatti_blind', teenpattiId, seq: table.seq })}
        />
      ) : null}
      {legal.chaal ? (
        <ActionButton
          label={`Chaal ${chips(legal.chaalCost)}`}
          hint={teenpattiYou?.seen ? '2× the stake' : 'match the stake'}
          onClick={() => send({ type: 'teenpatti_chaal', teenpattiId, seq: table.seq })}
        />
      ) : null}
      {legal.sideshow ? (
        <ActionButton
          label={`Side-show ${chips(legal.sideshowCost)}`}
          hint={sideshowTarget?.name ? `vs ${sideshowTarget.name}` : 'compare'}
          onClick={() => send({ type: 'teenpatti_sideshow', teenpattiId, seq: table.seq })}
        />
      ) : null}
      {legal.show ? (
        <ActionButton
          label={`Show ${chips(legal.showCost)}`}
          hint="best hand takes the pot"
          onClick={() => send({ type: 'teenpatti_show', teenpattiId, seq: table.seq })}
        />
      ) : null}
      {legal.pack && !legal.answerSideshow ? (
        <ActionButton
          label="Pack"
          hint="fold"
          tone="danger"
          onClick={() => send({ type: 'teenpatti_pack', teenpattiId, seq: table.seq })}
        />
      ) : null}
    </div>
  );

  return (
    <TableShell
      onSend={(text) => send({ type: 'teenpatti_chat', teenpattiId, text })}
      onEmoji={(emoji) => send({ type: 'teenpatti_chat', teenpattiId, text: emoji })}
      chatOpen={chatOpen}
      onChatOpenChange={setChatOpen}
      actionsExpanded={between || playing || Boolean(lastError)}
      actions={actions}
      chatEmptyHint="Table chat. Practice chips stay on this table."
    >
      <div className="flex min-h-0 flex-1 flex-col bg-chrome text-on-chrome">
        <header className="play-chrome-bar">
          <div className="play-table-logo-row">
            <PlayTableLogo />
          </div>
          {narrow ? (
            <div className="play-chrome-rail">
              {displayCode ? (
                <CopyRoomLink tableId={teenpattiId} inviteCode={displayCode} compact kind="teenpatti" />
              ) : null}
              <TableOverflowMenu items={mobileOverflowItems} />
            </div>
          ) : (
            <div className="play-chrome-rail">
              {displayCode ? (
                <CopyRoomLink tableId={teenpattiId} inviteCode={displayCode} kind="teenpatti" />
              ) : null}
              <span className="play-chrome-divider" aria-hidden />
              <Button type="button" variant="chromeLeave" onClick={leaveRoom}>
                Leave
              </Button>
            </div>
          )}
        </header>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 pb-3 sm:px-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip tone={playing ? 'playPositive' : table.status === 'result' ? 'playBrass' : 'play'}>
              {table.status === 'result' ? 'Hand over' : playing ? 'Playing' : 'Waiting'}
            </StatusChip>
            <StatusChip tone="playMuted" className="tabular-nums">
              Boot {chips(table.boot)}
            </StatusChip>
            <StatusChip tone="playMuted" className="tabular-nums">
              Pot {chips(table.pot)}
            </StatusChip>
            {playing ? (
              <StatusChip tone="playBrass" className="tabular-nums">
                Stake {chips(table.stake)}
              </StatusChip>
            ) : null}
            {displayCode ? (
              <StatusChip tone="playBrass" className="font-mono tracking-wide">
                Code {displayCode}
              </StatusChip>
            ) : null}
            {playing && toActName ? (
              <StatusChip tone="playPositive">{table.toAct === mySeat ? 'Your turn' : toActName}</StatusChip>
            ) : null}
          </div>

          <div className="relative mx-auto h-[min(52vh,26rem)] w-full max-w-3xl">
            <div className="absolute inset-x-[6%] inset-y-[8%] rounded-[50%] border border-line bg-felt shadow-felt [--on-chrome:255_255_255]" />
            <div className="absolute left-1/2 top-1/2 w-40 -translate-x-1/2 -translate-y-1/2 text-center text-on-chrome [--on-chrome:255_255_255]">
              <p className="text-[10px] font-bold uppercase tracking-wide text-brass">Pot</p>
              <p className="font-display text-3xl font-bold">{chips(table.pot)}</p>
              <p className="text-xs text-on-chrome/80">
                {table.handNumber > 0 ? `Hand #${table.handNumber}` : 'Waiting to deal'}
                <br />
                Practice chips
              </p>
            </div>
            {seats.map((seat, index) => (
              <SeatPlaque
                key={seat.seat}
                seat={seat}
                style={seatPoint(index, seats.length)}
                dealer={table.dealer === seat.seat}
                turn={playing && table.toAct === seat.seat}
                self={seat.userId === userId}
                between={between}
                canSit={between && mySeat === null && !seat.userId}
                onSit={() => sitAt(seat.seat)}
                revealed={revealed.get(seat.seat) ?? null}
                hole={seat.seat === mySeat ? myCodes : null}
              />
            ))}
          </div>

          <section className="mx-auto w-full max-w-3xl rounded-3xl border border-line bg-page p-4 text-primary">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-brass">
                  {myPlayer ? (mySeat === table.toAct && playing ? 'Your turn' : myPlayer.name ?? 'You') : 'Not seated'}
                </p>
                <p className="font-semibold">
                  {myPlayer
                    ? `${chips(teenpattiYou?.stack ?? myPlayer.stack)} · ${
                        myPlayer.packed ? 'Packed' : myPlayer.seen || teenpattiYou?.seen ? 'Seen' : myPlayer.inHand ? 'Blind' : 'Seated'
                      }`
                    : 'Take an open seat'}
                </p>
                {myLabel ? <p className="text-sm text-muted">{myLabel}</p> : null}
              </div>
              <div className="flex gap-1">
                {myPlayer?.inHand && !myPlayer.packed
                  ? (myCodes && myCodes.length > 0 ? myCodes : Array.from({ length: myPlayer.cardCount || 3 }, () => '')).map(
                      (code, index) =>
                        code ? (
                          <PlayingCard key={`${code}-${index}`} code={code} size="hand" />
                        ) : (
                          <PlayingCard key={`back-${index}`} faceDown size="hand" />
                        ),
                    )
                  : null}
              </div>
            </div>
            {table.result ? (
              <div className="mt-4 rounded-2xl border border-line p-3">
                <p className="text-xs font-bold uppercase tracking-wide text-brass">
                  {table.result.kind === 'show' ? 'Show' : 'Hand'}
                  {table.result.tie ? ' · tie' : ''}
                </p>
                <p className="font-display text-xl font-bold">
                  {table.result.winnerSeat === mySeat ? 'You win the pot' : `${table.result.winnerName} wins the pot`}
                </p>
                <p className="text-sm text-muted">{chips(table.result.pot)} practice chips</p>
                {table.result.hands.length > 0 ? (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {table.result.hands.map((hand) => (
                      <div key={hand.seat}>
                        <div className="flex gap-1">
                          {hand.cards.map((code) => (
                            <PlayingCard key={`${hand.seat}-${code}`} code={code} size="sm" highlight={hand.winner} />
                          ))}
                        </div>
                        <p className="mt-1 text-sm font-semibold">
                          {hand.seat === mySeat ? 'You' : hand.name}
                          {hand.winner ? ' ✓' : ''}
                        </p>
                        <p className="text-xs text-muted">{hand.label}</p>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}
          </section>
        </div>
      </div>

      {legal.answerSideshow ? (
        <Modal
          open
          onClose={() => {}}
          dismissible={false}
          labelledBy="tp-sideshow-title"
          size="md"
          panelClassName="border border-line bg-page text-primary"
          contentClassName="p-5"
        >
            <p className="text-xs font-bold uppercase tracking-wide text-brass">Side-show request</p>
            <h2 id="tp-sideshow-title" className="mt-1 font-display text-2xl font-bold">
              {asker?.name ?? 'A player'} wants to compare cards
            </h2>
            <p className="mt-2 text-sm text-muted">
              The weaker hand packs. If the hands tie, the player who asked packs. Decline and play continues.
            </p>
            {myLabel ? <p className="mt-2 text-sm">{myLabel}</p> : null}
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              <ActionButton
                label="Decline"
                hint="play on"
                onClick={() =>
                  send({ type: 'teenpatti_sideshow_answer', teenpattiId, accept: false, seq: table.seq })
                }
              />
              <ActionButton
                label="Accept side-show"
                hint="compare"
                onClick={() =>
                  send({ type: 'teenpatti_sideshow_answer', teenpattiId, accept: true, seq: table.seq })
                }
              />
            </div>
            {legal.pack ? (
              <div className="mt-2">
                <ActionButton
                  label="Pack"
                  hint="fold"
                  tone="danger"
                  onClick={() => send({ type: 'teenpatti_pack', teenpattiId, seq: table.seq })}
                />
              </div>
            ) : null}
        </Modal>
      ) : null}
    </TableShell>
  );
}

function SeatPlaque({
  seat,
  style,
  dealer,
  turn,
  self,
  between,
  canSit,
  onSit,
  revealed,
  hole,
}: {
  seat: SeatView;
  style: { left: string; top: string };
  dealer: boolean;
  turn: boolean;
  self: boolean;
  between: boolean;
  canSit: boolean;
  onSit: () => void;
  revealed: { cards: string[]; label: string; winner: boolean } | null;
  hole: readonly string[] | null;
}) {
  if (!seat.userId) {
    return (
      <div className="absolute w-28 -translate-x-1/2 -translate-y-1/2 sm:w-32" style={style}>
        <Button variant="unstyled"
          type="button"
          disabled={!canSit}
          onClick={onSit}
          className="w-full rounded-2xl border border-on-chrome/25 bg-chrome/80 px-2 py-2 text-left text-on-chrome [--on-chrome:255_255_255] disabled:opacity-60"
        >
          <p className="text-xs font-bold">{canSit ? 'Sit here' : 'Open'}</p>
          <p className="text-[11px] text-on-chrome/70">Seat {seat.seat + 1}</p>
        </Button>
      </div>
    );
  }

  const status = seat.packed ? 'Packed' : !seat.inHand && !between ? 'Out' : seat.seen ? 'Seen' : seat.inHand ? 'Blind' : 'Seated';
  const cards = revealed?.cards ?? (self && hole && hole.length > 0 ? [...hole] : []);
  const backs = !cards.length && seat.inHand && !seat.packed ? seat.cardCount : 0;

  return (
    <div className="absolute w-28 -translate-x-1/2 -translate-y-1/2 sm:w-32" style={style}>
      <div
        className={`rounded-2xl bg-chrome px-2 py-1.5 text-on-chrome [--on-chrome:255_255_255] ${
          seat.packed ? 'opacity-60' : ''
        } ${turn ? 'ring-2 ring-brass' : ''}`}
      >
        <div className="flex items-center gap-1">
          <PlayerAvatar userId={seat.userId} size={18} title={seat.name ?? 'Player'} />
          <p className="min-w-0 flex-1 truncate text-xs font-bold">{self ? 'You' : seat.name}</p>
          {dealer ? (
            <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brass text-[9px] font-bold text-sidebar">
              D
            </span>
          ) : null}
        </div>
        <p className="text-[11px] text-on-chrome/75">{chips(seat.stack)}</p>
        <p className="text-[11px] font-semibold text-brass">
          {status}
          {seat.isBot ? ' · bot' : ''}
          {between && seat.ready ? ' · ready' : ''}
        </p>
        {seat.lastAction ? <p className="truncate text-[10px] text-on-chrome/70">{seat.lastAction}</p> : null}
      </div>
      {cards.length > 0 ? (
        <div className="mt-1 flex justify-center gap-0.5">
          {cards.map((code, index) => (
            <PlayingCard key={`${code}-${index}`} code={code} size="xs" highlight={Boolean(revealed?.winner)} />
          ))}
        </div>
      ) : backs > 0 ? (
        <div className="mt-1 flex justify-center gap-0.5">
          {Array.from({ length: backs }, (_, index) => (
            <PlayingCard key={`back-${seat.seat}-${index}`} faceDown size="xs" />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ActionButton({
  label,
  hint,
  onClick,
  tone = 'default',
}: {
  label: string;
  hint: string;
  onClick: () => void;
  tone?: 'default' | 'danger';
}) {
  return (
    <Button variant="unstyled"
      type="button"
      onClick={onClick}
      className={`min-h-14 w-full rounded-2xl border px-3 py-2 text-left ${
        tone === 'danger' ? 'border-danger/40 text-danger' : 'border-line text-primary'
      } bg-page`}
    >
      <span className="block text-sm font-bold">{label}</span>
      <span className="block text-[11px] text-muted">{hint}</span>
    </Button>
  );
}
