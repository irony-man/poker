import { afterEach, describe, expect, it } from 'vitest';
import {
  absoluteUrl,
  botCatalogJsonLd,
  gaMeasurementId,
  HOME_FAQ_ITEMS,
  homeFaqJsonLd,
  homeJsonLd,
  learnHandHowToJsonLd,
  privatePageMetadata,
  publicPageMetadata,
  ROBOTS_DISALLOW,
  SITE_URL,
  siteRobots,
  SITEMAP_ROUTES,
} from '@/lib/site';
import { parseSiteEnv, parseSiteUrl } from '@/lib/siteEnv';

describe('home SEO helpers', () => {
  it('exports FAQ items with question and answer', () => {
    expect(HOME_FAQ_ITEMS.length).toBeGreaterThanOrEqual(4);
    for (const item of HOME_FAQ_ITEMS) {
      expect(item.question.length).toBeGreaterThan(5);
      expect(item.answer.length).toBeGreaterThan(10);
      expect(item.answer.endsWith('..')).toBe(false);
    }
  });

  it('builds valid FAQPage JSON-LD', () => {
    const json = homeFaqJsonLd() as {
      '@type': string;
      mainEntity: { '@type': string; name: string }[];
    };
    expect(json['@type']).toBe('FAQPage');
    expect(json.mainEntity.length).toBe(HOME_FAQ_ITEMS.length);
    expect(json.mainEntity[0]?.['@type']).toBe('Question');
  });

  it('describes a free offer priced in USD', () => {
    const json = homeJsonLd() as {
      '@graph': { '@type': string; offers?: { price?: string; priceCurrency?: string } }[];
    };
    const app = json['@graph'].find((node) => node['@type'] === 'WebApplication');
    expect(app?.offers?.price).toBe('0');
    expect(app?.offers?.priceCurrency).toBe('USD');
  });
});

describe('public page metadata', () => {
  it('sets title, canonical, and matching social tags', () => {
    const meta = publicPageMetadata({
      title: 'Hand rankings',
      description: 'Best hand to worst.',
      path: '/learn/rankings',
    });
    expect(meta.title).toBe('Hand rankings');
    expect(meta.alternates).toEqual({ canonical: `${SITE_URL}/learn/rankings` });
    expect(meta.robots).toMatchObject({ index: true, follow: true });
    expect(meta.openGraph).toMatchObject({
      title: 'Hand rankings | pokr.site',
      url: `${SITE_URL}/learn/rankings`,
      images: [expect.objectContaining({ url: `${SITE_URL}/opengraph-image` })],
    });
    expect(meta.twitter).toMatchObject({
      card: 'summary_large_image',
      title: 'Hand rankings | pokr.site',
      images: [expect.objectContaining({ url: `${SITE_URL}/opengraph-image` })],
    });
  });

  it('marks private pages noindex', () => {
    expect(privatePageMetadata('Messages')).toMatchObject({
      title: 'Messages',
      robots: { index: false, follow: false },
    });
  });
});

describe('sitemap and robots lists', () => {
  it('includes rankable learn and game hubs', () => {
    const paths = SITEMAP_ROUTES.map((route) => route.path);
    expect(paths).toEqual(
      expect.arrayContaining([
        '/',
        '/solo',
        '/public',
        '/contests',
        '/host',
        '/join',
        '/privacy',
        '/terms',
        '/learn',
        '/learn/actions',
        '/learn/tips',
        '/learn/quiz',
        '/learn/practice',
        '/learn/rankings',
        '/learn/hand',
        '/gadha-ladan',
        '/teen-patti',
        '/teen-patti/how-to-play',
      ]),
    );
    expect(paths).not.toContain('/learn/quiz/results');
    expect(paths).not.toContain('/learn/practice/done');
    expect(paths).not.toContain('/play');
  });

  it('blocks rooms and private leftovers without hiding public hubs', () => {
    expect(ROBOTS_DISALLOW).toEqual(
      expect.arrayContaining([
        '/gadha-ladan/',
        '/teen-patti/play',
        '/messages',
        '/contests/manage',
        '/analysis',
      ]),
    );
    expect(ROBOTS_DISALLOW).not.toContain('/teen-patti');
    expect(ROBOTS_DISALLOW).not.toContain('/teen-patti/');
    expect(ROBOTS_DISALLOW).not.toContain('/learn');
    expect(ROBOTS_DISALLOW).not.toContain('/gadha-ladan');
  });
});

describe('site environment', () => {
  it('normalizes the site URL and rejects a missing one', () => {
    expect(parseSiteUrl('https://example.com/')).toBe('https://example.com');
    expect(() => parseSiteUrl(undefined)).toThrow();
  });

  it('resolves SITE_ENV and gates robots on it', () => {
    expect(parseSiteEnv('staging', { nodeEnv: 'production' })).toBe('staging');
    expect(parseSiteEnv(undefined, { nodeEnv: 'production' })).toBe('production');
    expect(parseSiteEnv(undefined, { nodeEnv: 'development' })).toBe('staging');
    expect(parseSiteEnv(undefined, { nodeEnv: 'production', vercelEnv: 'preview' })).toBe('staging');
    expect(() => parseSiteEnv('prod')).toThrow();
    expect(siteRobots('production')).toMatchObject({ index: true, follow: true });
    expect(siteRobots('staging')).toEqual({ index: false, follow: false });
  });

  it('gives every sitemap route its own valid date', () => {
    for (const route of SITEMAP_ROUTES) {
      expect(route.lastModified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('lists the bot catalog as an ItemList', () => {
    const json = botCatalogJsonLd([{ id: 'easy', name: 'Easy', description: 'Soft table.' }]);
    expect(json['@type']).toBe('ItemList');
    expect(json.itemListElement[0]).toMatchObject({
      position: 1,
      name: 'Easy',
      url: `${absoluteUrl('/solo')}#bot-easy`,
    });
  });
});

describe('learn HowTo JSON-LD', () => {
  it('lists each hand-flow step', () => {
    const json = learnHandHowToJsonLd([
      { name: 'Blinds', body: 'Post blinds.' },
      { name: 'Showdown', body: 'Best hand wins.' },
    ]) as { '@type': string; step: { position: number; name: string }[] };
    expect(json['@type']).toBe('HowTo');
    expect(json.step).toHaveLength(2);
    expect(json.step[1]).toMatchObject({ position: 2, name: 'Showdown' });
  });
});

describe('gaMeasurementId', () => {
  const env = process.env;

  afterEach(() => {
    process.env = { ...env };
  });

  it('returns undefined when id is missing', () => {
    delete process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;
    expect(gaMeasurementId()).toBeUndefined();
  });

  it('returns undefined for invalid id format', () => {
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = 'UA-12345-1';
    expect(gaMeasurementId()).toBeUndefined();
  });

  it('returns id in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = 'G-ABC123XYZ';
    expect(gaMeasurementId()).toBe('G-ABC123XYZ');
  });

  it('returns undefined in development unless explicitly enabled', () => {
    process.env.NODE_ENV = 'development';
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID = 'G-ABC123XYZ';
    delete process.env.NEXT_PUBLIC_GA_ENABLE_IN_DEV;
    expect(gaMeasurementId()).toBeUndefined();
    process.env.NEXT_PUBLIC_GA_ENABLE_IN_DEV = '1';
    expect(gaMeasurementId()).toBe('G-ABC123XYZ');
  });
});
