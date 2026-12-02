'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { useModalFocus } from '@/lib/useModalFocus';
import { useSheetSwipe } from '@/lib/useSheetSwipe';

type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASS: Record<ModalSize, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-md',
  lg: 'sm:max-w-lg',
  xl: 'sm:max-w-2xl',
};

/* Ref-counted scroll lock: body plus the app's own scroller (#main-content). */
let lockCount = 0;
let lockedEls: { el: HTMLElement; overflow: string }[] = [];

function lockScroll() {
  if (typeof document === 'undefined') return;
  lockCount += 1;
  if (lockCount > 1) return;
  const main = document.querySelector('#main-content');
  const els = [document.body, document.documentElement, ...(main ? [main] : [])] as HTMLElement[];
  lockedEls = els.map((el) => ({ el, overflow: el.style.overflow }));
  for (const el of els) el.style.overflow = 'hidden';
}

function unlockScroll() {
  if (typeof document === 'undefined') return;
  lockCount = Math.max(0, lockCount - 1);
  if (lockCount > 0) return;
  for (const { el, overflow } of lockedEls) el.style.overflow = overflow;
  lockedEls = [];
}

/**
 * Shared dialog shell for every modal in the app.
 *
 * Portaled to <body> so a transformed/animated ancestor (e.g. the lobby
 * page-intro fade) cannot trap the fixed overlay inside the content column.
 * Mobile: bottom sheet with a drag handle and swipe-down-to-close.
 * Desktop (sm+): centered dialog. The panel is capped at 92dvh and its
 * content scrolls internally, so actions stay reachable on short screens.
 */
export function Modal({
  open,
  onClose,
  role = 'dialog',
  labelledBy,
  label,
  describedBy,
  dismissible = true,
  size = 'md',
  zClass = 'z-[60]',
  overlayClassName,
  panelClassName,
  contentClassName,
  bare = false,
  hideHandle = false,
  initialFocusRef,
  children,
}: {
  open: boolean;
  onClose: () => void;
  role?: 'dialog' | 'alertdialog';
  labelledBy?: string;
  label?: string;
  describedBy?: string;
  dismissible?: boolean;
  size?: ModalSize;
  zClass?: string;
  overlayClassName?: string;
  panelClassName?: string;
  /** Padding/layout for the internal scroll region (managed mode). */
  contentClassName?: string;
  /** Children provide their own panel structure; Modal is only the shell. */
  bare?: boolean;
  hideHandle?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useModalFocus({
    open,
    containerRef: panelRef,
    initialFocusRef,
    onClose: dismissible ? onClose : () => {},
  });

  useEffect(() => {
    if (!open) return;
    lockScroll();
    return unlockScroll;
  }, [open ]);

  const swipe = useSheetSwipe({ enabled: open && dismissible, onClose });

  if (!open || !mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 flex items-end justify-center bg-overlay/70 p-0 sm:items-center sm:p-6',
        'pt-[max(0.75rem,env(safe-area-inset-top))]',
        zClass,
        overlayClassName,
      )}
      onClick={(e) => {
        if (dismissible && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-label={labelledBy ? undefined : label}
        aria-describedby={describedBy}
        tabIndex={-1}
        {...swipe.panelProps}
        style={swipe.sheetStyle}
        className={cn(
          'relative flex max-h-[min(92dvh,60rem)] w-full flex-col overflow-hidden rounded-b-none rounded-t-[28px] sm:rounded-b-3xl sm:rounded-t-3xl',
          SIZE_CLASS[size],
          panelClassName,
        )}
      >
        {!hideHandle && dismissible ? (
          <div
            {...swipe.handleProps}
            aria-hidden
            className="relative z-10 flex shrink-0 cursor-grab touch-none justify-center pb-1 pt-2 active:cursor-grabbing sm:hidden"
          >
            <span className="h-1 w-10 rounded-full bg-current opacity-25" />
          </div>
        ) : null}
        {bare ? (
          children
        ) : (
          <div className={cn('min-h-0 flex-1 overflow-y-auto overscroll-contain', contentClassName)}>
            {children}
          </div>
        )}
        <div aria-hidden className="h-[env(safe-area-inset-bottom)] shrink-0 sm:hidden" />
      </div>
    </div>,
    document.body,
  );
}
