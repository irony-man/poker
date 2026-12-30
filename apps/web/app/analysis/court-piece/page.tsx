'use client';

import { Suspense } from 'react';
import { CourtPieceMatches } from '@/components/courtpiece/CourtPieceAnalysis';
import { PageSkeleton } from '@/components/skeleton';

/** /analysis/court-piece — saved Court Piece matches (design frame 29a). */
export default function CourtPieceAnalysisPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="list" label="Loading…" />}>
      <CourtPieceMatches />
    </Suspense>
  );
}
