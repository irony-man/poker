'use client';

import Link from 'next/link';
import { ShellIcon } from '@/components/ShellIcon';
import { buttonClass } from '@/components/ui/Button';
import { authHref } from '@/lib/authRedirect';
import { formatMoneyLabel } from '@/lib/currency';
import { plural, type HomeStats } from '@/lib/homeData';

/** One stat in the hero footer; hidden when the number is unknown or zero (no fake social proof). */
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
      <span className="font-semibold text-on-chrome">{formatMoneyLabel(value)}</span>
      <span>{label}</span>
    </span>
  );
}

/**
 * Home hero card. Signed in: Host a table / Join with code. Signed out: Create free account /
 * Play offline. Stats come from public tables + contests and hide until they load.
 */
export function HomeHero({
  signedIn,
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
    <section className="home-hero" aria-labelledby="home-hero-title">
      <div className="relative z-[1] flex max-w-xl flex-col gap-4 md:gap-5">
        <span className="home-hero-kicker">
          <ShellIcon name="sparkles" size={14} />
          Free · Play money only · 18+
        </span>
        <h1 id="home-hero-title" className="home-hero-title">
          {signedIn ? (
            <>
              Pull up a seat.
              <br />
              Poker night, <span className="text-brass">anywhere.</span>
            </>
          ) : (
            <>
              Poker night with friends.
              <br />
              <span className="text-brass">Free, forever.</span>
            </>
          )}
        </h1>
        <p className="max-w-[34rem] text-[15px] leading-relaxed text-on-chrome/80 md:text-base">
          {signedIn
            ? "Host a private No-Limit Hold'em table in seconds, drop into a public game, or sharpen your reads against bots."
            : "Host a private No-Limit Hold'em table in seconds, drop into a public game, or practise against bots — no deposits, ever."}
        </p>
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {signedIn ? (
            <>
              {hostVisible ? (
                <Link href="/play" className={buttonClass('primary', 'md', 'min-h-11 px-5')}>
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
            </>
          ) : (
            <>
              <Link href={authHref('sign-up', '/')} className={buttonClass('primary', 'md', 'min-h-11 px-5')}>
                <ShellIcon name="user-plus" size={18} />
                Create free account
              </Link>
              {offlineVisible ? (
                <Link href="/solo" className={buttonClass('ghost', 'md', 'min-h-11 px-5')}>
                  <ShellIcon name="offline" size={18} />
                  Play offline now
                  <span className="font-normal opacity-70">· no account</span>
                </Link>
              ) : null}
            </>
          )}
        </div>
        {hasStats ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-on-chrome/75">
            <Stat value={stats.seatedAtPublic} one="playing now" many="playing now" live />
            {stats.seatedAtPublic != null && stats.openTables != null ? <span aria-hidden>·</span> : null}
            <Stat value={stats.openTables} one="open table" many="open tables" />
            {stats.openTables != null && stats.contestsLive != null ? <span aria-hidden>·</span> : null}
            <Stat value={stats.contestsLive} one="contest live" many="contests live" />
          </p>
        ) : null}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- static public asset */}
      <img src="/chips-stack.webp" alt="" aria-hidden className="home-hero-art" draggable={false} />
    </section>
  );
}
