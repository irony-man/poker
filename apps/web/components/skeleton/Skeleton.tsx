import { cn } from '@/lib/cn';

/** Single bone — building block for page skeletons. */
export function Skeleton({
  className,
  rounded = 'lg',
}: {
  className?: string;
  /** Shape preset; override with className when needed. */
  rounded?: 'full' | 'lg' | 'xl' | '2xl' | 'none';
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'skel',
        rounded === 'full' && 'rounded-full',
        rounded === 'lg' && 'rounded-lg',
        rounded === 'xl' && 'rounded-xl',
        rounded === '2xl' && 'rounded-2xl',
        rounded === 'none' && 'rounded-none',
        className,
      )}
    />
  );
}
