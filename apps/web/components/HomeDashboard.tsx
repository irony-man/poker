'use client';
import { Button } from '@/components/ui';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { isGameVisible, isLobbyNavVisible, type LobbyNavId } from '@poker/protocol';
import { ChipsImage } from '@/components/CurrencyIcon';
import { HomeClassicHero } from '@/components/HomeClassicHero';
import { HomeHero } from '@/components/HomeHero';
import { HomeLanding } from '@/components/HomeLanding';
import { useOnlineFriends } from '@/components/OnlineFriends';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon, type ShellIconName } from '@/components/ShellIcon';
import { buttonClass } from '@/components/ui/Button';
import { challengeFriend, type HomeFeaturesByTheme, type HomeLandingFeature } from '@/lib/api';
import { readStoredSession } from '@/lib/session';
import { authHref } from '@/lib/authRedirect';
import { formatMoneyLabel } from '@/lib/currency';
import {
  bankrollWindow,
  homeStats,
  liveStakeRows,
  plural,
  sparklinePaths,
  type HomeStats,
  type LiveStakeRow,
} from '@/lib/homeData';
import { useChipTrail, useHomeLiveData } from '@/lib/useHomeData';
import { useGameCatalog, useLobbyNav, useLobbyShellReady } from '@/lib/useLobbyNav';
import { useSession } from '@/lib/store';
import { cn } from '@/lib/cn';
import { recapHref } from '@/features/recap/recapFormat';
import { enterRecapFullscreen } from '@/lib/mobileFullscreen';

const DAY_MS = 86_400_000;

function SectionHeader({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="home-section-title">{title}</h2>
      {aside ? <div className="text-[13px] text-muted">{aside}</div> : null}
    </div>
  );
}

/* —— Quick start (signed in) —— */

type QuickCard = {
  /** When set, hidden if that lobby nav item is off. Omit for always-on shortcuts. */
  nav?: LobbyNavId;
  href: string;
  icon: ShellIconName;
  title: string;
  body: string;
  cta: string;
  /** Brass/gold highlight (e.g. Recap). */
  accent?: boolean;
};

function quickStartCards(stats: HomeStats, botGroupCount: number | null): {
  desktop: QuickCard[];
  mobile: QuickCard[];
} {
  const year = new Date().getUTCFullYear();
  const recap: QuickCard = {
    href: recapHref(year, '/'),
    icon: 'sparkles',
    title: 'POKR Recap',
    body: `Your ${year} at the tables — stats, highlights, and a shareable roast.`,
    cta: 'Open Recap',
    accent: true,
  };
  const host: QuickCard = {
    nav: 'host',
    href: '/play',
    icon: 'host',
    title: 'Host a private table',
    body: 'Pick stakes, invite friends, get a room code.',
    cta: 'Start hosting',
  };
  const join: QuickCard = {
    nav: 'join',
    href: '/play?mode=join',
    icon: 'join',
    title: 'Join with code',
    body: 'Got a 6-character code? Jump straight in.',
    cta: 'Enter code',
  };
  const seats = stats.openSeats;
  const pub: QuickCard = {
    nav: 'public',
    href: '/public',
    icon: 'public',
    title: 'Public tables',
    body:
      seats == null
        ? 'Open Hold\u2019em tables.'
        : seats > 0
          ? `${formatMoneyLabel(seats)} ${plural(seats, 'open seat', 'open seats')} right now.`
          : 'No open seats right now.',
    cta: 'Browse tables',
  };
  const solo: QuickCard = {
    nav: 'solo',
    href: '/solo',
    icon: 'offline',
    title: 'Offline arena',
    body:
      botGroupCount != null && botGroupCount > 0
        ? `Practice against ${botGroupCount} ${plural(botGroupCount, 'bot style', 'bot styles')}. No chips at risk.`
        : 'Practice against bots. No chips at risk.',
    cta: 'Play bots',
  };
  const open = stats.contestsOpen;
  const contests: QuickCard = {
    nav: 'contests',
    href: '/contests',
    icon: 'contests',
    title: 'Contests',
    body: open != null && open > 0 ? `${open} open now` : 'Knockouts and rounds',
    cta: 'See contests',
  };
  const analysis: QuickCard = {
    nav: 'analysis',
    href: '/analysis',
    icon: 'analysis',
    title: 'Hand analysis',
    body: 'A coach reviews your hands',
    cta: 'Review hands',
  };
  return {
    desktop: [recap, host, join, pub, solo, contests, analysis],
    mobile: [recap, host, join, pub, solo],
  };
}

