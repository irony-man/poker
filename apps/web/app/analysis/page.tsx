'use client';

import { Suspense, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { PageSkeleton } from '@/components/skeleton';
import { AnalysisScreen } from '@/features/analysis/AnalysisScreen';

function AnalysisHome() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const tableId = searchParams.get('table');

  useEffect(() => {
    if (!tableId) return;
    const params = new URLSearchParams();
    if (searchParams.get('coach') === '1') params.set('coach', '1');
    const since = searchParams.get('since');
    if (since) params.set('since', since);
    const hand = searchParams.get('hand');
    if (hand) params.set('hand', hand);
    const vs = searchParams.get('vs');
    if (vs) params.set('vs', vs);
    const vsAs = searchParams.get('as');
    if (vs && vsAs) params.set('as', vsAs);
    const qs = params.toString();
    router.replace(`/analysis/${encodeURIComponent(tableId)}${qs ? `?${qs}` : ''}`);
  }, [router, searchParams, tableId]);

  if (tableId) return <PageSkeleton variant="list" label="Loading…" />;
  const vs = searchParams.get('vs')?.trim() || undefined;
  return <AnalysisScreen vs={vs} />;
}

export default function AnalysisPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="list" label="Loading…" />}>
      <AnalysisHome />
    </Suspense>
  );
}
