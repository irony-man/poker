import { describe, expect, it } from 'vitest';
import type { RecapYearPayload } from '@poker/protocol';
import {
  RECAP_MIN_HANDS,
  buildRecapSlides,
  formatSignedChips,
  formatWinRate,
  recapHeadline,
  recapHref,
  recapSharePath,
} from './recapFormat';

const base: RecapYearPayload = {
  year: 2025,
  username: 'shivam',
  name: 'Shivam',
  avatarId: 1,
  avatarUrl: null,
  hands: 42,
  tables: 5,
  handsWon: 18,
  winRate: 18 / 42,
  netChips: 1200,
  biggestPot: 500,
  biggestPotTableName: 'Low Stakes',
  bestHandName: 'Full House',
  vsBots: { tables: 2, hands: 20, handsWon: 10 },
  vsPlayers: { tables: 3, hands: 22, handsWon: 8 },
  rival: { name: 'slick', hands: 12 },
  busiestMonth: { month: 6, hands: 15 },
  complete: true,
};

describe('recapFormat', () => {
  it('formats chips and win rate', () => {
    expect(formatSignedChips(1200)).toBe('+1,200');
    expect(formatSignedChips(-40)).toBe('−40');
    expect(formatWinRate(0.5)).toBe('50%');
  });

  it('builds share path and headline', () => {
    expect(recapSharePath('shivam', 2025)).toBe('/u/shivam/recap/2025');
    expect(recapHeadline(base)).toContain('42');
    expect(RECAP_MIN_HANDS).toBe(10);
  });

  it('preserves a safe from path on the open href', () => {
    expect(recapHref(2026)).toBe('/recap/2026');
    expect(recapHref(2026, '/')).toBe('/recap/2026?from=%2F');
    expect(recapHref(2026, '/analysis')).toBe('/recap/2026?from=%2Fanalysis');
    expect(recapHref(2026, '/recap/2025')).toBe('/recap/2026');
    expect(recapHref(2026, 'https://evil.example')).toBe('/recap/2026');
  });

  it('includes rival and omits it when missing', () => {
    const withRival = buildRecapSlides(base);
    expect(withRival.some((s) => s.id === 'rival')).toBe(true);
    expect(withRival.some((s) => s.id === 'hand')).toBe(true);
    expect(withRival[0]?.id).toBe('intro');
    expect(withRival[withRival.length - 1]?.id).toBe('closer');

    const noRival = buildRecapSlides({ ...base, rival: null, bestHandName: null, biggestPot: 0 });
    expect(noRival.some((s) => s.id === 'rival')).toBe(false);
    expect(noRival.some((s) => s.id === 'hand')).toBe(false);
    expect(noRival.some((s) => s.id === 'pot')).toBe(false);
  });

  it('inserts a banter slide when roast text is provided', () => {
    const slides = buildRecapSlides(base, 'You ran hotter than the coffee.');
    expect(slides.some((s) => s.id === 'banter')).toBe(true);
    const banter = slides.find((s) => s.id === 'banter');
    expect(banter?.detail).toContain('coffee');
    expect(slides[slides.length - 1]?.id).toBe('closer');
  });

  it('always includes a merged stats recap before the closer', () => {
    const slides = buildRecapSlides(base);
    const stats = slides.find((s) => s.id === 'stats');
    expect(stats).toBeTruthy();
    expect(stats?.stats?.length).toBeGreaterThanOrEqual(7);
    expect(stats?.stats?.some((r) => r.label === 'Hands')).toBe(true);
    expect(stats?.stats?.some((r) => r.label === 'Rival')).toBe(true);
    const ids = slides.map((s) => s.id);
    expect(ids.indexOf('stats')).toBeLessThan(ids.indexOf('closer'));
  });
});
