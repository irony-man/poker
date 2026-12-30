import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { PracticeView } from '@/components/learn/PracticeView';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const title = 'Guided practice';
const description = "One coached No-Limit Hold'em hand. Practice chips are not added to your balance.";
const path = '/learn/practice';

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function PracticePage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ path, name: title, description })} />
      <PracticeView />
    </>
  );
}
