import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PracticeView } from '@/components/learn/PracticeView';
import { publicPageMetadata } from '@/lib/site';

export const metadata: Metadata = publicPageMetadata({
  title: 'Guided practice',
  description: "One coached No-Limit Hold'em hand. Practice chips are not added to your balance.",
  path: '/learn/practice',
});

export default function PracticePage() {
  return (
    <Suspense fallback={null}>
      <PracticeView />
    </Suspense>
  );
}
