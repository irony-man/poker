import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '@/components/JsonLd';
import { SeoGuide } from '@/components/SeoGuide';
import { PAGE_SEO } from '@/lib/pageSeo';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const { title, description, path } = PAGE_SEO.host;

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function HostLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={pageJsonLd({ path, name: title, description })} />
      {children}
      <SeoGuide
        className="mt-6"
        sections={[
          {
            heading: 'Fill empty seats with bots',
            body: (
              <p>
                Short a few players? Turn on <strong className="text-primary">Fill empty seats with bots</strong>{' '}
                and bots take the open seats so the cards can start flying. You can also choose exactly how many
                bots to add and which lineup they come from. Browse the{' '}
                <Link href="/solo" className="link-sidebar font-semibold">
                  bot catalog
                </Link>{' '}
                to find a playstyle your group will enjoy.
              </p>
            ),
          },
          {
            heading: 'A free private table for your friends',
            body: (
              <p>
                Pick your seats and blinds, create the table, and share the room code. Friends join from{' '}
                <Link href="/join" className="link-sidebar font-semibold">
                  Join with code
                </Link>
                . Hosting is 100% free and every hand uses play money only, with no real money involved.
              </p>
            ),
          },
        ]}
      />
    </>
  );
}
