'use client';

import Image from 'next/image';
import type { ReactNode } from 'react';
import { ArtHero, ArtHeroEyebrow, type ArtHeroTone } from '@/components/ArtHero';
import { imageAssetUrl } from '@/lib/assets';
import { cn } from '@/lib/cn';

export { ArtHero, ArtHeroEyebrow };

/** Compact classic Pokr illustration beside a lobby page title. */
export function LobbyPageArt({
  src,
  alt = '',
  className,
}: {
  src: string;
  alt?: string;
  className?: string;
}) {
  const href = src.startsWith('/') || src.startsWith('http') ? src : imageAssetUrl(src);
  return (
    <span
      className={cn(
        'lobby-page-art relative inline-flex h-16 w-16 shrink-0 items-center justify-center sm:h-20 sm:w-20',
        className,
      )}
      aria-hidden={alt ? undefined : true}
    >
      <Image
        src={href}
        alt={alt}
        width={80}
        height={80}
        className="h-full w-full object-contain"
        unoptimized={href.endsWith('.svg')}
      />
    </span>
  );
}

/** Title row with optional classic artwork on the left. */
export function LobbyPageHead({
  title,
  subtitle,
  artSrc,
  artAlt = '',
  aside,
  className,
  /** When set with artSrc, renders as a full ArtHero instead of the compact title row. */
  hero,
  eyebrow,
}: {
  title: string;
  subtitle?: string;
  artSrc?: string | null;
  artAlt?: string;
  aside?: ReactNode;
  className?: string;
  hero?: boolean | { tone?: ArtHeroTone; height?: number | string };
  eyebrow?: ReactNode;
}) {
  if (hero && artSrc) {
    const opts = typeof hero === 'object' ? hero : {};
    return (
      <ArtHero
        art={artSrc}
        artAlt={artAlt}
        tone={opts.tone ?? 'blush'}
        height={opts.height}
        className={className}
      >
        {eyebrow ? <ArtHeroEyebrow onDark={opts.tone === 'dark'}>{eyebrow}</ArtHeroEyebrow> : null}
        <h1
          className={cn(
            'font-heading text-[34px] font-bold leading-[1.05] tracking-tight md:text-[46px]',
            opts.tone === 'dark' ? 'text-on-chrome' : 'text-primary',
            eyebrow ? 'mt-3' : '',
          )}
        >
          {title}
        </h1>
        {subtitle ? (
          <p
            className={cn(
              'mt-3 max-w-md text-[15px] leading-relaxed md:text-base',
              opts.tone === 'dark' ? 'text-on-chrome/80' : 'text-caption',
            )}
          >
            {subtitle}
          </p>
        ) : null}
        {aside ? <div className="mt-5">{aside}</div> : null}
      </ArtHero>
    );
  }

  return (
    <header
      className={cn(
        'flex flex-wrap items-end justify-between gap-3',
        className,
      )}
    >
      <div className="flex min-w-0 items-start gap-3 sm:gap-4">
        {artSrc ? <LobbyPageArt src={artSrc} alt={artAlt} /> : null}
        <div className="min-w-0">
          <h1 className="font-title-page">{title}</h1>
          {subtitle ? (
            <p className="font-prose-muted mt-2 max-w-2xl">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {aside}
    </header>
  );
}
