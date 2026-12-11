'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import { isGameVisible } from '@poker/protocol';
import { canShowTestingPages } from '@/lib/adminTestingNav';
import { GAME_FILTERS, filterCount, filterGames, GAMES, visibleGames, type GameEntry, type GameFilter } from '@/lib/gamesCatalog';
import { useSession } from '@/lib/store';
import { useGameCatalog } from '@/lib/useLobbyNav';
import { useLobbySession } from '@/lib/useLobbySession';
import { GamepadIcon } from './GamepadIcon';
import { GAME_ICON, SVG_ART } from './gameArtSvg';

/** /games — Ludo, Snakes & Ladders, Memory Match, and Court Piece. */
export function GamesLanding() {
  const { authReady, signedIn } = useLobbySession();
  const [filter, setFilter] = useState<GameFilter>('all');
  const [rulesFor, setRulesFor] = useState<GameEntry | null>(null);
  const catalog = useGameCatalog();
  const isSuperAdmin = useSession((s) => s.isSuperAdmin);
  const showTesting = canShowTestingPages(isSuperAdmin);
  const available = showTesting ? [...GAMES] : visibleGames(catalog);
  const games = filterGames(filter, available);

  return (
    <div className="flex flex-col gap-5 pb-6 text-primary sm:gap-6">
      {authReady && !signedIn ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-brass/20 px-4 py-3">
          <p className="min-w-0 flex-1 text-sm text-primary">
            <b>Play casual games free — create a free account to sit down.</b>
            <span className="mt-0.5 block text-xs text-muted">Save streaks, challenge friends, and get starter chips. Play money only · 18+.</span>
          </p>
          <Button href={authHref('sign-up', '/games')} variant="chrome">
            Create free account
          </Button>
          <Link href={authHref('sign-in', '/games')} className="text-sm font-semibold text-primary underline">
            Sign in
          </Link>
        </div>
      ) : null}

      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-title-page flex flex-wrap items-center gap-3">
            Games
            <span className="inline-flex h-7 items-center rounded-full bg-brand-soft px-3 text-xs font-semibold text-primary md:hidden">
              Play money only
            </span>
          </h1>
          <p className="mt-1 max-w-xl text-sm text-muted sm:text-base">
            Board games, card classics, and quick challenges — play solo, vs bots, or with friends.
          </p>
        </div>
        <div className="hidden items-center gap-3 md:flex">
          <span className="inline-flex h-7 items-center rounded-full bg-brand-soft px-3 text-xs font-semibold text-primary">
            Free · Play money only
          </span>
          <FilterGroup filter={filter} games={available} onSelect={setFilter} className="rounded-2xl border border-line bg-raised p-1" />
        </div>
      </header>

      <FilterGroup
        filter={filter}
        games={available}
        onSelect={setFilter}
        className="flex gap-2 overflow-x-auto overflow-y-hidden md:hidden"
        chipClass="rounded-full border border-line"
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6" aria-busy={!authReady}>
        {!authReady ? (
          available.map((g) => <SkeletonCard key={g.id} />)
        ) : games.length === 0 ? (
          <div className="flex flex-col items-center gap-3 rounded-[20px] border border-line bg-panel px-5 py-10 text-center shadow-elev-sm md:col-span-2">
            <GamepadIcon size={32} />
            <p className="font-semibold">
              {available.length === 0 ? 'No games are available right now.' : 'No games in this category yet.'}
            </p>
            {available.length > 0 ? (
              <Button type="button" variant="ghost" onClick={() => setFilter('all')}>
                Show all games
              </Button>
            ) : null}
          </div>
        ) : (
          games.map((g) => (
            <GameCard
              key={g.id}
              game={g}
              signedIn={signedIn}
              testing={showTesting && !isGameVisible(catalog, g.id)}
              onRules={() => setRulesFor(g)}
            />
          ))
        )}
      </div>

      {authReady ? (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-[20px] border border-line bg-panel px-5 py-4 shadow-elev-sm" aria-label="More on Pokr">
          <div>
            <h2 className="font-display text-lg font-semibold">Looking for Poker &amp; Hold&apos;em?</h2>
            <p className="text-sm text-muted">Jump back to No-Limit Hold&apos;em tables, or scheduled contests. Play money only.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button href="/play" variant="chrome">
              Hold&apos;em home
            </Button>
            <Button href="/contests" variant="chrome">
              Contests
            </Button>
          </div>
        </section>
      ) : null}

      <nav aria-label="Legal" className="flex gap-4 border-t border-line pt-3 text-xs text-caption">
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Terms</Link>
      </nav>

      <RulesDialog game={rulesFor} onClose={() => setRulesFor(null)} signedIn={signedIn} />
    </div>
  );
}

