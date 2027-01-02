'use client';
import { Button } from '@/components/ui';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { isLobbyNavVisible, type LobbyNavId } from '@poker/protocol';
import { ChipsImage } from '@/components/CurrencyIcon';
import { ArtImage } from '@/components/ArtImage';
import { HomePlayActivity } from '@/components/HomePlayActivity';
import { HomeWelcomeHero } from '@/components/HomeWelcomeHero';
import { useOnlineFriends } from '@/components/OnlineFriends';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon, type ShellIconName } from '@/components/ShellIcon';
import { challengeFriend, type ActiveCrewTable } from '@/lib/api';
import { authHref } from '@/lib/authRedirect';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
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
import { useLobbyNav } from '@/lib/useLobbyNav';
import { useSession } from '@/lib/store';
import { useActiveCrewTables } from '@/lib/useActiveCrewTables';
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
    href: '/host',
    icon: 'host',
    title: 'Host a private table',
    body: 'Pick stakes, invite friends, get a room code.',
    cta: 'Start hosting',
  };
  const join: QuickCard = {
    nav: 'join',
    href: '/join',
    icon: 'join',
    title: 'Join with code',
    body: 'Got a room code? Jump straight in.',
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
    title: 'You vs Bots',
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
    <Button
      href={card.href}
      variant={card.accent ? 'choiceCardSelected' : 'choiceCard'}
      onClick={() => {
        if (card.href.includes('/recap')) enterRecapFullscreen();
      }}
      className={cn(
        'home-card home-card-link h-auto w-full flex-col items-stretch text-left',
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
    </Button>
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
            Public table presets
          </h2>
          {anyOpen ? (
            <span className="home-live-chip shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden />
              Live
            </span>
          ) : null}
        </div>
        <Button href="/public" variant="text" className="shrink-0 text-[13px]">
          {compact ? 'All tables' : 'All public tables'}
        </Button>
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
            <Button
              href={signedIn ? `/public?stake=${row.stakeId}` : authHref('sign-in', `/public?stake=${row.stakeId}`)}
              variant="ink"
              size="sm"
              className="home-row-btn"
            >
              Sit down
            </Button>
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
          <Button href="/public" variant="primary" size="sm" className="home-row-btn w-full sm:w-auto">
            Find a seat
          </Button>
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
                <Button
                  variant={range === d ? 'segmentSelected' : 'segment'}
                  key={d}
                  type="button"
                  onClick={() => setRange(d)}
                  aria-pressed={range === d}
                  className="h-auto min-h-7 px-2.5 text-xs font-semibold"
                >
                  {d}d
                </Button>
              ))}
            </div>
          ) : null}
          <Button href="/profile?tab=wallet" variant="text" className="text-[13px]">
            Wallet
          </Button>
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

/* —— Live crew tables —— */

