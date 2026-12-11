'use client';

import Image from 'next/image';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/Button';
import { imageAssetUrl } from '@/lib/assets';
import { useIsNarrow } from '@/lib/tableLayout';
import styles from './feltChrome.module.css';

function LeaveIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="m15 18-6-6 6-6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Live-hand top bar: leave, mode, blinds, and the controls the table already has. */
export function FeltTopBar({
  mode,
  blinds,
  handLabel,
  badge,
  onLeave,
  trailing,
}: {
  mode: string;
  blinds: string;
  handLabel?: string | null;
  badge?: string | null;
  onLeave: () => void;
  trailing: ReactNode;
}) {
  const narrow = useIsNarrow();

  if (narrow) {
    return (
      <header className={`${styles.bar} relative z-40 flex shrink-0 items-center gap-1 px-1.5 py-1.5`}>
        <Button
          type="button"
          variant="chrome"
          size="icon"
          onClick={onLeave}
          aria-label="Leave table"
          title="Leave table"
        >
          <LeaveIcon />
        </Button>
        <div className="min-w-0 flex-1 px-1">
          <p className="truncate font-display text-sm font-bold leading-5 text-on-chrome">{mode}</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-1">
            <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-brass/15 px-2 py-0.5 text-[11px] font-semibold text-brass">
              {blinds}
            </span>
            {handLabel ? (
              <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/90">
                {handLabel}
              </span>
            ) : null}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">{trailing}</div>
      </header>
    );
  }

  return (
    <header className={`${styles.bar} relative z-40 flex shrink-0 items-center justify-between gap-3 px-4 py-2.5`}>
      <div className="flex min-w-0 items-center gap-3">
        <Button type="button" variant="chrome" size="sm" onClick={onLeave}>
          <LeaveIcon />
          Leave table
        </Button>
        <span className="hidden h-7 w-px shrink-0 bg-white/15 sm:block" aria-hidden />
        <Image
          src={imageAssetUrl('pokr-logo.webp')}
          alt="Pokr"
          width={74}
          height={23}
          className={`${styles.brand} h-[23px] w-auto shrink-0`}
          priority
        />
        <span className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/10 px-3 text-xs font-semibold text-on-chrome">
          {mode}
        </span>
        <span className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full bg-brass/15 px-3 text-xs font-semibold text-brass">
          {blinds}
        </span>
        {handLabel ? (
          <span className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full bg-white/10 px-3 text-xs font-semibold text-on-chrome">
            {handLabel}
          </span>
        ) : null}
        {badge ? (
          <span className="inline-flex h-8 items-center rounded-full bg-white/10 px-3 text-[10px] font-bold uppercase tracking-wider text-brass">
            {badge}
          </span>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">{trailing}</div>
    </header>
  );
}

export function streetCaption(street: string | null | undefined): string | null {
  switch (street) {
    case 'preflop':
      return 'Preflop';
    case 'flop':
      return 'Flop';
    case 'turn':
      return 'Turn';
    case 'river':
      return 'River';
    case 'showdown':
    case 'payout':
      return 'Showdown';
    default:
      return null;
  }
}
