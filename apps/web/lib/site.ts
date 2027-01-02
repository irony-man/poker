import type { Metadata } from 'next';
import { parseSiteEnv, parseSiteUrl, type SiteEnv } from '@/lib/siteEnv';

/** Canonical public site URL for metadata, sitemap, and structured data. */
export const SITE_URL = parseSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);

/** `production` is indexable; `staging` is kept out of search. */
export const SITE_ENV: SiteEnv = parseSiteEnv(process.env.SITE_ENV, { nodeEnv: process.env.NODE_ENV });

export const SITE_INDEXABLE = SITE_ENV === 'production';

export const SITE_NAME = 'pokr.site';

export const SITE_BRAND = 'POKR';

export const SITE_DESCRIPTION =
  "Play 100% free No-Limit Texas Hold'em online with play money only. Practice against bots, join public tables and contests, or host a private table with friends.";

export const SITE_TITLE_DEFAULT = "Free Play-Money Texas Hold'em Online | pokr.site";

/**
 * Values substituted into the admin-editable Privacy Policy and Terms (`{{operatorName}}` etc.).
 * TODO: replace the placeholder defaults (or set NEXT_PUBLIC_LEGAL_* env vars) before launch.
 */
export const LEGAL_OPERATOR_NAME =
  process.env.NEXT_PUBLIC_LEGAL_OPERATOR_NAME?.trim() || '[OPERATOR NAME]';
export const LEGAL_CONTACT_EMAIL =
  process.env.NEXT_PUBLIC_LEGAL_CONTACT_EMAIL?.trim() || '[CONTACT EMAIL]';
export const LEGAL_JURISDICTION =
  process.env.NEXT_PUBLIC_LEGAL_JURISDICTION?.trim() || '[JURISDICTION]';
export const LEGAL_MIN_AGE = 18;

/** Site hostname (no protocol), derived from `NEXT_PUBLIC_SITE_URL`. */
export const SITE_HOST = new URL(SITE_URL).host;

/** True on local dev (`NODE_ENV === 'development'`) or a `SITE_ENV=staging` deployment. */
export function isDevEnvironment(
  nodeEnv: string | undefined = process.env.NODE_ENV,
  siteEnv: SiteEnv = SITE_ENV,
): boolean {
  return nodeEnv === 'development' || siteEnv === 'staging';
}

/** GA4 measurement id (G-…) — loaded in production only unless `NEXT_PUBLIC_GA_ENABLE_IN_DEV=1`. */
export function gaMeasurementId(): string | undefined {
  const raw = process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim();
  if (!raw || !/^G-[A-Z0-9]+$/i.test(raw)) return undefined;
  const allowDev = process.env.NEXT_PUBLIC_GA_ENABLE_IN_DEV === '1';
  if (process.env.NODE_ENV !== 'production' && !allowDev) return undefined;
  return raw;
}

export function siteVerification(): {
  google?: string | string[];
  other?: Record<string, string | string[]>;
} | undefined {
  const google = process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim();
  const bing = process.env.NEXT_PUBLIC_BING_SITE_VERIFICATION?.trim();
  const yandex = process.env.NEXT_PUBLIC_YANDEX_VERIFICATION?.trim();

  if (!google && !bing && !yandex) return undefined;

  const other: Record<string, string> = {};
  if (bing) other['msvalidate.01'] = bing;
  if (yandex) other['yandex-verification'] = yandex;

  return {
    ...(google ? { google } : {}),
    ...(Object.keys(other).length ? { other } : {}),
  };
}