function ActiveCrewTables({ tables }: { tables: ActiveCrewTable[] }) {
  if (tables.length === 0) return null;
  return (
    <section className="home-card home-panel gap-1" aria-labelledby="home-crew-tables-title">
      <div className="flex min-w-0 items-center justify-between gap-2 pb-1">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id="home-crew-tables-title" className="home-panel-title min-w-0 truncate">
            Crew tables
          </h2>
          <span className="crew-live-dot" aria-hidden />
        </div>
        <Button href="/crew" variant="text" className="shrink-0 text-[13px]">
          Open Crew
        </Button>
      </div>
      <ul className="flex flex-col">
        {tables.map((table) => (
          <li key={table.tableId} className="home-row">
            <span className="home-stake-tile" aria-hidden>
              <ShellIcon name="crew" size={18} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-primary">{table.groupName}</span>
              <span className="block truncate text-xs text-muted">
                {table.seatedCount}/{table.maxSeats} seated
                {table.handInProgress ? ' · hand in play' : ' · join anytime'}
              </span>
            </span>
            <Button
              href={`/table/${table.tableId}?invite=${encodeURIComponent(table.inviteCode)}`}
              variant="ink"
              size="sm"
              className="home-row-btn"
            >
              Join
            </Button>
          </li>
        ))}
      </ul>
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
  useToastOnMessage(error);
  if (!loaded) return null;

  async function onChallenge(userId: string) {
    if (!sessionToken || busy) return;
    setBusy(userId);
    setError(null);
    try {
      const r = await challengeFriend(userId, { sessionToken, silent: true });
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
          <Button href="/friends" variant="text" className="shrink-0 text-[13px]">
            See all {friendCount}
          </Button>
        ) : null}
      </div>
      {online.length === 0 ? (
        <p className="py-2 text-[13px] text-muted">
          {friendCount === 0 ? 'Add friends to see who’s around. ' : 'No friends online right now. '}
          <Button href="/friends" variant="text" className="text-[13px]">
            {friendCount === 0 ? 'Find friends' : 'Open Friends'}
          </Button>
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
              <Button variant="ghost" size="sm"
                type="button"
                onClick={() => void onChallenge(f.userId)}
                disabled={busy != null}
                className="home-row-btn"
                aria-label={`Challenge ${f.name}`}
              >
                <ShellIcon name="swords" size={14} />
                <span className="hidden sm:inline">Challenge</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function WaysToPlay({
  vis,
  stats,
}: {
  vis: (id: LobbyNavId) => boolean;
  stats: HomeStats;
}) {
  const openTables = stats.openTables;
  const contestHint =
    stats.contestsOpen == null
      ? 'Knockouts and rounds'
      : stats.contestsOpen > 0
        ? `${stats.contestsOpen} open now`
        : 'No contests open';
  const allItems: Array<{
    nav?: LobbyNavId;
    href: string;
    art: string;
    title: string;
    body: string;
  }> = [
    {
      nav: 'public',
      href: '/public',
      art: '/public-tables.webp',
      title: 'Public tables',
      body:
        openTables == null
          ? 'Watch free, sit when ready'
          : openTables > 0
            ? `${formatMoneyLabel(openTables)} ${plural(openTables, 'table', 'tables')} live · watch free`
            : 'No tables live · watch free',
    },
    {
      nav: 'host',
      href: '/host',
      art: '/host-table.webp',
      title: 'Host a table',
      body: 'Private code, 2–9 seats',
    },
    {
      nav: 'contests',
      href: '/contests',
      art: '/home-knockout.webp',
      title: 'Contests',
      body: contestHint,
    },
    {
      nav: 'solo',
      href: '/solo',
      art: '/home-offline.webp',
      title: 'You vs bots',
      body: 'Practice anytime',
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
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => (
          <Button key={item.title} href={item.href} variant="choiceCard" className="flex min-w-0 w-full flex-col overflow-hidden p-0 text-left">
            <span className="way-play-art" aria-hidden>
              <ArtImage src={item.art} alt="" sizes="240px" />
            </span>
            <span className="way-play-footer">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-primary">
                  {item.title}
                </span>
                <span className="mt-0.5 block truncate text-[13px] text-muted">{item.body}</span>
              </span>
              <span className="way-play-arrow" aria-hidden>
                <ShellIcon name="arrow-right" size={16} />
              </span>
            </span>
          </Button>
        ))}
      </div>
    </section>
  );
}

/** Signed-in Home dashboard, loaded on demand so the public landing skips it. */
export function HomeSignedIn({ footer }: { footer: ReactNode }) {
  const sessionToken = useSession((s) => s.sessionToken);
  const balance = useSession((s) => s.chipBalance);
  const nav = useLobbyNav();
  const { tables, contests, botGroupCount } = useHomeLiveData();
  const stats = useMemo(() => homeStats(tables, contests), [tables, contests]);
  const rows = useMemo(() => liveStakeRows(tables), [tables]);
  const quick = useMemo(() => quickStartCards(stats, botGroupCount), [stats, botGroupCount]);
  const vis = (id: LobbyNavId) => isLobbyNavVisible(nav, id);
  const publicVisible = vis('public');
  const { tables: crewTables } = useActiveCrewTables();

  return (
    <div className="home-page">
      <HomeWelcomeHero />
      {sessionToken ? <HomePlayActivity sessionToken={sessionToken} /> : null}
      {vis('crew') ? <ActiveCrewTables tables={crewTables} /> : null}
      <WaysToPlay vis={vis} stats={stats} />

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

      {footer}
    </div>
  );
}
