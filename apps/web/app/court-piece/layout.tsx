import type { Metadata } from 'next';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const title = 'Court Piece';
const description =
  'Play Court Piece (Rang) on POKR: 4 players in 2 teams, call trump, win 7 of 13 tricks. Classic, Classic Full or Hokm with friends or bots. Play money only.';
const path = '/court-piece';

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function CourtPieceLayout({ children }: { children: React.ReactNode }) {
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
