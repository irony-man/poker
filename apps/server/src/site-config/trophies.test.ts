import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_TROPHIES,
  normalizeFeaturedTrophyIds,
  normalizeTrophies,
  trophiesForFeaturedShelf,
  type TrophyShelfItem,
} from '@poker/protocol';
import { TrophyStore } from '../trophies/trophy.store.js';
import { shelfRows, trophyIdsToAward, type TrophyStats } from '../trophies/trophy.service.js';
import { normalizeSiteConfig } from './site-config.types.js';

const zeroStats = (): TrophyStats => ({
  hands_played: 0,
  hands_won: 0,
  showdowns_won: 0,
  contests_played: 0,
  contest_wins: 0,
  friends: 0,
  heads_up_tables: 0,
  private_tables_hosted: 0,
  learn_modules: 0,
});

describe('normalizeTrophies', () => {
  it('seeds the default catalog when the field is missing', () => {
    expect(normalizeSiteConfig({ announcement: { enabled: false, text: '' } }).trophies).toEqual(
      [...DEFAULT_TROPHIES],
    );
  });

  it('keeps an empty catalog', () => {
    expect(normalizeTrophies([])).toEqual([]);
  });

  it('keeps custom metric slugs and fills criteria', () => {
    const trophies = normalizeTrophies([
      { title: 'Skip me', metric: '', threshold: 3 },
      { id: 'Ace High!', title: 'Ace high', metric: 'hands_won', threshold: 4 },
      { id: 'river_rat', title: 'River rat', metric: 'river_outer_wins', threshold: 1 },
    ]);
    expect(trophies).toHaveLength(2);
    expect(trophies[0]?.id).toBe('ace_high');
    expect(trophies[0]?.criteria).toBe('Reach 4 hands won');
    expect(trophies[0]?.badgeImage).toBe('/art/art-trophy.webp');
    expect(trophies[1]?.metric).toBe('river_outer_wins');
    expect(trophies[1]?.criteria).toBe('Reach 1 river outer wins');
  });
});

describe('trophy awards', () => {
  let dir: string;
  let store: TrophyStore;

  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'user-trophies-'));
    store = new TrophyStore(dir);
    await store.init();
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('awards once when the threshold is met', async () => {
    const catalog = normalizeTrophies([
      {
        id: 'ten_hands',
        title: 'Ten hands',
        criteria: 'Play 10 hands',
        metric: 'hands_played',
        threshold: 10,
        enabled: true,
      },
    ]);
    const stats = { ...zeroStats(), hands_played: 10 };
    expect(trophyIdsToAward(catalog, stats, [])).toEqual(['ten_hands']);
    expect(await store.award('u1', ['ten_hands'], 100)).toEqual(['ten_hands']);
    expect(await store.award('u1', ['ten_hands'], 200)).toEqual([]);
    expect(trophyIdsToAward(catalog, stats, ['ten_hands'])).toEqual([]);
  });

  it('keeps an award after the threshold is raised', async () => {
    await store.award('u1', ['ten_hands'], 50);
    const catalog = normalizeTrophies([
      {
        id: 'ten_hands',
        title: 'Ten hands',
        criteria: 'Play 50 hands',
        metric: 'hands_played',
        threshold: 50,
        enabled: true,
      },
    ]);
    const stats = { ...zeroStats(), hands_played: 10 };
    const earned = new Map((await store.listForUser('u1')).map((row) => [row.trophyId, row.earnedAt]));
    const shelf = shelfRows(catalog, stats, earned, true);
    expect(shelf[0]?.earned).toBe(true);
    expect(trophyIdsToAward(catalog, stats, earned.keys())).toEqual([]);
  });

  it('omits disabled trophies from player shelves', () => {
    const catalog = normalizeTrophies([
      {
        id: 'shown',
        title: 'Shown',
        metric: 'friends',
        threshold: 1,
        enabled: true,
      },
      {
        id: 'hidden',
        title: 'Hidden',
        metric: 'friends',
        threshold: 1,
        enabled: false,
      },
    ]);
    const stats = { ...zeroStats(), friends: 2 };
    const shelf = shelfRows(catalog, stats, new Map([['shown', 1], ['hidden', 1]]), false);
    expect(shelf.map((row) => row.id)).toEqual(['shown']);
  });
});

function shelfItem(id: string, earnedAt: number | null): TrophyShelfItem {
  return {
    id,
    title: id,
    criteria: id,
    metric: 'hands_played',
    threshold: 1,
    badgeImage: '/art/art-trophy.webp',
    badgeAlt: id,
    earned: earnedAt != null,
    earnedAt,
    progress: earnedAt != null ? 1 : 0,
  };
}

describe('featured trophy shelf', () => {
  it('caps and dedupes stored ids', () => {
    expect(normalizeFeaturedTrophyIds(null)).toBeNull();
    expect(normalizeFeaturedTrophyIds(['a', 'a', 'b', 'c', 'd', 'e', 'f'])).toEqual([
      'a',
      'b',
      'c',
      'd',
      'e',
    ]);
  });

  it('shows chosen trophies in order, else the five most recently earned', () => {
    const rows = [
      shelfItem('one', 10),
      shelfItem('two', 40),
      shelfItem('three', 30),
      shelfItem('locked', null),
      shelfItem('four', 20),
      shelfItem('five', 50),
      shelfItem('six', 5),
    ];
    expect(trophiesForFeaturedShelf(rows, ['four', 'one']).map((row) => row.id)).toEqual(['four', 'one']);
    expect(trophiesForFeaturedShelf(rows, null).map((row) => row.id)).toEqual([
      'five',
      'two',
      'three',
      'four',
      'one',
    ]);
    expect(trophiesForFeaturedShelf(rows, [])).toEqual([]);
  });
});
