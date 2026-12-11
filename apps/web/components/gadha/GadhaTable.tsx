'use client';

import {
  chooseBotCard,
  createDeal,
  legalCards,
  placeLabel,
  playCard,
  rankValue,
  type BotLevel,
  type Card,
  type GadhaState,
  type Suit,
  type TrickPlay,
} from '@poker/gadha-engine';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { PlayingCard } from '@/components/PlayingCard';
import { Button } from '@/components/ui/Button';
import { GadhaRules } from '@/components/gadha/GadhaRules';
import { Modal } from '@/components/ui/Modal';
import { loadGadhaGame, saveGadhaGame } from '@/lib/gadhaLadan/localGame';
import { readGadhaStats, recordGadhaFinish, type GadhaStats } from '@/lib/gadhaLadan/stats';
import { cn } from '@/lib/cn';

const SUIT_ORDER: Record<Suit, number> = { s: 0, h: 1, d: 2, c: 3 };

function sortHand(cards: readonly Card[]): Card[] {
  return [...cards].sort((a, b) => {
    const suit = SUIT_ORDER[a[1] as Suit] - SUIT_ORDER[b[1] as Suit];
    if (suit !== 0) return suit;
    return rankValue(b) - rankValue(a);
  });
}

function seatLabel(state: GadhaState, seat: number): string {
  return state.seats[seat]?.name ?? `Seat ${seat + 1}`;
}

