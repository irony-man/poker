import type { Metadata } from 'next';
import { ActionsView } from '@/components/learn/ActionsView';
import { publicPageMetadata } from '@/lib/site';

export const metadata: Metadata = publicPageMetadata({
  title: 'Betting actions',
  description: "Check, call, raise, fold and all-in in No-Limit Hold'em. Play money only.",
  path: '/learn/actions',
});

export default function ActionsPage() {
  return <ActionsView />;
}
