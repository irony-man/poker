import { describe, expect, it } from 'vitest';
import {
  applyTrophiesImport,
  parseTrophiesJson,
  serializeTrophiesJson,
} from './trophyJson';
import { DEFAULT_TROPHIES, cloneTrophies } from '@poker/protocol';

describe('trophyJson', () => {
  it('round-trips the default catalog', () => {
    const text = serializeTrophiesJson(cloneTrophies(DEFAULT_TROPHIES));
    const parsed = parseTrophiesJson(text);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.trophies.map((t) => t.id)).toEqual(DEFAULT_TROPHIES.map((t) => t.id));
  });

  it('accepts a bare trophy array and a single object', () => {
    const one = parseTrophiesJson(
      JSON.stringify({
        id: 'friends_five',
        title: 'Friendly',
        metric: 'friends',
        threshold: 5,
      }),
    );
    expect(one.ok).toBe(true);
    if (one.ok) expect(one.trophies[0]?.id).toBe('friends_five');

    const many = parseTrophiesJson(
      JSON.stringify([
        { title: 'A', metric: 'hands_played', threshold: 1 },
        { title: 'B', metric: 'hands_won', threshold: 2 },
      ]),
    );
    expect(many.ok).toBe(true);
    if (many.ok) expect(many.trophies).toHaveLength(2);
  });

  it('rejects invalid JSON and rows with no metric', () => {
    expect(parseTrophiesJson('{').ok).toBe(false);
    expect(parseTrophiesJson(JSON.stringify([{ title: 'X', metric: '', threshold: 1 }])).ok).toBe(
      false,
    );
  });

  it('imports trophies that use custom metrics', () => {
    const parsed = parseTrophiesJson(
      JSON.stringify({
        trophies: [
          {
            id: 'river_rat',
            title: 'River rat',
            criteria: 'Win a showdown by hitting a 1- or 2-outer on the river',
            metric: 'river_outer_wins',
            threshold: 1,
          },
          {
            id: 'iron_seat',
            title: 'Iron seat',
            metric: 'session_hands_survived',
            threshold: 500,
          },
        ],
      }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.trophies.map((t) => t.metric)).toEqual([
      'river_outer_wins',
      'session_hands_survived',
    ]);
  });

  it('imports a catalog whose metrics are not all built-in', () => {
    const parsed = parseTrophiesJson(
      JSON.stringify({
        trophies: [
          { id: 'hundred_hands', title: 'Hundred hands', metric: 'hands_played', threshold: 100 },
          { id: 'ten_wins', title: 'Ten wins', metric: 'hands_won', threshold: 10 },
          { id: 'contest_champ', title: 'Contest champ', metric: 'contest_wins', threshold: 1 },
          { id: 'table_host', title: 'Table host', metric: 'private_tables_hosted', threshold: 1 },
          { id: 'river_rat', title: 'River rat', metric: 'river_outer_wins', threshold: 1 },
          { id: 'pot_odds_architect', title: 'Pot odds architect', metric: 'low_equity_allin_wins', threshold: 1 },
          { id: 'zero_equity_hero', title: 'Zero-equity hero', metric: 'river_bluff_wins', threshold: 1 },
          { id: 'iron_seat', title: 'Iron seat', metric: 'session_hands_survived', threshold: 500 },
          { id: 'bubble_buster', title: 'Bubble buster', metric: 'bubble_eliminations', threshold: 1 },
          { id: 'final_table_crown', title: 'Final table crown', metric: 'final_table_wins', threshold: 1 },
          { id: 'cooler_collector', title: 'Cooler collector', metric: 'cooler_session_recoveries', threshold: 1 },
          { id: 'check_raise_artist', title: 'Check-raise artist', metric: 'check_raise_wins_session', threshold: 3 },
          { id: 'nitty_gritty', title: 'Nitty gritty', metric: 'nitty_profitable_sessions', threshold: 1 },
          { id: 'maniac_magnet', title: 'Maniac magnet', metric: 'maniac_stackoff_wins', threshold: 1 },
          { id: 'personality_slayer', title: 'Personality slayer', metric: 'bot_archetypes_beaten', threshold: 6 },
        ],
      }),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.trophies).toHaveLength(15);
    expect(parsed.trophies.map((t) => t.id)).toContain('personality_slayer');
    expect(parsed.trophies.find((t) => t.id === 'iron_seat')?.metric).toBe('session_hands_survived');
  });

  it('merges by id and keeps existing order for updates', () => {
    const existing = cloneTrophies(DEFAULT_TROPHIES);
    const imported = [
      {
        ...existing[0]!,
        criteria: 'Play a hundred hands',
      },
      {
        id: 'friends_five',
        title: 'Friendly',
        criteria: 'Make 5 friends',
        metric: 'friends' as const,
        threshold: 5,
        badgeImage: '/art/art-trophy.webp',
        badgeAlt: 'Friendly',
        enabled: true,
        sort: 0,
      },
    ];
    const applied = applyTrophiesImport(existing, imported, 'merge');
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    expect(applied.added).toBe(1);
    expect(applied.replaced).toBe(1);
    expect(applied.trophies[0]?.criteria).toBe('Play a hundred hands');
    expect(applied.trophies.map((t) => t.id)).toContain('friends_five');
  });

  it('replaces the full catalog', () => {
    const existing = cloneTrophies(DEFAULT_TROPHIES);
    const imported = [
      {
        id: 'only',
        title: 'Only',
        criteria: 'One',
        metric: 'contest_wins' as const,
        threshold: 1,
        badgeImage: '/art/art-trophy.webp',
        badgeAlt: 'Only',
        enabled: true,
        sort: 0,
      },
    ];
    const applied = applyTrophiesImport(existing, imported, 'replace');
    expect(applied.ok).toBe(true);
    if (!applied.ok) return;
    expect(applied.trophies).toHaveLength(1);
    expect(applied.trophies[0]?.id).toBe('only');
  });
});