function FilterGroup({
  filter,
  games,
  onSelect,
  className,
  chipClass,
}: {
  filter: GameFilter;
  games: readonly GameEntry[];
  onSelect: (id: GameFilter) => void;
  className?: string;
  chipClass?: string;
}) {
  return (
    <div className={cn('flex', className)} role="group" aria-label="Filter games">
      {GAME_FILTERS.map((f) => {
        const pressed = filter === f.id;
        return (
          <Button variant="unstyled"
            key={f.id}
            type="button"
            aria-pressed={pressed}
            onClick={() => onSelect(f.id)}
            className={cn(
              'inline-flex h-10 shrink-0 items-center justify-center rounded-xl px-4 text-sm font-semibold',
              chipClass,
              pressed
                ? 'bg-sidebar text-on-chrome'
                : 'bg-panel text-muted',
            )}
          >
            {f.label} · {filterCount(f.id, games)}
          </Button>
        );
      })}
    </div>
  );
}

function GameCard({
  game,
  signedIn,
  testing = false,
  onRules,
}: {
  game: GameEntry;
  signedIn: boolean;
  testing?: boolean;
  onRules: () => void;
}) {
  return (
    <article className="flex flex-col gap-3.5 rounded-[20px] border border-line bg-panel p-4 shadow-elev-sm transition hover:-translate-y-0.5 md:p-5" aria-labelledby={`game-${game.id}`}>
      <GameArt id={game.id} />
      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">{GAME_ICON[game.id]}</span>
        <h2 id={`game-${game.id}`} className="min-w-0 flex-1 font-display text-xl font-semibold">
          {game.title}
        </h2>
        {testing ? (
          <span className="shrink-0 rounded-full bg-brass/25 px-2 py-0.5 text-xs font-bold text-primary">Testing</span>
        ) : null}
        <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold text-primary">{game.badge}</span>
      </div>
      <p className="line-clamp-2 text-sm leading-5 text-muted">{game.description}</p>
      <div className="flex flex-wrap gap-2">
        <span className="inline-flex h-6 items-center gap-1 rounded-full bg-raised px-2.5 text-xs font-semibold text-muted">
          <UsersIcon /> {game.meta[0]}
        </span>
        <span className="inline-flex h-6 items-center rounded-full bg-raised px-2.5 text-xs font-semibold text-muted">{game.meta[1]}</span>
      </div>
      <div className="mt-auto flex flex-col gap-2 sm:flex-row sm:items-center">
        {signedIn ? (
          <Button href={game.href} className="flex-1" aria-label={`Play ${game.title}`}>
            <PlayIcon /> Play
          </Button>
        ) : (
          <Button href={authHref('sign-in', game.href)} className="flex-1" aria-label={`Sign in to play ${game.title}`}>
            <PlayIcon /> Sign in to play
          </Button>
        )}
        <Button type="button" variant="chrome" onClick={onRules} aria-label={`${game.title} rules`} className="sm:min-w-28">
          <HelpIcon /> Rules
        </Button>
      </div>
    </article>
  );
}

function SkeletonCard() {
  return (
    <div className="flex flex-col gap-3 rounded-[20px] border border-line bg-panel p-5" aria-hidden>
      <div className="h-40 animate-pulse rounded-xl bg-raised" />
      <div className="h-6 w-2/5 animate-pulse rounded-lg bg-raised" />
      <div className="h-4 w-11/12 animate-pulse rounded-lg bg-raised" />
      <div className="h-6 w-1/2 animate-pulse rounded-full bg-raised" />
      <div className="h-11 animate-pulse rounded-xl bg-raised" />
    </div>
  );
}

