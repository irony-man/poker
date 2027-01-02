'use client';

import type { TrophyShelfItem } from '@poker/protocol';
import { cn } from '@/lib/cn';
import { TrophyBadgeImg } from './TrophyBadgeImg';

export function TrophyShelf({
  trophies,
  emptyLabel,
  showLocked = false,
  compact = false,
  layout = 'list',
}: {
  trophies: TrophyShelfItem[];
  emptyLabel: string;
  showLocked?: boolean;
  compact?: boolean;
  layout?: 'list' | 'tiles';
}) {
  const rows = showLocked ? trophies : trophies.filter((trophy) => trophy.earned);
  if (rows.length === 0) {
    return <p className="mt-3 text-sm text-muted">{emptyLabel}</p>;
  }
  if (layout === 'tiles') {
    return (
      <ul className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
        {rows.map((trophy) => (
          <li key={trophy.id} className="flex flex-col items-center text-center">
            <span
              className={cn(
                'flex h-[88px] w-[88px] items-center justify-center rounded-[20px] bg-raised',
                trophy.earned ? '' : 'opacity-60',
              )}
            >
              <TrophyBadgeImg
                path={trophy.badgeImage}
                alt={trophy.badgeAlt || trophy.title}
                className={cn('h-[72px] w-[72px] object-contain', trophy.earned ? '' : 'grayscale')}
              />
            </span>
            <p className="mt-2 text-xs font-semibold leading-snug text-primary">{trophy.title}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted">{trophy.criteria}</p>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className={cn('mt-3', compact ? 'flex flex-wrap gap-2' : 'mt-4 grid gap-3 sm:grid-cols-2')}>
      {rows.map((trophy) => {
        const progress = Math.min(trophy.threshold, Math.max(0, trophy.progress));
        return (
          <li
            key={trophy.id}
            className={cn(
              'flex items-start gap-3 rounded-2xl border border-line',
              compact ? 'min-w-[10.5rem] flex-1 px-2.5 py-2 sm:flex-none' : 'px-3 py-3',
              trophy.earned
                ? 'bg-white [--text-primary:30_5_54] [--text-muted:78_61_90]'
                : 'bg-raised opacity-70',
            )}
          >
            <TrophyBadgeImg
              path={trophy.badgeImage}
              alt={trophy.badgeAlt || trophy.title}
              className={cn(
                'object-contain',
                compact ? 'h-10 w-10' : 'h-12 w-12',
                trophy.earned ? '' : 'grayscale',
              )}
            />
            <div className="min-w-0">
              <p className={cn('font-semibold text-primary', compact && 'text-sm')}>{trophy.title}</p>
              <p className={cn('text-muted', compact ? 'text-xs' : 'text-sm')}>{trophy.criteria}</p>
              <p className={cn('mt-1 text-xs font-semibold', trophy.earned ? 'text-positive' : 'text-muted')}>
                {trophy.earned
                  ? 'Earned'
                  : `${progress.toLocaleString()} / ${trophy.threshold.toLocaleString()}`}
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
