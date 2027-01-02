import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PracticeDone } from '@/components/learn/PracticeDone';
import { privatePageMetadata } from '@/lib/site';

export const metadata: Metadata = privatePageMetadata(
  'Practice complete',
  'The coached practice hand is a lesson. No chips are added and nothing is saved to an account.',
);

export default function PracticeDonePage() {
  return (
    <Suspense fallback={null}>
      <PracticeDone />
    </Suspense>
  );
}
