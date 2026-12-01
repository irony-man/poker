'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { isLobbyNavVisible, type LobbyNavConfig, type LobbyNavId } from '@poker/protocol';
import { ChipsImage } from '@/components/CurrencyIcon';
import { HomeHero } from '@/components/HomeHero';
import { GameSwitcher } from '@/features/home/GameSwitcher';
import { LegalLinks } from '@/components/LegalLinks';
import { useOnlineFriends } from '@/components/OnlineFriends';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon, type ShellIconName } from '@/components/ShellIcon';
import { buttonClass } from '@/components/ui/Button';
import { challengeFriend, fetchPublicSite } from '@/lib/api';
import type { HomeFeaturesByTheme, HomeLandingFeature } from '@/lib/api';
import { resolvePublicImage } from '@/lib/assets';
import { DEFAULT_HOME_FEATURES } from '@/lib/homeFeaturesDefaults';
import { filterHomeFeaturesByLobbyNav } from '@/lib/homeFeatures';
import { readStoredSession } from '@/lib/session';
import { pickHomeFeaturesForTheme } from '@/lib/themeCopy';
import { useUiTheme } from '@/lib/useUiTheme';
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
import { HOME_FAQ_ITEMS } from '@/lib/site';
import { useChipTrail, useHomeLiveData } from '@/lib/useHomeData';
import { useLobbyNav } from '@/lib/useLobbyNav';
import { useSession } from '@/lib/store';
import { cn } from '@/lib/cn';

const DAY_MS = 86_400_000;

function SectionHeader({ title, aside }: { title: string; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="home-section-title">{title}</h2>
      {aside ? <div className="text-[13px] text-muted">{aside}</div> : null}
    </div>
  );
}

function IconTile({ name }: { name: ShellIconName }) {
  return (
    <span className="home-icon-tile" aria-hidden>
      <ShellIcon name={name} size={18} />
    </span>
  );
}

/* —— Quick start (signed in) —— */

type QuickCard = {
  nav: LobbyNavId;
  href: string;
  icon: ShellIconName;
  title: string;
  body: string;
  cta: string;
};

function quickStartCards(stats: HomeStats, botGroupCount: number | null): {
  desktop: QuickCard[];
  mobile: QuickCard[];
} {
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
  return { desktop: [host, join, pub, solo], mobile: [pub, solo, contests, analysis] };
}

