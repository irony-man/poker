'use client';

import { STAKE_PRESETS } from '@poker/protocol';
import { ShellIcon } from '@/components/ShellIcon';
import { CUSTOM_STAKE_ID } from '@/components/StakeChoiceRow';
import { formatMoneyLabel } from '@/lib/currency';
import { cn } from '@/lib/cn';

/** Preset stake cards plus Custom when the create API accepts host blinds. */
export function StakeCards({
  selected,
  onSelect,
  disabled,
  allowCustom,
}: {
  selected: string;
  onSelect: (id: string) => void;
  disabled?: boolean;
  allowCustom?: boolean;
}) {
  const options = allowCustom
    ? [...STAKE_PRESETS.map((s) => s.id), CUSTOM_STAKE_ID]
    : STAKE_PRESETS.map((s) => s.id);

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" role="radiogroup" aria-label="Stakes">
      {options.map((id) => {
        const on = id === selected;
        const preset = STAKE_PRESETS.find((s) => s.id === id);
        return (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onSelect(id)}
            className={cn(
              'flex min-h-[108px] flex-col items-start gap-1 rounded-2xl border p-3 text-left transition disabled:opacity-50',
              on
                ? 'border-sidebar bg-brand-soft shadow-elev-sm'
                : 'border-line bg-panel hover:border-line-strong',
            )}
          >
            <span className="flex w-full items-center justify-between gap-2">
              <span className={cn('text-sm font-semibold', on ? 'text-sidebar' : 'text-primary')}>
                {preset ? preset.label : 'Custom'}
              </span>
              {on ? (
                <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-sidebar text-on-chrome">
                  <ShellIcon name="check" size={12} />
                </span>
              ) : null}
            </span>
            <span className="font-display text-[22px] font-bold leading-none text-primary">
              {preset ? `${preset.smallBlind}/${preset.bigBlind}` : 'Set blinds'}
            </span>
            <span className="text-xs text-muted">
              {preset ? `Buy-in ${formatMoneyLabel(preset.buyIn)}` : 'Your rules'}
            </span>
          </button>
        );
      })}
    </div>
  );
}
