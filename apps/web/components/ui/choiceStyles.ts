import { cn } from '@/lib/cn';

export type ChoiceStyle = 'chip' | 'segmented' | 'pill' | 'underline' | 'underlineChrome';

const option = {
  chip: {
    idle: 'choice-chip',
    selected: 'choice-chip choice-chip-selected',
  },
  segmented: {
    idle: 'relative flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 py-2 text-center font-display text-xs font-bold uppercase tracking-[0.14em] transition text-primary hover:bg-sidebar/[0.06] hover:text-sidebar disabled:opacity-50',
    selected:
      'relative flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-lg px-3 py-2 text-center font-display text-xs font-bold uppercase tracking-[0.14em] transition bg-sidebar text-on-chrome shadow-[0_4px_14px_rgb(29_4_50/0.18)] disabled:opacity-50',
  },
  pill: {
    idle: 'rounded-full border border-sidebar/20 bg-raised/80 px-2.5 py-1 text-[11px] font-semibold text-primary transition hover:border-sidebar/35 hover:bg-sidebar/8 disabled:opacity-50',
    selected:
      'rounded-full border border-sidebar/40 bg-sidebar px-2.5 py-1 text-[11px] font-semibold text-on-chrome transition disabled:opacity-50',
  },
  underline: {
    idle: 'relative inline-flex items-center gap-2 py-3.5 text-sm font-display font-bold tracking-wide transition text-muted hover:text-sidebar disabled:opacity-50',
    selected:
      'relative inline-flex items-center gap-2 py-3.5 text-sm font-display font-bold tracking-wide transition text-sidebar disabled:opacity-50',
  },
  /** Underline tabs on `bg-chrome` surfaces (profile header). */
  underlineChrome: {
    idle: 'relative inline-flex items-center gap-2 py-3.5 text-sm font-display font-bold tracking-wide transition text-on-chrome/55 hover:text-on-chrome disabled:opacity-50',
    selected:
      'relative inline-flex items-center gap-2 py-3.5 text-sm font-display font-bold tracking-wide transition text-on-chrome disabled:opacity-50',
  },
} as const;

const track = {
  chip: 'flex flex-wrap gap-2',
  segmented: 'flex rounded-xl border border-sidebar/20 bg-raised/80 p-1',
  pill: 'flex flex-nowrap items-center gap-1.5',
  underline: 'flex flex-nowrap gap-6 overflow-x-auto overflow-y-hidden border-t border-sidebar/10',
  underlineChrome:
    'flex flex-nowrap gap-6 overflow-x-auto overflow-y-hidden border-t border-on-chrome/15',
} as const;

export function choiceTrackClass(style: ChoiceStyle, className = ''): string {
  return cn(track[style], className);
}

export function choiceOptionClass(
  style: ChoiceStyle,
  selected: boolean,
  className = '',
): string {
  return cn(selected ? option[style].selected : option[style].idle, className);
}

/** Radio cards / toggle rows: selected fills with primary and flips nested text tokens. */
const card = {
  idle: 'border-sidebar/10 bg-page/30 hover:border-sidebar/22 hover:bg-page/55',
  selected:
    'border-sidebar bg-sidebar text-on-chrome shadow-[0_6px_18px_rgb(29_4_50/0.18)] [&_.text-primary]:text-on-chrome [&_.text-sidebar]:text-on-chrome [&_.text-muted]:text-on-chrome/80',
} as const;

export function choiceCardClass(selected: boolean, className = ''): string {
  return cn(selected ? card.selected : card.idle, className);
}

/**
 * Lobby setup select cards (Host stakes, Offline lineups): soft brand fill +
 * border, no text invert. Pair with a check mark when selected.
 */
const softCard = {
  idle: 'border-line bg-panel hover:border-line-strong',
  selected: 'border-sidebar bg-brand-soft shadow-elev-sm',
} as const;

export function choiceSoftCardClass(selected: boolean, className = ''): string {
  return cn(selected ? softCard.selected : softCard.idle, className);
}
