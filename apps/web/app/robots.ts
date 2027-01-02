import type { MetadataRoute } from 'next';
import { absoluteUrl, ROBOTS_DISALLOW, SITE_HOST, SITE_INDEXABLE } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  if (!SITE_INDEXABLE) {
    // Crawling stays allowed so bots can read the `noindex` header and meta tag.
    return {
      rules: {
        userAgent: '*',
        allow: '/',
      },
    };
  }

  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/teen-patti', '/teen-patti/how-to-play'],
      disallow: [...ROBOTS_DISALLOW],
    },
    sitemap: absoluteUrl('/sitemap.xml'),
    host: SITE_HOST,
  };
}
