'use client';

import { useEffect, useState } from 'react';
import { DEFAULT_TROPHY_BADGE } from '@poker/protocol';
import { trophyBadgeSrc } from '@/lib/assets';

/** Badge `<img>` that falls back to the bundled default when the path 404s. */
export function TrophyBadgeImg({
  path,
  alt,
  className,
}: {
  path?: string | null;
  alt: string;
  className?: string;
}) {
  const preferred = trophyBadgeSrc(path?.trim() || DEFAULT_TROPHY_BADGE);
  const fallback = trophyBadgeSrc(DEFAULT_TROPHY_BADGE);
  const [src, setSrc] = useState(preferred);

  useEffect(() => {
    setSrc(preferred);
  }, [preferred]);

  return (
    // eslint-disable-next-line @next/next/no-img-element -- badge paths are arbitrary local/S3 URLs
    <img
      src={src}
      alt={alt}
      className={className}
      onError={() => {
        if (src !== fallback) setSrc(fallback);
      }}
    />
  );
}
