'use client';

import { Suspense } from 'react';
import { CourtPieceMatches } from '@/components/courtpiece/CourtPieceAnalysis';
import { LoadingScreen } from '@/components/LoadingScreen';

/** /analysis/court-piece — saved Court Piece matches (design frame 29a). */
export default function CourtPieceAnalysisPage() {
  return (
    <Suspense fallback={<LoadingScreen label="Loading…" />}>
      <CourtPieceMatches />
    </Suspense>
  );
}
