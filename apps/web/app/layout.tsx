import type { Metadata, Viewport } from 'next';
import { GoogleAnalytics } from '@next/third-parties/google';
import { Inter, Outfit } from 'next/font/google';
import './globals.css';
import './glass.css';
import { AppChrome } from '@/components/AppChrome';
import { IOS_VIEWPORT_BOOT_SCRIPT } from '@/lib/iosViewport';
import {
  absoluteUrl,
  gaMeasurementId,
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TITLE_DEFAULT,
  SITE_URL,
  siteRobots,
  siteVerification,
  socialImage,
} from '@/lib/site';

const body = Inter({ subsets: ['latin'], variable: '--font-body', display: 'swap' });
/** Display face from the redesign (headings, buttons); theme.css reads --font-outfit. */
const display = Outfit({ subsets: ['latin'], variable: '--font-outfit', display: 'swap' });

const verification = siteVerification();

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_TITLE_DEFAULT,
    template: `%s | ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  keywords: [
    'poker',
    "Texas Hold'em",
    'free poker',
    'online poker',
    'private poker table',
    'poker with friends',
    'play money poker',
    'poker vs bots',
    'pokr',
    'pokr.site',
  ],
  robots: siteRobots(),
  manifest: '/manifest.webmanifest',
  openGraph: {
    type: 'website',
    url: absoluteUrl('/'),
    siteName: SITE_NAME,
    locale: 'en_US',
    title: SITE_TITLE_DEFAULT,
    description: SITE_DESCRIPTION,
    images: [socialImage()],
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_TITLE_DEFAULT,
    description: SITE_DESCRIPTION,
    images: [socialImage()],
  },
  ...(verification ? { verification } : {}),
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: SITE_NAME,
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  category: 'games',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#e6d9d7' },
    { media: '(prefers-color-scheme: dark)', color: '#1d0432' },
  ],
};

const gaId = gaMeasurementId();

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`h-full ${body.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var p=location.pathname;if(p.indexOf('/table/')===0||p==='/offline'||(p.indexOf('/ludo/')===0&&p!=='/ludo')||(p.indexOf('/snakes/')===0&&p!=='/snakes')||(p.indexOf('/memory/')===0&&p!=='/memory')||(p.indexOf('/courtpiece/')===0&&p!=='/courtpiece')||(p.indexOf('/court-piece/')===0&&p!=='/court-piece')||(p.indexOf('/gadha-ladan/')===0&&p!=='/gadha-ladan')||p.indexOf('/teen-patti/play')===0)return;var t=localStorage.getItem('pokr-ui-theme');var c=JSON.parse(localStorage.getItem('pokr-ui-looks')||'null');if(c&&Array.isArray(c.visible)&&c.visible.indexOf(t)<0)t=c.defaultLook;if(t==='v2'||t==='v3')document.documentElement.setAttribute('data-ui-theme',t);}catch(e){}})();`,
          }}
        />
        <script dangerouslySetInnerHTML={{ __html: IOS_VIEWPORT_BOOT_SCRIPT }} />
      </head>
      <body className="flex h-dvh flex-col overflow-hidden">
        <AppChrome>{children}</AppChrome>
        {gaId ? <GoogleAnalytics gaId={gaId} /> : null}
      </body>
    </html>
  );
}
