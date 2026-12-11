'use client';
import { Button } from '@/components/ui';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { fanOffsets, tapCard } from '@/lib/courtpieceUi';
import { CpCard, cpCardWidth, type CpCardSize } from './CpCard';
import s from './courtpiece.module.css';

function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    const sync = () => setCoarse(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  return coarse;
}

/**
 * The player's hand as an overlapping fan.
 * Legal cards lift; on touch screens the first tap raises a card and a second tap plays it.
 * With a mouse or keyboard a single click / Enter plays a legal card.
 */
export function CpHandFan({
  hand,
  legal,
  canPlay,
  size = 'md',
  onPlay,
  onRaisedChange,
}: {
  hand: string[];
  legal: Set<string>;
  canPlay: boolean;
  size?: CpCardSize;
  onPlay: (card: string) => void;
  onRaisedChange?: (card: string | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [raised, setRaised] = useState<string | null>(null);
  const coarse = useCoarsePointer();
  const cardW = cpCardWidth(size);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => setWidth(el.clientWidth);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!canPlay || (raised && !hand.includes(raised))) setRaised(null);
  }, [canPlay, hand, raised]);

  useEffect(() => {
    onRaisedChange?.(raised);
  }, [raised, onRaisedChange]);

  const offsets = fanOffsets(hand.length, width || cardW * 8, cardW);

  return (
    <div ref={ref} className={s.fan} role="group" aria-label="Your hand">
      {hand.map((card, i) => {
        const isLegal = canPlay && (legal.size === 0 || legal.has(card));
        const dim = canPlay && !isLegal;
        const isRaised = raised === card;
        return (
          <Button variant="unstyled"
            key={card}
            type="button"
            className={cn(
              s.fanCard,
              isLegal && s.fanCardLegal,
              isRaised && s.fanCardRaised,
              dim && s.fanCardDim,
            )}
            style={{ left: offsets[i] ?? 0, zIndex: isRaised ? 40 : i + 1 }}
            disabled={!isLegal}
            aria-label={isLegal ? `Play ${card}` : card}
            aria-pressed={coarse ? isRaised : undefined}
            onClick={() => {
              if (!isLegal) return;
              if (!coarse) {
                onPlay(card);
                return;
              }
              const next = tapCard(raised, card, true);
              setRaised(next.raised);
              if (next.play) onPlay(next.play);
            }}
          >
            <CpCard code={card} size={size} playable={isLegal} />
          </Button>
        );
      })}
    </div>
  );
}
