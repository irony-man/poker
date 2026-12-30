'use client';
import { Button } from '@/components/ui';

import { useEffect, useId, useRef, useState } from 'react';
import { AppleEmoji } from '@/components/AppleEmoji';
import { useModalFocus } from '@/lib/useModalFocus';

/** Fast-tap reactions for the mobile table (also used as chat frequent row). */
export const QUICK_REACTIONS = [
  '🔥',
  '😂',
  '👏',
  '😮',
  '💀',
  '😎',
  '👀',
  '🤙',
  '🤠',
  '🃏',
  '👍',
  '👎',
  '❤️',
  '💯',
  '🎉',
  '😤',
  '😭',
  '💪',
  '🙏',
  '🏆',
] as const;

const MORE_REACTIONS = [
  '🙌',
  '🤝',
  '🤣',
  '😅',
  '😏',
  '😬',
  '😱',
  '😈',
  '👻',
  '💰',
  '💵',
  '💸',
  '♠️',
  '♥️',
  '♦️',
  '♣️',
  '🎲',
  '⚡',
  '💥',
  '✨',
  '🫡',
  '🫠',
  '🥴',
  '🤔',
  '☠️',
] as const;

/**
 * Quick reactions bar above the mobile action dock — no need to open chat.
 */
export function MobileQuickReactions({ onEmoji }: { onEmoji: (emoji: string) => void }) {
  const [moreOpen, setMoreOpen] = useState(false);
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useModalFocus({
    open: moreOpen,
    containerRef: panelRef,
    onClose: () => setMoreOpen(false),
  });

  useEffect(() => {
    if (!moreOpen) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    window.addEventListener('pointerdown', onPointer);
    return () => window.removeEventListener('pointerdown', onPointer);
  }, [moreOpen]);

  const react = (emoji: string) => {
    onEmoji(emoji);
    setMoreOpen(false);
  };

  const moreList = [...new Set([...QUICK_REACTIONS, ...MORE_REACTIONS])];

  return (
    <div ref={rootRef} className="mobile-quick-reactions relative z-30 shrink-0 px-1.5 pb-1 pt-0.5">
      {moreOpen && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-modal="true"
          aria-label="More reactions"
          tabIndex={-1}
          className="glass-sheet absolute bottom-[calc(100%+0.35rem)] left-1.5 right-1.5 z-40 max-h-[min(40dvh,14rem)] overflow-hidden rounded-xl border border-sidebar/15 shadow-[0_12px_36px_rgb(29_4_50/0.18)]"
        >
          <div className="hud-popup-header">
            <span className="font-kicker-sidebar">
              React
            </span>
            <Button variant="text"
              type="button"
              onClick={() => setMoreOpen(false)}
              aria-label="Close reactions"
              className="text-[11px] uppercase tracking-wider"
            >
              Close
            </Button>
          </div>
          <div className="grid max-h-[min(34dvh,12rem)] grid-cols-6 gap-0.5 overflow-y-auto overscroll-contain p-2 sm:grid-cols-8">
            {moreList.map((e) => (
              <Button variant="iconGhost"
                key={e}
                type="button"
                onClick={() => react(e)}
                className="h-11 w-full"
                aria-label={`React ${e}`}
              >
                <AppleEmoji emoji={e} size={26} decorative />
              </Button>
            ))}
          </div>
        </div>
      )}

      <div
        className={`glass-sheet flex items-center gap-1 rounded-full border py-1 pl-1.5 pr-1 shadow-[0_6px_20px_rgb(29_4_50/0.1)] backdrop-blur-md ${
          moreOpen ? 'border-sidebar/30 ring-1 ring-sidebar/10' : 'border-sidebar/15'
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto overscroll-x-contain [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {QUICK_REACTIONS.slice(0, 10).map((e) => (
            <Button variant="iconGhost"
              key={e}
              type="button"
              onClick={() => react(e)}
              className="shrink-0 rounded-full"
              aria-label={`React ${e}`}
            >
              <AppleEmoji emoji={e} size={22} decorative />
            </Button>
          ))}
        </div>
        <Button
          variant={moreOpen ? 'segmentSelected' : 'segment'}
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          aria-controls={panelId}
          className="h-auto shrink-0 px-2.5 py-1.5 text-[11px]"
        >
          {moreOpen ? 'Done' : 'More'}
        </Button>
      </div>
    </div>
  );
}
