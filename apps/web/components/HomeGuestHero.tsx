'use client';

import Image from 'next/image';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { imageAssetUrl } from '@/lib/assets';
import { authHref } from '@/lib/authRedirect';

/** Signed-out Home — cream hero, live stats, character strip. */
export function HomeGuestHero() {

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
            href={'/solo'}
            variant="ghost"
            className="min-h-11 px-5"
          >
            You vs Bots
          </Button>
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
