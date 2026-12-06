import { describe, expect, it } from 'vitest';
import type { RecapYearPayload } from '@poker/protocol';
import {
  buildRecapBanterPrompt,
  clipRecapBanter,
  fallbackRecapBanter,
} from './recap-banter.js';

const sample: RecapYearPayload = {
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

describe('recap banter prompts', () => {
  it('builds a stats user prompt with rival and busiest month', () => {
    const { system, user } = buildRecapBanterPrompt(sample);
    expect(system).toContain('playful banter');
    expect(user).toContain('@shivam');
    expect(user).toContain('Rival: slick');
    expect(user).toContain('June');
    expect(user).toContain('Full House');
  });

  it('clips markdown fences and long replies', () => {
    expect(clipRecapBanter('  "Nice year."  ')).toBe('Nice year.');
    expect(clipRecapBanter('```\nHello there.\n```')).toBe('Hello there.');
    const long = `${'Word. '.repeat(120)}`;
    const clipped = clipRecapBanter(long);
    expect(clipped).toBeTruthy();
    expect(clipped!.length).toBeLessThanOrEqual(480);
  });

  it('builds a template fallback that mentions key stats', () => {
    const text = fallbackRecapBanter(sample);
    expect(text).toContain('42');
    expect(text).toContain('slick');
    expect(text).toContain('Full House');
    expect(text).toContain('June');
  });
});
