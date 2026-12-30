'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { useIsLandscapePhone, useIsNarrow } from '@/lib/tableLayout';
import styles from '@/features/table/feltChrome.module.css';

/** Action body used by the floating dock (and the landscape side column). */
export function ActionDockBody({
  children,
  className = '',
  /** Mobile bottom dock: no forced min height; outer shell can grow with content. */
  fillMinHeight = true,
  maxHeightClass = 'max-h-[min(50dvh,22rem)]',
  tone = 'chrome',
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

/**
 * Floating action dock — always floats over the table chrome, never docked
 * inside the chat column (where the narrow sidebar squeezed the controls
 * into a truncated strip).
 *
 * Desktop / portrait: an absolutely-positioned pill bar centred over the
 * bottom rim of the felt. `TableShell` reserves a matching safe area under
 * the felt so the hero seat stays clear of the bar. The wrapper is
 * pointer-events-none so seats beside the bar remain tappable.
 * Phone landscape: a floating card in the right-hand column.
 */
export function FloatingActionDock({
  children,
  expanded,
  label = 'Actions',
  onHeightChange,
  feltChrome = false,
}: {
  children: ReactNode;
  /** When true, it's your turn (or a between-hand decision is pending). */
  expanded: boolean;
  label?: string;
  /**
   * Reports the dock's rendered height so the shell can reserve exactly
   * that much safe area under the felt (idle, sizing and roster states
   * are all different heights).
   */
  onHeightChange?: (height: number) => void;
  /** Keep the dark chrome dock on desktop. */
  feltChrome?: boolean;
}) {
  const narrow = useIsNarrow();
  const landscape = useIsLandscapePhone();
  const dockRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = dockRef.current;
    if (!el || !onHeightChange) return;
    const report = () => onHeightChange(el.getBoundingClientRect().height);
    report();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [onHeightChange, landscape, narrow]);

  const paper = !narrow && !feltChrome;
  const shell = paper
    ? `${styles.dock} play-action-dock bg-white text-primary shadow-[0_16px_36px_rgb(30_5_54/0.12)] ring-1 ring-[#E2D3D0] ${
        expanded ? 'ring-[#E8C15A]' : ''
      }`
    : `${styles.dock} play-action-dock bg-chrome/90 text-on-chrome backdrop-blur-xl [--on-chrome:255_255_255] ${
        expanded
          ? 'border-brass/50 shadow-[0_20px_48px_rgb(0_0_0/0.5),0_0_0_1px_rgb(var(--brass)/0.25),inset_0_1px_0_rgb(255_255_255/0.12)]'
          : 'border-white/15 shadow-[0_16px_40px_rgb(0_0_0/0.42),inset_0_1px_0_rgb(255_255_255/0.09)]'
      }`;

  /* Phone landscape: floating card in the right-hand action column. */
  if (narrow && landscape) {
    return (
      <aside
        ref={(el) => {
          dockRef.current = el;
        }}
        aria-label={label}
        className={`${shell} my-2 mr-2 flex w-[14rem] shrink-0 flex-col overflow-hidden rounded-[20px] border`}
      >
        <ActionDockBody tone={paper ? 'paper' : 'chrome'} fillMinHeight={false} maxHeightClass="max-h-full min-h-0 flex-1">
          {children}
        </ActionDockBody>
      </aside>
    );
  }

  /* Phone portrait and desktop: bar floating over the bottom of the table. */
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-40 flex justify-center px-2 pb-2 sm:px-4 sm:pb-3">
      <div
        ref={(el) => {
          dockRef.current = el;
        }}
        aria-label={label}
        role="region"
        className={`${shell} pointer-events-auto w-full overflow-hidden rounded-[20px] border ${
          narrow ? 'max-w-[34rem]' : 'max-w-[68rem]'
        }`}
      >
        <ActionDockBody
          tone={paper ? 'paper' : 'chrome'}
          fillMinHeight={false}
          maxHeightClass={narrow ? 'max-h-[min(46dvh,20rem)]' : 'max-h-[min(36dvh,15rem)]'}
        >
          {children}
        </ActionDockBody>
      </div>
    </div>
  );
}
