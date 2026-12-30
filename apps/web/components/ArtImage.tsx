import Image from 'next/image';
import { FixedImage } from '@/components/FixedImage';

/** Intrinsic sizes of the bundled marketing artwork under `public/`. */
const ART_SIZES: Record<string, readonly [number, number]> = {
  '/chips-stack.webp': [1536, 1024],
  '/chips-stack-icon.webp': [1321, 740],
  '/public-tables.webp': [1008, 719],
  '/host-table.webp': [1448, 1086],
  '/join-table.webp': [1448, 1086],
  '/home-host.webp': [1448, 1086],
  '/home-challenge.webp': [1448, 1086],
  '/home-knockout.webp': [1448, 1086],
  '/home-offline.webp': [1448, 1086],
  '/home-ludo.webp': [1152, 864],
  '/art/art-404.webp': [900, 664],
  '/art/art-analysis.webp': [900, 734],
  '/art/art-friends.webp': [900, 530],
  '/art/art-history.webp': [900, 547],
  '/art/art-join-code.webp': [900, 673],
  '/art/art-leaderboard.webp': [900, 707],
  '/art/art-learn.webp': [900, 753],
  '/art/art-settings.webp': [900, 577],
  '/art/art-solo-bots.webp': [900, 599],
  '/art/art-trophy.webp': [800, 900],
  '/art/art-welcome.webp': [900, 807],
};

/** Bundled artwork through `next/image` with its real dimensions; other sources render as-is. */
export function ArtImage({
  src,
  alt,
  sizes,
  className,
  hero = false,
}: {
  src: string;
  alt: string;
  /** Rendered width hint, e.g. `(min-width: 768px) 480px, 0px`. */
  sizes: string;
  className?: string;
  /** Set only on the page's LCP image. */
  hero?: boolean;
}) {
  const dims = ART_SIZES[src] ?? ART_SIZES[`/${src.split('/static/images/')[1] ?? ''}`];
  if (!dims) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt={alt}
        className={className}
        loading={hero ? 'eager' : 'lazy'}
        fetchPriority={hero ? 'high' : undefined}
      />
    );
  }
  const shared = {
    src,
    alt,
    width: dims[0],
    height: dims[1],
    className,
    loading: hero ? ('eager' as const) : ('lazy' as const),
    fetchPriority: hero ? ('high' as const) : undefined,
    draggable: false,
  };
  const fixed = /^(\d+)px$/.exec(sizes);
  if (fixed) return <FixedImage {...shared} px={Number(fixed[1])} />;
  return <Image {...shared} sizes={sizes} />;
}
