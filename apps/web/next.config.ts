import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { NextConfig } from 'next';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import { parseSiteEnv, parseSiteUrl } from './lib/siteEnv';

/** Never inherited from the repo-root `.env` by production builds, so staging values cannot leak in. */
const BUILD_ONLY_KEYS = new Set(['NEXT_PUBLIC_SITE_URL', 'SITE_ENV']);

/** Next only auto-loads `apps/web/.env*`. Pull the repo-root `.env` so local `/api` rewrites match the Nest port. Later assignments in that file win. */
function applyRootEnv(skip: ReadonlySet<string> = new Set()): void {
  const file = resolve(__dirname, '../../.env');
  if (!existsSync(file)) return;
  const last = new Map<string, string>();
  for (const raw of readFileSync(file, 'utf8').split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!key || key.startsWith('#')) continue;
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    last.set(key, val);
  }
  for (const [key, val] of last) {
    if (skip.has(key)) continue;
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

applyRootEnv(process.env.NODE_ENV === 'production' ? BUILD_ONLY_KEYS : undefined);

const securityHeaders = [
  // Browsers only honor HSTS over HTTPS (ignored on local http://).
  {
    key: 'Strict-Transport-Security',
    value: 'max-age=63072000; includeSubDomains; preload',
  },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Voice chat needs microphone; keep camera/geo locked down.
  {
    key: 'Permissions-Policy',
    value: 'camera=(), geolocation=(), microphone=(self), interest-cohort=()',
  },
  { key: 'X-DNS-Prefetch-Control', value: 'on' },
];

/** Upstream game server for `/api/*` rewrites (Docker: http://server:4000). */
const apiRewriteTarget = (
  process.env.API_REWRITE_TARGET ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:4000'
).replace(/\/$/, '');

const isDev = process.env.NODE_ENV === 'development';

/** Admin subdomain hostname (e.g. admin.pokr.site), or '' when admin lives at /admin. Next `has: host` ignores the port. */
const adminHost = (() => {
  const raw = process.env.NEXT_PUBLIC_ADMIN_URL?.trim();
  if (!raw) return '';
  try {
    return new URL(raw).hostname;
  } catch {
    return '';
  }
})();

const siteEnv = parseSiteEnv(process.env.SITE_ENV, {
  nodeEnv: process.env.NODE_ENV,
  vercelEnv: process.env.VERCEL_ENV,
});

/** Canonical origin from `NEXT_PUBLIC_SITE_URL`; absent only when `next start` runs without it. */
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() ? parseSiteUrl(process.env.NEXT_PUBLIC_SITE_URL) : '';
const siteHost = siteUrl ? new URL(siteUrl).hostname : '';

const nextConfig: NextConfig = {
  // Inline SITE_ENV so server, middleware and client bundles agree with the build.
  env: { SITE_ENV: siteEnv },
  transpilePackages: ['@poker/protocol', '@poker/engine', '@poker/gadha-engine', '@poker/teenpatti-engine', '@letele/playing-cards'],
  poweredByHeader: false,
  // Table analysis coach LLM can take >30s on large tables; default rewrite proxy is 30s.
  experimental: {
    proxyTimeout: 180_000,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.amazonaws.com',
        pathname: '/**',
      },
    ],
    // Avoid Next 15 disk LRU errors from corrupt/empty entries under `.next/cache/images` in dev.
    ...(isDev ? { maximumDiskCacheSize: 0 } : {}),
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers:
          siteEnv === 'staging'
            ? [...securityHeaders, { key: 'X-Robots-Tag', value: 'noindex, nofollow' }]
            : securityHeaders,
      },
      {
        // Service worker must never be cached so push updates ship immediately.
        source: '/sw.js',
        headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }],
      },
      ...(adminHost
        ? [
            {
              source: '/:path*',
              has: [{ type: 'host' as const, value: adminHost }],
              headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }],
            },
          ]
        : []),
    ];
  },
  async redirects() {
    return [
      // Canonical host: the apex from NEXT_PUBLIC_SITE_URL, not www.
      ...(siteHost && !siteHost.startsWith('www.')
        ? [
            {
              source: '/:path*',
              has: [{ type: 'host' as const, value: `www.${siteHost.replace(/\./g, '\\.')}` }],
              destination: `${siteUrl}/:path*`,
              permanent: true,
            },
          ]
        : []),
      // Host + join are separate pages; keep old /play bookmarks working.
      {
        source: '/play',
        has: [{ type: 'query', key: 'mode', value: 'join' }],
        destination: '/join',
        permanent: true,
      },
      { source: '/play', destination: '/host', permanent: true },
    ];
  },
  // Browser calls same-origin `/api/*`; Next proxies to the Nest server (no CORS).
  // Admin host `/` → `/admin` lives here (not middleware): middleware rewrites are
  // network-proxied when the server binds to 127.0.0.1 behind TLS termination
  // (x-forwarded-proto: https), which 500s with EPROTO. Config rewrites stay internal.
  async rewrites() {
    return {
      beforeFiles: [
        ...(adminHost
          ? [
              {
                source: '/',
                has: [{ type: 'host' as const, value: adminHost }],
                destination: '/admin',
              },
            ]
          : []),
      ],
      afterFiles: [
        {
          source: '/api/:path*',
          destination: `${apiRewriteTarget}/api/:path*`,
        },
      ],
      fallback: [],
    };
  },
};

export default function config(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_BUILD) parseSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
  return nextConfig;
}
