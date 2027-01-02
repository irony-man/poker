import type { HomeFeaturesByTheme, HomeLandingFeature, PagesByTheme, PagesCopy } from '@/lib/api';
import type { UiTheme } from '@/lib/uiTheme';

export function pickPagesForTheme(
  pagesByTheme: Partial<PagesByTheme> | undefined,
  pages: PagesCopy | undefined,
  theme: UiTheme,
): PagesCopy | undefined {
  if (theme === 'v2' && pagesByTheme?.v2) return pagesByTheme.v2;
  return pagesByTheme?.v1 ?? pages;
}

function spellWhuffies(text: string): string {
  return text.replace(/\bwuffie/gi, (m) => (m[0] === 'W' ? 'Whuffie' : 'whuffie'));
}

/** Map the retired `/play` URL onto `/host` or `/join`. */
function canonicalHref(href: string): string {
  if (href !== '/play' && !href.startsWith('/play?')) return href;
  const params = new URLSearchParams(href.slice('/play'.length));
  const target = params.get('mode') === 'join' ? '/join' : '/host';
  params.delete('mode');
  const qs = params.toString();
  return qs ? `${target}?${qs}` : target;
}

function cleanFeature(feature: HomeLandingFeature): HomeLandingFeature {
  return {
    ...feature,
    title: spellWhuffies(feature.title),
    body: spellWhuffies(feature.body),
    cta: spellWhuffies(feature.cta),
    imageAlt: spellWhuffies(feature.imageAlt),
    href: canonicalHref(feature.href),
  };
}

export function pickHomeFeaturesForTheme(
  homeFeaturesByTheme: Partial<HomeFeaturesByTheme> | undefined,
  homeFeatures: HomeLandingFeature[] | undefined,
  theme: UiTheme,
): HomeLandingFeature[] | undefined {
  if (theme === 'v2' && homeFeaturesByTheme?.v2 && homeFeaturesByTheme.v2.length > 0) {
    return homeFeaturesByTheme.v2.map(cleanFeature);
  }
  if (homeFeaturesByTheme?.v1 && homeFeaturesByTheme.v1.length > 0) {
    return homeFeaturesByTheme.v1.map(cleanFeature);
  }
  if (homeFeatures && homeFeatures.length > 0) return homeFeatures.map(cleanFeature);
  return undefined;
}
