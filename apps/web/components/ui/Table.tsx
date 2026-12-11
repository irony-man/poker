import type {
  HTMLAttributes,
  ReactNode,
  TableHTMLAttributes,
  TdHTMLAttributes,
  ThHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';

export const TABLE_SHELL_CLASS =
  'overflow-x-auto overflow-hidden rounded-xl border border-sidebar/12';

export const TABLE_ROW_DIVIDER_CLASS = 'border-b border-sidebar/6 last:border-0';

export const TABLE_ROW_INTERACTIVE_CLASS = 'cursor-pointer transition hover:bg-sidebar/[0.03]';

export type TableProps = TableHTMLAttributes<HTMLTableElement> & {
  /** Optional minimum width (e.g. `'640px'`) to trigger horizontal scrolling inside the shell. */
  minWidth?: string;
  /** Render inside the bordered scroll shell (`true` by default). */
  framed?: boolean;
  shellClassName?: string;
  empty?: ReactNode;
};

export function Table({
  minWidth,
  framed = true,
  shellClassName,
  className,
  style,
  empty,
  children,
  ...rest
}: TableProps) {
  const table = (
    <table
      className={cn('w-full text-left text-sm', className)}
      style={minWidth ? { minWidth, ...style } : style}
      {...rest}
    >
      {children}
    </table>
  );

  if (!framed) {
    return (
      <>
        {table}
        {empty}
      </>
    );
  }

  return (
    <div className={cn(TABLE_SHELL_CLASS, shellClassName)}>
      {table}
      {empty}
    </div>
  );
}

export function TableHeader({
  className,
  ...rest
}: HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className={cn('admin-table-head', className)} {...rest} />;
}

export function TableBody({
  className,
  ...rest
}: HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className={className} {...rest} />;
}

export function TableRow({
  interactive,
  active,
  className,
  ...rest
}: HTMLAttributes<HTMLTableRowElement> & {
  interactive?: boolean;
  active?: boolean;
}) {
  return (
    <tr
      className={cn(
        TABLE_ROW_DIVIDER_CLASS,
        interactive && TABLE_ROW_INTERACTIVE_CLASS,
        active && 'bg-sidebar/[0.03]',
        className,
      )}
      {...rest}
    />
  );
}

export function TableHead({
  align,
  className,
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement> & {
  align?: 'left' | 'right' | 'center';
}) {
  return (
    <th
      className={cn(
        'px-3 py-2.5',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
      {...rest}
    />
  );
}

export function TableCell({
  align,
  numeric,
  muted,
  mono,
  className,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement> & {
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
  muted?: boolean;
  mono?: boolean;
}) {
  return (
    <td
      className={cn(
        'px-3 py-2.5',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        numeric && 'tabular-nums',
        muted && 'text-muted',
        mono && 'font-mono text-xs',
        className,
      )}
      {...rest}
    />
  );
}
