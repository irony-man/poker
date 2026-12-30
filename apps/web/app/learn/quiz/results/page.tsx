import type { Metadata } from 'next';
import { QuizResults } from '@/components/learn/QuizResults';
import { privatePageMetadata } from '@/lib/site';

export const metadata: Metadata = privatePageMetadata(
  'Quiz results',
  "Your Hold'em quiz score for this browser tab. Play money only. Nothing is saved to an account.",
);

export default function QuizResultsPage() {
  return <QuizResults />;
}
