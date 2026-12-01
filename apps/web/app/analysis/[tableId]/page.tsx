'use client';

import { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { LoadingScreen } from '@/components/LoadingScreen';
import { AnalysisScreen } from '@/features/analysis/AnalysisScreen';

function AnalysisTablePage() {
  const params = useParams<{ tableId: string }>();
  const searchParams = useSearchParams();
  const tableId = params.tableId ? decodeURIComponent(params.tableId) : '';
  const sinceRaw = Number(searchParams.get('since'));
  const since = Number.isFinite(sinceRaw) && sinceRaw > 0 ? sinceRaw : undefined;

  const hand = searchParams.get('hand')?.trim() || undefined;
  const vs = searchParams.get('vs')?.trim() || undefined;

  return (
    <AnalysisScreen
      key={`${tableId}:${since ?? ''}`}
      tableId={tableId}
      since={since}
      requestCoach={searchParams.get('coach') === '1'}
      handId={hand}
      vs={vs}
    />
  );
}

export default function Page() {
  return (
    <Suspense fallback={<LoadingScreen label="Loading…" />}>
      <AnalysisTablePage />
    </Suspense>
  );
}
