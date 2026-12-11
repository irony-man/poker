import type { Metadata } from 'next';

/** Canonical public site URL for metadata, sitemap, and structured data. */
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://pokr.site').replace(/\/$/, '');

export const SITE_NAME = 'pokr.site';

export const SITE_BRAND = 'POKR';

export const SITE_DESCRIPTION =
  "Play free No-Limit Texas Hold'em online with friends and family. Host private tables, join contests, or practice offline on pokr.site.";

export const SITE_TITLE_DEFAULT = "Play free Texas Hold'em online | pokr.site";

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

/** Stable sitemap lastModified (avoids a new date on every request). */
export const SITEMAP_LAST_MODIFIED = new Date('2026-03-01T00:00:00.000Z');

/** Apex hostname (no protocol), e.g. pokr.site */
export const SITE_HOST = (() => {
  try {
    return new URL(SITE_URL).host;
  } catch {
    return 'pokr.site';
  }
})();

/** True on local dev (`NODE_ENV === 'development'`) or the dev deployment (`dev.*` / `localhost`). */
export function isDevEnvironment(
  nodeEnv: string | undefined = process.env.NODE_ENV,
  siteHost: string = SITE_HOST,
): boolean {
  if (nodeEnv === 'development') return true;
  const host = siteHost.toLowerCase().split(':')[0] ?? '';
  return host === 'localhost' || host === '127.0.0.1' || host.startsWith('dev.');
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

/** Absolute URL for a site path (`/` or `/play`, etc.). */
export function absoluteUrl(path: string): string {
  if (!path || path === '/') return SITE_URL;
  return `${SITE_URL}${path.startsWith('/') ? path : `/${path}`}`;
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
  const url = path.startsWith('/') ? path : `/${path}`;
  const ogTitle = `${title} | ${SITE_NAME}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: ogTitle,
      description,
      url,
      siteName: SITE_NAME,
      locale: 'en_US',
      type: 'website',
    },
    twitter: {
      card: 'summary_large_image',
      title: ogTitle,
      description,
    },
  };
}

export const HOME_FAQ_ITEMS: { question: string; answer: string }[] = [
  {
    question: 'Is pokr.site free to play?',
    answer:
      'Yes. POKR is free to use. You play with virtual chips for fun — not real money gambling.',
  },
  {
    question: 'Do I need to download an app?',
    answer:
      'No install is required. Open pokr.site in a modern browser on desktop or mobile..',
  },
  {
    question: "How do I play Texas Hold'em with friends?",
    answer:
      'Create a private table from Host or join, set stakes and seats, then share the invite code. Friends enter the code on Join with code to take a seat.',
  },
  {
    question: 'What are contests on POKR?',
    answer:
      'Contests are Knockout freezeouts (play until you bust) or fixed-round games with a set number of hands. They are free competitive formats with standings on pokr.site.',
  },
  {
    question: 'Can I practice poker offline?',
    answer:
      "Yes. Offline arena runs No-Limit Hold'em against bots on your device with no connection, using the same rules as live tables.",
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
