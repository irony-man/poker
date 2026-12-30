import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { RankingsView } from '@/components/learn/RankingsView';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const title = "Poker Hand Rankings Chart (Texas Hold'em)";
const description =
  "No-Limit Hold'em hand rankings in evaluator order, from straight flush to high card. Play money only.";
const path = '/learn/rankings';

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function RankingsPage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ path, name: title, description })} />
      <RankingsView />
    </>
  );
}
