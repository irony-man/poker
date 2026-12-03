import type { Metadata } from 'next';
import { RankingsView } from '@/components/learn/RankingsView';
import { publicPageMetadata } from '@/lib/site';

export const metadata: Metadata = publicPageMetadata({
  title: 'Hand rankings',
  description:
    "No-Limit Hold'em hand rankings in evaluator order, from straight flush to high card. Play money only.",
  path: '/learn/rankings',
});

export default function RankingsPage() {
  return <RankingsView />;
}
