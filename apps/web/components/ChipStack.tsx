'use client';

import { formatMoneyAmount } from '@/lib/currency';

/** @deprecated Prefer formatMoneyAmount — kept for table stack imports. */
export function formatChips(n: number): string {
  return formatMoneyAmount(n);
}

/** Single red poker-chip SVG icon. */
export function ChipDisc({
  amount,
  size = 28,
  showValue = false,
}: {
  amount: number;
  size?: number;
  showValue?: boolean;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className="shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]"
      aria-hidden
    >
      <circle cx="12" cy="12" r="10.5" fill="#D9383A" stroke="#FBF7F4" strokeWidth="1.5" />
      <circle
        cx="12"
        cy="12"
        r="10.5"
        stroke="#FBF7F4"
        strokeWidth="2.4"
        strokeDasharray="2.6 5.65"
        strokeLinecap="butt"
      />
      <circle cx="12" cy="12" r="6.25" fill="#B82528" stroke="#FBF7F4" strokeWidth="1.25" />
      {showValue ? (
        <text
          x="12"
          y="14.2"
          textAnchor="middle"
          fill="#FBF7F4"
          fontSize="6.5"
          fontWeight="700"
          fontFamily="Oxanium, sans-serif"
        >
          {formatMoneyAmount(amount)}
        </text>
      ) : (
        <circle cx="12" cy="12" r="2.2" fill="#FBF7F4" />
      )}
    </svg>
  );
}

/** Short visual stack of identical discs for pot / bet emphasis. */
function StackVisual({ amount, size, count }: { amount: number; size: number; count: number }) {
  const n = Math.max(1, Math.min(count, 5));
  const step = Math.max(3, size * 0.14);
  return (
    <div className="relative" style={{ width: size, height: size + (n - 1) * step }}>
      {Array.from({ length: n }).map((_, i) => (
        <div
          key={i}
          className="absolute left-0"
          style={{ bottom: i * step, zIndex: n - i }}
        >
          <ChipDisc amount={amount} size={size} showValue={i === n - 1 && size >= 30} />
        </div>
      ))}
    </div>
  );
}

export function ChipStack({
  amount,
  size = 'md',
  label,
  compact,
}: {
  amount: number;
  size?: 'sm' | 'md' | 'lg';
  /** Show numeric label (default true). */
  label?: boolean;
  /** Force single-chip + text (used on seats). */
  compact?: boolean;
}) {
  if (amount <= 0) return null;

  const showLabel = label !== false;
  const isCompact = compact || size === 'sm';

  if (isCompact) {
    const disc = size === 'lg' ? 28 : size === 'md' ? 22 : 18;
    return (
      <div className="inline-flex items-center gap-1.5">
        <ChipDisc amount={amount} size={disc} />
        {showLabel && (
          <span
            className={`font-display font-bold tabular-nums tracking-wide table-label-on-felt ${
              size === 'sm' ? 'text-[12px]' : size === 'lg' ? 'text-base' : 'text-sm'
            }`}
          >
            {formatChips(amount)}
          </span>
        )}
      </div>
    );
  }

  const disc = size === 'lg' ? 36 : 26;
  const stackCount = amount >= 100 ? 4 : amount >= 20 ? 3 : amount >= 5 ? 2 : 1;

  return (
    <div className="inline-flex items-end gap-2.5">
      <StackVisual amount={amount} size={disc} count={stackCount} />
      {showLabel && (
        <span
          className={`pb-0.5 font-display font-bold tabular-nums tracking-wide ${
            size === 'lg' ? 'text-lg table-label-on-felt' : 'text-sm table-label-on-felt'
          }`}
        >
          {formatChips(amount)}
        </span>
      )}
    </div>
  );
}
