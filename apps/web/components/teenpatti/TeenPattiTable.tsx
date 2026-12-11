'use client';
import { Button } from '@/components/ui';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  applyAction,
  cardToString,
  chooseBotAction,
  createTable,
  legal,
  rankHand,
  type Card,
  type GameAction,
  type HandState,
  type Seat,
} from '@poker/teenpatti-engine';
import { PlayingCard } from '@/components/PlayingCard';
import { Modal } from '@/components/ui/Modal';
import { readStoredSession } from '@/lib/session';

const BOOTS = [10, 20, 50, 100];

function chips(n: number): string {
  return n.toLocaleString('en-US');
}

function readBoot(raw: string | null): number {
  const n = Number(raw);
  return BOOTS.includes(n) ? n : 50;
}

function seatPoint(index: number, count: number): { left: string; top: string } {
  const angle = Math.PI / 2 + (2 * Math.PI * index) / count;
  const x = 50 + Math.cos(angle) * 38;
  const y = 46 + Math.sin(angle) * 36;
  return { left: `${x}%`, top: `${y}%` };
}

export function TeenPattiTable() {
  const params = useSearchParams();
  const boot = readBoot(params.get('boot'));
  const [state, setState] = useState<HandState | null>(null);
  const [seconds, setSeconds] = useState(20);

  useEffect(() => {
    const name = readStoredSession()?.name?.trim() || 'You';
    setState(createTable({ boot, bots: 5, humanName: name, seed: (Date.now() ^ boot) >>> 0 }));
  }, [boot]);

  useEffect(() => {
    if (!state) return;
    const humanInvolved = (id: string | undefined) => id === 'human';

    if (state.phase === 'side-show-result' && state.sideResult) {
      const mine =
        humanInvolved(state.sideResult.askerId) || humanInvolved(state.sideResult.targetId);
      const wait = mine ? 4500 : 700;
      const timer = window.setTimeout(() => {
        setState((prev) => {
          if (!prev || prev.phase !== 'side-show-result') return prev;
          const next = applyAction(prev, { type: 'dismiss-side-show' });
          return next.ok ? next.state : prev;
        });
      }, wait);
      return () => window.clearTimeout(timer);
    }

    const actor = state.seats[state.toAct];
    if (!actor?.bot) return;
    if (state.phase !== 'betting' && state.phase !== 'side-show-offer') return;
    const timer = window.setTimeout(() => {
      setState((prev) => {
        if (!prev) return prev;
        const seat = prev.seats[prev.toAct];
        if (!seat?.bot) return prev;
        if (prev.phase !== 'betting' && prev.phase !== 'side-show-offer') return prev;
        const chosen = applyAction(prev, chooseBotAction(prev));
        if (chosen.ok) return chosen.state;
        const packed = applyAction(prev, { type: 'pack' });
        return packed.ok ? packed.state : prev;
      });
    }, 700);
    return () => window.clearTimeout(timer);
  }, [state]);

  useEffect(() => {
    if (!state) return;
    const actor = state.seats[state.toAct];
    if (!actor || actor.bot) return;
    const limit = state.phase === 'side-show-offer' ? 9 : state.phase === 'betting' ? 20 : 0;
    if (!limit) return;
    const started = Date.now();
    setSeconds(limit);
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((limit * 1000 - (Date.now() - started)) / 1000));
      setSeconds(left);
      if (left > 0) return;
      window.clearInterval(timer);
      setState((prev) => {
        if (!prev) return prev;
        const seat = prev.seats[prev.toAct];
        if (!seat || seat.bot || seat.id !== 'human') return prev;
        if (prev.phase === 'side-show-offer') {
          const next = applyAction(prev, { type: 'respond-side-show', accept: false });
          return next.ok ? next.state : prev;
        }
        if (prev.phase === 'betting') {
          const next = applyAction(prev, { type: 'pack' });
          return next.ok ? next.state : prev;
        }
        return prev;
      });
    }, 250);
    return () => window.clearInterval(timer);
  }, [state?.phase, state?.toAct, state?.handNumber]);

  function act(action: GameAction) {
    setState((prev) => {
      if (!prev) return prev;
      const next = applyAction(prev, action);
      return next.ok ? next.state : prev;
    });
  }

  if (!state) {
    return <div className="grid h-full place-items-center bg-page text-muted">Dealing a practice hand…</div>;
  }

  const human = state.seats.find((seat) => seat.id === 'human') ?? state.seats[0]!;
  const actor = state.seats[state.toAct];
  const myTurn = state.phase === 'betting' && actor?.id === 'human';
  const options = legal(state);
  const active = state.seats.filter((seat) => seat.status === 'active').length;
  const target =
    options.sideShowTarget != null ? state.seats[options.sideShowTarget] : null;

  return (
    <div className="flex h-full min-h-0 flex-col bg-page text-primary">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 bg-chrome px-4 py-3 text-on-chrome [--on-chrome:255_255_255]">
        <Link href="/teen-patti" className="text-sm font-semibold text-brass">
          Leave
        </Link>
        <p className="font-display text-sm font-bold">Teen Patti · Practice</p>
        <p className="text-xs text-on-chrome/80">Boot {chips(state.config.boot)}</p>
        <p className="text-xs text-on-chrome/80">Hand #{state.handNumber}</p>
        <p className="text-xs text-on-chrome/80">Chaal limit {chips(state.config.chaalLimit)}</p>
        <p className="ml-auto text-xs text-brass">Practice chips · wallet not used</p>
      </header>

      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-h-0 flex-col overflow-y-auto px-3 py-4">
          <div className="relative mx-auto h-[min(52vh,26rem)] w-full max-w-3xl">
            <div className="absolute inset-x-[6%] inset-y-[8%] rounded-[50%] border border-line bg-felt shadow-felt [--on-chrome:255_255_255]" />
            <div className="absolute left-1/2 top-1/2 w-36 -translate-x-1/2 -translate-y-1/2 text-center text-on-chrome [--on-chrome:255_255_255]">
              <p className="text-[10px] font-bold uppercase tracking-wide text-brass">Pot</p>
              <p className="font-display text-3xl font-bold">{chips(state.pot)}</p>
              <p className="text-xs text-on-chrome/80">
                Boot {chips(state.config.boot)}
                <br />
                Stake {chips(state.stake)} (blind)
              </p>
            </div>
            {state.seats.map((seat, index) => (
              <SeatPlaque
                key={seat.id}
                seat={seat}
                style={seatPoint(index, state.seats.length)}
                dealer={index === state.dealer}
                turn={index === state.toAct && state.phase === 'betting'}
                revealed={state.showdown?.hands.find((hand) => hand.seatId === seat.id) ?? null}
              />
            ))}
          </div>

          <section className="mx-auto mt-2 w-full max-w-3xl rounded-3xl border border-line bg-page p-4">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-brass">
                  {myTurn ? `Your turn · ${seconds}s` : actor ? `Waiting for ${actor.name}` : 'Between hands'}
                </p>
                <p className="font-semibold text-primary">
                  {human.name} · {chips(human.stack)} · {human.status === 'packed' ? 'Packed' : human.seen ? 'Seen' : 'Blind'}
                </p>
                {human.seen && human.cards.length === 3 ? (
                  <p className="text-sm text-muted">{rankHand(human.cards).label}</p>
                ) : (
                  <p className="text-sm text-muted">
                    {human.status === 'active' ? 'Playing blind. Seen bets are double.' : 'Out of this hand.'}
                  </p>
                )}
              </div>
              <div className="flex gap-1">
                {human.cards.length === 3
                  ? human.cards.map((card, index) =>
                      human.seen || state.showdown?.hands.some((hand) => hand.seatId === human.id) ? (
                        <PlayingCard key={`${cardToString(card)}-${index}`} code={cardToString(card)} size="hand" />
                      ) : (
                        <PlayingCard key={`back-${index}`} faceDown size="hand" />
                      ),
                    )
                  : null}
              </div>
            </div>

            {myTurn ? (
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {!human.seen ? (
                  <ActionButton onClick={() => act({ type: 'see' })} label="See cards" hint="free" />
                ) : null}
                <ActionButton
                  onClick={() => act({ type: 'chaal' })}
                  disabled={!options.chaal}
                  label={human.seen ? `Chaal ${chips(options.chaalCost)}` : `Blind ${chips(options.chaalCost)}`}
                  hint={human.seen ? '2×' : 'chaal · 1×'}
                />
                <ActionButton
                  onClick={() => act({ type: 'raise' })}
                  disabled={!options.raise}
                  label={`Raise ${chips(options.raiseCost)}`}
                  hint={human.seen ? '4×' : '2×'}
                />
                <ActionButton onClick={() => act({ type: 'pack' })} label="Pack" hint="fold" tone="danger" />
                <ActionButton
                  onClick={() => act({ type: 'side-show' })}
                  disabled={!options.sideShow}
                  label="Side-show"
                  hint={
                    !human.seen
                      ? 'seen only'
                      : active < 3
                        ? 'at 3 left'
                        : target
                          ? `vs ${target.name}`
                          : 'no seen player'
                  }
                />
                <ActionButton
                  onClick={() => act({ type: 'show' })}
                  disabled={!options.show}
                  label="Show"
                  hint={active === 2 ? chips(options.showCost) : 'at 2 left'}
                />
              </div>
            ) : null}
          </section>
        </div>

        <aside className="flex min-h-0 flex-col gap-4 border-t border-line bg-page p-4 lg:border-l lg:border-t-0">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wide text-muted">This hand</h2>
            <ul className="mt-2 flex max-h-64 flex-col gap-1 overflow-y-auto text-sm text-primary">
              {state.log.map((line) => (
                <li key={line.id}>{line.text}</li>
              ))}
            </ul>
          </div>
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <Fact label="Boot" value={chips(state.config.boot)} />
            <Fact
              label="Max blinds"
              value={state.config.maxBlindRounds == null ? 'Off' : `${state.config.maxBlindRounds} rounds`}
            />
            <Fact label="Chaal limit" value={chips(state.config.chaalLimit)} />
            <Fact label="Pot limit" value={chips(state.config.potLimit)} />
          </dl>
          <p className="text-xs text-muted">
            Pot limit is the figure from the table frames (4× the chaal limit). Raises stop at the chaal limit.
          </p>
        </aside>
      </div>

      {state.phase === 'side-show-offer' && state.offer && state.offer.targetId === 'human' ? (
        <Modal
          open
          onClose={() => {}}
          dismissible={false}
          labelledBy="tp-sideshow-title"
          size="md"
          zClass="z-30"
          panelClassName="border border-line bg-page text-primary"
          contentClassName="p-5"
        >
            <p className="text-xs font-bold uppercase tracking-wide text-brass">Side-show request · {seconds}s</p>
            <h2 id="tp-sideshow-title" className="mt-1 font-display text-2xl font-bold">{state.offer.askerName} wants to compare cards</h2>
            <p className="mt-2 text-sm text-muted">
              Only you two see both hands. The weaker hand packs. If the hands tie, the player who asked packs.
              If you decline, play continues.
            </p>
            <div className="mt-4 flex items-center gap-3">
              <CardRow codes={human.seen ? human.cards.map(cardToString) : []} />
              <span className="text-sm text-muted">vs {state.offer.askerName}, still hidden</span>
            </div>
            {human.seen && human.cards.length === 3 ? (
              <p className="mt-2 text-sm text-primary">{rankHand(human.cards).label}</p>
            ) : null}
            <div className="mt-4 flex gap-2">
              <ActionButton label="Decline" hint="play on" onClick={() => act({ type: 'respond-side-show', accept: false })} />
              <ActionButton label="Accept side-show" hint="compare" onClick={() => act({ type: 'respond-side-show', accept: true })} />
            </div>
        </Modal>
      ) : null}

      {state.phase === 'side-show-result' &&
      state.sideResult &&
      (state.sideResult.askerId === 'human' || state.sideResult.targetId === 'human') ? (
        <Modal
          open
          onClose={() => {}}
          dismissible={false}
          labelledBy="tp-sideshow-result-title"
          size="md"
          zClass="z-30"
          panelClassName="border border-line bg-page text-primary"
          contentClassName="p-5"
        >
            <p className="text-xs font-bold uppercase tracking-wide text-brass">Side-show result · private</p>
            <h2 id="tp-sideshow-result-title" className="mt-1 font-display text-2xl font-bold">{state.sideResult.headline}</h2>
            <p className="mt-2 text-sm text-muted">{state.sideResult.detail}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <HandColumn
                name={state.sideResult.askerName}
                label={state.sideResult.askerLabel}
                codes={state.sideResult.askerCards.map(cardToString)}
                winner={state.sideResult.packedId !== state.sideResult.askerId}
              />
              <HandColumn
                name={state.sideResult.targetName}
                label={state.sideResult.targetLabel}
                codes={state.sideResult.targetCards.map(cardToString)}
                winner={state.sideResult.packedId !== state.sideResult.targetId}
              />
            </div>
            <p className="mt-3 text-sm text-muted">
              Other players only see “{state.sideResult.packedName} packed after a side-show”.
            </p>
            <div className="mt-4">
              <ActionButton label="Continue" hint="4s" onClick={() => act({ type: 'dismiss-side-show' })} />
            </div>
        </Modal>
      ) : null}

      {state.phase === 'showdown' && state.showdown ? (
        <Modal
          open
          onClose={() => {}}
          dismissible={false}
          labelledBy="tp-showdown-title"
          size="lg"
          zClass="z-30"
          panelClassName="bg-chrome text-on-chrome [--on-chrome:255_255_255]"
          contentClassName="p-5"
        >
            <p className="text-xs font-bold uppercase tracking-wide text-brass">
              {state.showdown.kind === 'show' ? `Show · hand #${state.handNumber}` : `Hand #${state.handNumber}`}
            </p>
            <h2 id="tp-showdown-title" className="mt-1 font-display text-3xl font-bold">
              {state.showdown.winnerId === 'human' ? 'You win!' : `${state.showdown.winnerName} wins`}
            </h2>
            <p className="mt-2 text-sm text-on-chrome/80">{state.showdown.detail}</p>
            {state.showdown.hands.length > 0 ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {state.showdown.hands.map((hand) => (
                  <HandColumn
                    key={hand.seatId}
                    name={hand.seatId === 'human' ? `${hand.name}` : hand.name}
                    label={hand.label}
                    codes={hand.cards.map(cardToString)}
                    winner={hand.winner}
                    onChrome
                  />
                ))}
              </div>
            ) : null}
            <p className="mt-4 font-display text-2xl font-bold text-brass">+{chips(state.showdown.potWon)} pot</p>
            <p className="text-sm text-on-chrome/80">
              Your net {chips((state.showdown.winnerId === 'human' ? state.showdown.potWon : 0) - human.putIn)} practice chips
            </p>
            <div className="mt-4 flex gap-2">
              <Link href="/teen-patti" className="inline-flex min-h-11 items-center rounded-xl border border-line px-4 text-sm font-semibold">
                Leave
              </Link>
              <Button variant="unstyled"
                type="button"
                className="inline-flex min-h-11 items-center rounded-xl bg-brass px-4 text-sm font-bold text-sidebar"
                onClick={() => act({ type: 'next' })}
              >
                Next hand
              </Button>
            </div>
        </Modal>
      ) : null}
    </div>
  );
}

