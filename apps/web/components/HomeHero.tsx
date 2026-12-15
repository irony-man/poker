'use client';

import Link from 'next/link';
import { ArtHero, ArtHeroEyebrow } from '@/components/ArtHero';
import { ShellIcon } from '@/components/ShellIcon';
import { buttonClass } from '@/components/ui/Button';
import { formatMoneyLabel } from '@/lib/currency';
import { plural, type HomeStats } from '@/lib/homeData';

function Stat({
  value,
  one,
  many,
  live,
}: {
  value: number | null;
  one: string;
  many: string;
  live?: boolean;
}) {
  if (value == null) return null;
  const label = plural(value, one, many);
  return (
    <span className="inline-flex items-center gap-1.5">
      {live ? <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden /> : null}
      <span className="art-hero-stat font-semibold text-on-chrome">{formatMoneyLabel(value)}</span>
      <span>{label}</span>
    </span>
  );
}

export function HomeHero({
  signedIn: _signedIn,
  stats,
  hostVisible = true,
  joinVisible = true,
  offlineVisible = true,
}: {
  signedIn: boolean;
  stats: HomeStats;
  hostVisible?: boolean;
  joinVisible?: boolean;
  offlineVisible?: boolean;
}) {
  const hasStats =
    stats.seatedAtPublic != null || stats.openTables != null || stats.contestsLive != null;

  return (
    <ArtHero
      art="home-host.webp"
      tone="dark"
      height={380}
      className="lobby-art-bleed"
      artWidthClass="w-[72%] max-w-[760px] md:w-[58%]"
    >
      <ArtHeroEyebrow onDark>
        <span className="inline-flex items-center gap-1.5">
          <ShellIcon name="sparkles" size={14} />
          Free · Play money only · 18+
        </span>
      </ArtHeroEyebrow>
      <h1
        id="home-hero-title"
        className="mt-3 font-heading text-[30px] font-bold leading-[1.05] tracking-tight text-on-chrome md:text-[46px]"
      >
        Pull up a seat.
        <br />
        Poker night, <span className="text-brass">anywhere.</span>
      </h1>
      <p className="mt-3 max-w-md text-[15px] leading-relaxed text-on-chrome/80 md:text-base">
        Host a private No-Limit Hold&apos;em table in seconds, drop into a public game, or sharpen your
        reads against bots.
      </p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        {hostVisible ? (
          <Link href="/play" className={buttonClass('gold', 'md', 'min-h-11 px-5')}>
            <ShellIcon name="host" size={18} />
            Host a table
          </Link>
        ) : null}
        {joinVisible ? (
          <Link href="/play?mode=join" className={buttonClass('ghost', 'md', 'min-h-11 px-5')}>
            <ShellIcon name="join" size={18} />
            Join with code
          </Link>
        ) : null}
        {offlineVisible ? (
          <Link href="/solo" className={buttonClass('ghost', 'md', 'min-h-11 px-5')}>
            <ShellIcon name="offline" size={18} />
            Offline arena
          </Link>
        ) : null}
      </div>
      {hasStats ? (
        <p className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-on-chrome/75">
          <Stat value={stats.seatedAtPublic} one="playing now" many="playing now" live />
          {stats.seatedAtPublic != null && stats.openTables != null ? <span aria-hidden>·</span> : null}
          <Stat value={stats.openTables} one="open table" many="open tables" />
          {stats.openTables != null && stats.contestsLive != null ? <span aria-hidden>·</span> : null}
          <Stat value={stats.contestsLive} one="contest live" many="contests live" />
        </p>
      ) : null}
    </ArtHero>
  );
}