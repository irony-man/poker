import type { Metadata } from 'next';
import { JsonLd } from '@/components/JsonLd';
import { PAGE_SEO } from '@/lib/pageSeo';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';

const { title, description, path } = PAGE_SEO.public;

export const metadata: Metadata = publicPageMetadata({ title, description, path });

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JsonLd data={pageJsonLd({ path, name: title, description })} />
      {children}
    </>
  );
}
