'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { GadhaEntry } from '@/components/gadha/GadhaEntry';
import { PageSkeleton } from '@/components/skeleton';

export default function GadhaLadanTablePage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  return (
    <Suspense fallback={<PageSkeleton variant="compact" label="Loading…" />}>
      <GadhaEntry id={id} />
    </Suspense>
  );
}
