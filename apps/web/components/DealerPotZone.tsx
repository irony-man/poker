'use client';

import { ChipDisc, formatChips } from './ChipStack';

/** Center pot pill. The dealer button lives on the dealer seat. */
export function DealerPotZone({
  amount,
  sidePotCount = 0,
}: {
  amount: number;
  sidePotCount?: number;
  dealerName?: string | null;
  showDealer?: boolean;
  landscape?: boolean;
}) {
  const value = Math.max(0, amount);
  return (
    <div className="pointer-events-none flex flex-col items-center gap-1">
      <div className="inline-flex h-8 items-center gap-1.5 rounded-full bg-black/40 px-3 text-sm font-semibold text-white">
        <ChipDisc amount={Math.max(value, 1)} size={18} />
        <span>Pot</span>
        <b className="font-display font-bold text-brass">{formatChips(value)}</b>
      </div>
      {sidePotCount > 1 ? (
        <span className="text-[10px] font-semibold uppercase tracking-wider text-white/70">
          {sidePotCount} pots
        </span>
      ) : null}
    </div>
  );
}
