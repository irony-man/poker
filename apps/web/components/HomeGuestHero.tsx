'use client';

import Image from 'next/image';
import { useEffect, useState } from 'react';
import { CharacterStrip } from '@/components/CharacterStrip';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { fetchLobbyStats, listPublicTables } from '@/lib/api';
import { imageAssetUrl } from '@/lib/assets';
import { authHref } from '@/lib/authRedirect';
import { formatMoneyLabel } from '@/lib/currency';

/** Signed-out Home — cream hero, live stats, character strip. */
export function HomeGuestHero() {
  const [playingNow, setPlayingNow] = useState<number | null>(null);
  const [openTables, setOpenTables] = useState<number | null>(null);
  const [watchHref, setWatchHref] = useState('/public');

  useEffect(() => {
    let cancelled = false;
    void fetchLobbyStats()
      .then((stats) => {
        if (cancelled) return;
        setPlayingNow(stats.playingNow);
        setOpenTables(stats.openTables);
      })
      .catch(() => undefined);
    void listPublicTables({ silent: true })
      .then((res) => {
        if (cancelled) return;
        const live = [...(res.tables ?? [])].sort((a, b) => b.seatedCount - a.seatedCount)[0];
        if (live) setWatchHref(`/table/${live.tableId}?mode=spectate&invite=${encodeURIComponent(live.inviteCode)}`);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="home-guest">
      <div className="home-guest-copy">
        <h1 className="home-guest-title">
          Pull up a seat.
          <br />
          The table&apos;s
          <br />
          waiting.
        </h1>
        <p className="mt-4 max-w-md font-display text-lg font-semibold leading-snug text-primary md:text-xl">
          Free play-money Texas Hold&apos;em online — no real money.
        </p>
        <p className="mt-2 max-w-md text-[15px] leading-relaxed text-muted md:text-base">
          Play with friends, strangers or bots. No downloads, just chips and bragging rights.
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Button href={authHref('sign-up', '/')} variant="gold" className="min-h-11 px-5">
            Join free
          </Button>
          <Button
            href={watchHref}
            variant="ghost"
            className="min-h-11 px-5"
          >
            Watch a live table
          </Button>
        </div>
        <dl className="mt-8 flex flex-wrap gap-8">
          <div>
            <dt className="font-display text-2xl font-bold tabular-nums text-primary">
              {playingNow != null ? formatMoneyLabel(playingNow) : '—'}
            </dt>
            <dd className="text-sm text-muted">playing now</dd>
          </div>
          <div>
            <dt className="font-display text-2xl font-bold tabular-nums text-primary">
              {openTables != null ? formatMoneyLabel(openTables) : '—'}
            </dt>
            <dd className="text-sm text-muted">open tables</dd>
          </div>
          <div>
            <dt className="font-display text-2xl font-bold text-primary">₹0</dt>
            <dd className="text-sm text-muted">forever</dd>
          </div>
        </dl>
        <div className="mt-10 hidden md:block">
          <CharacterStrip />
        </div>
      </div>
      <div className="home-guest-art">
        <Image
          src={imageAssetUrl('home-host.webp')}
          alt="Friends gathered around a Texas Hold'em table"
          width={1448}
          height={1086}
          sizes="(min-width: 768px) 50vw, 100vw"
          className="h-full w-full object-contain object-center md:object-right"
          loading="eager"
          fetchPriority="high"
        />
        <div className="home-guest-toast" aria-hidden>
          <PlayerAvatar avatarId={1} size="sm" />
          <span>
            <strong>Aisha raised 400</strong>
            <em>Table · Live table</em>
          </span>
        </div>
      </div>
    </section>
  );
}
