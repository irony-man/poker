import type { Metadata } from 'next';
import { TipsView } from '@/components/learn/TipsView';
import { publicPageMetadata } from '@/lib/site';

export const metadata: Metadata = publicPageMetadata({
  title: 'Beginner tips',
  description: "Eight No-Limit Hold'em habits that save play chips. Play money only.",
  path: '/learn/tips',
});

export default function TipsPage() {
  return <TipsView />;
}
