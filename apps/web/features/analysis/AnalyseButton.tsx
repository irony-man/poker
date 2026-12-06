'use client';

import { ShellIcon } from '@/components/ShellIcon';
import { Button, buttonClass, type ButtonSize } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { analysisTableHref } from './analysisHand';

/** Golden Analyse CTA — shared across analysis list, tables together, and coach flows. */
export function AnalyseButton({
  href,
  onClick,
  label = 'Analyse',
  size = 'sm',
  className,
  decorative = false,
  disabled,
  busy = false,
}: {
  href?: string;
  onClick?: () => void;
  label?: string;
  size?: ButtonSize;
  className?: string;
  /** Visual-only control inside a parent link (avoids nested interactives). */
  decorative?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  const text = busy ? 'Analysing…' : label;
  const iconSize = size === 'sm' || size === 'compact' ? 14 : 16;
  const content = (
    <>
      <ShellIcon name="sparkles" size={iconSize} />
      {text}
    </>
  );
  const classes = cn('inline-flex items-center gap-1.5', className);

  if (decorative) {
    return <span className={buttonClass('primary', size, cn('pointer-events-none', classes))}>{content}</span>;
  }

  if (href) {
    return (
      <Button href={href} variant="primary" size={size} className={classes} disabled={disabled || busy}>
        {content}
      </Button>
    );
  }

  return (
    <Button type="button" variant="primary" size={size} className={classes} onClick={onClick} disabled={disabled || busy}>
      {content}
    </Button>
  );
}

export function analyseOpenerHref(tableId: string, handId?: string): string {
  const base = analysisTableHref(tableId, true);
  if (!handId) return base;
  return `${base}&hand=${encodeURIComponent(handId)}`;
}