function RulesDialog({ game, onClose, signedIn }: { game: GameEntry | null; onClose: () => void; signedIn: boolean }) {
  if (!game) return null;
  return (
    <Modal
      open
      onClose={onClose}
      labelledBy="game-rules-title"
      size="md"
      overlayClassName="lobby-paper"
      panelClassName="border border-line bg-panel text-primary shadow-elev-md"
      contentClassName="relative flex flex-col gap-3.5 p-5"
    >
        <Button variant="unstyled" type="button" className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-xl bg-raised text-primary" onClick={onClose} aria-label="Close">
          ×
        </Button>
        <h2 id="game-rules-title" className="pr-10 font-display text-xl font-bold">
          How to play {game.title}
        </h2>
        <p className="text-sm text-muted">{game.meta.join(' · ')}</p>
        <ol className="flex list-none flex-col gap-2.5 p-0">
          {game.rules.map((r, i) => (
            <li key={r} className="flex gap-2.5 text-sm leading-5 text-muted">
              <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-sidebar text-xs font-bold text-on-chrome">
                {i + 1}
              </span>
              <span>{r}</span>
            </li>
          ))}
        </ol>
        <div className="mt-1 flex flex-col gap-2 sm:flex-row">
          {signedIn ? (
            <Button href={game.href} className="flex-1">
              <PlayIcon /> Play {game.title}
            </Button>
          ) : (
            <Button href={authHref('sign-in', game.href)} className="flex-1">
              <PlayIcon /> Sign in to play
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>
            Got it
          </Button>
        </div>
    </Modal>
  );
}

function GameArt({ id }: { id: GameEntry['id'] }) {
  const svgArt = SVG_ART[id];
  if (svgArt) {
    return (
      <div className="relative flex h-40 items-center justify-center overflow-hidden rounded-xl border border-line" style={{ background: svgArt.background }} aria-hidden>
        {svgArt.svg}
      </div>
    );
  }
  if (id === 'memory-match') {
    const back = <span className="h-[70px] w-[50px] shrink-0 rounded-lg border-2 border-card-face bg-card-back shadow-elev-sm" />;
    const ace = (
      <span className="rounded-lg shadow-elev-sm ring-2 ring-brass">
        <MiniCard rank="A" suit="♠" w={50} h={70} />
      </span>
    );
    return (
      <div className="relative flex h-40 items-center justify-center overflow-hidden rounded-xl border border-line bg-chrome [--on-chrome:255_255_255]" aria-hidden>
        <div className="grid grid-cols-3 gap-3.5">
          {back}
          {ace}
          {back}
          {back}
          {back}
          {ace}
        </div>
        <span className="absolute right-3 top-3 inline-flex h-6 items-center rounded-full border border-brass/40 bg-brass/20 px-2.5 text-xs font-semibold text-brass">
          Pair matched
        </span>
      </div>
    );
  }
  return (
    <div className="relative flex h-40 items-center justify-center overflow-hidden rounded-xl border border-line bg-chrome [--on-chrome:255_255_255]" aria-hidden>
      <div className="relative h-[140px] w-[360px] max-w-full shrink-0">
        <span className="absolute left-6 top-4 h-[104px] w-[210px] rounded-full bg-felt shadow-elev-sm ring-2 ring-brass/40" />
        <span className="absolute left-[114px] top-1.5 h-7 w-7 rounded-full border-2 border-brass bg-panel" />
        <span className="absolute left-[114px] top-[106px] h-7 w-7 rounded-full border-2 border-brass bg-panel" />
        <span className="absolute left-2.5 top-14 h-7 w-7 rounded-full border-2 border-patina bg-panel" />
        <span className="absolute left-[220px] top-14 h-7 w-7 rounded-full border-2 border-patina bg-panel" />
        <span className="absolute right-16 top-7 -rotate-6">
          <MiniCard rank="A" suit="♥" red w={54} h={75} />
        </span>
        <span className="absolute right-9 top-6 rotate-2">
          <MiniCard rank="K" suit="♥" red w={54} h={75} />
        </span>
        <span className="absolute right-2.5 top-8 rotate-12">
          <MiniCard rank="Q" suit="♠" w={54} h={75} />
        </span>
      </div>
    </div>
  );
}

function MiniCard({ rank, suit, red = false, w, h }: { rank: string; suit: string; red?: boolean; w: number; h: number }) {
  return (
    <span className={cn('relative flex shrink-0 flex-col rounded-lg bg-card-face p-1 font-display text-lg font-bold leading-none shadow-elev-sm', red ? 'text-card-red' : 'text-card-ink')} style={{ width: w, height: h }}>
      <span className="flex flex-col items-start">
        <span>{rank}</span>
        <span className="text-[15px]">{suit}</span>
      </span>
      <span className="absolute inset-0 flex items-center justify-center text-[28px]">{suit}</span>
    </span>
  );
}

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <polygon points="6 3 20 12 6 21 6 3" />
    </svg>
  );
}

function HelpIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <path d="M12 17h.01" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}
