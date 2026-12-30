import type { Metadata } from 'next';
import { StatusPage } from '@/components/StatusPage';
import { SITE_NAME, socialImage } from '@/lib/site';

const title = `Page Not Found | ${SITE_NAME}`;
const description = 'This page could not be found. Head back to the lobby to keep playing.';

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  // Next adds its own `noindex` tag to 404 responses.
  robots: null,
  alternates: null,
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    locale: 'en_US',
    title,
    description,
    images: [socialImage()],
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    images: [socialImage()],
  },
};

export default function NotFound() {
  return <StatusPage kind="not-found" />;
}
