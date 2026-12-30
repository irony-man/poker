import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { QuizView } from '@/components/learn/QuizView';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const title = 'Which hand wins?';
const description = "Ten No-Limit Hold'em showdown questions. Play money only.";
const path = '/learn/quiz';

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function QuizPage() {
  return (
    <>
      <JsonLd data={pageJsonLd({ path, name: title, description })} />
      <QuizView />
    </>
  );
}
