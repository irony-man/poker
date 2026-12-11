'use client';

import { placeLabel, rankValue, suitName, type Card, type Suit } from '@poker/gadha-engine';
import {
  GadhaPublicViewSchema,
  GadhaYouSchema,
  type GadhaPlayerView,
  type GadhaPublicView,
  type GadhaYou,
} from '@poker/protocol';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PlayingCard } from '@/components/PlayingCard';
import { TextField } from '@/components/ui';
import { GadhaRules } from '@/components/gadha/GadhaRules';
import { MoveTimerStrip } from '@/components/TurnTimer';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { fetchGadhaChat, type GadhaChatLine } from '@/lib/api/gadha';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import { subscribeSocketMessages } from '@/lib/socketMessages';
import { useSession } from '@/lib/store';
import { sessionSocketSend } from '@/lib/ws';

const SUIT_ORDER: Record<string, number> = { s: 0, h: 1, d: 2, c: 3 };

type Gate = 'live' | 'auth' | 'missing';

export function GadhaRoom({ id, inviteHint }: { id: string; inviteHint?: string | null }) {
  const router = useRouter();
  const connection = useSession((s) => s.connection);
  const userId = useSession((s) => s.userId);
  const sessionToken = useSession((s) => s.sessionToken);
  const room = useGadhaRoom(id, connection);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [copied, setCopied] = useState(false);
  const pendingCard = useRef<string | null>(null);

  useEffect(() => {
    pendingCard.current = null;
  }, [room.view?.seq]);

  const seats = useMemo(() => (room.view ? padSeats(room.view) : []), [room.view]);
  const me = room.you?.seat ?? seats.find((seat) => seat.userId && seat.userId === userId)?.seat ?? null;
  const mine = me == null ? undefined : seats.find((seat) => seat.seat === me);
  const hostCan = room.view ? hostCanManageBots(room.view, room.raw, userId) : false;
  const canPause = Boolean(room.view && mine && !mine.isBot && pauseExposed(room.view, room.raw));
  const lobby = room.view?.phase !== 'playing';
  const legal = useMemo(() => {
    if (!room.view || !room.you || room.view.paused) return new Set<string>();
    if (room.view.toAct == null || room.you.seat !== room.view.toAct) return new Set<string>();
    return new Set(room.you.legal ?? []);
  }, [room.view, room.you]);
  const hand = useMemo(() => sortHand(room.you?.hand ?? []), [room.you?.hand]);
  const displayCode = room.view?.inviteCode || inviteHint || '';
  const deadline = room.view ? turnDeadline(room.view) : null;

  const send = useCallback((payload: Record<string, unknown>) => sessionSocketSend(payload), []);

  function play(card: string) {
    if (!room.view || !legal.has(card) || pendingCard.current) return;
    pendingCard.current = card;
    if (!send({ type: 'gadha_play', gadhaId: id, card, seq: room.view.seq })) {
      pendingCard.current = null;
      room.setError('Reconnecting…');
    }
  }

  function copyCode() {
    if (!displayCode || typeof window === 'undefined') return;
    const link = `${window.location.origin}/gadha-ladan/${id}?invite=${encodeURIComponent(displayCode)}`;
    const text = `Join my Gadha Ladan table\nCode: ${displayCode}\n${link}`;
    void navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      },
      () => room.setError('Could not copy the room code'),
    );
  }

  function sendChat(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    send({ type: 'gadha_chat', gadhaId: id, text });
    setDraft('');
  }

  if (room.gate === 'auth') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-page px-4 text-center text-primary">
        <h1 className="text-xl font-semibold">Sign in to sit</h1>
        <p className="max-w-sm text-sm text-muted">This table is on the server. Practice against bots stays in the browser when you are signed out.</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Button href={authHref('sign-in', `/gadha-ladan/${id}`)}>Sign in</Button>
          <Button variant="ghost" href="/gadha-ladan">
            Back to Gadha Ladan
          </Button>
        </div>
      </div>
    );
  }

  if (room.gate === 'missing') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-page px-4 text-center text-primary">
        <h1 className="text-xl font-semibold">This table is not open</h1>
        <p className="max-w-sm text-sm text-muted">{room.error ?? 'Open a new table and share the room code.'}</p>
        <Button href="/gadha-ladan">Back to Gadha Ladan</Button>
      </div>
    );
  }

  if (!room.view) {
    return (
      <div className="flex h-full items-center justify-center bg-page text-sm text-muted">
        {connection === 'open' ? 'Joining the table…' : 'Connecting…'}
      </div>
    );
  }

  const view = room.view;
  const anchor = me ?? 0;
  const around = [0, 1, 2, 3].map((delta) => seats[(anchor + delta) % 4]!);
  const finished = view.phase === 'finished';
  const whuffie = finished ? room.whuffie : null;
  const banner = bannerFor(view, me);

  return (
    <div className="flex h-full min-h-0 flex-col bg-page text-primary">
      <header
        className="flex shrink-0 flex-wrap items-center gap-2 bg-chrome px-3 py-2 text-on-chrome"
        style={{ ['--on-chrome' as string]: '255 255 255' }}
      >
        <Button
          variant="chrome"
          size="sm"
          onClick={() => {
            room.leave();
            router.push('/gadha-ladan');
          }}
        >
          Leave
        </Button>
        <h1 className="text-sm font-semibold sm:text-base">{view.name || 'Gadha Ladan'}</h1>
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs">Round {view.round}</span>
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs capitalize">{view.phase}</span>
        {displayCode ? (
          <Button variant="unstyled" type="button" className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold" onClick={copyCode}>
            {copied ? 'Copied' : `Code ${displayCode}`}
          </Button>
        ) : null}
        <Button variant="unstyled" type="button" className="ml-auto text-sm font-semibold text-brass" onClick={() => setRulesOpen(true)}>
          Rules
        </Button>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <FeltSeat
              player={around[2]!}
              active={view.phase === 'playing' && view.toAct === around[2]!.seat}
              label={seatName(around[2]!, userId)}
              canSit={lobby && me == null}
              onSit={() => send({ type: 'gadha_sit', gadhaId: id, seat: around[2]!.seat })}
              className="absolute left-1/2 top-2 z-10 -translate-x-1/2"
            />
            <FeltSeat
              player={around[1]!}
              active={view.phase === 'playing' && view.toAct === around[1]!.seat}
              label={seatName(around[1]!, userId)}
              canSit={lobby && me == null}
              onSit={() => send({ type: 'gadha_sit', gadhaId: id, seat: around[1]!.seat })}
              className="absolute left-2 top-1/2 z-10 -translate-y-1/2"
            />
            <FeltSeat
              player={around[3]!}
              active={view.phase === 'playing' && view.toAct === around[3]!.seat}
              label={seatName(around[3]!, userId)}
              canSit={lobby && me == null}
              onSit={() => send({ type: 'gadha_sit', gadhaId: id, seat: around[3]!.seat })}
              className="absolute right-2 top-1/2 z-10 -translate-y-1/2"
            />
            {me == null ? (
              <FeltSeat
                player={around[0]!}
                active={view.phase === 'playing' && view.toAct === around[0]!.seat}
                label={seatName(around[0]!, userId)}
                canSit={lobby}
                onSit={() => send({ type: 'gadha_sit', gadhaId: id, seat: around[0]!.seat })}
                className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2"
              />
            ) : null}
            <div className="table-theme felt-surface absolute inset-x-[14%] inset-y-[16%] rounded-[999px] border border-line" />
            <div className="absolute left-1/2 top-1/2 z-20 flex max-w-[70%] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2">
              {banner ? (
                <p
                  className="max-w-xs rounded-full bg-chrome px-3 py-1 text-center text-xs font-semibold text-on-chrome"
                  style={{ ['--on-chrome' as string]: '255 255 255' }}
                >
                  {banner}
                </p>
              ) : null}
              <div className="flex items-end justify-center gap-1">
                {view.pile.map((play) => (
                  <div key={`${play.seat}-${play.card}`} className={cn('flex flex-col items-center', play.thulla && 'rounded-md ring-2 ring-danger')}>
                    <PlayingCard code={play.card} size="handSm" />
                    <span className="mt-0.5 text-[10px] font-semibold text-on-chrome">
                      {seatName(seats[play.seat] ?? emptySeat(play.seat), userId)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <section className="shrink-0 border-t border-line bg-panel px-3 py-3">
            {deadline != null ? <MoveTimerStrip endsAt={deadline} totalMs={view.turnTimeMs} /> : null}
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
              <p>
                <span className="font-semibold">{mine ? seatName(mine, userId) : 'Watching'}</span>
                {mine?.safe ? <span className="ml-2 rounded-full bg-positive/15 px-2 py-0.5 text-xs font-semibold text-positive">Safe</span> : null}
                {mine?.ready && lobby ? <span className="ml-2 rounded-full bg-brass/20 px-2 py-0.5 text-xs font-semibold text-brass">Ready</span> : null}
              </p>
              <p className="text-muted">{statusLine(view, me, legal.size)}</p>
            </div>
            {view.lastRound && view.pile.length === 0 && view.phase === 'playing' ? (
              <p className="mb-2 text-sm text-primary">{view.lastRound.summary}</p>
            ) : null}
            {room.error ? <p className="mb-2 text-sm text-danger">{room.error}</p> : null}
            {view.phase === 'playing' ? (
              <div className="flex justify-center gap-1 overflow-x-auto overflow-y-hidden pb-1">
                {hand.map((card) => {
                  const can = legal.has(card);
                  return (
                    <Button variant="unstyled"
                      key={card}
                      type="button"
                      disabled={!can}
                      className={cn('rounded-md', can ? 'cursor-pointer' : 'cursor-default')}
                      onClick={() => play(card)}
                      aria-label={`Play ${card}`}
                    >
                      <PlayingCard code={card} size="hand" highlight={can} dimmed={!can && view.toAct === me && !mine?.safe} />
                    </Button>
                  );
                })}
                {hand.length === 0 ? <p className="py-6 text-sm text-muted">{mine?.safe ? 'You are safe.' : 'Your hand is empty.'}</p> : null}
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {me == null
                  ? seats
                      .filter((seat) => !seat.userId)
                      .map((seat) => (
                        <Button key={seat.seat} type="button" onClick={() => send({ type: 'gadha_sit', gadhaId: id, seat: seat.seat })}>
                          Sit {seat.seat + 1}
                        </Button>
                      ))
                  : null}
                {me != null && !mine?.isBot ? (
                  <Button type="button" onClick={() => send({ type: 'gadha_set_ready', gadhaId: id, ready: !mine?.ready })}>
                    {mine?.ready ? 'Not ready' : 'Ready'}
                  </Button>
                ) : null}
                {me != null ? (
                  <Button type="button" variant="ghost" onClick={() => send({ type: 'gadha_stand', gadhaId: id, seat: me })}>
                    Stand
                  </Button>
                ) : null}
                {hostCan && seats.some((seat) => !seat.userId) ? (
                  <Button type="button" variant="ghost" onClick={() => send({ type: 'gadha_add_bot', gadhaId: id })}>
                    Add bot
                  </Button>
                ) : null}
                {hostCan
                  ? seats
                      .filter((seat) => seat.isBot)
                      .map((seat) => (
                        <Button
                          key={seat.seat}
                          type="button"
                          variant="ghost"
                          onClick={() => send({ type: 'gadha_remove_bot', gadhaId: id, seat: seat.seat })}
                        >
                          Remove {seat.name ?? 'bot'}
                        </Button>
                      ))
                  : null}
              </div>
            )}
            {canPause ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() => send({ type: 'gadha_pause', gadhaId: id, paused: !view.paused })}
              >
                {view.paused ? 'Resume' : 'Pause'}
              </Button>
            ) : null}
            <Button variant="unstyled" type="button" className="mt-1 text-xs font-semibold text-muted md:hidden" onClick={() => setLogOpen((open) => !open)}>
              {logOpen ? 'Hide table' : 'Chat and log'}
            </Button>
          </section>
        </div>

        <aside
          className={cn(
            'w-72 shrink-0 flex-col bg-sidebar text-on-chrome',
            logOpen ? 'absolute inset-y-0 right-0 z-30 flex' : 'hidden md:flex',
          )}
          style={{ ['--on-chrome' as string]: '255 255 255' }}
        >
          <div className="border-b border-white/10 px-4 py-3">
            <div className="flex justify-between text-xs font-semibold tracking-wide text-on-chrome/70">
              <span>PLAYERS</span>
              <span>CARDS</span>
            </div>
            {seats.map((seat) => (
              <div key={seat.seat} className="mt-2 flex items-center gap-2 text-sm">
                {seat.userId ? (
                  <PlayerAvatar userId={seat.userId} avatarId={seat.avatarId} avatarUrl={seat.avatarUrl} size={22} title={seatName(seat, userId)} />
                ) : (
                  <span className="h-2 w-2 rounded-full bg-white/30" />
                )}
                <span className={cn('h-2 w-2 rounded-full', view.toAct === seat.seat && !finished ? 'bg-brass' : 'bg-white/30')} />
                <span className="min-w-0 flex-1 truncate">
                  {seat.userId || seat.isBot ? seatName(seat, userId) : 'Open'}
                  {seat.isBot ? <span className="ml-1 text-xs text-on-chrome/60">Bot</span> : null}
                  {seat.safe ? <span className="ml-1 text-xs text-brass">Safe</span> : null}
                  {seat.ready && lobby && seat.userId ? <span className="ml-1 text-xs text-on-chrome/60">Ready</span> : null}
                </span>
                <b>{seat.cardCount}</b>
              </div>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            <p className="text-xs font-semibold tracking-wide text-on-chrome/70">CHAT</p>
            <ul className="mt-2 space-y-1.5 text-sm" aria-label="Table chat">
              {room.chat.length === 0 ? <li className="text-on-chrome/60">No messages yet.</li> : null}
              {room.chat.map((line) => (
                <li key={`${line.at}-${line.userId}-${line.text}`} className={line.userId === 'system' ? 'text-on-chrome/70' : 'text-on-chrome'}>
                  {line.userId === 'system' ? line.text : `${line.name}: ${line.text}`}
                </li>
              ))}
            </ul>
            <form className="mt-3 flex gap-2" onSubmit={sendChat}>
              <label className="sr-only" htmlFor="gadha-chat">
                Message
              </label>
              <TextField
                variant="unstyled"
                id="gadha-chat"
                value={draft}
                maxLength={280}
                onChange={(event) => setDraft(event.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-white/15 bg-white/10 px-2 py-1.5 text-sm text-on-chrome outline-none"
                placeholder="Say something"
              />
              <Button variant="unstyled" type="submit" className="text-sm font-semibold text-brass">
                Send
              </Button>
            </form>
            <p className="mt-4 text-xs font-semibold tracking-wide text-on-chrome/70">GAME LOG</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {[...view.log].reverse().map((line, index) => (
                <li key={`${index}-${line.text}`} className={logTone(line.tone)}>
                  {line.text}
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {finished ? (
        <Modal
          open={finished}
          onClose={() => {}}
          dismissible={false}
          labelledBy="gadha-room-result"
          size="md"
          zClass="z-40"
          panelClassName="lobby-paper border border-line bg-panel text-primary"
          contentClassName="p-5"
        >
            <p className="text-xs font-semibold uppercase tracking-wide text-brass">Result</p>
            <h2 id="gadha-room-result" className="mt-1 text-2xl font-semibold">
              {view.noGadha ? 'No Gadha' : `${seatName(seats[view.gadhaSeat ?? 0] ?? emptySeat(0), userId)} is the Gadha`}
            </h2>
            {whuffie ? <p className="mt-2 text-sm font-semibold text-positive">{whuffie}</p> : null}
            <ol className="mt-4 space-y-2 text-sm">
              {finishOrder(seats, view.gadhaSeat).map((seat) => (
                <li key={seat.seat} className="flex items-center justify-between rounded-xl bg-raised px-3 py-2">
                  <span>
                    {seat.safePlace ? placeLabel(seat.safePlace) : 'Gadha'}
                    <span className="ml-2 font-semibold">{seatName(seat, userId)}</span>
                  </span>
                  <span className="text-muted">{seat.cardCount} left</span>
                </li>
              ))}
            </ol>
            <div className="mt-5 flex flex-wrap gap-2">
              {me != null && !mine?.isBot ? (
                <Button type="button" disabled={mine?.ready} onClick={() => send({ type: 'gadha_set_ready', gadhaId: id, ready: true })}>
                  {mine?.ready ? 'Waiting for the table' : 'Ready'}
                </Button>
              ) : null}
              {hostCan && seats.some((seat) => !seat.userId) ? (
                <Button type="button" variant="ghost" onClick={() => send({ type: 'gadha_add_bot', gadhaId: id })}>
                  Add bot
                </Button>
              ) : null}
              {hostCan
                ? seats
                    .filter((seat) => seat.isBot)
                    .map((seat) => (
                      <Button
                        key={seat.seat}
                        type="button"
                        variant="ghost"
                        onClick={() => send({ type: 'gadha_remove_bot', gadhaId: id, seat: seat.seat })}
                      >
                        Remove {seat.name ?? 'bot'}
                      </Button>
                    ))
                : null}
              <Button
                variant="ghost"
                onClick={() => {
                  room.leave();
                  router.push('/gadha-ladan');
                }}
              >
                Back to lobby
              </Button>
            </div>
        </Modal>
      ) : null}
      <GadhaRules open={rulesOpen} onClose={() => setRulesOpen(false)} botLevel={view.botLevel} />
      {logOpen ? (
        <Button variant="unstyled" type="button" className="fixed inset-0 z-20 bg-overlay/40 md:hidden" aria-label="Close chat and log" onClick={() => setLogOpen(false)} />
      ) : null}
    </div>
  );
}

function useGadhaRoom(gadhaId: string, connection: string) {
  const sessionToken = useSession((s) => s.sessionToken);
  const [view, setView] = useState<GadhaPublicView | null>(null);
  const [you, setYou] = useState<GadhaYou | null>(null);
  const [raw, setRaw] = useState<Record<string, unknown> | null>(null);
  const [chat, setChat] = useState<GadhaChatLine[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [gate, setGate] = useState<Gate>('live');
  const [whuffie, setWhuffie] = useState<string | null>(null);
  const seenRef = useRef(false);
  const stoppedRef = useRef(false);
  const userId = useSession((s) => s.userId);

  const leave = useCallback(() => {
    stoppedRef.current = true;
    seenRef.current = true;
    sessionSocketSend({ type: 'leave_gadha', gadhaId });
  }, [gadhaId]);

  useEffect(() => {
    seenRef.current = false;
    stoppedRef.current = false;
    setView(null);
    setYou(null);
    setRaw(null);
    setGate('live');
    setWhuffie(null);
    setError(null);
  }, [gadhaId]);

  useEffect(() => {
    let cancelled = false;
    void fetchGadhaChat(gadhaId, sessionToken ? { sessionToken } : undefined)
      .then((data) => {
        if (cancelled || !data.messages) return;
        setChat((prev) => mergeChat(data.messages, prev));
      })
      .catch(() => {
        /* chat history is optional until the room answers */
      });
    return () => {
      cancelled = true;
    };
  }, [gadhaId, sessionToken]);

  useEffect(() => {
    return subscribeSocketMessages((incoming) => {
      const msg = asRecord(incoming);
      if (!msg || typeof msg.type !== 'string') return;
      if (msg.type === 'gadha_state_sync') {
        const body = asRecord(msg.gadha);
        const parsed = GadhaPublicViewSchema.safeParse(body);
        const youParsed = GadhaYouSchema.safeParse(msg.you ?? { seat: null });
        if (!parsed.success || parsed.data.id !== gadhaId || !youParsed.success) return;
        seenRef.current = true;
        setGate('live');
        setView(parsed.data);
        setYou(youParsed.data);
        setRaw(body);
        setError(null);
        if (parsed.data.phase === 'playing') setWhuffie(null);
        const award = whuffieLine(msg, userId);
        if (award) setWhuffie(award);
        return;
      }
      if (msg.type === 'gadha_chat' && msg.gadhaId === gadhaId) {
        const line = chatLine(msg);
        if (!line) return;
        setChat((prev) => mergeChat(prev, [line]));
        return;
      }
      if (msg.type !== 'error' || stoppedRef.current) return;
      const code = typeof msg.code === 'string' ? msg.code : '';
      if (code === 'bad_auth') return;
      const message = typeof msg.message === 'string' ? msg.message : 'Something went wrong';
      if (code === 'auth') {
        stoppedRef.current = true;
        setGate('auth');
        setError(message);
        return;
      }
      if (code === 'not_found' || code === 'room_closed') {
        stoppedRef.current = true;
        setGate('missing');
        setError(message);
        return;
      }
      if (seenRef.current) setError(message);
    });
  }, [gadhaId, userId]);

  useEffect(() => {
    const join = () => {
      if (stoppedRef.current || seenRef.current) return;
      if (useSession.getState().connection !== 'open') return;
      sessionSocketSend({ type: 'join_gadha', gadhaId });
    };
    join();
    const timer = window.setInterval(join, 500);
    return () => {
      window.clearInterval(timer);
      if (!stoppedRef.current) sessionSocketSend({ type: 'leave_gadha', gadhaId });
    };
  }, [gadhaId]);

  useEffect(() => {
    if (connection !== 'open' || stoppedRef.current) return;
    seenRef.current = false;
    sessionSocketSend({ type: 'join_gadha', gadhaId });
  }, [connection, gadhaId]);

  return { view, you, raw, chat, error, setError, gate, whuffie, leave };
}

function FeltSeat({
  player,
  active,
  label,
  canSit,
  onSit,
  className,
}: {
  player: GadhaPlayerView;
  active: boolean;
  label: string;
  canSit: boolean;
  onSit: () => void;
  className?: string;
}) {
  if (!player.userId && !player.isBot) {
    return (
      <Button variant="unstyled"
        type="button"
        disabled={!canSit}
        onClick={onSit}
        className={cn(
          'rounded-full bg-chrome px-3 py-1 text-xs font-semibold text-on-chrome disabled:opacity-60',
          className,
        )}
        style={{ ['--on-chrome' as string]: '255 255 255' }}
      >
        {canSit ? `Sit ${label === 'Open' ? player.seat + 1 : label}` : 'Open'}
      </Button>
    );
  }
  const fan = Math.min(3, player.cardCount);
  return (
    <div className={cn('flex flex-col items-center gap-1', className)}>
      <div className="flex">
        {Array.from({ length: fan }, (_, index) => (
          <div key={index} className={index === 0 ? '' : '-ml-4'}>
            <PlayingCard faceDown size="peek" />
          </div>
        ))}
      </div>
      <p
        className={cn('rounded-full bg-chrome px-2 py-0.5 text-xs font-semibold text-on-chrome', active && 'ring-2 ring-brass')}
        style={{ ['--on-chrome' as string]: '255 255 255' }}
      >
        {label}
        {player.safe ? ' · Safe' : ` · ${player.cardCount}`}
      </p>
    </div>
  );
}

function padSeats(view: GadhaPublicView): GadhaPlayerView[] {
  const bySeat = new Map(view.seats.map((seat) => [seat.seat, seat]));
  return [0, 1, 2, 3].map((seat) => bySeat.get(seat) ?? emptySeat(seat));
}

function emptySeat(seat: number): GadhaPlayerView {
  return {
    seat,
    userId: null,
    name: null,
    isBot: false,
    ready: false,
    connected: false,
    cardCount: 0,
    safe: false,
    safePlace: null,
  };
}

function seatName(player: GadhaPlayerView, userId: string | null): string {
  if (player.userId && userId && player.userId === userId) return 'You';
  if (player.name) return player.name;
  if (player.isBot) return 'Bot';
  return 'Open';
}

function hostCanManageBots(view: GadhaPublicView, raw: Record<string, unknown> | null, userId: string | null): boolean {
  if (raw) {
    if (typeof raw.canAddBot === 'boolean') return raw.canAddBot;
    if (typeof raw.hostCanAddBot === 'boolean') return raw.hostCanAddBot;
    if (typeof raw.canManageBots === 'boolean') return raw.canManageBots;
  }
  if (!userId || view.hostUserId !== userId) return false;
  return view.phase !== 'playing';
}

function pauseExposed(view: GadhaPublicView, raw: Record<string, unknown> | null): boolean {
  if (!raw || !('paused' in raw) || typeof raw.paused !== 'boolean') return false;
  return view.phase === 'playing';
}

function turnDeadline(view: GadhaPublicView): number | null {
  if (view.phase !== 'playing') return null;
  if (typeof view.turnEndsAt !== 'number' || view.turnEndsAt <= 0) return null;
  if (!view.turnTimeMs) return null;
  return view.turnEndsAt;
}

function actingName(view: GadhaPublicView, me: number | null): string {
  if (view.toAct == null) return 'The next player';
  if (view.toAct === me) return 'You';
  return view.seats.find((seat) => seat.seat === view.toAct)?.name ?? 'The next player';
}

function bannerFor(view: GadhaPublicView, me: number | null): string | null {
  if (view.paused) return 'The table is paused.';
  if (view.phase === 'lobby') return 'Sit down and tap Ready. The deal starts when the table is full and every person is ready.';
  if (view.phase === 'finished') return null;
  const who = actingName(view, me);
  if (view.mustLeadAce && view.pile.length === 0) {
    return who === 'You' ? 'You must lead the ace of spades.' : `${who} must lead the ace of spades.`;
  }
  if (view.toAct === me) return 'Your turn.';
  if (view.toAct != null) return `Waiting for ${who}.`;
  return null;
}

function statusLine(view: GadhaPublicView, me: number | null, legalCount: number): string {
  if (view.phase === 'finished') return 'Deal over';
  if (view.phase === 'lobby') {
    const ready = view.seats.filter((seat) => seat.userId && seat.ready).length;
    const seated = view.seats.filter((seat) => seat.userId).length;
    return `${seated}/4 seated · ${ready} ready`;
  }
  if (view.paused) return 'Paused';
  if (view.toAct === me) {
    if (view.mustLeadAce) return 'Lead the ace of spades';
    if (view.leadSuit) return `Follow ${suitName(view.leadSuit as Suit).toLowerCase()}. ${legalCount} playable.`;
    return `Your lead. ${legalCount} playable.`;
  }
  return `Waiting for ${actingName(view, me)}`;
}

function finishOrder(seats: GadhaPlayerView[], gadhaSeat: number | null): GadhaPlayerView[] {
  const safe = seats.filter((seat) => seat.safePlace != null).sort((a, b) => a.safePlace! - b.safePlace!);
  const gadha = gadhaSeat == null ? [] : seats.filter((seat) => seat.seat === gadhaSeat && seat.safePlace == null);
  return [...safe, ...gadha];
}

function logTone(tone: string): string {
  if (tone === 'thulla' || tone === 'gadha') return 'text-brass';
  if (tone === 'safe') return 'text-on-chrome';
  return 'text-on-chrome/80';
}

function sortHand(cards: readonly string[]): string[] {
  return [...cards].sort((a, b) => {
    const suit = (SUIT_ORDER[a[1] ?? ''] ?? 9) - (SUIT_ORDER[b[1] ?? ''] ?? 9);
    if (suit !== 0) return suit;
    return rankValue(b as Card) - rankValue(a as Card);
  });
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
}

function chatLine(msg: Record<string, unknown>): GadhaChatLine | null {
  if (typeof msg.text !== 'string' || typeof msg.userId !== 'string') return null;
  return {
    userId: msg.userId,
    name: typeof msg.name === 'string' ? msg.name : 'Player',
    text: msg.text,
    at: typeof msg.at === 'number' ? msg.at : Date.now(),
  };
}

function mergeChat(left: readonly GadhaChatLine[], right: readonly GadhaChatLine[]): GadhaChatLine[] {
  const map = new Map<string, GadhaChatLine>();
  for (const line of [...left, ...right]) {
    map.set(`${line.at}:${line.userId}:${line.text}`, line);
  }
  return [...map.values()].sort((a, b) => a.at - b.at);
}

function whuffieLine(msg: Record<string, unknown>, userId: string | null): string | null {
  const personal = awardText(asRecord(msg.you), userId, true);
  if (personal) return personal;
  return awardText(asRecord(msg.gadha), userId, false);
}

function awardText(source: Record<string, unknown> | null, userId: string | null, personal: boolean): string | null {
  if (!source) return null;
  const keys = ['whuffieAwarded', 'whuffiesAwarded', 'awardedWhuffie', 'whuffieCredit', 'whuffies'];
  for (const key of keys) {
    if (!(key in source)) continue;
    const value = source[key];
    if (value === true || value === 1) return personal ? '+1 Whuffie' : 'A Whuffie was awarded';
    if (typeof value === 'number' && value > 0) {
      return personal ? `+${value} Whuffie` : 'A Whuffie was awarded';
    }
    if (typeof value === 'string' && value.trim()) return value.trim();
    if (Array.isArray(value)) {
      const ids = value.filter((item): item is string => typeof item === 'string');
      if (ids.length === 0) continue;
      if (userId && ids.includes(userId)) return '+1 Whuffie';
      return 'A Whuffie was awarded';
    }
  }
  return null;
}