/** Absolute URL for a site path (`/` or `/host`, etc.). */
export function absoluteUrl(path: string): string {
  if (!path || path === '/') return SITE_URL;
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

/**
 * Indexable public routes included in `sitemap.xml` (filtered later by lobby nav / games).
 * `lastModified` is the date that route's content last changed; bump it with content edits.
 * `/privacy` and `/terms` use the legal documents' own dates in `app/sitemap.ts`.
 */
export const SITEMAP_ROUTES: {
  path: string;
  lastModified: string;
  changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly';
  priority: number;
}[] = [
  { path: '/', lastModified: '2026-12-30', changeFrequency: 'weekly', priority: 1 },
  { path: '/solo', lastModified: '2026-12-30', changeFrequency: 'weekly', priority: 0.9 },
  { path: '/public', lastModified: '2026-12-30', changeFrequency: 'daily', priority: 0.85 },
  { path: '/contests', lastModified: '2026-12-30', changeFrequency: 'daily', priority: 0.85 },
  { path: '/host', lastModified: '2026-12-30', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/join', lastModified: '2026-12-30', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/learn', lastModified: '2026-12-30', changeFrequency: 'weekly', priority: 0.85 },
  { path: '/learn/rankings', lastModified: '2026-12-30', changeFrequency: 'monthly', priority: 0.8 },
  { path: '/learn/hand', lastModified: '2026-12-30', changeFrequency: 'monthly', priority: 0.75 },
  { path: '/learn/actions', lastModified: '2026-12-22', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/learn/tips', lastModified: '2026-12-30', changeFrequency: 'monthly', priority: 0.65 },
  { path: '/learn/quiz', lastModified: '2026-12-22', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/learn/practice', lastModified: '2026-12-22', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/games', lastModified: '2026-12-23', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/ludo', lastModified: '2026-12-23', changeFrequency: 'monthly', priority: 0.6 },
  { path: '/snakes', lastModified: '2026-12-23', changeFrequency: 'monthly', priority: 0.55 },
  { path: '/memory', lastModified: '2026-12-23', changeFrequency: 'monthly', priority: 0.55 },
  { path: '/court-piece', lastModified: '2026-12-23', changeFrequency: 'monthly', priority: 0.55 },
  { path: '/teen-patti', lastModified: '2026-12-23', changeFrequency: 'monthly', priority: 0.55 },
  { path: '/teen-patti/how-to-play', lastModified: '2026-12-30', changeFrequency: 'monthly', priority: 0.7 },
  { path: '/gadha-ladan', lastModified: '2026-12-23', changeFrequency: 'monthly', priority: 0.55 },
  { path: '/privacy', lastModified: '2026-10-04', changeFrequency: 'yearly', priority: 0.3 },
  { path: '/terms', lastModified: '2026-10-04', changeFrequency: 'yearly', priority: 0.3 },
];

/** Paths crawlers should skip. Keep public hubs such as `/teen-patti` and `/learn` allowed. */
export const ROBOTS_DISALLOW = [
  '/table/',
  '/ludo/',
  '/snakes/',
  '/memory/',
  '/courtpiece/',
  '/court-piece/',
  '/gadha-ladan/',
  '/teen-patti/play',
  '/contest/',
  '/contests/manage',
  '/offline',
  '/sign-in',
  '/sign-up',
  '/friends',
  '/crew',
  '/messages',
  '/chat',
  '/admin',
  '/profile',
  '/u/',
  '/analysis',
  '/recap',
  '/notifications',
  '/auth/',
  '/f/',
  '/verify-email',
  '/forgot-password',
  '/reset-password',
  '/change-password',
] as const;

/** Metadata for private or session-only routes. */
export function privatePageMetadata(title: string, description?: string): Metadata {
  return {
    title,
    ...(description ? { description } : {}),
    robots: { index: false, follow: false },
  };
}

/** Robots directive for public pages in the current `SITE_ENV`. */
export function siteRobots(siteEnv: SiteEnv = SITE_ENV): Exclude<NonNullable<Metadata['robots']>, string> {
  if (siteEnv !== 'production') return { index: false, follow: false };
  return {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  };
}

/** Routes with their own `opengraph-image.tsx`; every other route shares the root card. */
const ROUTE_OG_IMAGES = new Set(['/contests', '/host']);

/** Absolute Open Graph / Twitter card for a route. */
export function socialImage(path = '/', alt = SITE_TITLE_DEFAULT) {
  const route = ROUTE_OG_IMAGES.has(path) ? path : '';
  return {
    url: absoluteUrl(`${route}/opengraph-image`),
    width: 1200,
    height: 630,
    alt,
    type: 'image/png',
  };
}

/** Metadata for indexable public routes (title, canonical, OG + Twitter parity). */
export function publicPageMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const route = path.startsWith('/') ? path : `/${path}`;
  const url = absoluteUrl(route);
  const ogTitle = `${title} | ${SITE_NAME}`;
  const image = socialImage(route, ogTitle);

  return {
    title,
    description,
    alternates: { canonical: url },
    robots: siteRobots(),
    openGraph: {
      title: ogTitle,
      description,
      url,
      siteName: SITE_NAME,
      locale: 'en_US',
      type: 'website',
      images: [image],
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description,
      images: [image],
    },
  };
}

export const HOME_FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: 'Is pokr.site free to play?',
    answer:
      'Yes. POKR is 100% free. Every table uses play money only, and there is no real-money gambling.',
  },
  {
    question: 'Do I need to download an app?',
    answer:
      'No install is required. Open pokr.site in a modern browser on desktop or mobile to play Texas Hold\'em for free.',
  },
  {
    question: "How do I play Texas Hold'em with friends?",
    answer:
      'Create an online free private table on Host a table, set stakes and seats, then share the invite code. Friends enter the code on Join with code to take a seat.',
  },
  {
    question: 'What are contests on POKR?',
    answer:
      'Contests are Knockout freezeouts (play until you bust) or fixed-round games with a set number of hands. They are free competitive Poker formats with standings on pokr.site.',
  },
  {
    question: 'Can I practice poker against bots?',
    answer:
      "Yes. You vs bots lets you pick a bot lineup and play No-Limit Hold'em on your device with practice chips, using the same rules as live tables.",
  },
  {
    question: 'Who can use pokr.site?',
    answer:
      'You must meet the minimum age in our Terms (18+) and follow fair-play rules. See the Terms and Privacy pages for eligibility and data use.',
  },
];

