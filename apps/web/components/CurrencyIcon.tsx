'use client';

import { ArtImage } from '@/components/ArtImage';
import { coerceMoney, formatMoneyAmount, formatMoneyLabel } from '@/lib/currency';

/**
 * Whuffies mark (`currency.svg`). Uses the artwork itself so amounts read as
 * Whuffies on both paper cards and dark chrome.
 */
export function CurrencyIcon({
  size = 14,
  className = '',
  title,
}: {
  size?: number | 'em';
  className?: string;
  /** Accessible name when the icon is not decorative. */
  title?: string;
}) {
  const useEm = size === 'em';
  const onChrome = /\btext-on-chrome\b/.test(className);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/currency.svg"
      alt={title ?? ''}
      title={title}
      aria-hidden={title ? undefined : true}
      className={`inline-block shrink-0 object-contain ${
        useEm ? 'h-[0.95em] w-auto translate-y-px' : ''
      } ${onChrome ? 'brightness-0 invert' : ''} ${className}`.trim()}
      style={useEm ? undefined : { height: size, width: 'auto' }}
    />
  );
}

/** Stacked poker-chip artwork shown with chip amounts. */
export function ChipsImage({ className = '' }: { className?: string }) {
  return (
    <ArtImage
      src="/chips-stack-icon.webp"
      alt=""
      sizes="48px"
      className={`h-5 w-auto shrink-0 object-contain ${className}`.trim()}
    />
  );
}

/**
 * Amount layout: [chips image?] [prefix][number] [Whuffie mark]
 */
export function MoneyAmount({
  amount,
  className = '',
  iconClassName = '',
  prefix = '',
  compact = false,
  showChips = false,
  chipsClassName = '',
  showWhuffies = false,
}: {
  /** Accepts null/undefined from incomplete API payloads. */
  amount: number | null | undefined;
  className?: string;
  /** Classes on the trailing Whuffie mark. */
  iconClassName?: string;
  /** e.g. "+" for prizes / wins */
  prefix?: string;
  /** Compact table-style numbers (10k, 1.2M) */
  compact?: boolean;
  /** Chip-stack image before the amount (profile / bankroll). */
  showChips?: boolean;
  showWhuffies?: boolean;
  chipsClassName?: string;
}) {
  const n = coerceMoney(amount);
  const text = compact ? formatMoneyAmount(n) : formatMoneyLabel(n);
  const label = showWhuffies ? `${formatMoneyLabel(n)} Whuffies` : formatMoneyLabel(n);

  return (
    <span
      className={`inline-flex items-center gap-1 tabular-nums ${className}`.trim()}
      title={label}
    >
      {showChips ? <ChipsImage className={chipsClassName} /> : null}
      <span className="inline-flex items-baseline gap-1.5 leading-none">
        <span>
          {prefix}
          {text}
        </span>
        {showWhuffies ? <CurrencyIcon size="em" className={iconClassName} /> : null}
      </span>
    </span>
  );
}
