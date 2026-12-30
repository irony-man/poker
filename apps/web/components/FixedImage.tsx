import { getImageProps, type ImageProps } from 'next/image';

/**
 * `next/image` for images drawn at a fixed pixel width.
 * Next lists every device width for px-only `sizes`, so the candidates are capped at 3x.
 */
export function FixedImage({ px, ...props }: Omit<ImageProps, 'sizes' | 'fill'> & { px: number }) {
  const { props: img } = getImageProps({ ...props, sizes: `${px}px` });
  const candidates = (img.srcSet ?? '').split(', ').filter(Boolean);
  const cap = candidates.findIndex((c) => Number(/(\d+)w$/.exec(c)?.[1] ?? 0) >= px * 3);
  const kept = cap >= 0 ? candidates.slice(0, cap + 1) : candidates;
  const src = kept.length > 0 ? kept[kept.length - 1]!.split(' ')[0] : img.src;
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img {...img} srcSet={kept.length > 0 ? kept.join(', ') : undefined} src={src} />;
}
