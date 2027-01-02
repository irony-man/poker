import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { TipsView } from '@/components/learn/TipsView';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const title = 'Beginner tips';
const description = "Eight No-Limit Hold'em habits that save play chips. Play money only.";
const path = '/learn/tips';

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function TipsPage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ path, name: title, description })} />
      <TipsView />
    </>
  );
}
