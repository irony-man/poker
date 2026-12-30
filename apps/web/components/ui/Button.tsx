'use client';

import Link from 'next/link';
import {
  forwardRef,
  type AnchorHTMLAttributes,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react';
import { cn } from '@/lib/cn';

const variants = {
  primary: 'btn-primary',
  /** Gold CTA with pressed shadow; hover via shared `.btn-accent` / `.btn-accent-hover`. */
  gold: 'btn-accent',
  /** Dark ink row action (e.g. Live now "Sit down"); quieter than the gold primary. */
  ink: 'btn-ink',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
  positive: 'btn-positive',
  dangerQuiet: 'btn-danger-quiet',
  soft: 'btn-soft',
  pill: 'btn-pill',
  pillSelected: 'btn-pill btn-pill-selected',
  /** White outline used on contest hub rows and dialogs. */
  outline: 'ct-btn-outline',
  chrome: 'play-chrome-control',
  chromeActive: 'play-chrome-control play-chrome-control-active',
  chromeDanger:
    'play-chrome-control border-danger/25 text-danger hover:border-danger/40 hover:bg-danger/10',
  chromeLeave: 'play-chrome-leave',
  /** Gold radio chips (host seats, solo table size). */
  choice: 'btn-choice',
  choiceSelected: 'btn-choice btn-choice-selected',
  /** Selectable lineup / option cards with a gold ring. */
  choiceCard: 'btn-choice-card',
  choiceCardSelected: 'btn-choice-card btn-choice-card-selected',
  choiceCardCorrect: 'btn-choice-card btn-choice-card-correct',
  choiceCardWrong: 'btn-choice-card btn-choice-card-wrong',
  /** Host / challenge stake preset cards. */
  stakeCard: 'btn-stake-card',
  stakeCardSelected: 'btn-stake-card btn-stake-card-selected',
  /** Compact lobby choice chips (`choice-chip`). */
  chip: 'choice-chip',
  chipSelected: 'choice-chip choice-chip-selected',
  /** Pill filters (analysis, contest create, challenge). */
  filter: 'btn-filter',
  filterSelected: 'btn-filter btn-filter-selected',
  /** Compact track chips (sort, winner, wallet view). */
  segment: 'btn-segmented',
  segmentSelected: 'btn-segmented btn-segmented-selected',
  /** Gold chips on dark chrome surfaces. */
  choiceOnChrome: 'btn-choice-on-chrome',
  choiceOnChromeSelected: 'btn-choice-on-chrome btn-choice-on-chrome-selected',
  /** Outline action on dark chrome surfaces. */
  ghostOnChrome: 'btn-ghost-on-chrome',
  /** Compact icon controls. Pair with `size="icon"` when the default 36px tile fits. */
  iconGhost: 'btn-icon-ghost',
  iconOnChrome: 'btn-icon-on-chrome',
  /** Text / link-style actions. */
  text: 'btn-text',
  textBrass: 'btn-text btn-text-brass',
  textDanger: 'btn-text btn-text-danger',
  textOnChrome: 'btn-text-on-chrome',
  /** Menu and list rows. */
  menu: 'btn-menu',
  menuDanger: 'btn-menu btn-menu-danger',
  row: 'btn-row',
  rowSelected: 'btn-row btn-row-selected',
  close: 'btn-close',
  overlay: 'btn-overlay',
  /** Underline tabs. */
  underline: 'btn-underline',
  underlineSelected: 'btn-underline btn-underline-selected',
  underlineChrome: 'btn-underline-chrome',
  underlineChromeSelected: 'btn-underline-chrome btn-underline-chrome-selected',
  /** Privacy / theme setting rows. */
  settingRow: 'btn-setting-row',
  /** Toggle switches. */
  switch: 'btn-switch',
  switchOn: 'btn-switch btn-switch-on',
  /** Select / combobox trigger, matching form fields. */
  field: 'btn-field',
  /** Mobile more-sheet actions. */
  sheet: 'btn-sheet',
  sheetDanger: 'btn-sheet btn-sheet-danger',
  /** Full-width more-sheet nav rows. */
  sheetRow: 'sheet-row',
  /** Unstyled semantic button for custom interactive elements (tiles, rows, board controls). */
  unstyled: '',
} as const;

const sizes = {
  md: '',
  sm: 'min-h-9 px-3 py-2 text-xs',
  icon: 'inline-flex h-9 w-9 shrink-0 items-center justify-center p-0 rounded-xl',
  compact: 'inline-flex items-center justify-center gap-1.5 rounded-[10px] py-2 text-xs',
} as const;

export type ButtonVariant = keyof typeof variants;
export type ButtonSize = keyof typeof sizes;

export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  className = '',
): string {
  if (variant === 'chrome' && size === 'icon') {
    return cn('play-chrome-control-icon', className);
  }
  return cn(variants[variant], sizes[size], className);
}

type ButtonBase = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children?: ReactNode;
};

type ButtonAsButton = ButtonBase &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className' | 'children'> & {
    href?: undefined;
  };

type ButtonAsLink = ButtonBase &
  Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'className' | 'children' | 'href'> & {
    href: string;
    disabled?: boolean;
    prefetch?: boolean;
  };

export type ButtonProps = ButtonAsButton | ButtonAsLink;

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', className = '', children, href, ...props },
  ref,
) {
  const cls = buttonClass(variant, size, className);
  if (href) {
    const { disabled, title, onClick, href: _href, ...linkProps } = props as ButtonAsLink;
    return (
      <Link
        href={href}
        className={cls}
        title={title}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        onClick={(event) => {
          if (disabled) {
            event.preventDefault();
            return;
          }
          onClick?.(event);
        }}
        {...linkProps}
      >
        {children}
      </Link>
    );
  }
  const buttonProps = props as ButtonAsButton;
  return (
    <button type="button" className={cls} ref={ref} {...buttonProps}>
      {children}
    </button>
  );
});
