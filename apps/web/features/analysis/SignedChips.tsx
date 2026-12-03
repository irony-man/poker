import { MoneyAmount } from '@/components/CurrencyIcon';
import { cn } from '@/lib/cn';

/** Signed chip total. MoneyAmount only renders non-negative numbers. */
export function SignedChips({
  amount,
  className,
  showChips = false,
}: {
  amount: number;
  className?: string;
  showChips?: boolean;
}) {
  const tone = amount > 0 ? 'text-positive' : amount < 0 ? 'text-danger' : 'text-muted';
  const prefix = amount > 0 ? '+' : amount < 0 ? '−' : '';
  return (
    <MoneyAmount
      amount={Math.abs(amount)}
      prefix={prefix}
      showChips={showChips}
      className={cn('font-bold tabular-nums', tone, className)}
      chipsClassName="!h-4 !w-auto"
    />
  );
}
