import { describe, expect, it } from 'vitest';
import { chooseBotAction } from './bot.js';
import { createDeck, parseCard, type Card, type Suit } from './cards.js';
import {
  advanceAfterHand,
  configure,
  createMatch,
  playCard,
  setReady,
  setTrump,
  sit,
  startMatch,
  swapPartners,
} from './match.js';
import { legalCards, teamTrickCounts } from './rules.js';
import { summarizeMatch } from './summary.js';
import type { CourtpieceState, CreateMatchOpts } from './types.js';
import { toPublicView } from './view.js';

const identity = <T>(a: T[]) => a;

function seated(opts: Partial<CreateMatchOpts> = {}, bots = false): CourtpieceState {
  let s = createMatch({ matchId: 'm', rulesVariant: 'single_sir', ...opts });
  for (let i = 0; i < 4; i++) {
    s = sit(s, i, bots && i > 0 ? `bot:${i}` : `u${i}`, `P${i}`, { bot: bots && i > 0 }).state;
  }
  for (let i = 0; i < 4; i++) if (!s.seats[i]!.isBot) s = setReady(s, i, true).state;
  return s;
}

function suitCards(suit: Suit): Card[] {
  return createDeck().filter((c) => c.suit === suit);
}

/** Start, call trump, then give seat 0 every trump so team Gold takes every trick. */
function rigged(opts: Partial<CreateMatchOpts>): CourtpieceState {
  let s = startMatch(seated(opts), { shuffle: identity }).state;
  expect(s.phase).toBe('choosing_trump');
  expect(s.trumpSetter).toBe(1);
  s = setTrump(s, 1, 's').state;
  s.seats[0]!.hand = suitCards('s');
  s.seats[1]!.hand = suitCards('h');
  s.seats[2]!.hand = suitCards('d');
  s.seats[3]!.hand = suitCards('c');
  return s;
}

function playOut(s: CourtpieceState, until: (s: CourtpieceState) => boolean): CourtpieceState {
  let guard = 0;
  while (!until(s) && guard++ < 200) {
    const seat = s.toAct!;
    const card = legalCards(s, seat)[0]!;
    const r = playCard(s, seat, card);
    expect(r.ok, r.error).toBe(true);
    s = r.state;
  }
  return s;
}

describe('Sir deal', () => {
  it('caller sees 5 cards, then everyone has 13 and the caller leads', () => {
    let s = startMatch(seated(), { shuffle: identity }).state;
    expect(s.seats[1]!.hand).toHaveLength(5);
    expect(s.seats[0]!.hand).toHaveLength(0);
    s = setTrump(s, 1, 'h').state;
    expect(s.seats.every((p) => p.hand.length === 13)).toBe(true);
    expect(s.toAct).toBe(1);
    expect(s.stats[1]!.trumpCalls).toBe(1);
  });
});

describe('Single Sir', () => {
  it('ends the deal at 7 tricks and calls 7–0 a court', () => {
    const s = playOut(rigged({ rulesVariant: 'single_sir' }), (x) => x.phase !== 'playing');
    expect(s.phase).toBe('between_hands');
    expect(s.lastHand).toMatchObject({ winningTeam: 0, tricks: [7, 0], court: true });
    expect(s.deals).toHaveLength(1);
    expect(s.deals[0]!.trickLog).toHaveLength(7);
    expect(s.courts).toEqual([1, 0]);
    expect(s.teamHands).toEqual([1, 0]);
    expect(s.lastTrick?.winner).toBe(0);
    expect(s.lastTrick?.plays).toHaveLength(4);
  });

  it('counts cuts when a player trumps a led suit', () => {
    const s = playOut(rigged({ rulesVariant: 'single_sir' }), (x) => x.trickLog.length >= 1);
    expect(s.trickLog[0]!.cuts).toEqual([0]);
    expect(s.stats[0]!.cuts).toBe(1);
  });
});

describe('Double Sir', () => {
  it('piles tricks until a player wins two in a row, then collects them', () => {
    let s = rigged({ rulesVariant: 'double_sir' });
    s = playOut(s, (x) => x.trickLog.length >= 1);
    expect(s.pile).toBe(1);
    expect(s.streakSeat).toBe(0);
    expect(teamTrickCounts(s)).toEqual([0, 0]);
    expect(s.trickLog[0]!.collected).toBe(0);
    s = playOut(s, (x) => x.trickLog.length >= 2);
    expect(s.pile).toBe(0);
    expect(s.trickLog[1]!.collected).toBe(2);
    expect(teamTrickCounts(s)).toEqual([2, 0]);
    expect(s.stats[0]!.pickups).toBe(1);
    expect(s.lastTrick?.collected).toBe(2);
  });

  it('plays on past 7 when the other team has nothing — Court is all 13', () => {
    const s = playOut(rigged({ rulesVariant: 'double_sir' }), (x) => x.phase !== 'playing');
    expect(s.lastHand).toMatchObject({ tricks: [13, 0], court: true });
    expect(s.deals[0]!.trickLog).toHaveLength(13);
  });

  it('random deals always end with a 7+ winner and a consistent pile', () => {
    for (let n = 0; n < 40; n++) {
      let s = startMatch(seated({ rulesVariant: 'double_sir' })).state;
      s = setTrump(s, s.toAct!, 'h').state;
      s = playOut(s, (x) => x.phase !== 'playing');
      const [a, b] = s.lastHand!.tricks;
      expect(Math.max(a, b)).toBeGreaterThanOrEqual(7);
      expect(a + b).toBeLessThanOrEqual(13);
      expect(s.lastHand!.court).toBe(Math.min(a, b) === 0 && Math.max(a, b) === 13);
      const log = s.deals[0]!.trickLog;
      expect(log.reduce((t, x) => t + x.collected, 0)).toBe(a + b);
    }
  });
});

