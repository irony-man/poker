'use client';

import { Suspense } from 'react';
import { GadhaHub } from '@/components/gadha/GadhaHub';
import { LoadingScreen } from '@/components/LoadingScreen';

export default function GadhaLadanPage() {
  return (
    <Suspense fallback={<LoadingScreen label="Loading…" />}>
      <GadhaHub />
    </Suspense>
  );
}
