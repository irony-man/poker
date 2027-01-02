'use client';

import { useId, type ReactNode } from 'react';
import { Button, type ButtonVariant } from './Button';
import { type ChoiceStyle, choiceTrackClass } from './choiceStyles';

/** Segmented choice chips — matches Android `FeltChoiceChip` / `ChoiceRow`. */
export function ChoiceRow<T extends string | number>({
  label,
  name,
  selected,
  options,
  onSelect,
  format,
  variant = 'chip',
  disabled,
  trackClassName,
  optionClassName,
}: {
  label?: string;
  /** Shared `name` for the radio group. */
  name: string;
  selected: T;
  options: readonly T[];
  onSelect: (value: T) => void;
  format?: (value: T) => ReactNode;
  variant?: ChoiceStyle;
  disabled?: boolean;
  trackClassName?: string;
  optionClassName?: string;
}) {
  const autoName = useId();
  const groupName = name || autoName;
  return (
    <fieldset className="block min-w-0">
      {label ? <legend className="hud-label mb-2.5">{label}</legend> : null}
      <div
        role="radiogroup"
        aria-label={label}
        className={choiceTrackClass(variant, trackClassName)}
      >
        {options.map((option) => {
          const isSelected = option === selected;
          const id = `${groupName}-${String(option)}`;
          return (
            <Button
              key={String(option)}
              id={id}
              name={groupName}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              variant={choiceVariant(variant, isSelected)}
              className={optionClassName}
              onClick={() => onSelect(option)}
            >
              {format ? format(option) : String(option)}
            </Button>
          );
        })}
      </div>
    </fieldset>
  );
}

function choiceVariant(style: ChoiceStyle, selected: boolean): ButtonVariant {
  if (style === 'chip') return selected ? 'chipSelected' : 'chip';
  if (style === 'segmented') return selected ? 'segmentSelected' : 'segment';
  if (style === 'pill') return selected ? 'pillSelected' : 'pill';
  if (style === 'underlineChrome') return selected ? 'underlineChromeSelected' : 'underlineChrome';
  return selected ? 'underlineSelected' : 'underline';
}
