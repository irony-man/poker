'use client';

import type { ReactNode } from 'react';
import { useIsLandscapePhone, useIsNarrow } from '@/lib/tableLayout';
import styles from '@/features/table/feltChrome.module.css';

export const ACTION_PLACEMENT_KEY = 'felt-action-placement';

export type ActionPlacement = 'float' | 'chat';

export function loadActionPlacement(): ActionPlacement {
  try {
    const raw = localStorage.getItem(ACTION_PLACEMENT_KEY);
    if (raw === 'chat' || raw === 'float') return raw;
  } catch {
    /* ignore */
  }
  return 'float';
}

export function saveActionPlacement(p: ActionPlacement) {
  try {
    localStorage.setItem(ACTION_PLACEMENT_KEY, p);
  } catch {
    /* ignore */
  }
}

/** Action body used by float, mobile, and chat docks. */
export function ActionDockBody({
  children,
  className = '',
  /** Mobile bottom dock: no forced min height; outer shell can grow with content. */
  fillMinHeight = true,
  maxHeightClass = 'max-h-[min(50dvh,22rem)]',
  tone = 'paper',
}: {
  children: ReactNode;
  className?: string;
  fillMinHeight?: boolean;
  maxHeightClass?: string;
  tone?: 'paper' | 'chrome';
}) {
  const skin = tone === 'chrome' ? 'bg-transparent text-on-chrome' : 'glass-sheet';
  return (
    <div
      className={`${skin} flex w-full flex-col overflow-y-auto overscroll-contain ${maxHeightClass} ${
        fillMinHeight ? 'min-h-[9.5rem]' : 'min-h-0'
      } ${className}`}
    >
      <div className="flex w-full min-h-0 flex-1 flex-col">{children}</div>
    </div>
  );
}

/** Actions pinned under desktop chat. */
export function ChatActionDock({
  children,
  expanded,
  onFloat,
}: {
  children: ReactNode;
  expanded: boolean;
  onFloat: () => void;
}) {
  return (
    <div
      className={`${styles.dock} play-action-dock shrink-0 border-t bg-chrome/95 ${
        expanded ? 'border-brass/40' : 'border-white/10'
      }`}
    >
      <div className="flex shrink-0 items-center justify-end px-3 py-1">
        <button
          type="button"
          onClick={onFloat}
          className="rounded-lg border border-white/15 px-2 py-0.5 text-[10px] font-semibold text-white/70 hover:bg-white/10 hover:text-white"
          title="Pin actions under the felt"
        >
          On table
        </button>
      </div>
      <ActionDockBody tone="chrome" fillMinHeight={false} maxHeightClass="max-h-[min(46dvh,18rem)]">
        {children}
      </ActionDockBody>
    </div>
  );
}

/**
 * Phone landscape: right-hand action column.
 * Portrait and desktop: bottom action bar. Optional "In chat" keeps the old placement.
 */
export function FloatingActionDock({
  children,
  expanded,
  label = 'Actions',
  onDockToChat,
}: {
  children: ReactNode;
  /** When true, it's your turn. */
  expanded: boolean;
  label?: string;
  /** Desktop only — dock actions under chat. */
  onDockToChat?: () => void;
}) {
  const narrow = useIsNarrow();
  const landscape = useIsLandscapePhone();

  const shell = `${styles.dock} play-action-dock z-40 bg-chrome/94 text-on-chrome shadow-[0_16px_40px_rgb(0_0_0/0.35)] [--on-chrome:255_255_255] ${
    expanded ? 'border-brass/35' : 'border-white/12'
  }`;

  /* Phone landscape: action column on the right of the felt. */
  if (narrow && landscape) {
    return (
      <aside aria-label={label} className={`${shell} flex h-full w-[14rem] shrink-0 flex-col border-l`}>
        <ActionDockBody tone="chrome" fillMinHeight={false} maxHeightClass="max-h-full min-h-0 flex-1">
          {children}
        </ActionDockBody>
      </aside>
    );
  }

  /* Phone portrait and desktop: bottom bar over the room, under the felt. */
  return (
    <div
      aria-label={label}
      className={`${shell} relative shrink-0 border-t ${narrow ? 'mx-2 mb-2 rounded-[22px]' : 'mx-4 mb-3 rounded-[22px]'}`}
    >
      {!narrow && onDockToChat ? (
        <div className="flex justify-end px-3 pt-1.5">
          <button
            type="button"
            onClick={onDockToChat}
            className="rounded-lg px-2 py-0.5 text-[10px] font-semibold text-white/55 hover:bg-white/10 hover:text-white"
          >
            In chat
          </button>
        </div>
      ) : null}
      <ActionDockBody
        tone="chrome"
        fillMinHeight={false}
        maxHeightClass={narrow ? 'max-h-[min(46dvh,20rem)]' : 'max-h-[min(32dvh,13.5rem)]'}
      >
        {children}
      </ActionDockBody>
    </div>
  );
}
