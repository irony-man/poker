'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { ChipsImage } from '@/components/CurrencyIcon';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import {
  claimDailyBonus,
  fetchDailyBonus,
  listRecentTables,
  type RecentTableSummary,
} from '@/lib/api';
import { imageAssetUrl } from '@/lib/assets';
import { formatMoneyLabel } from '@/lib/currency';
import { plural } from '@/lib/homeData';
import { useSession } from '@/lib/store';
import { useOnlineFriends } from '@/components/OnlineFriends';
function pickResumeTable(tables: RecentTableSummary[]): RecentTableSummary | null {
  const live = tables.find((t) => t.isLive);
  if (live) return live;
  return tables[0] ?? null;
}

/**
 * Signed-in Home welcome card — blush panel, resume / quick seat CTAs, status chips.
 */
export function HomeWelcomeHero() {
  const name = useSession((s) => s.username ?? s.name) ?? 'Player';
  const balance = useSession((s) => s.chipBalance);
  const userId = useSession((s) => s.userId);
  const avatarId = useSession((s) => s.avatarId);
  const avatarUrl = useSession((s) => s.avatarUrl);
  const sessionToken = useSession((s) => s.sessionToken);
  const { online } = useOnlineFriends();
  const [resume, setResume] = useState<RecentTableSummary | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [bonusReady, setBonusReady] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const setChipBalance = useSession((s) => s.setChipBalance);

  useEffect(() => {
    if (!sessionToken) {
      setResume(null);
      setLoaded(true);
      return;
    }
    let cancelled = false;
    void listRecentTables({ sessionToken, silent: true })
      .then((res) => {
        if (!cancelled) setResume(pickResumeTable(res.tables ?? []));
      })
      .catch(() => {
        if (!cancelled) setResume(null);
      })
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  useEffect(() => {
    if (!sessionToken) {
      setBonusReady(false);
      return;
    }
    let cancelled = false;
    void fetchDailyBonus(sessionToken)
      .then((status) => {
        if (!cancelled) setBonusReady(status.ready);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  const resumeHref = resume ? `/table/${resume.tableId}` : null;
  const seatWarm =
    resume &&
    (resume.isLive
      ? `Your seat at ${resume.name} is still warm. ${resume.seatedCount} ${plural(
          resume.seatedCount,
          'player',
          'players',
        )}${
          resume.smallBlind != null && resume.bigBlind != null
            ? `, blinds ${resume.smallBlind}/${resume.bigBlind}`
            : ''
        }.`
      : `Pick up where you left off at ${resume.name}.`);

  return (
    <section className="home-welcome" aria-labelledby="home-welcome-title">
      <div className="home-welcome-copy">
        <div className="flex items-start gap-4">
          <span className="avatar-ring-white shrink-0 rounded-full">
            <PlayerAvatar
              avatarId={avatarId}
              avatarUrl={avatarUrl}
              userId={userId}
              size="lg"
              title={name}
            />
          </span>
          <div className="min-w-0 flex-1">
            <h1 id="home-welcome-title" className="home-welcome-name">
              {name}
            </h1>
            <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted">
              {loaded
                ? seatWarm ||
                  'Your seat is ready — jump into a public table or host one for friends.'
                : 'Checking your tables…'}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          {resumeHref ? (
            <Button href={resumeHref} variant="gold" className="min-h-11 px-5">
              Resume table
            </Button>
          ) : (
            <Button href="/host" variant="gold" className="min-h-11 px-5">
              Host a table
            </Button>
          )}
          <Button
            href="/public"
            variant="ghost"
            className="min-h-11 px-5"
          >
            Quick seat
          </Button>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {balance != null ? (
            <span className="home-welcome-chip home-welcome-chip-ink">
              <ChipsImage className="!h-4 !w-6" />
              {formatMoneyLabel(balance)} chips
            </span>
          ) : null}
          <span className="home-welcome-chip home-welcome-chip-friends">
            <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden />
            {online.length} {plural(online.length, 'friend', 'friends')} online
          </span>
          <Button
            type="button"
            variant="gold"
            size="sm"
            disabled={!bonusReady || claiming}
            onClick={() => {
              if (!sessionToken || !bonusReady) return;
              setClaiming(true);
              void claimDailyBonus(sessionToken)
                .then((result) => {
                  setBonusReady(false);
                  setChipBalance(result.balance);
                })
                .finally(() => setClaiming(false));
            }}
          >
            <ShellIcon name="sparkles" size={12} />
            {bonusReady ? (claiming ? 'Claiming…' : 'Daily bonus ready') : 'Daily bonus claimed'}
          </Button>
        </div>
      </div>

      <div className="home-welcome-art" aria-hidden>
        <Image
          src={imageAssetUrl('home-host.webp')}
          alt=""
          width={560}
          height={360}
          className="h-full w-full object-contain object-right-bottom"
          loading="eager"
          fetchPriority="high"
        />
      </div>
    </section>
  );
}