function QuickStartCard({ card, compact }: { card: QuickCard; compact?: boolean }) {
  return (
    <Link href={card.href} className={cn('home-card home-card-link', compact && 'home-card-compact')}>
      <IconTile name={card.icon} />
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
  const openRows = loaded ? rows.filter((row) => (row.openTables ?? 0) > 0) : [];
  const titleId = compact ? 'home-live-title-compact' : 'home-live-title';
  return (
    <section className="home-card home-panel gap-1" aria-labelledby={titleId}>
      <div className="flex items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2">
          <h2 id={titleId} className="home-panel-title">
            Live now
          </h2>
          {loaded && openRows.length > 0 ? (
            <span className="home-live-chip">
              <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden />
              Live
            </span>
          ) : null}
        </div>
        <Link href="/public" className="home-link">
          {compact ? 'All tables' : 'All public tables'}
        </Link>
      </div>
      {!loaded ? (
        <p className="py-2 text-[13px] text-muted">Loading public tables…</p>
      ) : openRows.length === 0 ? (
        <p className="py-2 text-[13px] text-muted">No public tables with an open seat right now.</p>
      ) : (
      <ul className="flex flex-col">
        {openRows.map((row) => (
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
                {row.smallBlind}/{row.bigBlind}
                {row.seated != null ? ` · ${row.seated}/${row.maxSeats} seated` : ''}
              </span>
            </span>
            <Link
              href={signedIn ? `/public?stake=${row.stakeId}` : authHref('sign-in', `/public?stake=${row.stakeId}`)}
              className={buttonClass('ink', 'sm', 'home-row-btn')}
            >
              Sit down
            </Link>
          </li>
        ))}
      </ul>
      )}
      {signedIn ? (
        <div className="home-quick-seat">
          <ShellIcon name="zap" size={16} className="shrink-0 text-brass" />
          <p className="flex-1 text-[13px] text-muted">
            <span className="font-semibold text-primary">Quick seat</span> — pick a stake and we&apos;ll
            seat you at the busiest open table.
          </p>
          <Link href="/public" className={buttonClass('primary', 'sm', 'home-row-btn')}>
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
      <div className="flex items-center justify-between gap-2">
        <h2 id="home-bankroll-title" className="home-panel-title">
          Your bankroll
        </h2>
        {win ? (
          <div className="home-segment" role="group" aria-label="Range">
            {([7, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRange(d)}
                aria-pressed={range === d}
                className={cn('home-segment-btn', range === d && 'home-segment-btn-on')}
              >
                {d}d
              </button>
            ))}
          </div>
        ) : null}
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
      <div className="flex items-center justify-between gap-2 pb-1">
        <h2 id="home-friends-title" className="home-panel-title">
          Friends online · {online.length}
        </h2>
        {friendCount > 0 ? (
          <Link href="/friends" className="home-link">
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
              <button
                type="button"
                onClick={() => void onChallenge(f.userId)}
                disabled={busy != null}
                className={buttonClass('ghost', 'sm', 'home-row-btn')}
                aria-label={`Challenge ${f.name}`}
              >
                <ShellIcon name="swords" size={14} />
                <span className="hidden sm:inline">Challenge</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="pt-1 text-xs text-danger">{error}</p> : null}
    </section>
  );
}

/* —— Ways to play —— */

type WayTile = { nav: LobbyNavId | null; href: string; icon: ShellIconName; title: string; body: string; tag?: string };

const WAYS_SIGNED_IN: WayTile[] = [
  { nav: 'contests', href: '/contests', icon: 'contests', title: 'Contests', body: 'Knockout & rounds tournaments with friends. Win Whuffies.' },
  { nav: 'public', href: '/public', icon: 'public', title: 'Open tables', body: 'Drop into public tables at four stake levels.' },
  { nav: 'friends', href: '/friends', icon: 'friends', title: 'Community', body: 'Friends, groups, chat and emoji reactions at the table.' },
  { nav: 'friends', href: '/friends', icon: 'swords', title: 'Challenge 1v1', body: 'Heads-up duels — send a challenge from any profile.' },
  { nav: 'solo', href: '/solo', icon: 'offline', title: 'Offline arena', body: 'Bots with real personalities and themed lineups.' },
];

const WAYS_SIGNED_OUT: WayTile[] = [
  { nav: 'host', href: '/play', icon: 'host', title: 'Private tables', body: 'Pick stakes and seats, share a 6-character code.' },
  { nav: 'public', href: '/public', icon: 'public', title: 'Public tables', body: 'Open tables at four stake levels, any time.' },
  { nav: 'contests', href: '/contests', icon: 'contests', title: 'Contests', body: 'Knockout & rounds tournaments. Win Whuffies.' },
  { nav: 'analysis', href: '/analysis', icon: 'analysis', title: 'Hand analysis', body: 'A coach reviews every hand you play.' },
  { nav: 'solo', href: '/solo', icon: 'offline', title: 'Offline arena', body: 'Play against bots. No account needed.', tag: 'No account' },
];

function WaysToPlay({ tiles, nav }: { tiles: WayTile[]; nav: LobbyNavConfig }) {
  const visible = tiles.filter((t) => t.nav == null || isLobbyNavVisible(nav, t.nav));
  if (visible.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" aria-label="Ways to play">
      <SectionHeader title="Ways to play" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
        {visible.map((t) => (
          <Link key={t.title} href={t.href} className={cn('home-card home-card-link home-card-compact', t.tag && 'home-card-accent')}>
            <span className="flex items-center justify-between gap-2">
              <ShellIcon name={t.icon} size={18} className="home-step-icon" />
              {t.tag ? <span className="home-tag">{t.tag}</span> : null}
            </span>
            <span className="home-card-title">{t.title}</span>
            <span className="home-card-body">{t.body}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/* —— Signed-out only —— */

function HowItWorks() {
  const steps: { icon: ShellIconName; title: string; body: string }[] = [
    { icon: 'user-plus', title: 'Create a free account', body: 'Pick a username and an avatar. Google works too.' },
    { icon: 'cards', title: 'Get free starter chips', body: 'Play money only — chips have no cash value.' },
    { icon: 'friends', title: 'Invite friends & deal', body: 'Host a table, share the room code, and you’re playing.' },
  ];
  return (
    <section className="flex flex-col gap-3" aria-label="How it works">
      <SectionHeader title="How it works" />
      <ol className="grid gap-3 md:grid-cols-3">
        {steps.map((s, i) => (
          <li key={s.title} className="home-card home-card-compact md:!p-5">
            <span className="flex items-center gap-3">
              <span className="home-step">{i + 1}</span>
              <ShellIcon name={s.icon} size={18} className="home-step-icon" />
            </span>
            <span className="home-card-title">{s.title}</span>
            <span className="home-card-body">{s.body}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function NewPlayersCard() {
  return (
    <section className="home-hero home-hero-compact" aria-labelledby="home-new-title">
      <div className="relative z-[1] flex flex-col items-start gap-3">
        <span className="home-hero-kicker">New players</span>
        <h2 id="home-new-title" className="font-display text-2xl font-bold leading-tight text-on-chrome">
          Free starter chips on us
        </h2>
        <p className="text-[13px] leading-relaxed text-on-chrome/80">
          Chips are play money — no cash value, can’t be bought or sold.
        </p>
        <Link href={authHref('sign-up', '/')} className={buttonClass('primary', 'sm', 'min-h-10 px-4')}>
          <ShellIcon name="user-plus" size={16} />
          Create free account
        </Link>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- static public asset */}
      <img src="/chips-stack.webp" alt="" aria-hidden className="home-hero-art home-hero-art-sm" draggable={false} />
    </section>
  );
}

function Questions() {
  return (
    <section className="home-card home-panel gap-1" aria-labelledby="home-faq-title">
      <h2 id="home-faq-title" className="home-panel-title pb-1">
        Questions
      </h2>
      {HOME_FAQ_ITEMS.slice(0, 4).map((item, i) => (
        <details key={item.question} className="home-faq" open={i < 2}>
          <summary>
            <span>{item.question}</span>
            <ShellIcon name="chevron-down" size={16} className="home-faq-chevron" />
          </summary>
          <p>{item.answer}</p>
        </details>
      ))}
    </section>
  );
}

function ReadyToDeal() {
  return (
    <section className="home-card home-panel items-center gap-3 text-center" aria-labelledby="home-ready-title">
      <h2 id="home-ready-title" className="font-display text-xl font-bold text-primary">
        Ready to deal?
      </h2>
      <p className="text-[13px] text-muted">Free account · free starter chips · invite friends with a code.</p>
      <Link href={authHref('sign-up', '/')} className={buttonClass('primary', 'md', 'w-full min-h-11')}>
        <ShellIcon name="user-plus" size={18} />
        Create free account
      </Link>
      <p className="text-[13px] text-muted">
        Already playing?{' '}
        <Link href={authHref('sign-in', '/')} className="home-link">
          Sign in
        </Link>
      </p>
    </section>
  );
}

/* —— Admin-managed Home features (Admin → Home), in the new card style —— */

function useHomeFeatures(initial: HomeFeaturesInitial): HomeLandingFeature[] {
  const uiTheme = useUiTheme();
  const lobbyNav = useLobbyNav();
  const [homeFeatures, setHomeFeatures] = useState(initial.homeFeatures);
  const [byTheme, setByTheme] = useState(initial.homeFeaturesByTheme);
  useEffect(() => {
    let cancelled = false;
    void fetchPublicSite()
      .then((data) => {
        if (cancelled) return;
        setHomeFeatures(data.homeFeatures);
        setByTheme(data.homeFeaturesByTheme);
      })
      .catch(() => {
        /* keep server-provided features or defaults */
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return useMemo(() => {
    const picked =
      pickHomeFeaturesForTheme(byTheme, homeFeatures, uiTheme) ?? initial.features ?? DEFAULT_HOME_FEATURES;
    return filterHomeFeaturesByLobbyNav(picked, lobbyNav);
  }, [byTheme, homeFeatures, uiTheme, lobbyNav, initial.features]);
}

function HomeFeatureCards({ features }: { features: HomeLandingFeature[] }) {
  if (features.length === 0) return null;
  return (
    <section className="flex flex-col gap-3" aria-label="Featured">
      <div className="grid gap-3 md:grid-cols-2">
        {features.map((f, i) => (
          <Link key={`${f.title}-${i}`} href={f.href} className="home-card home-card-link home-feature">
            <span className="home-feature-art">
              <Image
                src={resolvePublicImage(f.image)}
                alt={f.imageAlt}
                fill
                unoptimized={f.image.endsWith('.svg')}
                className="object-contain"
                sizes="96px"
              />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="home-card-title">{f.title}</span>
              <span className="home-card-body">{f.body}</span>
              <span className="home-card-cta">
                {f.cta}
                <ShellIcon name="arrow-right" size={14} />
              </span>
            </span>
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

type HomeFeaturesInitial = {
  features?: HomeLandingFeature[];
  homeFeatures?: HomeLandingFeature[];
  homeFeaturesByTheme?: Partial<HomeFeaturesByTheme>;
};

function HomeFooter() {
  return (
    <footer className="flex flex-col items-center justify-between gap-2 pt-2 text-xs text-muted sm:flex-row">
      <p>© {new Date().getFullYear()} pokr.site · Play money only — chips and Whuffies have no cash value. 18+.</p>
      <LegalLinks className="gap-3" linkClassName="transition hover:text-primary hover:underline" />
    </footer>
  );
}

/** Redesigned Home (signed-in dashboard and signed-out landing), all from live data. */
export function HomeDashboard({ initialFeatures = {} }: { initialFeatures?: HomeFeaturesInitial } = {}) {
  const sessionToken = useSession((s) => s.sessionToken);
  const name = useSession((s) => s.username ?? s.name);
  const balance = useSession((s) => s.chipBalance);
  const auth = useHomeAuth();
  const signedIn = auth === 'in';
  const features = useHomeFeatures(initialFeatures);
  const nav = useLobbyNav();
  const { tables, contests, botGroupCount } = useHomeLiveData();
  const stats = useMemo(() => homeStats(tables, contests), [tables, contests]);
  const rows = useMemo(() => liveStakeRows(tables), [tables]);
  const quick = useMemo(() => quickStartCards(stats, botGroupCount), [stats, botGroupCount]);
  const vis = (id: LobbyNavId) => isLobbyNavVisible(nav, id);
  const publicVisible = vis('public');

  return (
    <div className="home-page">
      {auth === 'pending' ? (
        <HomeSkeleton />
      ) : (
        <>
      {signedIn ? <GameSwitcher /> : null}
      <HomeHero
        signedIn={signedIn}
        stats={stats}
        hostVisible={vis('host')}
        joinVisible={vis('join')}
        offlineVisible={vis('solo')}
      />

      {signedIn ? (
        <>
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
            <div className="hidden gap-3 md:grid md:grid-cols-2 xl:grid-cols-4">
              {quick.desktop.filter((c) => vis(c.nav)).map((c) => (
                <QuickStartCard key={c.title} card={c} />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 md:hidden">
              {quick.mobile.filter((c) => vis(c.nav)).map((c) => (
                <QuickStartCard key={c.title} card={c} compact />
              ))}
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            {publicVisible ? (
              <>
                <div className="hidden md:block">
                  <LiveNow rows={rows} loaded={tables != null} signedIn />
                </div>
                <div className="md:hidden">
                  <LiveNow rows={rows} loaded={tables != null} signedIn compact />
                </div>
              </>
            ) : null}
            <div className="flex flex-col gap-4">
              <Bankroll sessionToken={sessionToken} balance={balance} />
              {vis('friends') ? <FriendsOnline /> : null}
            </div>
          </div>

          <div className="hidden md:block">
            <WaysToPlay tiles={WAYS_SIGNED_IN} nav={nav} />
          </div>
          <HomeFeatureCards features={features} />
        </>
      ) : (
        <>
          <HowItWorks />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            {publicVisible ? (
              <>
                <div className="hidden md:block">
                  <LiveNow rows={rows} loaded={tables != null} signedIn={false} />
                </div>
                <div className="md:hidden">
                  <LiveNow rows={rows.slice(0, 3)} loaded={tables != null} signedIn={false} compact />
                </div>
              </>
            ) : null}
            <NewPlayersCard />
          </div>
          <WaysToPlay tiles={WAYS_SIGNED_OUT} nav={nav} />
          <HomeFeatureCards features={features} />
          <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Questions />
            <div className="hidden lg:block">
              <ReadyToDeal />
            </div>
          </div>
          <p className="text-center text-[13px] text-muted lg:hidden">
            Already playing?{' '}
            <Link href={authHref('sign-in', '/')} className="home-link">
              Sign in
            </Link>
          </p>
        </>
      )}
        </>
      )}
      <HomeFooter />
    </div>
  );
}