describe('match length', () => {
  it('best of 5 needs 3 deals; first to a court ends on the first court', () => {
    expect(createMatch({ rulesVariant: 'single_sir', matchLength: 'best_of_5' }).config.handsToWin).toBe(3);
    expect(createMatch({ rulesVariant: 'single_sir', matchLength: 'best_of_9' }).config.handsToWin).toBe(5);
    expect(createMatch({ rulesVariant: 'double_sir' }).config.matchLength).toBe('best_of_7');
    const s = playOut(
      rigged({ rulesVariant: 'single_sir', matchLength: 'first_to_court' }),
      (x) => x.phase !== 'playing',
    );
    expect(s.phase).toBe('finished');
    expect(s.winnerTeam).toBe(0);
  });

  it('turn timer can be switched off', () => {
    expect(createMatch({ rulesVariant: 'single_sir', turnTimeMs: 0 }).config.turnTimeMs).toBe(0);
    expect(() => createMatch({ rulesVariant: 'single_sir', turnTimeMs: -1 })).toThrow();
  });
});

describe('stakes', () => {
  it('moves stake × 4 on a court between four humans', () => {
    const s = playOut(rigged({ rulesVariant: 'single_sir', stakePerDeal: 250 }), (x) => x.phase !== 'playing');
    expect(s.stakesLive).toBe(true);
    expect(s.lastHand!.stakeMultiplier).toBe(4);
    expect(s.stats.map((x) => x.chips)).toEqual([1000, -1000, 1000, -1000]);
  });

  it('is practice-only with bots at the table', () => {
    const s = startMatch(seated({ rulesVariant: 'single_sir', stakePerDeal: 500 }, true)).state;
    expect(s.stakesLive).toBe(false);
  });
});

describe('lobby tools', () => {
  it('swapPartners gives everyone a new partner', () => {
    const s = swapPartners(seated()).state;
    expect(s.seats.map((x) => x.userId)).toEqual(['u0', 'u3', 'u1', 'u2']);
    expect(s.seats.map((x) => x.seat)).toEqual([0, 1, 2, 3]);
  });

  it('configure changes rules between matches only', () => {
    const r = configure(seated(), { rulesVariant: 'double_sir', matchLength: 'best_of_5', stakePerDeal: 100, turnTimeMs: 15_000 });
    expect(r.ok).toBe(true);
    expect(r.state.config).toMatchObject({ rulesVariant: 'double_sir', handsToWin: 3, stakePerDeal: 100, turnTimeMs: 15_000 });
    const playing = startMatch(seated()).state;
    expect(configure(playing, { stakePerDeal: 100 }).ok).toBe(false);
  });
});

describe('bots and summary', () => {
  for (const difficulty of ['easy', 'medium', 'hard'] as const) {
    for (const rulesVariant of ['single_sir', 'double_sir', 'classic'] as const) {
      it(`${difficulty} bots finish a ${rulesVariant} match with legal moves`, () => {
        let s = createMatch({ matchId: 'b', rulesVariant, matchLength: rulesVariant === 'classic' ? undefined : 'best_of_5', botDifficulty: difficulty });
        for (let i = 0; i < 4; i++) s = sit(s, i, `bot:${i}`, `B${i}`, { bot: true }).state;
        s = startMatch(s).state;
        let guard = 0;
        while (s.phase !== 'finished' && guard++ < 5000) {
          if (s.phase === 'between_hands') {
            s = advanceAfterHand(s).state;
            continue;
          }
          const action = chooseBotAction(s);
          const r =
            action.type === 'set_trump'
              ? setTrump(s, s.toAct!, action.suit)
              : action.type === 'play'
                ? playCard(s, s.toAct!, action.card)
                : null;
          expect(r?.ok, r?.error).toBe(true);
          s = r!.state;
        }
        expect(s.phase).toBe('finished');
        const summary = summarizeMatch(s)!;
        expect(summary.deals.length).toBe(s.deals.length);
        expect(summary.seats).toHaveLength(4);
        expect(summary.teamHands[summary.winnerTeam]).toBeGreaterThanOrEqual(s.config.handsToWin);
        const view = toPublicView(s);
        expect(view.deals).toHaveLength(s.deals.length);
        expect(view.matchLength).toBe(s.config.matchLength);
      });
    }
  }

  it('hard bot breaks a Double Sir streak when it can', () => {
    let s = rigged({ rulesVariant: 'double_sir' });
    s.streakSeat = 1;
    s.pile = 2;
    s.toAct = 0;
    s.currentTrick = [{ seat: 3, card: parseCard('2c') }];
    s.seats[0]!.hand = [parseCard('2s'), parseCard('Ah')];
    const a = chooseBotAction(s, { difficulty: 'hard' });
    expect(a).toEqual({ type: 'play', card: parseCard('2s') });
  });
});
