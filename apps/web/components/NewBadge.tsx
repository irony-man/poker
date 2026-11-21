import { cn } from '@/lib/cn';

/**
 * Small "New" marker for features players haven't opened yet.
 * dark = sidebar/purple chrome; light = paper panels and profile tabs.
 */
export function NewBadge({
  variant = 'pill',
  tone = 'dark',
  className,
}: {
  variant?: 'pill' | 'dot';
  tone?: 'dark' | 'light';
  className?: string;
}) {
  // Redesign: one NEW style everywhere (red-500 pill, white label). `tone` only picks the dot ring.
  const ringClass = tone === 'light' ? 'ring-white' : 'ring-chrome';
  if (variant === 'dot') {
    return (
      <span
        className={cn('block h-2.5 w-2.5 rounded-full bg-notify ring-2', ringClass, className)}
        role="img"
        aria-label="New"
      />
    );
  }
  return (
    <span className={cn('badge-new', className)}>
      New
    </span>
  );
}
