'use client';

import { cn } from '@/lib/cn';
import { SUIT_SYMBOL, cardRank, cardSuit, isRedSuit, rankLabel } from '@/lib/courtpieceUi';
import s from './courtpiece.module.css';

const SIZES = {
  xs: { w: 26, h: 36, corner: 10, pip: 0 },
  sm: { w: 46, h: 66, corner: 15, pip: 20 },
  md: { w: 58, h: 84, corner: 19, pip: 28 },
  lg: { w: 72, h: 104, corner: 22, pip: 34 },
} as const;

export type CpCardSize = keyof typeof SIZES;

export function cpCardWidth(size: CpCardSize): number {
  return SIZES[size].w;
}

/** Flat card face matching the Court Piece handoff (white card, corner index + pip). */
export function CpCard({
  code,
  size = 'md',
  playable = false,
  className,
}: {
  code: string;
  size?: CpCardSize;
  playable?: boolean;
  className?: string;
}) {
  const dims = SIZES[size];
  const suit = cardSuit(code);
  const rank = rankLabel(cardRank(code));
  const red = isRedSuit(suit);
  return (
    <span
      className={cn(s.cardFace, red && s.cardFaceRed, playable && s.cardPlayable, className)}
      style={{ width: dims.w, height: dims.h }}
      role="img"
      aria-label={`${rank} of ${suitWord(suit)}`}
    >
      <span className={s.cardCorner} style={{ fontSize: dims.corner }}>
        <span>{rank}</span>
        <span style={{ fontSize: dims.corner * 0.8 }}>{SUIT_SYMBOL[suit]}</span>
      </span>
      {dims.pip ? (
        <span className={s.cardPip} style={{ fontSize: dims.pip }} aria-hidden>
          {SUIT_SYMBOL[suit]}
        </span>
      ) : null}
    </span>
  );
}

export function CpCardBack({ w = 26, h = 36, className }: { w?: number; h?: number; className?: string }) {
  return <span className={cn(s.cardBack, className)} style={{ width: w, height: h }} aria-hidden />;
}

function suitWord(suit: string): string {
  if (suit === 'h') return 'hearts';
  if (suit === 'd') return 'diamonds';
  if (suit === 'c') return 'clubs';
  return 'spades';
}
