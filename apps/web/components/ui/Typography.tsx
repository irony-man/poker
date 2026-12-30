import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

const variants = {
  /** Featured / hero titles. */
  display: 'font-heading text-[32px] font-bold leading-[1.05] tracking-tight md:text-[46px]',
  /** Page titles (`font-title-page` without baked-in color). */
  page: 'font-display text-3xl font-bold tracking-tight sm:text-4xl',
  /** Section headings (`font-heading-section` without baked-in color). */
  section: 'font-display text-lg font-bold tracking-tight',
  /** In-page headings. */
  heading: 'font-heading text-xl font-bold',
  /** Card / tile titles. */
  title: 'font-heading text-base font-bold',
  /** Default body copy. */
  body: 'text-sm',
  /** Slightly larger supporting copy. */
  lead: 'text-[15px] leading-relaxed',
  /** Secondary / meta lines. */
  caption: 'text-xs',
  /** Uppercase kickers (`font-kicker` without baked-in color). */
  kicker: 'font-display text-xs font-semibold uppercase tracking-[0.14em]',
} as const;

const colors = {
  primary: 'text-primary',
  muted: 'text-muted',
  caption: 'text-caption',
  sidebar: 'text-sidebar',
  onChrome: 'text-on-chrome',
  brass: 'text-brass',
  danger: 'text-danger',
  positive: 'text-positive',
  inherit: 'text-inherit',
} as const;

export type TypographyTag =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'h4'
  | 'h5'
  | 'h6'
  | 'p'
  | 'span'
  | 'div'
  | 'label';
export type TypographyVariant = keyof typeof variants;
export type TypographyColor = keyof typeof colors;

export type TypographyProps = Omit<HTMLAttributes<HTMLElement>, 'color'> & {
  /** HTML tag to render. Defaults to `p`. */
  as?: TypographyTag;
  variant?: TypographyVariant;
  color?: TypographyColor;
  /** Forwarded when `as="label"`. */
  htmlFor?: string;
  children?: ReactNode;
};

export function typographyClass(
  variant: TypographyVariant = 'body',
  color: TypographyColor = 'primary',
  className = '',
): string {
  return cn(variants[variant], colors[color], className);
}

export function Typography({
  as: Tag = 'p',
  variant = 'body',
  color = 'primary',
  className,
  children,
  htmlFor,
  ...rest
}: TypographyProps) {
  return (
    <Tag
      className={typographyClass(variant, color, className)}
      {...(Tag === 'label' && htmlFor ? { htmlFor } : {})}
      {...rest}
    >
      {children}
    </Tag>
  );
}
