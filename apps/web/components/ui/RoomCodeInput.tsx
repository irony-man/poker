'use client';

import { useEffect, useId, useRef, type ClipboardEvent, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { FORM_LABEL_CLASS } from './TextField';

const DEFAULT_BOXES = 6;
const DEFAULT_MAX = 8;

export function roomCodeDigits(raw: string, maxLength = DEFAULT_MAX): string {
  return raw.replace(/\D/g, '').slice(0, maxLength);
}

/** Six boxes until the code is full, then one more so a 7th or 8th digit has a place to land. */
export function roomCodeBoxCount(length: number, boxes = DEFAULT_BOXES, maxLength = DEFAULT_MAX): number {
  const len = Math.min(Math.max(0, length), maxLength);
  if (len >= maxLength) return maxLength;
  if (len >= boxes) return len + 1;
  return boxes;
}

export function RoomCodeInput({
  value,
  onChange,
  disabled,
  label,
  help,
  size = 'compact',
  align = 'start',
  boxes = DEFAULT_BOXES,
  maxLength = DEFAULT_MAX,
  variant = 'form',
  className,
  'aria-label': ariaLabel = 'Room code',
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  label?: ReactNode;
  help?: ReactNode;
  size?: 'compact' | 'hero';
  align?: 'start' | 'center';
  boxes?: number;
  maxLength?: number;
  variant?: 'hud' | 'form';
  className?: string;
  'aria-label'?: string;
}) {
  const labelId = useId();
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const focusAt = useRef<number | null>(null);
  const digits = roomCodeDigits(value, maxLength);
  const boxCount = roomCodeBoxCount(digits.length, boxes, maxLength);

  useEffect(() => {
    const index = focusAt.current;
    if (index == null) return;
    const el = refs.current[index];
    if (!el) return;
    focusAt.current = null;
    el.focus();
    el.select();
  }, [digits, boxCount]);

  function moveFocus(index: number) {
    const clamped = Math.max(0, Math.min(index, maxLength - 1));
    const existing = refs.current[clamped];
    if (existing) {
      existing.focus();
      existing.select();
      focusAt.current = null;
      return;
    }
    focusAt.current = clamped;
  }

  function commit(index: number, raw: string) {
    const nextDigits = raw.replace(/\D/g, '');
    if (nextDigits.length > 1) {
      const current = digits[index] ?? '';
      const extra = current && nextDigits.startsWith(current) ? nextDigits.slice(current.length) : '';
      if (extra.length === 1) {
        const next = (digits.slice(0, index + 1) + extra + digits.slice(index + 2)).slice(0, maxLength);
        if (next !== digits) onChange(next);
        moveFocus(index + 2);
        return;
      }
      const next = (index === 0 ? nextDigits : digits.slice(0, index) + nextDigits).slice(0, maxLength);
      onChange(next);
      moveFocus(Math.min(next.length, maxLength - 1));
      return;
    }
    if (nextDigits.length === 1) {
      const next = (digits.slice(0, index) + nextDigits + digits.slice(index + 1)).slice(0, maxLength);
      if (next === digits) return;
      onChange(next);
      moveFocus(index + 1);
      return;
    }
    if (!digits[index]) return;
    onChange(digits.slice(0, index) + digits.slice(index + 1));
  }

  function onKeyDown(index: number, event: KeyboardEvent<HTMLInputElement>) {
    if (/^\d$/.test(event.key)) {
      event.preventDefault();
      const next = (digits.slice(0, index) + event.key + digits.slice(index + 1)).slice(0, maxLength);
      if (next !== digits) onChange(next);
      moveFocus(index + 1);
      return;
    }
    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      moveFocus(index - 1);
      return;
    }
    if (event.key === 'ArrowRight' && index < digits.length && index < maxLength - 1) {
      event.preventDefault();
      moveFocus(index + 1);
      return;
    }
    if (event.key === 'Backspace') {
      event.preventDefault();
      if (digits[index]) {
        onChange(digits.slice(0, index) + digits.slice(index + 1));
        if (index > 0) moveFocus(index - 1);
        return;
      }
      if (index > 0) {
        onChange(digits.slice(0, index - 1) + digits.slice(index));
        moveFocus(index - 1);
      }
    }
  }

  function onPaste(index: number, event: ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    event.preventDefault();
    commit(index, pasted);
  }

  const boxClass =
    size === 'hero'
      ? 'h-[54px] w-[42px] rounded-[12px] text-2xl sm:h-[52px] sm:w-[46px] sm:rounded-[14px]'
      : 'h-[46px] w-9 rounded-[10px] text-xl sm:w-11';

  const field = (
    <div
      className={cn(
        'flex gap-1.5 sm:gap-2',
        boxCount <= 6 ? 'flex-nowrap' : 'flex-wrap',
        align === 'center' && 'justify-center',
        disabled && 'opacity-50',
      )}
      role="group"
      aria-label={label ? undefined : ariaLabel}
      aria-labelledby={label ? labelId : undefined}
    >
      {Array.from({ length: boxCount }, (_, index) => {
        const char = digits[index] ?? '';
        return (
          <input
            key={index}
            ref={(el) => {
              refs.current[index] = el;
            }}
            value={char}
            disabled={disabled}
            inputMode="numeric"
            autoComplete={index === 0 ? 'one-time-code' : 'off'}
            maxLength={index === 0 ? maxLength : 1}
            aria-label={`Digit ${index + 1} of ${maxLength}`}
            className={cn(
              'border-2 bg-panel text-center font-display font-bold text-primary outline-none transition focus:border-sidebar focus:shadow-elev-sm disabled:cursor-not-allowed',
              boxClass,
              char ? 'border-sidebar' : 'border-line-strong',
            )}
            onChange={(event) => commit(index, event.target.value)}
            onKeyDown={(event) => onKeyDown(index, event)}
            onPaste={(event) => onPaste(index, event)}
            onFocus={(event) => event.currentTarget.select()}
          />
        );
      })}
    </div>
  );

  return (
    <div className={cn('block w-full', className)}>
      {label ? (
        <span id={labelId} className={variant === 'hud' ? 'hud-label' : FORM_LABEL_CLASS}>
          {label}
        </span>
      ) : null}
      <div className={label ? 'mt-1.5' : undefined}>{field}</div>
      {help ? <p className="field-help mt-1.5">{help}</p> : null}
    </div>
  );
}
