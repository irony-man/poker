import type { Metadata } from 'next';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const title = 'Gadha Ladan';
const description =
  'Play Gadha Ladan (Bhabhi / Thulla) against three bots. The ace of spades leads, follow suit, and avoid being the last player holding cards. Free play.';
const path = '/gadha-ladan';

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function GadhaLadanLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(pageJsonLd({ path, name: title, description })),
        }}
      />
      {children}
    </>
  );
}