export function GadhaTable({ id }: { id: string }) {
  const [missing, setMissing] = useState(false);
  const [botLevel, setBotLevel] = useState<BotLevel>('mixed');
  const [state, setState] = useState<GadhaState | null>(null);
  const [hold, setHold] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [logOpen, setLogOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<GadhaStats | null>(null);
  const recorded = useRef(false);
  const holdTimer = useRef<number | null>(null);

  useEffect(() => {
    const saved = loadGadhaGame(id);
    if (!saved) {
      setMissing(true);
      return;
    }
    setBotLevel(saved.botLevel);
    setState(saved.state);
    recorded.current = saved.statsRecorded;
    setStats(readGadhaStats());
  }, [id]);

  useEffect(() => {
    return () => {
      if (holdTimer.current != null) window.clearTimeout(holdTimer.current);
    };
  }, []);

  function persist(next: GadhaState, level = botLevel) {
    let statsRecorded = recorded.current;
    if (next.phase === 'finished' && !statsRecorded) {
      const humanWasGadha = next.gadhaSeat === 0;
      setStats(recordGadhaFinish(humanWasGadha));
      statsRecorded = true;
      recorded.current = true;
    }
    saveGadhaGame({ id, botLevel: level, state: next, statsRecorded });
    setState(next);
  }

  function showRound() {
    setHold(true);
    if (holdTimer.current != null) window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => setHold(false), 1500);
  }

  function apply(next: GadhaState, resolved: boolean) {
    setError(null);
    persist(next);
    if (resolved) showRound();
  }

  useEffect(() => {
    if (!state || hold || state.phase !== 'playing' || state.turn == null) return;
    const seat = state.seats[state.turn];
    if (!seat?.isBot) return;
    const turn = state.turn;
    const timer = window.setTimeout(() => {
      try {
        const card = chooseBotCard(state, turn);
        const result = playCard(state, turn, card);
        if (!result.ok) {
          setError(result.error);
          return;
        }
        apply(result.state, roundResolved(state, result.state));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'The bot could not play.');
      }
    }, 700);
    return () => window.clearTimeout(timer);
    // apply closes over the latest persist path. The timer is cleared before the next state lands.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, hold]);

  function playHuman(card: Card) {
    if (!state || hold || state.turn !== 0) return;
    const result = playCard(state, 0, card);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    apply(result.state, roundResolved(state, result.state));
  }

  function playAgain() {
    const next = createDeal({ botLevel });
    recorded.current = false;
    setHold(false);
    setError(null);
    persist(next);
  }

  if (missing) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 bg-page px-4 text-center text-primary">
        <h1 className="text-xl font-semibold">This deal is not in this tab</h1>
        <p className="max-w-sm text-sm text-muted">
          Gadha Ladan games stay in the browser that started them. Start a new one against the bots.
        </p>
        <Button href="/gadha-ladan">Back to Gadha Ladan</Button>
      </div>
    );
  }

  if (!state) {
    return <div className="h-full bg-page" />;
  }

  const human = state.seats[0]!;
  const legal = state.turn === 0 && !hold ? new Set(legalCards(state, 0)) : new Set<Card>();
  const trick: TrickPlay[] = hold && state.lastRound ? state.lastRound.plays : state.plays;
  const banner = bannerFor(state, hold);
  const finished = state.phase === 'finished';
  const humanSafe = finished && (state.noGadha || state.gadhaSeat !== 0);

  return (
    <div className="flex h-full min-h-0 flex-col bg-page text-primary">
      <header
        className="flex shrink-0 flex-wrap items-center gap-2 bg-chrome px-3 py-2 text-on-chrome"
        style={{ ['--on-chrome' as string]: '255 255 255' }}
      >
        <Button href="/gadha-ladan" variant="chrome" size="sm">
          Leave
        </Button>
        <h1 className="text-sm font-semibold sm:text-base">Gadha Ladan</h1>
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs">Round {state.round}</span>
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs">4 players</span>
        <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs capitalize">{botLevel} bots</span>
        <Button variant="unstyled" type="button" className="ml-auto text-sm font-semibold text-brass" onClick={() => setRulesOpen(true)}>
          Rules
        </Button>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <Opponent seat={2} state={state} className="absolute left-1/2 top-2 z-10 -translate-x-1/2" />
            <Opponent seat={1} state={state} className="absolute left-2 top-1/2 z-10 -translate-y-1/2" />
            <Opponent seat={3} state={state} className="absolute right-2 top-1/2 z-10 -translate-y-1/2" />
            <div className="table-theme felt-surface absolute inset-x-[14%] inset-y-[16%] rounded-[999px] border border-line" />
            <div className="absolute left-1/2 top-1/2 z-20 flex max-w-[70%] -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2">
              {banner ? (
                <p className="max-w-xs rounded-full bg-chrome px-3 py-1 text-center text-xs font-semibold text-on-chrome" style={{ ['--on-chrome' as string]: '255 255 255' }}>
                  {banner}
                </p>
              ) : null}
              <div className="flex items-end justify-center gap-1">
                {trick.map((play) => (
                  <div key={`${play.seat}-${play.card}`} className={cn('flex flex-col items-center', play.thulla && 'ring-2 ring-danger rounded-md')}>
                    <PlayingCard code={play.card} size="handSm" />
                    <span className="mt-0.5 text-[10px] font-semibold text-on-chrome">{seatLabel(state, play.seat)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <section className="shrink-0 border-t border-line bg-panel px-3 py-3">
            <div className="mb-2 flex items-center justify-between gap-2 text-sm">
              <p>
                <span className="font-semibold">{human.name}</span>
                {human.safe ? <span className="ml-2 rounded-full bg-positive/15 px-2 py-0.5 text-xs font-semibold text-positive">Safe</span> : null}
              </p>
              <p className="text-muted">
                {finished
                  ? 'Deal over'
                  : state.turn === 0 && !hold
                    ? state.mustLeadAce
                      ? 'Lead the ace of spades'
                      : state.leadSuit
                        ? `Follow ${suitWord(state.leadSuit)}. ${legal.size} playable.`
                        : `Your lead. ${legal.size} playable.`
                    : 'Waiting for the bots'}
              </p>
            </div>
            {error ? <p className="mb-2 text-sm text-danger">{error}</p> : null}
            <div className="flex justify-center gap-1 overflow-x-auto overflow-y-hidden pb-1">
              {sortHand(human.hand).map((card) => {
                const can = legal.has(card);
                return (
                  <Button variant="unstyled"
                    key={card}
                    type="button"
                    disabled={!can}
                    className={cn('rounded-md', can ? 'cursor-pointer' : 'cursor-default')}
                    onClick={() => playHuman(card)}
                    aria-label={`Play ${card}`}
                  >
                    <PlayingCard code={card} size="hand" highlight={can} dimmed={!can && state.turn === 0 && !human.safe} />
                  </Button>
                );
              })}
              {human.hand.length === 0 ? <p className="py-6 text-sm text-muted">Your hand is empty.</p> : null}
            </div>
            <Button variant="unstyled" type="button" className="mt-1 text-xs font-semibold text-muted md:hidden" onClick={() => setLogOpen((open) => !open)}>
              {logOpen ? 'Hide game log' : 'Game log'}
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
            {state.seats.map((seat) => (
              <div key={seat.seat} className="mt-2 flex items-center gap-2 text-sm">
                <span className={cn('h-2 w-2 rounded-full', state.turn === seat.seat && !finished ? 'bg-brass' : 'bg-white/30')} />
                <span className="min-w-0 flex-1 truncate">
                  {seat.name}
                  {seat.isBot ? <span className="ml-1 text-xs text-on-chrome/60">Bot</span> : null}
                  {seat.safe ? <span className="ml-1 text-xs text-brass">Safe</span> : null}
                </span>
                <b>{seat.hand.length}</b>
              </div>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
            <p className="text-xs font-semibold tracking-wide text-on-chrome/70">GAME LOG</p>
            <ul className="mt-2 space-y-1.5 text-sm">
              {[...state.log].reverse().map((line, index) => (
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
          labelledBy="gadha-result-title"
          size="md"
          zClass="z-40"
          panelClassName="lobby-paper border border-line bg-panel text-primary"
          contentClassName="p-5"
        >
            <p className="text-xs font-semibold uppercase tracking-wide text-brass">Result</p>
            <h2 id="gadha-result-title" className="mt-1 text-2xl font-semibold">
              {state.noGadha ? 'No Gadha' : `${seatLabel(state, state.gadhaSeat ?? 0)} is the Gadha`}
            </h2>
            <p className="mt-2 text-sm text-muted">
              {humanSafe
                ? '+1 Whuffie is shown here and is not awarded. Your wallet was not changed.'
                : 'No Whuffie. Your wallet was not changed.'}
            </p>
            <ol className="mt-4 space-y-2 text-sm">
              {finishOrder(state).map((seat) => (
                <li key={seat} className="flex items-center justify-between rounded-xl bg-raised px-3 py-2">
                  <span>
                    {state.seats[seat]!.safePlace ? placeLabel(state.seats[seat]!.safePlace!) : 'Gadha'}
                    <span className="ml-2 font-semibold">{seatLabel(state, seat)}</span>
                  </span>
                  <span className="text-muted">{state.seats[seat]!.cardsPickedUp} picked up</span>
                </li>
              ))}
            </ol>
            <dl className="mt-4 grid grid-cols-3 gap-2 text-center text-sm">
              <div>
                <dt className="text-muted">Rounds</dt>
                <dd className="font-semibold">{state.round}</dd>
              </div>
              <div>
                <dt className="text-muted">Thullas</dt>
                <dd className="font-semibold">{state.thullaCount}</dd>
              </div>
              <div>
                <dt className="text-muted">Safe streak</dt>
                <dd className="font-semibold">{stats?.streak ?? 0}</dd>
              </div>
            </dl>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button onClick={playAgain}>Play again</Button>
              <Button variant="ghost" href="/gadha-ladan">
                Back to lobby
              </Button>
            </div>
        </Modal>
      ) : null}
      <GadhaRules open={rulesOpen} onClose={() => setRulesOpen(false)} botLevel={botLevel} />
      {logOpen ? (
        <Button variant="unstyled" type="button" className="fixed inset-0 z-20 bg-overlay/40 md:hidden" aria-label="Close game log" onClick={() => setLogOpen(false)} />
      ) : null}
      <span className="sr-only">
        <Link href="/gadha-ladan">Lobby</Link>
      </span>
    </div>
  );
}

function Opponent({ seat, state, className }: { seat: number; state: GadhaState; className?: string }) {
  const player = state.seats[seat]!;
  const active = state.phase === 'playing' && state.turn === seat;
  const fan = Math.min(3, player.hand.length);
  return (
    <div className={cn('flex flex-col items-center gap-1', className)}>
      <div className="flex">
        {Array.from({ length: fan }, (_, index) => (
          <div key={index} className={index === 0 ? '' : '-ml-4'}>
            <PlayingCard faceDown size="peek" />
          </div>
        ))}
      </div>
      <p className={cn('rounded-full bg-chrome px-2 py-0.5 text-xs font-semibold text-on-chrome', active && 'ring-2 ring-brass')} style={{ ['--on-chrome' as string]: '255 255 255' }}>
        {player.name}
        {player.safe ? ' · Safe' : ` · ${player.hand.length}`}
      </p>
    </div>
  );
}

function roundResolved(before: GadhaState, after: GadhaState): boolean {
  return after.plays.length === 0 && after.lastRound != null && after.lastRound.round !== before.lastRound?.round;
}

function bannerFor(state: GadhaState, hold: boolean): string | null {
  if (hold && state.lastRound) {
    const round = state.lastRound;
    const names = round.newlySafe.map((seat) => state.seats[seat]?.name ?? 'A player');
    const safe = names.length ? `${names.join(', ')} ${names.length === 1 ? 'is' : 'are'} safe. ` : '';
    if (round.kind === 'thulla') {
      const taker = state.seats[round.winnerSeat]?.name ?? 'The winner';
      return `${safe}${state.seats[round.thullaSeat ?? 0]?.name ?? 'A player'} played a thulla. ${taker} picks up the pile.`;
    }
    const leader = state.seats[round.winnerSeat]?.name ?? 'The winner';
    return `${safe}Everyone followed. The pile is discarded. ${leader === 'You' ? 'You lead' : `${leader} leads`}.`;
  }
  if (state.mustLeadAce && state.plays.length === 0) {
    const leader = state.turn == null ? 'The ace of spades' : state.seats[state.turn]?.name;
    return `${leader} must lead the ace of spades.`;
  }
  if (state.turn === 0) return 'Your turn.';
  if (state.turn != null) return `Waiting for ${state.seats[state.turn]?.name ?? 'the next bot'}.`;
  return null;
}

function suitWord(suit: Suit): string {
  if (suit === 's') return 'spades';
  if (suit === 'h') return 'hearts';
  if (suit === 'd') return 'diamonds';
  return 'clubs';
}

function finishOrder(state: GadhaState): number[] {
  const safe = [...state.seats].filter((seat) => seat.safePlace != null).sort((a, b) => a.safePlace! - b.safePlace!);
  const gadha = state.gadhaSeat == null ? [] : [state.gadhaSeat];
  return [...safe.map((seat) => seat.seat), ...gadha];
}

function logTone(tone: string): string {
  if (tone === 'thulla' || tone === 'gadha') return 'text-brass';
  if (tone === 'safe') return 'text-on-chrome';
  return 'text-on-chrome/80';
}
