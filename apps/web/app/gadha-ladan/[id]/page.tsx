'use client';

import { Suspense } from 'react';
import { useParams } from 'next/navigation';
import { GadhaEntry } from '@/components/gadha/GadhaEntry';
import { LoadingScreen } from '@/components/LoadingScreen';

export default function GadhaLadanTablePage() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === 'string' ? params.id : '';
  return (
    <Suspense fallback={<LoadingScreen label="Loading…" />}>
      <GadhaEntry id={id} />
    </Suspense>
  );
}
