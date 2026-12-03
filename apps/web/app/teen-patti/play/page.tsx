'use client';

import { Suspense } from 'react';
import { TeenPattiTable } from '@/components/teenpatti/TeenPattiTable';

export default function TeenPattiPlayPage() {
  return (
    <Suspense
      fallback={
        <div className="grid h-full place-items-center bg-page text-muted">Dealing a practice hand…</div>
      }
    >
      <TeenPattiTable />
    </Suspense>
  );
}
