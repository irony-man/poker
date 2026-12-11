import Link from 'next/link';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

const cardVariants = {
  /** Primary elevated panel (`surface-card` token from globals.css). */
  surface: 'surface-card',
  /** Compact raised card with subtle border and shadow (e.g. stat cards, tiles). */
  raised: 'rounded-xl border border-sidebar/12 bg-raised shadow-sm',
  /** Soft inset container inside a larger card or page. */
  inset: 'rounded-xl border border-sidebar/12 bg-page/[0.55]',
  /** Interactive clickable card/tile. */
  interactive:
    'rounded-xl border border-sidebar/12 bg-raised shadow-sm transition hover:border-sidebar/25 hover:brightness-[0.98]',
} as const;

const cardPaddings = {
  none: '',
  sm: 'px-3 py-2.5',
  md: 'px-4 py-3',
  lg: 'p-4 sm:p-5',
} as const;

export type CardVariant = keyof typeof cardVariants;
export type CardPadding = keyof typeof cardPaddings;

export type CardProps = HTMLAttributes<HTMLElement> & {
  variant?: CardVariant;
  padding?: CardPadding;
  as?: 'div' | 'section' | 'article';
  href?: string;
  children?: ReactNode;
};

export function Card({
  variant = 'surface',
  padding,
  as: Tag = 'div',
  href,
  className,
  children,
  ...rest
}: CardProps) {
  const defaultPad: CardPadding = variant === 'surface' ? 'none' : 'md';
  const cls = cn(cardVariants[variant], cardPaddings[padding ?? defaultPad], className);
  if (href) {
    return (
      <Link href={href} className={cls}>
        {children}
      </Link>
    );
  }
  return (
    <Tag className={cls} {...rest}>
      {children}
    </Tag>
  );
}

export function CardHeader({
  title,
  description,
  action,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-sidebar/8 pb-4',
        className,
      )}
    >
      <div className="min-w-0">
        {typeof title === 'string' ? (
          <h2 className="font-display text-lg font-bold uppercase tracking-[0.12em] text-primary">
            {title}
          </h2>
        ) : (
          title
        )}
        {description ? <p className="font-prose-muted mt-1 max-w-2xl">{description}</p> : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
