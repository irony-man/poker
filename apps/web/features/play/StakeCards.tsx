'use client';
import { Button } from '@/components/ui';

import { STAKE_PRESETS } from '@poker/protocol';
import { formatMoneyLabel } from '@/lib/currency';
import { cn } from '@/lib/cn';

const CUSTOM_STAKE_ID = 'custom';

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
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" role="radiogroup" aria-label="Stakes">
      {options.map((id) => {
        const on = id === selected;
        const preset = STAKE_PRESETS.find((s) => s.id === id);
        const title = preset ? preset.label : 'Custom';
        const detail = preset
          ? `${preset.smallBlind}/${preset.bigBlind} · Buy-in ${formatMoneyLabel(preset.buyIn)}`
          : 'Your blinds and stack';
        return (
          <Button
            variant={on ? 'stakeCardSelected' : 'stakeCard'}
            key={id}
            type="button"
            role="radio"
            aria-checked={on}
            disabled={disabled}
            onClick={() => onSelect(id)}
            className={cn(!preset && 'col-span-2 sm:col-span-1')}
          >
            <span className="font-heading font-bold leading-snug text-primary">{title}</span>
            <span className="mt-1 text-xs text-muted">{detail}</span>
          </Button>
        );
      })}
    </div>
  );
}
