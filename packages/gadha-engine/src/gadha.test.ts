import { describe, expect, it } from 'vitest';
import { fullDeck } from './cards.js';
import {
  createMatch,
  difficultyForBot,
  playMatchCard,
  safeHumanIds,
  setReady,
  sit,
  startMatch,
  type GadhaMatchState,
} from './match.js';
import type { Card } from './types.js';

function seated(): GadhaMatchState {
  let state = createMatch({ matchId: 'gadha-test', botLevel: 'medium', turnTimeMs: 20_000 });
  for (let seat = 0; seat < 4; seat++) {
    state = sit(state, seat, `u${seat}`, `P${seat}`).state;
    state = setReady(state, seat, true).state;
  }
  return state;
}

function mustPlay(state: GadhaMatchState, seat: number, card: Card): GadhaMatchState {
  const result = playMatchCard(state, seat, card);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

function sorted(cards: readonly string[]): string[] {
  return [...cards].sort();
}

describe('Gadha Ladan match', () => {
  it('requires the ace of spades as the first lead', () => {
    const started = startMatch(seated(), {
      hands: [
        ['2c', '3d'],
        ['4c', '5d'],
        ['As', '6d', '7h'],
        ['8c', '9d'],
      ],
    });
    expect(started.ok).toBe(true);
    const state = started.state;
    expect(state.phase).toBe('playing');
    expect(state.deal?.turn).toBe(2);
    expect(state.deal?.mustLeadAce).toBe(true);
    expect(state.config.turnTimeMs).toBe(20_000);

    const rejected = playMatchCard(state, 2, '6d');
    expect(rejected.ok).toBe(false);

    const opened = mustPlay(state, 2, 'As');
    expect(opened.deal?.mustLeadAce).toBe(false);
    expect(opened.deal?.leadSuit).toBe('s');
    expect(opened.deal?.plays.map((play) => play.card)).toEqual(['As']);
    expect(opened.deal?.turn).toBe(3);
  });

  it('ends the round on a thulla and the highest led-suit card picks up the pile', () => {
    let state = startMatch(seated(), {
      openingAce: false,
      leader: 0,
      hands: [
        ['9c', '2d'],
        ['Qc', '3d'],
        ['Ah', '4d'],
        ['5c', '6d'],
      ],
    }).state;
    state = mustPlay(state, 0, '9c');
    state = mustPlay(state, 1, 'Qc');
    state = mustPlay(state, 2, 'Ah');

    expect(state.deal?.lastRound?.kind).toBe('thulla');
    expect(state.deal?.lastRound?.winnerSeat).toBe(1);
    expect(state.deal?.lastRound?.thullaSeat).toBe(2);
    expect(sorted(state.deal?.lastRound?.pile ?? [])).toEqual(['9c', 'Ah', 'Qc']);
    expect(state.deal?.turn).toBe(1);
    expect(sorted(state.deal?.seats[1]?.hand ?? [])).toEqual(['3d', '9c', 'Ah', 'Qc']);
    expect(state.deal?.seats[3]?.hand).toEqual(['5c', '6d']);
    expect(state.deal?.discarded).toEqual([]);
    expect(state.phase).toBe('playing');
  });

  it('discards the pile when everyone follows suit', () => {
    let state = startMatch(seated(), {
      openingAce: false,
      leader: 0,
      hands: [
        ['2s', '3d'],
        ['5s', '4d'],
        ['Ks', '6d'],
        ['9s', '7d'],
      ],
    }).state;
    state = mustPlay(state, 0, '2s');
    state = mustPlay(state, 1, '5s');
    state = mustPlay(state, 2, 'Ks');
    state = mustPlay(state, 3, '9s');

    expect(state.deal?.lastRound?.kind).toBe('discard');
    expect(state.deal?.lastRound?.winnerSeat).toBe(2);
    expect(sorted(state.deal?.discarded ?? [])).toEqual(['2s', '5s', '9s', 'Ks']);
    expect(state.deal?.turn).toBe(2);
    expect(state.deal?.round).toBe(2);
    expect(state.deal?.plays).toEqual([]);
  });

  it('names the last player still holding cards as the Gadha', () => {
    let state = startMatch(seated(), {
      openingAce: false,
      leader: 0,
      hands: [['2s'], ['3s'], ['4s'], ['5s', '2h']],
    }).state;
    state = mustPlay(state, 0, '2s');
    state = mustPlay(state, 1, '3s');
    state = mustPlay(state, 2, '4s');
    state = mustPlay(state, 3, '5s');

    expect(state.phase).toBe('finished');
    expect(state.deal?.noGadha).toBe(false);
    expect(state.deal?.gadhaSeat).toBe(3);
    expect(state.deal?.seats[3]?.hand).toEqual(['2h']);
    expect(state.deal?.seats[0]?.safe).toBe(true);
    expect(state.deal?.seats[1]?.safe).toBe(true);
    expect(state.deal?.seats[2]?.safe).toBe(true);
    expect(safeHumanIds(state)).toEqual(['u0', 'u1', 'u2']);
  });

  it('has no Gadha when all four hands empty on the same round', () => {
    let state = startMatch(seated(), {
      openingAce: false,
      leader: 0,
      hands: [['2s'], ['3s'], ['4s'], ['As']],
    }).state;
    state = mustPlay(state, 0, '2s');
    state = mustPlay(state, 1, '3s');
    state = mustPlay(state, 2, '4s');
    state = mustPlay(state, 3, 'As');

    expect(state.phase).toBe('finished');
    expect(state.deal?.noGadha).toBe(true);
    expect(state.deal?.gadhaSeat).toBeNull();
    expect(state.deal?.seats.every((seat) => seat.safe && seat.hand.length === 0)).toBe(true);
    expect(safeHumanIds(state)).toEqual(['u0', 'u1', 'u2', 'u3']);
  });

  it('deals 52 cards, 13 each, from a full deck', () => {
    const state = startMatch(seated(), { shuffle: (cards) => cards }).state;
    const all = state.deal?.seats.flatMap((seat) => seat.hand) ?? [];
    expect(all).toHaveLength(52);
    expect(new Set(all).size).toBe(52);
    expect(state.deal?.seats.every((seat) => seat.hand.length === 13)).toBe(true);
    expect(all).toEqual(fullDeck());
    const aceSeat = state.deal?.seats.findIndex((seat) => seat.hand.includes('As'));
    expect(state.deal?.turn).toBe(aceSeat);
  });

  it('gives mixed bots one of each difficulty', () => {
    expect(difficultyForBot('mixed', 0)).toBe('easy');
    expect(difficultyForBot('mixed', 1)).toBe('medium');
    expect(difficultyForBot('mixed', 2)).toBe('hard');
    expect(difficultyForBot('hard', 1)).toBe('hard');
  });
});
