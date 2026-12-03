import type { Metadata } from 'next';
import { Suspense } from 'react';
import { QuizView } from '@/components/learn/QuizView';
import { publicPageMetadata } from '@/lib/site';

export const metadata: Metadata = publicPageMetadata({
  title: 'Which hand wins?',
  description: "Ten No-Limit Hold'em showdown questions. Play money only.",
  path: '/learn/quiz',
});

export default function QuizPage() {
  return (
    <Suspense fallback={null}>
      <QuizView />
    </Suspense>
  );
}