function SeatPlaque({
  seat,
  style,
  dealer,
  turn,
  revealed,
}: {
  seat: Seat;
  style: { left: string; top: string };
  dealer: boolean;
  turn: boolean;
  revealed: { cards: Card[]; label: string } | null;
}) {
  const status = seat.status === 'packed' ? 'Packed' : seat.status === 'sitting-out' ? 'Out' : seat.seen ? 'Seen' : 'Blind';
  return (
    <div className="absolute w-28 -translate-x-1/2 -translate-y-1/2 sm:w-32" style={style}>
      <div
        className={`rounded-2xl bg-chrome px-2 py-1.5 text-on-chrome [--on-chrome:255_255_255] ${
          seat.status !== 'active' ? 'opacity-60' : ''
        } ${turn ? 'ring-2 ring-brass' : ''}`}
      >
        <div className="flex items-center justify-between gap-1">
          <p className="truncate text-xs font-bold">{seat.name}</p>
          {dealer ? (
            <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brass text-[9px] font-bold text-sidebar">
              D
            </span>
          ) : null}
        </div>
        <p className="text-[11px] text-on-chrome/75">{chips(seat.stack)}</p>
        <p className="text-[11px] font-semibold text-brass">{status}</p>
        {seat.lastAction ? <p className="truncate text-[10px] text-on-chrome/70">{seat.lastAction}</p> : null}
      </div>
      {revealed ? (
        <div className="mt-1 flex justify-center gap-0.5">
          {revealed.cards.map((card, index) => (
            <PlayingCard key={`${card.rank}${card.suit}-${index}`} code={cardToString(card)} size="xs" />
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
  disabled,
  tone = 'default',
}: {
  label: string;
  hint: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger';
}) {
  return (
    <Button variant="unstyled"
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`min-h-14 rounded-2xl border px-3 py-2 text-left disabled:opacity-40 ${
        tone === 'danger' ? 'border-danger/40 text-danger' : 'border-line text-primary'
      } bg-page`}
    >
      <span className="block text-sm font-bold">{label}</span>
      <span className="block text-[11px] text-muted">{hint}</span>
    </Button>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-line px-2 py-1.5">
      <dt className="text-[10px] uppercase tracking-wide text-muted">{label}</dt>
      <dd className="font-semibold text-primary">{value}</dd>
    </div>
  );
}

function CardRow({ codes }: { codes: string[] }) {
  if (codes.length === 0) return null;
  return (
    <div className="flex gap-1">
      {codes.map((code) => (
        <PlayingCard key={code} code={code} size="sm" />
      ))}
    </div>
  );
}

function HandColumn({
  name,
  label,
  codes,
  winner,
  onChrome = false,
}: {
  name: string;
  label: string;
  codes: string[];
  winner: boolean;
  onChrome?: boolean;
}) {
  return (
    <div>
      <div className="flex gap-1">
        {codes.map((code) => (
          <PlayingCard key={code} code={code} size="sm" />
        ))}
      </div>
      <p className={`mt-1 text-sm font-semibold ${onChrome ? 'text-on-chrome' : 'text-primary'}`}>
        {name}
        {winner ? ' ✓' : ''}
      </p>
      <p className={`text-xs ${onChrome ? 'text-brass' : 'text-muted'}`}>{label}</p>
    </div>
  );
}