/** FAQ structured data for the homepage (play money, privacy, eligibility). */
export function homeFaqJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    '@id': `${SITE_URL}/#faq`,
    url: SITE_URL,
    mainEntity: HOME_FAQ_ITEMS.map(({ question, answer }) => ({
      '@type': 'Question',
      name: question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: answer,
      },
    })),
  };
}

/** JSON-LD graph for homepage rich-result / Knowledge eligibility signals. */
export function homeJsonLd() {
  const logoUrl = `${SITE_URL}/icon-512.png`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization`,
        name: SITE_BRAND,
        alternateName: SITE_NAME,
        url: SITE_URL,
        logo: {
          '@type': 'ImageObject',
          url: logoUrl,
          width: 512,
          height: 512,
        },
      },
      {
        '@type': 'WebSite',
        '@id': `${SITE_URL}/#website`,
        url: SITE_URL,
        name: SITE_BRAND,
        alternateName: SITE_NAME,
        description: SITE_DESCRIPTION,
        publisher: { '@id': `${SITE_URL}/#organization` },
        inLanguage: 'en',
      },
      {
        '@type': 'WebApplication',
        '@id': `${SITE_URL}/#app`,
        name: SITE_BRAND,
        alternateName: SITE_NAME,
        url: SITE_URL,
        description: SITE_DESCRIPTION,
        applicationCategory: 'GameApplication',
        operatingSystem: 'Web',
        browserRequirements: 'Requires JavaScript',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'USD',
        },
        isPartOf: { '@id': `${SITE_URL}/#website` },
        publisher: { '@id': `${SITE_URL}/#organization` },
      },
    ],
  };
}

/** HowTo JSON-LD for the Hold'em hand-flow lesson. */
export function learnHandHowToJsonLd(
  steps: readonly { name: string; body: string }[],
) {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    '@id': `${absoluteUrl('/learn/hand')}#howto`,
    url: absoluteUrl('/learn/hand'),
    name: "How a Hold'em hand plays out",
    description: "One No-Limit Hold'em hand from blinds to showdown. Play money only.",
    step: steps.map((step, index) => ({
      '@type': 'HowToStep',
      position: index + 1,
      url: `${absoluteUrl('/learn/hand')}#step-${index + 1}`,
      name: step.name,
      text: step.body,
    })),
  };
}

/** WebPage + BreadcrumbList JSON-LD for indexable non-home public routes. */
export function pageJsonLd({
  path,
  name,
  description,
}: {
  path: string;
  name: string;
  description: string;
}) {
  const url = absoluteUrl(path);
  const pageId = `${url}#webpage`;

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebPage',
        '@id': pageId,
        url,
        name,
        description,
        isPartOf: { '@id': `${SITE_URL}/#website` },
        about: { '@id': `${SITE_URL}/#app` },
        inLanguage: 'en',
      },
      {
        '@type': 'BreadcrumbList',
        '@id': `${url}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: SITE_BRAND,
            item: SITE_URL,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name,
            item: url,
          },
        ],
      },
    ],
  };
}

/** ItemList JSON-LD for the bot catalog on `/solo`. */
export function botCatalogJsonLd(
  entries: readonly { id: string; name: string; description: string }[],
) {
  const pageUrl = absoluteUrl('/solo');
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    '@id': `${pageUrl}#bot-catalog`,
    url: pageUrl,
    name: 'Poker bot lineups',
    numberOfItems: entries.length,
    itemListElement: entries.map((entry, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: entry.name,
      description: entry.description,
      url: `${pageUrl}#bot-${entry.id}`,
    })),
  };
}