function QuickStartCard({
  card,
  compact,
  className,
}: {
  card: QuickCard;
  compact?: boolean;
  className?: string;
}) {
  return (
    <Link
      href={card.href}
      onClick={() => {
        if (card.href.includes('/recap')) enterRecapFullscreen();
      }}
      className={cn(
        'home-card home-card-link',
        compact && 'home-card-compact',
        card.accent && 'home-card-accent',
        className,
      )}
    >
      <span
        className={cn('home-icon-tile', card.accent && 'home-icon-tile-brass')}
        aria-hidden
      >
        <ShellIcon name={card.icon} size={18} />
      </span>
      <span className="home-card-title">{card.title}</span>
      <span className="home-card-body">{card.body}</span>
      <span className="home-card-cta">
        {card.cta}
        <ShellIcon name="arrow-right" size={14} />
      </span>
    </Link>
  );
}

/* —— Live now —— */

function LiveNow({
  rows,
  loaded,
  signedIn,
  compact,
}: {
  rows: LiveStakeRow[];
  loaded: boolean;
  signedIn: boolean;
  compact?: boolean;
}) {
  const anyOpen = loaded && rows.some((row) => (row.openTables ?? 0) > 0);
  const titleId = compact ? 'home-live-title-compact' : 'home-live-title';
  return (
    <section className="home-card home-panel gap-1" aria-labelledby={titleId}>
      <div className="flex min-w-0 items-center justify-between gap-2 pb-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id={titleId} className="home-panel-title truncate">
            Live now
          </h2>
          {anyOpen ? (
            <span className="home-live-chip shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden />
              Live
            </span>
          ) : null}
        </div>
        <Link href="/public" className="home-link shrink-0">
          {compact ? 'All tables' : 'All public tables'}
        </Link>
      </div>
      {!loaded ? (
        <p className="py-2 text-[13px] text-muted">Loading public tables…</p>
      ) : (
      <ul className="flex flex-col">
        {rows.map((row) => {
          const open = row.openTables ?? 0;
          const availability =
            row.openTables == null
              ? ''
              : open > 0
                ? ` · ${open} open ${plural(open, 'table', 'tables')}${row.seated != null ? ` · ${row.seated}/${row.maxSeats} seated` : ''}`
                : ' · No open table yet';
          return (
          <li key={row.stakeId} className="home-row">
            <span className="home-stake-tile" aria-hidden>
              <ShellIcon name="cards" size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-primary">
                {row.label} Stakes
              </span>
              <span className="block truncate text-xs text-muted">
                {compact ? '' : 'Blinds '}
                {row.smallBlind}/{row.bigBlind} · Buy-in {formatMoneyLabel(row.buyIn)}
                {availability}
              </span>
            </span>
            <Link
              href={signedIn ? `/public?stake=${row.stakeId}` : authHref('sign-in', `/public?stake=${row.stakeId}`)}
              className={buttonClass('ink', 'sm', 'home-row-btn')}
            >
              Sit down
            </Link>
          </li>
          );
        })}
      </ul>
      )}
      {signedIn ? (
        <div className="home-quick-seat">
          <div className="flex min-w-0 items-start gap-2 sm:flex-1 sm:items-center">
            <ShellIcon name="zap" size={16} className="mt-0.5 shrink-0 text-brass sm:mt-0" />
            <p className="min-w-0 flex-1 text-[13px] text-muted">
              <span className="font-semibold text-primary">Quick seat</span>
              {compact
                ? ' — we seat you at the busiest open table.'
                : ' — pick a stake and we\u2019ll seat you at the busiest open table.'}
            </p>
          </div>
          <Link href="/public" className={buttonClass('primary', 'sm', 'home-row-btn w-full sm:w-auto')}>
            Find a seat
          </Link>
        </div>
      ) : (
        <p className="pt-2 text-xs text-muted">Free account needed to take a seat.</p>
      )}
    </section>
  );
}

/* —— Bankroll —— */

