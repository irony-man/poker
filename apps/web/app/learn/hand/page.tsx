import type { Metadata } from 'next';
import { Suspense } from 'react';
import { HandFlow } from '@/components/learn/HandFlow';
import { publicPageMetadata } from '@/lib/site';

export const metadata: Metadata = publicPageMetadata({
  title: 'How a hand plays out',
  description: "One No-Limit Hold'em hand from blinds to showdown. Play money only.",
  path: '/learn/hand',
});

export default function HandPage() {
  return (
    <Suspense fallback={null}>
      <HandFlow />
    </Suspense>
  );
}
