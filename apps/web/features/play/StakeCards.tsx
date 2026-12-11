'use client';
import { Button } from '@/components/ui';

import { STAKE_PRESETS } from '@poker/protocol';
import { ShellIcon } from '@/components/ShellIcon';
import { CUSTOM_STAKE_ID } from '@/components/StakeChoiceRow';
import { choiceSoftCardClass } from '@/components/ui/choiceStyles';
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
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" role="radiogroup" aria-label="Stakes">
      {options.map((id) => {
        const on = id === selected;
        const preset = STAKE_PRESETS.find((s) => s.id === id);
        return (
          <Button variant="unstyled"
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onSelect(id)}
            className={choiceSoftCardClass(
              on,
              cn(
                'flex min-h-[96px] flex-col items-start gap-1 rounded-[14px] border p-3 text-left transition disabled:opacity-50',
                !preset && 'col-span-2 sm:col-span-1',
              ),
            )}
          >
            <span className="flex w-full items-center justify-between gap-2">
              <span className={cn('text-[11px] font-semibold uppercase tracking-[0.07em]', on ? 'text-sidebar' : 'text-muted')}>
                {preset ? preset.label : 'Custom blinds'}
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
          </Button>
        );
      })}
    </div>
  );
}
