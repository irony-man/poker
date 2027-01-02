'use client';

import { useParams } from 'next/navigation';
import { Suspense } from 'react';
import { CourtPieceReplay } from '@/components/courtpiece/CourtPieceAnalysis';
import { PageSkeleton } from '@/components/skeleton';

function ReplayInner() {
  const params = useParams<{ id: string }>();
  return <CourtPieceReplay matchId={decodeURIComponent(params.id)} />;
}

/** /analysis/court-piece/<matchId> — trick-by-trick replay (design frame 29b). */
export default function CourtPieceReplayPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="list" label="Loading…" />}>
      <ReplayInner />
    </Suspense>
  );
}
