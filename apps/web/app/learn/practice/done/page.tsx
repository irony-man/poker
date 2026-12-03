import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PracticeDone } from '@/components/learn/PracticeDone';
import { publicPageMetadata } from '@/lib/site';

export const metadata: Metadata = publicPageMetadata({
  title: 'Practice complete',
  description: 'The coached practice hand is a lesson. No chips are added and nothing is saved to an account.',
  path: '/learn/practice/done',
});

export default function PracticeDonePage() {
  return (
    <Suspense fallback={null}>
      <PracticeDone />
    </Suspense>
  );
}