function Bankroll({ sessionToken, balance }: { sessionToken: string | null; balance: number | null }) {
  const [range, setRange] = useState<7 | 30>(30);
  const now = useMemo(() => Date.now(), []);
  const trail = useChipTrail(sessionToken, now - 30 * DAY_MS);
  const win = useMemo(
    () =>
      trail.entries
        ? bankrollWindow(trail.entries, {
            now,
            windowMs: range * DAY_MS,
            currentBalance: balance,
            complete: trail.complete,
          })
        : null,
    [trail, now, range, balance],
  );
  const paths = win ? sparklinePaths(win.points, 220, 44) : null;
  const flat = win ? win.points.every((p) => p.v === win.points[0].v) : true;

  if (balance == null) return null;
  return (
    <section className="home-card home-panel gap-3" aria-labelledby="home-bankroll-title">
      <div className="flex min-w-0 items-center justify-between gap-2">
        <h2 id="home-bankroll-title" className="home-panel-title min-w-0 truncate">
          Your bankroll
        </h2>
        <div className="flex shrink-0 items-center gap-2">
          {win ? (
            <div className="home-segment" role="group" aria-label="Range">
              {([7, 30] as const).map((d) => (
                <Button variant="unstyled"
                  key={d}
                  type="button"
                  onClick={() => setRange(d)}
                  aria-pressed={range === d}
                  className={cn('home-segment-btn', range === d && 'home-segment-btn-on')}
                >
                  {d}d
                </Button>
              ))}
            </div>
          ) : null}
          <Link href="/profile?tab=wallet" className="home-link">
            Wallet
          </Link>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <ChipsImage className="!h-6 !w-auto md:hidden" />
        <span className="font-display text-[28px] font-bold leading-none tabular-nums text-primary">
          {formatMoneyLabel(balance)}
        </span>
        {win && win.delta !== 0 ? (
          <span className={cn('home-delta', win.delta < 0 && 'home-delta-down')}>
            {win.delta > 0 ? '+' : '−'}
            {formatMoneyLabel(Math.abs(win.delta))} {range === 7 ? 'this week' : 'this month'}
          </span>
        ) : null}
      </div>
      {paths && !flat ? (
        <svg viewBox="0 0 220 44" className="h-11 w-full" preserveAspectRatio="none" aria-hidden>
          <path d={paths.area} className="home-spark-area" />
          <path d={paths.line} className="home-spark-line" vectorEffect="non-scaling-stroke" />
        </svg>
      ) : null}
    </section>
  );
}

/* —— Friends online —— */

