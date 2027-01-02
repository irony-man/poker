import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { LearnHub } from '@/components/learn/LearnHub';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const title = 'Learn Poker Free';
const description =
  "Learn No-Limit Hold'em in about 10 minutes. Hand rankings, betting, a quiz and one coached practice hand. Play money only.";

export const metadata: Metadata = publicPageMetadata({ title, description, path: '/learn' });

export default function LearnPage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ path: '/learn', name: title, description })} />
      <LearnHub />
    </>
  );
}
