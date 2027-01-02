'use client';

import { findMilestoneBadge, type MilestoneBadgeIcon } from '@poker/protocol';
import { cn } from '@/lib/cn';

function BadgeGlyph({ icon, className }: { icon: MilestoneBadgeIcon; className?: string }) {
  switch (icon) {
    case 'bronze':
    case 'chip':
      return (
        <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <circle cx="10" cy="10" r="7" />
          <circle cx="10" cy="10" r="3" />
        </svg>
      );
    case 'moon':
    case 'owl':
      return (
        <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M15.5 11.8A6 6 0 0 1 8.2 4.5a6.5 6.5 0 1 0 7.3 7.3Z" strokeLinejoin="round" />
        </svg>
      );
    case 'crown':
    case 'legend':
      return (
        <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M3 15h14l1-8-4.5 3L10 5 6.5 10 2 7l1 8Z" strokeLinejoin="round" />
        </svg>
      );
    case 'diamond':
      return (
        <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M10 3 16 10l-6 7-6-7 6-7Z" strokeLinejoin="round" />
        </svg>
      );
    case 'aurora':
    default:
      return (
        <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
          <path d="M10 2.5 12 7.5l5 .5-3.8 3.3 1.2 5L10 13.7 5.6 16.3l1.2-5L3 8l5-.5 2-5Z" strokeLinejoin="round" />
        </svg>
      );
  }
}

export function MilestoneBadge({
  badgeId,
  tone = 'chrome',
  className,
}: {
  badgeId: string | null | undefined;
  tone?: 'chrome' | 'surface';
  className?: string;
}) {
  const badge = findMilestoneBadge(badgeId);
  if (!badge) return null;

  return (
    <span
      title={`${badge.label} (${badge.hands.toLocaleString()} hands milestone)`}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold',
        tone === 'chrome'
          ? 'border border-brass/50 bg-brass/15 text-brass'
          : 'border border-line bg-brand-soft text-primary',
        className,
      )}
    >
      <BadgeGlyph icon={badge.icon} className="h-3.5 w-3.5 shrink-0" />
      <span>{badge.label}</span>
    </span>
  );
}
