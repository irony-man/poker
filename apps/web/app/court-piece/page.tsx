'use client';

import { Suspense } from 'react';
import { CourtPieceHub } from '@/components/courtpiece/CourtPieceHub';
import { LoadingScreen } from '@/components/LoadingScreen';

export default function CourtPieceHubPage() {
  return (
    <Suspense fallback={<LoadingScreen label="Loading…" />}>
      <CourtPieceHub />
    </Suspense>
  );
}
