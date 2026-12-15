'use client';

import Image from 'next/image';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { assetUrl, imageAssetUrl, resolvePublicImage } from '@/lib/assets';
import { cn } from '@/lib/cn';

function resolveArtSrc(art: string): string {
  if (art.startsWith('http://') || art.startsWith('https://')) return art;
  if (art.startsWith('/art/')) return art;
  if (art.startsWith('art/')) return `/${art}`;
  if (art.startsWith('/')) return resolvePublicImage(art.slice(1));
  if (art.includes('/')) return assetUrl(art.startsWith('/') ? art : `/${art}`);
  return imageAssetUrl(art);
}

/**
 * Card with a blush art tile — left column on desktop, top band / thumb on mobile.
 */
export function ArtCard({
  art,
  artAlt = '',
  href,
  title,
  subtitle,
  children,
  className,
  artClassName,
  thumb = false,
}: {
  art: string;
  artAlt?: string;
  href?: string;
  title?: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
  className?: string;
  artClassName?: string;
  /** Compact thumbnail mode (46–96px) instead of a full art column. */
  thumb?: boolean;
}) {
  const hrefSrc = resolveArtSrc(art);
  const decorative = !artAlt;

  const body = (
    <>
      <div
        className={cn(
          'art-card-tile relative shrink-0 overflow-hidden bg-lobby-card',
          thumb
            ? 'h-14 w-14 rounded-xl sm:h-16 sm:w-16'
            : 'h-28 w-full rounded-t-[18px] md:h-auto md:w-[180px] md:rounded-l-[18px] md:rounded-tr-none',
          artClassName,
        )}
        aria-hidden={decorative || undefined}
      >
        <Image
          src={hrefSrc}
          alt={artAlt}
          fill
          className="object-contain object-center p-2"
          sizes={thumb ? '64px' : '(max-width: 768px) 100vw, 180px'}
          unoptimized={hrefSrc.endsWith('.svg')}
        />
      </div>
      <div className={cn('flex min-w-0 flex-1 flex-col gap-1 p-4', thumb && 'py-2 pr-3')}>
        {title ? (
          <div className="font-heading text-base font-bold tracking-tight text-primary">{title}</div>
        ) : null}
        {subtitle ? <div className="text-sm text-caption">{subtitle}</div> : null}
        {children}
      </div>
    </>
  );

  const frame = cn(
    'art-card flex overflow-hidden rounded-[18px] border border-line bg-panel shadow-elev-md',
    thumb ? 'flex-row items-center' : 'flex-col md:flex-row',
    href && 'transition hover:border-line-strong hover:shadow-elev-lg',
    className,
  );

  if (href) {
    return (
      <Link href={href} className={frame}>
        {body}
      </Link>
    );
  }
  return <div className={frame}>{body}</div>;
}
