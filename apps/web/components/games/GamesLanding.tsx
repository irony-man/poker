'use client';

import Link from 'next/link';
import { useRef, useState } from 'react';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import { GAME_FILTERS, GAMES, filterCount, filterGames, type GameEntry, type GameFilter } from '@/lib/gamesCatalog';
import { useLobbySession } from '@/lib/useLobbySession';
import { useModalFocus } from '@/lib/useModalFocus';
import { GamepadIcon } from './GamepadIcon';
import { GAME_ICON, SVG_ART } from './gameArtSvg';
import s from './games.module.css';

/** /games — the Games section landing (formerly Arcade). */
export function GamesLanding() {
  const { authReady, signedIn } = useLobbySession();
  const [filter, setFilter] = useState<GameFilter>('all');
  const [rulesFor, setRulesFor] = useState<GameEntry | null>(null);
  const games = filterGames(filter);

  const filterLabel = (id: GameFilter, label: string) => `${label} · ${filterCount(id)}`;

  return (
    <div className={s.page}>
      {authReady && !signedIn ? (
        <div className={s.banner}>
          <span aria-hidden>✦</span>
          <span className={s.bannerText}>
            <b>Play casual games free — create a free account to sit down</b>
            Save streaks, challenge friends and get starter chips. Play money only · 18+.
          </span>
          <Link href={authHref('sign-up', '/games')} className={cn(s.btnPrimary, s.btnSm)} style={{ flex: 'none' }}>
            Create free account
          </Link>
          <Link href={authHref('sign-in', '/games')} style={{ fontWeight: 600, fontSize: 14, textDecoration: 'underline' }}>
            Sign in
          </Link>
        </div>
      ) : null}

      <header className={s.head}>
        <div style={{ minWidth: 0 }}>
          <h1 className={s.title}>
            Games
            <span className={cn(s.freePill, s.titlePill)}>Play money only</span>
          </h1>
          <p className={s.sub}>Board games, card classics, and quick challenges — play solo, vs bots, or with friends.</p>
        </div>
        <div className={s.headRight}>
          <span className={s.freePill}>
            <span aria-hidden>✦</span> Free · Play money only
          </span>
          <div className={s.seg} role="group" aria-label="Filter games">
            {GAME_FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                className={s.segItem}
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
              >
                {filterLabel(f.id, f.label)}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className={s.chips} role="group" aria-label="Filter games">
        {GAME_FILTERS.map((f) => (
          <button key={f.id} type="button" className={s.chip} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
            {filterLabel(f.id, f.label)}
          </button>
        ))}
      </div>

      <div className={s.grid} aria-busy={!authReady}>
        {!authReady ? (
          GAMES.map((g) => <SkeletonCard key={g.id} />)
        ) : games.length === 0 ? (
          <div className={s.empty}>
            <GamepadIcon size={32} />
            <p style={{ fontWeight: 600 }}>No games in this category yet.</p>
            <button type="button" className={s.btnSecondary} onClick={() => setFilter('all')}>
              Show all games
            </button>
          </div>
        ) : (
          games.map((g) => <GameCard key={g.id} game={g} signedIn={signedIn} onRules={() => setRulesFor(g)} />)
        )}
      </div>

      {authReady ? (
        signedIn ? (
          <section className={s.strip} aria-label="More on POKR">
            <div>
              <h2 className={s.stripTitle}>Looking for Poker &amp; Contests?</h2>
              <p className={s.stripSub}>Jump back to No-Limit Hold&apos;em tables, Offline arena bots, or scheduled Whuffie contests.</p>
            </div>
            <div className={s.stripActions}>
              <Link href="/" className={s.btnSecondary}>
                Hold&apos;em home
              </Link>
              <Link href="/contests" className={s.btnSecondary}>
                Contests
              </Link>
            </div>
          </section>
        ) : (
          <section className={s.strip} aria-label="Create an account">
            <div>
              <h2 className={s.stripTitle}>Ready to play with friends?</h2>
              <p className={s.stripSub}>Create a free account to host private rooms and get starter chips.</p>
            </div>
            <div className={s.stripActions}>
              <Link href={authHref('sign-in', '/games')} className={s.btnSecondary}>
                Sign in
              </Link>
              <Link href={authHref('sign-up', '/games')} className={s.btnAccent}>
                Create free account
              </Link>
            </div>
          </section>
        )
      ) : null}

      <footer className={s.footer}>
        <span>© {new Date().getFullYear()} pokr.site · Play money only — chips and Whuffies have no cash value. 18+</span>
        <nav aria-label="Legal">
          <Link href="/privacy">Privacy</Link>
          <Link href="/terms">Terms</Link>
        </nav>
      </footer>

      <RulesDialog game={rulesFor} onClose={() => setRulesFor(null)} />
    </div>
  );
}

function GameCard({ game, signedIn, onRules }: { game: GameEntry; signedIn: boolean; onRules: () => void }) {
  return (
    <article className={s.card} aria-labelledby={`game-${game.id}`}>
      <GameArt id={game.id} />
      <div className={s.titleRow}>
        <span className={s.iconBox}>{GAME_ICON[game.id]}</span>
        <h2 id={`game-${game.id}`} className={s.gameTitle}>
          {game.title}
        </h2>
        <span className={s.badge}>{game.badge}</span>
      </div>
      <p className={s.desc}>{game.description}</p>
      <div className={s.meta}>
        <span className={s.metaPill}>
          <UsersIcon /> {game.meta[0]}
        </span>
        <span className={s.metaPill}>{game.meta[1]}</span>
      </div>
      {signedIn ? (
        <div className={s.foot}>
          <Link href={game.href} className={s.btnPrimary} aria-label={`Play ${game.title}`}>
            <PlayIcon /> Play
          </Link>
          <button type="button" className={s.btnSecondary} onClick={onRules} aria-label={`${game.title} rules`}>
            <HelpIcon /> Rules
          </button>
        </div>
      ) : (
        <div className={cn(s.foot, s.footStack)}>
          <Link href={authHref('sign-in', game.href)} className={s.btnPrimary} aria-label={`Sign in to play ${game.title}`}>
            <PlayIcon /> Sign in to play
          </Link>
          <Link href={authHref('sign-up', game.href)} className={s.btnSecondary} aria-label={`Sign up to play ${game.title}`}>
            <LockIcon /> Sign up to play
          </Link>
        </div>
      )}
    </article>
  );
}

function SkeletonCard() {
  return (
    <div className={s.card} aria-hidden>
      <div className={s.skel} style={{ height: 164, borderRadius: 14 }} />
      <div className={s.skel} style={{ height: 24, width: '45%' }} />
      <div className={s.skel} style={{ height: 14, width: '90%' }} />
      <div className={s.skel} style={{ height: 26, width: '55%', borderRadius: 999 }} />
      <div className={s.skel} style={{ height: 44 }} />
    </div>
  );
}

function RulesDialog({ game, onClose }: { game: GameEntry | null; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useModalFocus({ open: game !== null, containerRef: ref, onClose });
  if (!game) return null;
  return (
    <div
      className={cn(s.page, s.scrim)}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={ref} className={s.dialog} role="dialog" aria-modal="true" aria-labelledby="game-rules-title">
        <button type="button" className={s.dialogClose} onClick={onClose} aria-label="Close">
          ×
        </button>
        <h2 id="game-rules-title" className={s.dialogTitle}>
          How to play {game.title}
        </h2>
        <p className={s.desc} style={{ WebkitLineClamp: 'unset' }}>
          {game.meta.join(' · ')}
        </p>
        <ol className={s.ruleList}>
          {game.rules.map((r, i) => (
            <li key={r}>
              <span className={s.ruleNum}>{i + 1}</span>
              <span>{r}</span>
            </li>
          ))}
        </ol>
        <div className={s.foot} style={{ marginTop: 6 }}>
          <Link href={game.href} className={s.btnPrimary}>
            <PlayIcon /> Play {game.title}
          </Link>
          <button type="button" className={s.btnSecondary} onClick={onClose}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}

function GameArt({ id }: { id: GameEntry['id'] }) {
  const svgArt = SVG_ART[id];
  if (svgArt) {
    return (
      <div className={s.art} style={{ background: svgArt.background }}>
        {svgArt.svg}
      </div>
    );
  }
  if (id === 'memory-match') {
    const back = <span className={s.pcBack} style={{ width: 50, height: 70 }} />;
    const ace = (
      <span style={{ borderRadius: 8, boxShadow: '0 0 0 3px #e8c15a, 0 8px 18px rgba(232,193,90,.45)' }}>
        <MiniCard rank="A" suit="♠" w={50} h={70} />
      </span>
    );
    return (
      <div
        className={s.art}
        style={{ background: 'radial-gradient(circle at 45% 45%,#4a1d7a 0%,#260c45 65%,#13021f 100%)', padding: '0 16px' }}
        aria-hidden
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 50px)', gap: 14 }}>
          {back}
          {ace}
          {back}
          {back}
          {back}
          {ace}
        </div>
        <span className={s.artPill}>✦ Pair matched!</span>
      </div>
    );
  }
  // court-piece
  const seat = (left: number, top: number, color: string) => (
    <span
      style={{
        position: 'absolute',
        left,
        top,
        width: 28,
        height: 28,
        borderRadius: 999,
        boxShadow: `0 0 0 2.5px ${color}`,
        background: '#fbf7f4',
      }}
    />
  );
  return (
    <div
      className={s.art}
      style={{ background: 'radial-gradient(circle at 50% 45%,#2a1450 0%,#170a30 65%,#0c0518 100%)' }}
      aria-hidden
    >
      <div style={{ position: 'relative', width: 360, height: 140, flexShrink: 0 }}>
        <span
          style={{
            position: 'absolute',
            left: 24,
            top: 18,
            width: 210,
            height: 104,
            borderRadius: 52,
            background: 'radial-gradient(ellipse at 50% 42%,#2f4594 0%,#26387a 50%,#1d2a5c 100%)',
            boxShadow: 'inset 0 0 0 6px #0f1736, inset 0 0 0 8px rgba(232,193,90,.4), 0 14px 28px rgba(0,0,0,.45)',
          }}
        />
        <span style={{ position: 'absolute', left: 128, top: 24, height: 92, borderLeft: '1.5px dashed rgba(232,193,90,.6)' }} />
        <span style={{ position: 'absolute', left: 34, top: 69, width: 190, borderTop: '1.5px dashed rgba(43,179,163,.6)' }} />
        {seat(114, 6, '#e8c15a')}
        {seat(114, 106, '#e8c15a')}
        {seat(10, 56, '#2bb3a3')}
        {seat(220, 56, '#2bb3a3')}
        <span style={{ position: 'absolute', right: 64, top: 28, transform: 'rotate(-10deg)' }}>
          <MiniCard rank="A" suit="♥" red w={54} h={75} />
        </span>
        <span style={{ position: 'absolute', right: 36, top: 24, transform: 'rotate(2deg)' }}>
          <MiniCard rank="K" suit="♥" red w={54} h={75} />
        </span>
        <span style={{ position: 'absolute', right: 10, top: 32, transform: 'rotate(14deg)' }}>
          <MiniCard rank="Q" suit="♠" w={54} h={75} />
        </span>
      </div>
    </div>
  );
}

function MiniCard({ rank, suit, red = false, w, h }: { rank: string; suit: string; red?: boolean; w: number; h: number }) {
  return (
    <span className={cn(s.pc, red && s.pcRed)} style={{ width: w, height: h, padding: '4px 5px' }}>
      <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', fontSize: 18, lineHeight: 1 }}>
        <span>{rank}</span>
        <span style={{ fontSize: 15 }}>{suit}</span>
      </span>
      <span className={s.pcBig} style={{ fontSize: 28 }}>
        {suit}
      </span>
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

function LockIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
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
