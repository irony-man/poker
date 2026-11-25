import type { Metadata } from 'next';
import { HomeDashboard } from '@/components/HomeDashboard';
import { resolveHomeFeaturesForSeo } from '@/lib/homeFeatures';
import { fetchLobbyNav } from '@/lib/lobbyNavServer';
import { fetchPublicSiteServer, SITE_REVALIDATE_SECONDS } from '@/lib/siteServer';
import { homeFaqJsonLd, homeJsonLd } from '@/lib/site';

/** Next requires a literal here; keep in sync with `SITE_REVALIDATE_SECONDS`. */
export const revalidate = 300;

export const metadata: Metadata = {
  alternates: { canonical: '/' },
};

export default async function HomePage() {
  // Admin-managed Home features (Admin → Home), resolved on the server so they render without a
  // client round-trip; the client refreshes them for the active theme.
  const [site, lobbyNav] = await Promise.all([
    fetchPublicSiteServer(SITE_REVALIDATE_SECONDS),
    fetchLobbyNav(SITE_REVALIDATE_SECONDS),
  ]);
  const initialFeatures = {
    features: resolveHomeFeaturesForSeo(site, lobbyNav, 'v1'),
    homeFeatures: site.homeFeatures,
    homeFeaturesByTheme: site.homeFeaturesByTheme,
  };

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
      <HomeDashboard initialFeatures={initialFeatures} />
    </>
  );
}
