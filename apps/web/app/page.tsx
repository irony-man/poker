import type { Metadata } from 'next';
import { HomeDashboard } from '@/components/HomeDashboard';
import { resolveHomeFeaturesForSeo } from '@/lib/homeFeatures';
import { fetchLobbyNav } from '@/lib/lobbyNavServer';
import { fetchPublicSiteServer, SITE_REVALIDATE_SECONDS } from '@/lib/siteServer';
import { JsonLd } from '@/components/JsonLd';
import { absoluteUrl, homeFaqJsonLd, homeJsonLd, siteRobots } from '@/lib/site';

/** Next requires a literal here; keep in sync with `SITE_REVALIDATE_SECONDS`. */
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: absoluteUrl('/') },
  robots: siteRobots(),
};

export default async function HomePage() {
  const [site, lobbyNav] = await Promise.all([
    fetchPublicSiteServer(SITE_REVALIDATE_SECONDS),
    Promise.resolve(fetchLobbyNav()),
  ]);
  const initialFeatures = resolveHomeFeaturesForSeo(site, lobbyNav, 'v1');

  return (
    <>
      <JsonLd data={homeJsonLd()} />
      <JsonLd data={homeFaqJsonLd()} />
      <HomeDashboard initialFeatures={initialFeatures} />
    </>
  );
}
