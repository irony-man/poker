import type { Metadata } from 'next';
import { QuizResults } from '@/components/learn/QuizResults';
import { publicPageMetadata } from '@/lib/site';

export const metadata: Metadata = publicPageMetadata({
  title: 'Quiz results',
  description: "Your Hold'em quiz score for this browser tab. Play money only. Nothing is saved to an account.",
  path: '/learn/quiz/results',
});

export default function QuizResultsPage() {
  return <QuizResults />;
}
