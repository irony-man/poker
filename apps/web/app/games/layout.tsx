import type { Metadata } from 'next';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const title = 'Games';
const description =
  'Free casual games on POKR — Ludo, Snakes & Ladders, Memory Match, Court Piece, Teen Patti and Gadha Ladan. Play vs bots or with friends. Play money only.';
const path = '/games';

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function GamesLayout({ children }: { children: React.ReactNode }) {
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
