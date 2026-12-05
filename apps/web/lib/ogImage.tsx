import { ImageResponse } from 'next/og';

export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = 'image/png';

export function ogImageResponse(title: string, subtitle: string) {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 80px',
          background: 'linear-gradient(145deg, #1d0432 0%, #3a0d5c 55%, #5c1a6e 100%)',
          color: '#e6d9d7',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div
          style={{
            display: 'flex',
            fontSize: 42,
            fontWeight: 700,
            letterSpacing: '0.28em',
            textTransform: 'uppercase',
            opacity: 0.9,
          }}
        >
          POKR
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div
            style={{
              display: 'flex',
              fontSize: 72,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: '-0.02em',
              maxWidth: 900,
            }}
          >
            {title}
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 28,
              lineHeight: 1.35,
              opacity: 0.85,
              maxWidth: 820,
            }}
          >
            {subtitle}
          </div>
        </div>
        <div
          style={{
            display: 'flex',
            fontSize: 24,
            letterSpacing: '0.08em',
            opacity: 0.75,
          }}
        >
          pokr.site
        </div>
      </div>
    ),
    { ...OG_SIZE },
  );
}

/** Personalized Recap share card for OG / Twitter previews. */
export function recapOgImageResponse(opts: {
  username: string;
  year: number;
  headline: string;
  subtitle: string;
}) {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '64px 72px',
          background: 'linear-gradient(145deg, #1E0536 0%, #3D1766 50%, #5C1A6E 100%)',
          color: '#e6d9d7',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div
            style={{
              display: 'flex',
              fontSize: 36,
              fontWeight: 700,
              letterSpacing: '0.28em',
              textTransform: 'uppercase',
            }}
          >
            POKR
          </div>
          <div
            style={{
              display: 'flex',
              fontSize: 28,
              fontWeight: 700,
              color: '#E8C15A',
              letterSpacing: '0.08em',
            }}
          >
            {opts.year} RECAP
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', fontSize: 32, opacity: 0.75 }}>@{opts.username}</div>
          <div
            style={{
              display: 'flex',
              fontSize: 64,
              fontWeight: 800,
              lineHeight: 1.05,
              letterSpacing: '-0.02em',
              maxWidth: 980,
            }}
          >
            {opts.headline}
          </div>
          <div style={{ display: 'flex', fontSize: 28, opacity: 0.85, maxWidth: 860 }}>
            {opts.subtitle}
          </div>
        </div>
        <div style={{ display: 'flex', fontSize: 24, letterSpacing: '0.08em', opacity: 0.7 }}>
          pokr.site
        </div>
      </div>
    ),
    { ...OG_SIZE },
  );
}
