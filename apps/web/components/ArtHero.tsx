'use client';

import Image from 'next/image';
import type { CSSProperties, ReactNode } from 'react';
import { assetUrl, imageAssetUrl, resolvePublicImage } from '@/lib/assets';
import { cn } from '@/lib/cn';

export type ArtHeroTone = 'dark' | 'blush';

export type ArtHeroArtPosition =
  | 'right'
  | 'bottom-right'
  | 'bottom'
  | 'center'
  | 'cover';

function resolveArtSrc(art: string): string {
  // v3 illustrations live in public/art and ship with the web app. Prefer the
  // same-origin path so heroes work before `npm run sync:assets` copies them to S3.
  // Classic marketing images still go through imageAssetUrl / CDN.
  if (art.startsWith('http://') || art.startsWith('https://')) return art;
  if (art.startsWith('/art/')) return art;
  if (art.startsWith('art/')) return `/${art}`;
  if (art.startsWith('/')) return resolvePublicImage(art.slice(1));
  if (art.includes('/')) return assetUrl(art.startsWith('/') ? art : `/${art}`);
  return imageAssetUrl(art);
}

const ART_POSITION: Record<ArtHeroArtPosition, string> = {
  right: 'object-contain object-right md:object-right-bottom',
  'bottom-right': 'object-contain object-bottom-right',
  bottom: 'object-contain object-bottom',
  center: 'object-contain object-center',
  cover: 'object-cover object-center',
};

/**
 * Full-bleed artwork-led hero used across v3 lobby pages.
 * Keep LobbyPageHead / LobbyPageArt exports working for compact titles.
 */
export function ArtHero({
  art,
  artAlt = '',
  tone = 'blush',
  height,
  artPosition = 'bottom-right',
  artWidthClass = 'w-[70%] max-w-[720px] md:w-[55%]',
  priority = true,
  className,
  contentClassName,
  children,
}: {
  art: string;
  artAlt?: string;
  tone?: ArtHeroTone;
  /** Optional min-height (e.g. 280, '40vh'). */
  height?: number | string;
  artPosition?: ArtHeroArtPosition;
  /** Tailwind width classes for the art layer on desktop. */
  artWidthClass?: string;
  priority?: boolean;
  className?: string;
  contentClassName?: string;
  children?: ReactNode;
}) {
  const href = resolveArtSrc(art);
  const decorative = !artAlt;
  const style: CSSProperties | undefined =
    height == null
      ? undefined
      : { minHeight: typeof height === 'number' ? `${height}px` : height };

  return (
    <section
      className={cn(
        'art-hero relative isolate overflow-hidden',
        tone === 'dark' ? 'art-hero-dark text-on-chrome' : 'art-hero-blush text-primary',
        'md:rounded-none',
        'max-md:rounded-b-[28px]',
        className,
      )}
      style={style}
    >
      <div
        className={cn(
          'pointer-events-none absolute inset-y-0 right-0 z-0 flex items-end justify-end',
          'max-md:inset-x-0 max-md:top-0 max-md:bottom-auto max-md:h-[55%] max-md:items-center max-md:justify-center',
          artWidthClass,
          'max-md:w-full max-md:max-w-none',
        )}
        aria-hidden={decorative || undefined}
      >
        <Image
          src={href}
          alt={artAlt}
          width={900}
          height={720}
          priority={priority}
          sizes="(max-width: 768px) 100vw, 55vw"
          className={cn(
            'h-full w-full select-none',
            ART_POSITION[artPosition],
            'max-md:object-contain max-md:object-center',
          )}
          unoptimized={href.endsWith('.svg')}
        />
      </div>

      <div
        className={cn(
          'relative z-[1] flex flex-col justify-center',
          'px-4 pb-8 pt-6 sm:px-8 sm:pb-10 sm:pt-8 md:px-10 lg:px-14',
          'max-md:mt-[42%] max-md:pt-2',
          'md:max-w-[520px] md:min-h-[280px]',
          contentClassName,
        )}
      >
        {children}
      </div>
    </section>
  );
}

/** Eyebrow label used inside ArtHero and section heads. */
export function ArtHeroEyebrow({
  children,
  onDark = false,
  className,
}: {
  children: ReactNode;
  onDark?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'text-[12px] font-bold uppercase tracking-[0.12em]',
        onDark ? 'text-brass' : 'text-brass-dim',
        className,
      )}
    >
      {children}
    </div>
  );
}
