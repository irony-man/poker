import type { MetadataRoute } from 'next';
import { SITE_HOST, SITE_URL } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/table/',
        '/ludo/',
        '/snakes/',
        '/memory/',
        '/courtpiece/',
        '/court-piece/',
        '/contest/',
        '/offline',
        '/sign-in',
        '/sign-up',
        '/friends',
        '/chat',
        '/admin',
        '/profile',
        '/u/',
      ],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_HOST,
  };
}
