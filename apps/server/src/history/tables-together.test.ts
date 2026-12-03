import { describe, expect, it } from 'vitest';
import { HAND_CATEGORY_NAMES, HandCategory, categoryOf, evaluateBest, parseCard } from '@poker/engine';
import { buildTableSessions, presentTablesTogether } from './tables-together.js';

function result(body: unknown): string {
  return JSON.stringify(body);
}

describe('tables together', () => {
  it('labels Kc Qc on Qh 5h 8s Ts 5d as Two Pair from the engine', () => {
    const board = ['Qh', '5h', '8s', 'Ts', '5d'].map((c) => parseCard(c));
    const slick = [parseCard('Kc'), parseCard('Qc'), ...board];
    const viewer = [parseCard('6h'), parseCard('9c'), ...board];
    expect(HAND_CATEGORY_NAMES[categoryOf(evaluateBest(slick))]).toBe('Two Pair');
    expect(HAND_CATEGORY_NAMES[categoryOf(evaluateBest(viewer))]).toBe('One Pair');
    expect(categoryOf(evaluateBest(slick))).toBe(HandCategory.TwoPair);
  });

  it('groups a shared session and uses the engine hand name', () => {
    const hand = result({
      community: ['Qh', '5h', '8s', 'Ts', '5d'],
      winners: [{ seat: 1, amount: 20 }],
      players: [
        { seat: 0, userId: 'viewer', name: 'shivam', revealed: true, holeCards: ['6h', '9c'] },
        { seat: 1, userId: 'slick', name: 'slick', revealed: true, holeCards: ['Kc', 'Qc'] },
      ],
      actions: [
        { type: 'blinds_posted', sbSeat: 0, sb: 5, bbSeat: 1, bb: 10 },
        { type: 'action', seat: 0, action: 'call', amount: 5 },
        { type: 'action', seat: 1, action: 'check', amount: 0 },
      ],
    });
    const sessions = buildTableSessions({
      viewerId: 'viewer',
      otherId: 'slick',
      hands: [
        {
          id: 'h1',
          tableId: 't1',
          handId: 'hand-1',
          contestId: null,
          startedAt: 1_000,
          endedAt: 2_000,
          resultJson: hand,
        },
      ],
      tables: new Map([
        ['t1', { name: 'Low', smallBlind: 5, bigBlind: 10, maxSeats: 6, isPrivate: false }],
      ]),
      headsUpTableIds: new Set(),
    });
    expect(sessions).toHaveLength(1);
    const session = sessions[0]!;
    expect(session.kind).toBe('public');
    expect(session.viewerNet).toBe(-10);
    expect(session.opponentNet).toBe(10);
    expect(session.winner).toBe('them');
    expect(session.bestHandName).toBe('Two Pair');
    expect(session.bestHandOwner).toBe('slick');
    expect(session.biggestPot).toBe(20);
    expect(session.hands[0]?.handName).toBe('Two Pair');
    expect(session.hands[0]?.number).toBe(1);
    expect(session.hands[0]?.otherCards).toEqual(['Kc', 'Qc']);
    expect(session.viewerHandsWon).toBe(0);
    expect(session.opponentHandsWon).toBe(1);
  });

  it('hides unrevealed hole cards and marks a fold', () => {
    const hand = result({
      community: [],
      winners: [{ seat: 0, amount: 10 }],
      players: [
        { seat: 0, userId: 'viewer', name: 'shivam', revealed: false, holeCards: ['As', 'Ad'] },
        { seat: 1, userId: 'slick', name: 'slick', revealed: false, holeCards: ['7c', '2d'] },
      ],
      actions: [
        { type: 'blinds_posted', sbSeat: 1, sb: 5, bbSeat: 0, bb: 5 },
        { type: 'action', seat: 1, action: 'fold', amount: 0 },
      ],
    });
    const [session] = buildTableSessions({
      viewerId: 'viewer',
      otherId: 'slick',
      hands: [
        {
          id: 'h2',
          tableId: 't2',
          handId: 'hand-2',
          contestId: null,
          startedAt: 5_000,
          endedAt: 6_000,
          resultJson: hand,
        },
      ],
      tables: new Map([
        ['t2', { name: 'Ada vs Bea', smallBlind: 5, bigBlind: 10, maxSeats: 2, isPrivate: true }],
      ]),
      headsUpTableIds: new Set(['t2']),
    });
    expect(session?.kind).toBe('challenge');
    expect(session?.hands[0]?.otherCards).toBeNull();
    expect(session?.hands[0]?.foldedName).toBe('slick');
    expect(session?.hands[0]?.handName).toBeNull();
    expect(session?.bestHandName).toBeNull();
    expect(session?.viewerHandsWon).toBe(1);
  });

  it('pages newest sessions and keeps the all-time summary', () => {
    const hands = [1, 2, 3].map((n) => ({
      id: `h${n}`,
      tableId: `t${n}`,
      handId: `hand-${n}`,
      contestId: null,
      startedAt: n * 10_000,
      endedAt: n * 10_000 + 1000,
      resultJson: result({
        community: [],
        winners: [{ seat: 0, amount: 10 }],
        players: [
          { seat: 0, userId: 'viewer', name: 'me', revealed: false, holeCards: ['As', 'Kd'] },
          { seat: 1, userId: 'other', name: 'other', revealed: false, holeCards: null },
        ],
        actions: [
          { type: 'blinds_posted', sbSeat: 1, sb: 5, bbSeat: 0, bb: 5 },
          { type: 'action', seat: 1, action: 'fold', amount: 0 },
        ],
      }),
    }));
    const sessions = buildTableSessions({
      viewerId: 'viewer',
      otherId: 'other',
      hands,
      tables: new Map(),
      headsUpTableIds: new Set(),
    });
    const page = presentTablesTogether(
      sessions,
      { winner: 'any', type: 'all', sort: 'newest', limit: 2 },
      1_000_000,
      false,
    );
    expect(page.summary.tables).toBe(3);
    expect(page.matchCount).toBe(3);
    expect(page.tables.map((t) => t.tableId)).toEqual(['t3', 't2']);
    expect(page.nextBefore).toBe(page.tables[1]?.endedAt);
    const rest = presentTablesTogether(
      sessions,
      {
        winner: 'any',
        type: 'all',
        sort: 'newest',
        limit: 2,
        before: page.nextBefore!,
        beforeId: page.nextBeforeId!,
      },
      1_000_000,
      false,
    );
    expect(rest.tables.map((t) => t.tableId)).toEqual(['t1']);
    expect(rest.nextBefore).toBeNull();
  });
});
