import { describe, expect, it } from 'vitest';
import type { AnalysisTableRow } from '@/lib/api';
import {
  analysisVsHref,
  opponentMatches,
  summarizeTables,
  tableHasOpponent,
  vsDisplayLabel,
} from './analysisHand';

function table(partial: Partial<AnalysisTableRow>): AnalysisTableRow {
  return {
    tableId: 't',
    source: 'online',
    opponents: 'bots',
    firstAt: 0,
    lastAt: 0,
    hands: 0,
    handsWon: 0,
    players: [],
    ...partial,
  };
}

describe('summarizeTables', () => {
  it('totals every summary data point across tables', () => {
    const summary = summarizeTables([
      table({
        tableId: 'a',
        opponents: 'bots',
        hands: 10,
        handsWon: 6,
        coached: true,
        players: [{ userId: 'bot:1', name: 'Bot One', isBot: true }],
      }),
      table({
        tableId: 'b',
        opponents: 'players',
        hands: 4,
        handsWon: 1,
        players: [
          { userId: 'u2', name: 'Ana', isBot: false },
          { userId: 'bot:1', name: 'Bot One', isBot: true },
        ],
      }),
      table({ tableId: 'c', opponents: 'players', hands: 6, handsWon: 3, coached: true, players: [] }),
    ]);

    expect(summary).toEqual({
      tables: 3,
      hands: 20,
      handsWon: 10,
      analyzedTables: 2,
      vsBots: { tables: 1, hands: 10, handsWon: 6 },
      vsPlayers: { tables: 2, hands: 10, handsWon: 4 },
      opponents: { players: 1, bots: 1 },
      complete: true,
    });
  });

  it('is all zero for no tables', () => {
    const summary = summarizeTables([]);
    expect(summary.tables).toBe(0);
    expect(summary.hands).toBe(0);
    expect(summary.opponents).toEqual({ players: 0, bots: 0 });
  });
});

describe('opponentMatches', () => {
  it('matches user id, exact name, or name substring (≥2 chars)', () => {
    expect(opponentMatches('u-bob', 'Bob', 'u-bob')).toBe(true);
    expect(opponentMatches('u-bob', 'Bob', 'bob')).toBe(true);
    expect(opponentMatches('u-bob', 'Bob', 'BOB')).toBe(true);
    expect(opponentMatches('u-bob', 'Bobby', 'obb')).toBe(true);
    expect(opponentMatches('u-bob', 'Bob', 'b')).toBe(false);
    expect(opponentMatches('u-bob', 'Bob', 'alice')).toBe(false);
    expect(tableHasOpponent(
      table({
        players: [{ userId: 'u-bob', name: 'Bob', isBot: false }],
      }),
      'u-bob',
    )).toBe(true);
  });
});

describe('analysisVsHref', () => {
  it('filters by user id and passes username as display alias', () => {
    expect(analysisVsHref({ userId: 'xbHT3ygD1-cf', username: 'ana' })).toBe(
      '/analysis?vs=xbHT3ygD1-cf&as=ana',
    );
    expect(analysisVsHref({ username: 'ana' })).toBe('/analysis?vs=ana');
    expect(analysisVsHref({})).toBe('/analysis');
  });
});

describe('vsDisplayLabel', () => {
  it('prefers table name, then as, and never shows raw ids', () => {
    expect(
      vsDisplayLabel('xbHT3ygD1-cf', [{ userId: 'xbHT3ygD1-cf', name: 'Ana' }], 'ana'),
    ).toBe('Ana');
    expect(vsDisplayLabel('xbHT3ygD1-cf', [], 'ana')).toBe('ana');
    expect(vsDisplayLabel('xbHT3ygD1-cf', [])).toBe('player');
    expect(vsDisplayLabel('ana', [])).toBe('ana');
  });
});
