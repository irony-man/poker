'use client';

import Image from 'next/image';
import type { ReactNode } from 'react';
import { imageAssetUrl } from '@/lib/assets';
import { cn } from '@/lib/cn';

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
}: {
  title: string;
  subtitle?: string;
  artSrc?: string | null;
  artAlt?: string;
  aside?: ReactNode;
  className?: string;
}) {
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
