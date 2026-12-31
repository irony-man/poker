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
  onChat,
  trailing,
}: {
  mode: string;
  blinds: string;
  handLabel?: string | null;
  badge?: string | null;
  onLeave: () => void;
  onChat?: () => void;
  trailing: ReactNode;
}) {
  const narrow = useIsNarrow();

  if (narrow) {
    return (
      <header
        className={`${styles.bar} app-edge-top relative z-40 flex shrink-0 items-center gap-1 px-1.5 py-1.5`}
        style={{ ['--app-edge-pad-top' as string]: '0.375rem' }}
      >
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
        <div className="flex shrink-0 items-center gap-1">
          {onChat ? (
            <Button type="button" variant="chrome" size="icon" onClick={onChat} aria-label="Open chat">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                <path
                  d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </Button>
          ) : null}
          {trailing}
        </div>
      </header>
    );
  }

  return (
    <header
      className={`${styles.bar} app-edge-top relative z-40 flex shrink-0 items-center justify-between gap-3 px-4 py-2.5`}
      style={{ ['--app-edge-pad-top' as string]: '0.625rem' }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Image
          src={imageAssetUrl('pokr-logo.webp')}
          alt="Pokr"
          width={74}
          height={23}
          className={`${styles.brand} mr-2 h-[23px] w-auto shrink-0`}
          priority
        />
        <span className="inline-flex h-9 min-w-0 items-center gap-2 truncate rounded-full bg-white/10 px-3 text-sm font-semibold text-on-chrome ring-1 ring-white/15">
          <span className="truncate">{mode}</span>
          <span className="inline-flex h-6 shrink-0 items-center rounded-full bg-brass px-2 text-[11px] font-bold text-[rgb(var(--accent-ink))]">
            {blinds.replace(/^Blinds\s+/i, '')}
          </span>
        </span>
        {handLabel ? (
          <span className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-full bg-white/10 px-3 text-xs font-semibold text-on-chrome ring-1 ring-white/15">
            {handLabel}
          </span>
        ) : null}
        {badge ? (
          <span className="inline-flex h-8 items-center rounded-full bg-brass/15 px-3 text-[10px] font-bold uppercase tracking-wider text-brass">
            {badge}
          </span>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {trailing}
        {onChat ? (
          <Button type="button" variant="chrome" onClick={onChat}>
            Chat
          </Button>
        ) : null}
        <Button type="button" variant="chrome" onClick={onLeave}>
          Leave
        </Button>
      </div>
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
