import type { MetadataRoute } from 'next';
import { gameIdForPath, isGameVisible, isHrefHiddenByLobbyNav } from '@poker/protocol';
import { fetchLegalDocs } from '@/lib/legal';
import { fetchSiteNav } from '@/lib/lobbyNavServer';
import { absoluteUrl, SITEMAP_ROUTES } from '@/lib/site';

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { lobbyNav, games } = fetchSiteNav();
  const legal = await fetchLegalDocs();
  const legalDates: Record<string, string> = {
    '/privacy': legal.privacy.lastUpdated,
    '/terms': legal.terms.lastUpdated,
  };
  return SITEMAP_ROUTES.filter(({ path }) => {
    if (isHrefHiddenByLobbyNav(lobbyNav, path)) return false;
    const gameId = gameIdForPath(path);
    return gameId == null || isGameVisible(games, gameId);
  }).map(({ path, lastModified, changeFrequency, priority }) => ({
    url: absoluteUrl(path),
    lastModified: new Date(`${legalDates[path] ?? lastModified}T00:00:00.000Z`),
    changeFrequency,
    priority,
  }));
}
