'use client';

import { useCallback, type KeyboardEvent, type ReactNode } from 'react';
import { Button, type ButtonVariant } from './Button';
import { type ChoiceStyle, choiceTrackClass } from './choiceStyles';

export type TabOption<T extends string> = {
  id: T;
  label: ReactNode;
  panelId?: string;
  badge?: ReactNode;
};

/**
 * Page section tabs. Prefer `underline` for profile/admin-style nav
 * (bold active label + 3px bottom bar). Use `underlineChrome` on
 * `bg-chrome` headers. Use `pill` / `segmented` only for compact
 * in-panel filters.
 */
export function Tabs<T extends string>({
  label,
  variant = 'underline',
  selected,
  options,
  onSelect,
  disabled,
  idPrefix,
  className = '',
}: {
  label: string;
  variant?: Extract<ChoiceStyle, 'segmented' | 'underline' | 'underlineChrome' | 'pill'>;
  selected: T;
  options: readonly TabOption<T>[];
  onSelect: (id: T) => void;
  disabled?: boolean;
  idPrefix: string;
  className?: string;
}) {
  const isUnderline = variant === 'underline' || variant === 'underlineChrome';
  const trackExtra =
    variant === 'pill'
      ? '-mx-1 overflow-x-auto overflow-y-hidden px-1 pb-1'
      : isUnderline
        ? 'overflow-x-auto overflow-y-hidden'
        : undefined;

  const onKeyDown = useCallback(
    (e: KeyboardEvent<HTMLDivElement>) => {
      if (disabled || options.length === 0) return;
      const ids = options.map((t) => t.id);
      const i = ids.indexOf(selected);
      const from = i < 0 ? 0 : i;
      let next = from;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        next = (from + 1) % ids.length;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        next = (from - 1 + ids.length) % ids.length;
      } else if (e.key === 'Home') {
        next = 0;
      } else if (e.key === 'End') {
        next = ids.length - 1;
      } else {
        return;
      }
      e.preventDefault();
      const id = ids[next]!;
      const list = e.currentTarget;
      onSelect(id);
      queueMicrotask(() => {
        list.querySelector<HTMLElement>(`#${idPrefix}-${id}`)?.focus();
      });
    },
    [disabled, idPrefix, onSelect, options, selected],
  );

  return (
    <div
      role="tablist"
      aria-label={label}
      aria-orientation="horizontal"
      onKeyDown={onKeyDown}
      className={choiceTrackClass(variant, [trackExtra, className].filter(Boolean).join(' '))}
    >
      {options.map((tab) => {
        const isSelected = tab.id === selected;
        const tabId = `${idPrefix}-${tab.id}`;
        return (
          <Button
            key={tab.id}
            variant={tabVariant(variant, isSelected)}
            type="button"
            role="tab"
            id={tabId}
            tabIndex={isSelected ? 0 : -1}
            aria-selected={isSelected}
            aria-controls={tab.panelId}
            disabled={disabled}
            onClick={() => onSelect(tab.id)}
            className={
              variant === 'pill' || isUnderline ? 'shrink-0 whitespace-nowrap' : undefined
            }
          >
            {tab.label}
            {tab.badge}
          </Button>
        );
      })}
    </div>
  );
}

function tabVariant(
  variant: Extract<ChoiceStyle, 'segmented' | 'underline' | 'underlineChrome' | 'pill'>,
  selected: boolean,
): ButtonVariant {
  if (variant === 'pill') return selected ? 'pillSelected' : 'pill';
  if (variant === 'segmented') return selected ? 'segmentSelected' : 'segment';
  if (variant === 'underlineChrome') return selected ? 'underlineChromeSelected' : 'underlineChrome';
  return selected ? 'underlineSelected' : 'underline';
}
