import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '@/components/JsonLd';
import { SeoGuide } from '@/components/SeoGuide';
import { PAGE_SEO } from '@/lib/pageSeo';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const { title, description, path } = PAGE_SEO.join;

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function JoinLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={pageJsonLd({ path, name: title, description })} />
      {children}
      <SeoGuide
        className="mt-6"
        sections={[
          {
            heading: 'How to join a private poker game by code',
            body: (
              <>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>Ask your host for the room code they received when they created the table.</li>
                  <li>Enter the code above to look up the table and check its blinds and seats.</li>
                  <li>Sign in or create a free account, then take your seat.</li>
                </ol>
                <p>
                  Joining is 100% free and every game uses play money only. Don&apos;t have a code?{' '}
                  <Link href="/host" className="link-sidebar font-semibold">
                    Host your own table
                  </Link>{' '}
                  or browse the{' '}
                  <Link href="/public" className="link-sidebar font-semibold">
                    public tables
                  </Link>
                  .
                </p>
              </>
            ),
          },
        ]}
      />
    </>
  );
}