function FriendsOnline() {
  const router = useRouter();
  const sessionToken = useSession((s) => s.sessionToken);
  const { online, loaded, friendCount } = useOnlineFriends();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!loaded) return null;

  async function onChallenge(userId: string) {
    if (!sessionToken || busy) return;
    setBusy(userId);
    setError(null);
    try {
      const r = await challengeFriend(userId, { sessionToken });
      router.push(`/table/${r.tableId}?invite=${encodeURIComponent(r.inviteCode)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start challenge');
      setBusy(null);
    }
  }

  return (
    <section className="home-card home-panel gap-1" aria-labelledby="home-friends-title">
      <div className="flex min-w-0 items-center justify-between gap-2 pb-1">
        <h2 id="home-friends-title" className="home-panel-title min-w-0 truncate">
          Friends online · {online.length}
        </h2>
        {friendCount > 0 ? (
          <Link href="/friends" className="home-link shrink-0">
            See all {friendCount}
          </Link>
        ) : null}
      </div>
      {online.length === 0 ? (
        <p className="py-2 text-[13px] text-muted">
          {friendCount === 0 ? 'Add friends to see who’s around. ' : 'No friends online right now. '}
          <Link href="/friends" className="home-link">
            {friendCount === 0 ? 'Find friends' : 'Open Friends'}
          </Link>
        </p>
      ) : (
        <ul className="flex flex-col">
          {online.slice(0, 3).map((f) => (
            <li key={f.userId} className="home-row">
              <span className="relative shrink-0">
                <PlayerAvatar userId={f.userId} avatarId={f.avatarId} avatarUrl={f.avatarUrl} size={32} title={f.name} />
                <span className="presence-dot" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-primary">{f.name}</span>
                <span className="block text-xs text-muted">Online</span>
              </span>
              <Button variant="unstyled"
                type="button"
                onClick={() => void onChallenge(f.userId)}
                disabled={busy != null}
                className={buttonClass('ghost', 'sm', 'home-row-btn')}
                aria-label={`Challenge ${f.name}`}
              >
                <ShellIcon name="swords" size={14} />
                <span className="hidden sm:inline">Challenge</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="pt-1 text-xs text-danger">{error}</p> : null}
    </section>
  );
}

function WaysToPlay({ vis }: { vis: (id: LobbyNavId) => boolean }) {
  const allItems: Array<{
    nav?: LobbyNavId;
    href: string;
    art: string;
    title: string;
    body: string;
  }> = [
    {
      nav: 'host',
      href: '/play',
      art: '/host-table.webp',
      title: 'Host a table',
      body: 'Private room with a 6-character code.',
    },
    {
      nav: 'public',
      href: '/public',
      art: '/public-tables.webp',
      title: 'Public tables',
      body: '4 stake levels, open 24/7.',
    },
    {
      nav: 'contests',
      href: '/contests',
      art: '/home-knockout.webp',
      title: 'Contests',
      body: 'Knockouts & rounds — win Whuffies.',
    },
    {
      nav: 'solo',
      href: '/solo',
      art: '/home-offline.webp',
      title: 'Offline arena',
      body: 'Practise vs bots, no account needed.',
    },
    {
      nav: 'friends',
      href: '/friends',
      art: '/home-challenge.webp',
      title: 'Challenge 1v1',
      body: 'Heads-up duels from any profile.',
    },
  ];
  const items = allItems.filter((item) => !item.nav || vis(item.nav));

  if (items.length === 0) return null;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="home-ways-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="home-ways-title" className="home-section-title">
          Ways to play
        </h2>
        <span className="text-[13px] text-muted">All free · play money only</span>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
        {items.map((item) => (
          <Link
            key={item.title}
            href={item.href}
            className="home-card home-card-link home-card-compact gap-1.5"
          >
            <span className="way-card-art" aria-hidden>
              {/* eslint-disable-next-line @next/next/no-img-element -- static public asset */}
              <img src={item.art} alt="" draggable={false} />
            </span>
            <span className="home-card-title text-sm">{item.title}</span>
            <span className="home-card-body text-xs">{item.body}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* —— Neutral skeleton while the local session is read (no signed-out flash) —— */

function HomeSkeleton() {
  return (
    <div className="flex flex-col gap-6 md:gap-8" aria-busy="true" aria-label="Loading Home">
      <div className="home-hero home-skel-hero" aria-hidden>
        <div className="relative z-[1] flex max-w-xl flex-col gap-4">
          <span className="home-skel h-6 w-48" />
          <span className="home-skel h-9 w-72 md:h-12 md:w-[26rem]" />
          <span className="home-skel h-9 w-56 md:h-12 md:w-80" />
          <span className="home-skel h-4 w-full max-w-[30rem]" />
          <div className="flex flex-col gap-3 sm:flex-row">
            <span className="home-skel h-11 w-full sm:w-40" />
            <span className="home-skel h-11 w-full sm:w-40" />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4" aria-hidden>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={cn('home-card home-card-compact h-32', i > 1 && 'hidden xl:flex')}>
            <span className="home-skel h-9 w-9" />
            <span className="home-skel mt-2 h-4 w-2/3" />
            <span className="home-skel h-3 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Auth state for Home. The session lives in localStorage only (no cookie), so the server can't
 * know it: render a neutral skeleton until the client has read it, then the right view.
 * Re-reads on token changes so a cleared session (e.g. /api/me 401) drops to signed out.
 */
function useHomeAuth(): 'pending' | 'in' | 'out' {
  const sessionToken = useSession((s) => s.sessionToken);
  const [stored, setStored] = useState<boolean | null>(null);
  useEffect(() => {
    setStored(readStoredSession() != null);
  }, [sessionToken]);
  if (sessionToken) return 'in';
  if (stored == null) return 'pending';
  return stored ? 'in' : 'out';
}

/**
 * Home: classic marketing landing for signed-out visitors; redesigned dashboard when signed in.
 * Session lives in localStorage only, so we skeleton until the client knows auth.
 */
export function HomeDashboard({
  initialFeatures,
  initialHomeFeatures,
  initialHomeFeaturesByTheme,
}: {
  initialFeatures: HomeLandingFeature[];
  initialHomeFeatures?: HomeLandingFeature[];
  initialHomeFeaturesByTheme?: Partial<HomeFeaturesByTheme>;
}) {
  const sessionToken = useSession((s) => s.sessionToken);
  const name = useSession((s) => s.username ?? s.name);
  const balance = useSession((s) => s.chipBalance);
  const auth = useHomeAuth();
  const signedIn = auth === 'in';
  const nav = useLobbyNav();
  const shellReady = useLobbyShellReady();
  const gameCatalog = useGameCatalog();
  const courtPieceVisible = shellReady && isGameVisible(gameCatalog, 'court-piece');
  const teenPattiVisible = shellReady && isGameVisible(gameCatalog, 'teen-patti');
  const { tables, contests, botGroupCount } = useHomeLiveData();
  const stats = useMemo(() => homeStats(tables, contests), [tables, contests]);
  const rows = useMemo(() => liveStakeRows(tables), [tables]);
  const quick = useMemo(() => quickStartCards(stats, botGroupCount), [stats, botGroupCount]);
  const vis = (id: LobbyNavId) => isLobbyNavVisible(nav, id);
  const publicVisible = vis('public');

  if (auth === 'pending') {
    return (
      <div className="home-page">
        <HomeSkeleton />
      </div>
    );
  }

  if (!signedIn) {
    return (
      <div className="flex min-w-0 flex-col">
        <HomeClassicHero />
        <div className="relative z-[1] -mt-5 rounded-t-[28px] bg-cream-page px-0 pb-12 pt-8 md:-mt-7 md:pt-10">
          <HomeLanding
            initialFeatures={initialFeatures}
            initialHomeFeatures={initialHomeFeatures}
            initialHomeFeaturesByTheme={initialHomeFeaturesByTheme}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="home-page">
      {courtPieceVisible || teenPattiVisible ? (
        <div className="flex flex-wrap items-center gap-2" role="navigation" aria-label="Games">
          <span className="inline-flex h-9 items-center rounded-xl bg-panel px-3.5 text-sm font-semibold text-primary shadow-sm">
            Hold&apos;em
          </span>
          {courtPieceVisible ? (
            <Link
              href="/court-piece"
              prefetch={false}
              className="inline-flex h-9 items-center rounded-xl px-3.5 text-sm font-semibold text-muted transition hover:bg-panel/60 hover:text-primary"
            >
              Court Piece
            </Link>
          ) : null}
          {teenPattiVisible ? (
            <Link
              href="/teen-patti"
              prefetch={false}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold text-muted transition hover:bg-panel/60 hover:text-primary"
            >
              Teen Patti
              <span className="rounded-full bg-[#E8C15A] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#1E0536]">
                New
              </span>
            </Link>
          ) : null}
        </div>
      ) : null}

      <HomeHero
        signedIn
        stats={stats}
        hostVisible={vis('host')}
        joinVisible={vis('join')}
        offlineVisible={vis('solo')}
      />

      <div className="relative z-[1] -mt-5 flex flex-col gap-6 rounded-t-[28px] bg-cream-page px-0 pb-6 pt-8 md:-mt-7 md:gap-8 md:pt-10">
      <section className="flex flex-col gap-3" aria-label="Quick start">
        <SectionHeader
          title="Quick start"
          aside={
            name && balance != null ? (
              <span className="hidden md:inline">
                Welcome back, {name} — you have{' '}
                <span className="font-semibold text-primary">
                  {formatMoneyLabel(balance)} {plural(balance, 'chip', 'chips')}
                </span>
              </span>
            ) : null
          }
        />
        <div className="hidden gap-3 md:grid md:grid-cols-2 lg:grid-cols-3">
          {quick.desktop.filter((c) => !c.nav || vis(c.nav)).map((c) => (
            <QuickStartCard
              key={c.title}
              card={c}
              className={c.accent ? 'col-span-full' : undefined}
            />
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3 md:hidden">
          {quick.mobile.filter((c) => !c.nav || vis(c.nav)).map((c) => (
            <QuickStartCard
              key={c.title}
              card={c}
              compact={!c.accent}
              className={c.accent ? 'col-span-2' : undefined}
            />
          ))}
        </div>
      </section>

      <div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        {publicVisible ? (
          <>
            <div className="hidden min-w-0 md:block">
              <LiveNow rows={rows} loaded={tables != null} signedIn />
            </div>
            <div className="min-w-0 md:hidden">
              <LiveNow rows={rows} loaded={tables != null} signedIn compact />
            </div>
          </>
        ) : null}
        <div className="flex min-w-0 flex-col gap-4">
          <Bankroll sessionToken={sessionToken} balance={balance} />
          {vis('friends') ? <FriendsOnline /> : null}
        </div>
      </div>

      <WaysToPlay vis={vis} />
      </div>
    </div>
  );
}
