import type { Metadata } from 'next';
import { HomeDashboard } from '@/components/HomeDashboard';
import { homeFaqJsonLd, homeJsonLd } from '@/lib/site';

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default function HomePage() {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeJsonLd()) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeFaqJsonLd()) }}
      />
      <HomeDashboard />
    </>
  );
}
