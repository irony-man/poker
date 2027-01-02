'use client';

import { PageSkeleton } from '@/components/skeleton';

/** @deprecated Prefer `PageSkeleton variant="profile"` — kept for existing imports. */
export function ProfileSkeleton() {
  return <PageSkeleton variant="profile" />;
}
