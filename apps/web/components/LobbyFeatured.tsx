'use client';

import type { ReactNode } from 'react';
import { ArtImage } from '@/components/ArtImage';
import { Typography } from '@/components/ui/Typography';
import { cn } from '@/lib/cn';

/** Page header matching Learn hub: featured card, display title, lead subtitle, art. */
export function LobbyFeatured({
  heading,
  subtitle,
  artSrc,
  artAlt = '',
  children,
  className,
  compact = false,
}: {
  heading: string;
  subtitle?: string;
  artSrc?: string;
  artAlt?: string;
  children?: ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <section className={cn('ct-featured lobby-featured', className)}>
      <div className={cn('ct-featured-inner', compact && 'ct-featured-inner-compact')}>
        <div className="ct-featured-copy">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-xl">
              <Typography as="h1" variant="display" color="primary" className="whitespace-pre-line">
                {heading}
              </Typography>
              {subtitle ? (
                <Typography as="p" variant="lead" color="muted" className="mt-3 max-w-md">
                  {subtitle}
                </Typography>
              ) : null}
              {children ? <div className="mt-5">{children}</div> : null}
            </div>
          </div>
        </div>
      </div>
      {artSrc ? (
        <div className="ct-featured-art" aria-hidden={!artAlt}>
          <ArtImage
            src={artSrc}
            alt={artAlt}
            sizes="(min-width: 768px) 560px, 1px"
            hero
            className="mx-auto h-48 w-auto object-contain md:mx-0 md:h-64"
          />
        </div>
      ) : null}
    </section>
  );
}
