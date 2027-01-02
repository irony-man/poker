import { afterEach, describe, expect, it, vi } from 'vitest';
import { trophyBadgeSrc } from './assets';

describe('trophyBadgeSrc', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('keeps bundled trophy art on the web host', () => {
    expect(trophyBadgeSrc('/art/art-trophy.webp')).toBe('/art/art-trophy.webp');
    expect(trophyBadgeSrc('/trophies/hundred_hands.jpeg')).toBe('/trophies/hundred_hands.jpeg');
    expect(trophyBadgeSrc('trophies/ten_wins.jpeg')).toBe('/trophies/ten_wins.jpeg');
  });

  it('does not rewrite /art or /trophies through the assets CDN', () => {
    vi.stubEnv('NEXT_PUBLIC_ASSETS_URL', 'https://cdn.example');
    expect(trophyBadgeSrc('/art/art-trophy.webp')).toBe('/art/art-trophy.webp');
    expect(trophyBadgeSrc('/trophies/hundred_hands.jpeg')).toBe('/trophies/hundred_hands.jpeg');
  });

  it('leaves absolute upload URLs unchanged', () => {
    const url = 'https://cdn.example/uploads/images/trophy/badge.webp';
    expect(trophyBadgeSrc(url)).toBe(url);
  });
});
