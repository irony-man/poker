import { PageSkeleton } from '@/components/skeleton';

/**
 * @deprecated Prefer `PageSkeleton` from `@/components/skeleton`.
 * Kept as a thin wrapper so any lingering imports keep working.
 */
export function LoadingScreen({
  label = 'Loading…',
  compact = false,
  className = '',
}: {
  label?: string;
  compact?: boolean;
  className?: string;
}) {
  return (
    <PageSkeleton
      variant={compact ? 'compact' : 'default'}
      label={label}
      className={className || undefined}
    />
  );
}
