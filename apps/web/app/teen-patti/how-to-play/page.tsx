import type { Metadata } from 'next';
import { HowToPlay } from '@/components/teenpatti/HowToPlay';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const title = 'How to play Teen Patti';
const description =
  'Teen Patti rules: boot, blind or seen, chaal, pack, side-show, and show. Three cards, 3–6 players. Play money only.';
const path = '/teen-patti/how-to-play';

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function TeenPattiHowToPlayPage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(pageJsonLd({ path, name: title, description })),
        }}
      />
      <HowToPlay />
    </>
  );
}
