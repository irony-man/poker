'use client';

import Link from 'next/link';
import { useState } from 'react';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import { isGameVisible } from '@poker/protocol';
import { canShowTestingPages } from '@/lib/adminTestingNav';
import { GAME_FILTERS, filterCount, filterGames, GAMES, visibleGames, type GameEntry, type GameFilter } from '@/lib/gamesCatalog';
import { useSession } from '@/lib/store';
import { useGameCatalog } from '@/lib/useLobbyNav';
import { usePageHeading } from '@/lib/usePageHeading';
import { useLobbySession } from '@/lib/useLobbySession';
import { useOnlineFriends } from '@/components/OnlineFriends';
import { GamepadIcon } from './GamepadIcon';
import { SVG_ART } from './gameArtSvg';

const CARD_META: Record<string, string> = {
  ludo: '2–4 players · classic',
  'snakes-ladders': '2–4 players · luck',
  'memory-match': 'Solo or 1v1 · pairs',
  'court-piece': '4 players · teams',
  'teen-patti': '3 cards · 3–6 players',
  'gadha-ladan': '3–6 players · shed cards',
};

/** /games — Ludo, Snakes & Ladders, Memory, Court Piece, Teen Patti, Gadha Ladan. */
export function GamesLanding() {
  const { signedIn } = useLobbySession();
  const { online, loaded } = useOnlineFriends();
  const [filter, setFilter] = useState<GameFilter>('all');
  const [rulesFor, setRulesFor] = useState<GameEntry | null>(null);
  const catalog = useGameCatalog();
  const pageHeading = usePageHeading('games');
  const isSuperAdmin = useSession((s) => s.isSuperAdmin);
  const showTesting = canShowTestingPages(isSuperAdmin);
  const available = showTesting ? [...GAMES] : visibleGames(catalog);
  const games = filterGames(filter, available);
  const ludo = available.find((g) => g.id === 'ludo');
  const playingFriends = online.filter((f) => f.playing);

  return (
    <div className="flex flex-col gap-5 pb-6 text-primary sm:gap-6">
      {!signedIn ? (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-[#E8C15A]/20 px-4 py-3">
          <p className="min-w-0 flex-1 text-sm text-primary">
            <b>Play casual games free — create a free account to sit down.</b>
            <span className="mt-0.5 block text-xs text-muted">Save streaks, challenge friends, and get starter chips. Play money only · 18+.</span>
          </p>
          <Button href={authHref('sign-up', '/games')} variant="gold">
            Create free account
          </Button>
          <Button href={authHref('sign-in', '/games')} variant="text">
            Sign in
          </Button>
        </div>
      ) : null}

      <LobbyFeatured
        heading={pageHeading.heading}
        subtitle={pageHeading.subtitle}
        artSrc="/home-ludo.webp"
        artAlt="Ludo board"
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          {ludo ? (
            <Button href={signedIn ? ludo.href : authHref('sign-in', ludo.href)} variant="gold" className="min-h-11 px-5">
              Play Ludo
            </Button>
          ) : null}
          <Button href={signedIn ? '/friends' : authHref('sign-in', '/friends')} variant="ghost" className="min-h-11 px-5">
            Challenge a friend
          </Button>
        </div>
        {signedIn && loaded && playingFriends.length > 0 ? (
          <div className="mt-4 flex items-center gap-2">
            <span className="flex -space-x-2">
              {playingFriends.slice(0, 4).map((f) => (
                <PlayerAvatar
                  key={f.userId}
                  userId={f.userId}
                  avatarId={f.avatarId}
                  avatarUrl={f.avatarUrl}
                  size={28}
                  className="ring-2 ring-white"
                  title={f.name}
                />
              ))}
            </span>
            <p className="text-sm text-muted">
              {playingFriends.length} friend{playingFriends.length === 1 ? '' : 's'} {playingFriends.length === 1 ? 'is' : 'are'} playing games now
            </p>
          </div>
        ) : null}
      </LobbyFeatured>

      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-[#1E0536]">All games</h2>
        <Button href="/host" variant="textBrass">
          Looking for Poker &amp; Hold&apos;em? Hold&apos;em home →
        </Button>
      </div>

      <FilterGroup
        filter={filter}
        games={available}
        onSelect={setFilter}
        className="flex gap-2 overflow-x-auto overflow-y-hidden"
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
        {games.length === 0 ? (
          <div className="col-span-2 flex flex-col items-center gap-3 rounded-[20px] border border-line bg-white px-5 py-10 text-center shadow-elev-sm md:col-span-3">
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
}: {
  filter: GameFilter;
  games: readonly GameEntry[];
  onSelect: (id: GameFilter) => void;
  className?: string;
}) {
  return (
    <div className={cn('flex', className)} role="group" aria-label="Filter games">
      {GAME_FILTERS.map((f) => {
        const pressed = filter === f.id;
        return (
          <Button
            variant={pressed ? 'filterSelected' : 'filter'}
            key={f.id}
            type="button"
            aria-pressed={pressed}
            onClick={() => onSelect(f.id)}
            className="shrink-0"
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
  const href = signedIn ? game.href : authHref('sign-in', game.href);
  return (
    <article className="flex flex-col overflow-hidden rounded-[20px] border border-line bg-white shadow-elev-sm" aria-labelledby={`game-${game.id}`}>
      <div className="relative">
        {game.id === 'ludo' ? (
          <span className="absolute left-2 top-2 z-10 rounded-full bg-[#E8C15A] px-2 py-0.5 text-[10px] font-bold text-[#1E0536]">
            Popular
          </span>
        ) : null}
        {game.id === 'court-piece' ? (
          <span className="absolute left-2 top-2 z-10 rounded-full bg-[#EFE6F6] px-2 py-0.5 text-[10px] font-bold text-[#1E0536]">
            New
          </span>
        ) : null}
        <GameArt id={game.id} />
      </div>
      <div className="flex flex-1 flex-col gap-2 p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 id={`game-${game.id}`} className="truncate font-display text-base font-bold text-[#1E0536]">
              {game.title === 'Memory Match' ? 'Memory' : game.title}
            </h2>
            <p className="mt-0.5 text-xs text-muted">{CARD_META[game.id] ?? game.meta.join(' · ')}</p>
          </div>
          {testing ? (
            <span className="shrink-0 rounded-full bg-[#E8C15A]/25 px-2 py-0.5 text-[10px] font-bold text-[#1E0536]">Testing</span>
          ) : null}
          <Button
            href={href}
            variant="gold"
            size="sm"
            className="h-8 shrink-0 px-3"
            aria-label={signedIn ? `Play ${game.title}` : `Sign in to play ${game.title}`}
          >
            Play
          </Button>
        </div>
        <Button type="button" variant="text" size="sm" onClick={onRules} className="self-start px-0">
          Rules
        </Button>
      </div>
    </article>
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
      panelClassName="border border-line bg-white text-primary shadow-elev-md"
      contentClassName="relative flex flex-col gap-3.5 p-5"
    >
      <Button variant="close" type="button" className="absolute right-4 top-4" onClick={onClose} aria-label="Close">
        ×
      </Button>
      <h2 id="game-rules-title" className="pr-10 font-display text-xl font-bold">
        How to play {game.title}
      </h2>
      <p className="text-sm text-muted">{game.meta.join(' · ')}</p>
      <ol className="flex list-none flex-col gap-2.5 p-0">
        {game.rules.map((r, i) => (
          <li key={r} className="flex gap-2.5 text-sm leading-5 text-muted">
            <span className="grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full bg-[#1E0536] text-xs font-bold text-white">
              {i + 1}
            </span>
            <span>{r}</span>
          </li>
        ))}
      </ol>
      <div className="mt-1 flex flex-col gap-2 sm:flex-row">
        {signedIn ? (
          <Button href={game.href} variant="gold" className="flex-1">
            Play {game.title}
          </Button>
        ) : (
          <Button href={authHref('sign-in', game.href)} variant="gold" className="flex-1">
            Sign in to play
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
      <div className="relative flex h-32 items-center justify-center overflow-hidden bg-[#F6EBE9]" style={{ background: svgArt.background }} aria-hidden>
        {svgArt.svg}
      </div>
    );
  }
  if (id === 'memory-match') {
    const back = <span className="h-[52px] w-[38px] shrink-0 rounded-md border-2 border-white bg-[#3D1766] shadow-elev-sm" />;
    const ace = (
      <span className="rounded-md shadow-elev-sm ring-2 ring-[#E8C15A]">
        <MiniCard rank="A" suit="♠" w={38} h={52} />
      </span>
    );
    return (
      <div className="relative flex h-32 items-center justify-center overflow-hidden bg-[#F6EBE9]" aria-hidden>
        <div className="grid grid-cols-3 gap-2">
          {back}
          {ace}
          {back}
          {back}
          {back}
          {ace}
        </div>
      </div>
    );
  }
  return (
    <div className="relative flex h-32 items-center justify-center overflow-hidden bg-[#F6EBE9]" aria-hidden>
      <div className="relative flex items-end justify-center gap-1 pt-2">
        <span className="-rotate-12">
          <MiniCard rank="A" suit="♥" red w={46} h={64} />
        </span>
        <span>
          <MiniCard rank="K" suit="♥" red w={46} h={64} />
        </span>
        <span className="rotate-12">
          <MiniCard rank="Q" suit="♠" w={46} h={64} />
        </span>
      </div>
    </div>
  );
}

function MiniCard({ rank, suit, red = false, w, h }: { rank: string; suit: string; red?: boolean; w: number; h: number }) {
  return (
    <span className={cn('relative flex shrink-0 flex-col rounded-lg bg-white p-1 font-display text-sm font-bold leading-none shadow-elev-sm', red ? 'text-card-red' : 'text-card-ink')} style={{ width: w, height: h }}>
      <span className="flex flex-col items-start">
        <span>{rank}</span>
        <span className="text-[12px]">{suit}</span>
      </span>
      <span className="absolute inset-0 flex items-center justify-center text-[22px]">{suit}</span>
    </span>
  );
}
