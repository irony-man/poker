import { describe, expect, it } from 'vitest';
import { chooseBotCard } from './bot.js';
import { beginDeal, createDeal, legalCards, playCard } from './rules.js';
import type { Card, GadhaState } from './types.js';

const NAMES = ['You', 'West Bot', 'North Bot', 'East Bot'] as const;

function mustPlay(state: GadhaState, seat: number, card: Card): GadhaState {
  const result = playCard(state, seat, card);
  if (!result.ok) throw new Error(result.error);
  return result.state;
}

function sorted(cards: readonly Card[]): string[] {
  return [...cards].sort();
}

describe('Gadha Ladan', () => {
  it('deals 52 cards, 13 each, and the ace of spades must lead', () => {
    const state = createDeal({ names: NAMES, botLevel: 'medium', rng: () => 0 });
    const all = state.seats.flatMap((seat) => seat.hand);
    expect(all).toHaveLength(52);
    expect(new Set(all).size).toBe(52);
    for (const seat of state.seats) expect(seat.hand).toHaveLength(13);

    const aceSeat = state.seats.findIndex((seat) => seat.hand.includes('As'));
    expect(state.turn).toBe(aceSeat);
    expect(state.mustLeadAce).toBe(true);
    const other = state.seats[aceSeat]!.hand.find((card) => card !== 'As')!;
    const rejected = playCard(state, aceSeat, other);
    expect(rejected.ok).toBe(false);
    expect(legalCards(state, aceSeat)).toEqual(['As']);

    const opened = mustPlay(state, aceSeat, 'As');
    expect(opened.mustLeadAce).toBe(false);
    expect(opened.leadSuit).toBe('s');
    expect(opened.plays.map((play) => play.card)).toEqual(['As']);
    expect(opened.seats[aceSeat]!.hand).not.toContain('As');
  });

  it('requires a follow of the led suit', () => {
    const state = beginDeal({
      names: NAMES,
      openingAce: false,
      leader: 0,
      hands: [
        ['9c', '2d'],
        ['Qc', '3d'],
        ['5c', 'Ah'],
        ['2c', '4d'],
      ],
    });
    const led = mustPlay(state, 0, '9c');
    expect(led.leadSuit).toBe('c');
    expect(led.turn).toBe(1);
    const offSuit = playCard(led, 1, '3d');
    expect(offSuit.ok).toBe(false);
    expect(legalCards(led, 1)).toEqual(['Qc']);
    const followed = mustPlay(led, 1, 'Qc');
    expect(followed.plays).toHaveLength(2);
    expect(followed.phase).toBe('playing');
  });

  it('ends the round on a thulla and gives the pile to the highest led-suit card', () => {
    let state = beginDeal({
      names: NAMES,
      openingAce: false,
      leader: 0,
      hands: [
        ['9c', '2d'],
        ['Qc', '3d'],
        ['Ah', '4d'],
        ['5c', '6d'],
      ],
    });
    state = mustPlay(state, 0, '9c');
    state = mustPlay(state, 1, 'Qc');
    const beforeEast = [...state.seats[3]!.hand];
    state = mustPlay(state, 2, 'Ah');

    expect(state.lastRound?.kind).toBe('thulla');
    expect(state.lastRound?.winnerSeat).toBe(1);
    expect(state.lastRound?.thullaSeat).toBe(2);
    expect(sorted(state.lastRound?.pile ?? [])).toEqual(['9c', 'Ah', 'Qc']);
    expect(state.seats[3]!.hand).toEqual(beforeEast);
    expect(state.plays).toEqual([]);
    expect(state.turn).toBe(1);
    expect(sorted(state.seats[1]!.hand)).toEqual(['3d', '9c', 'Ah', 'Qc']);
    expect(state.seats[0]!.hand).toEqual(['2d']);
    expect(state.seats[2]!.hand).toEqual(['4d']);
    expect(state.seats[2]!.voids).toContain('c');
    expect(state.discarded).toEqual([]);
    expect(state.thullaCount).toBe(1);
  });

  it('discards the pile when everyone follows, and the highest led card leads', () => {
    let state = beginDeal({
      names: NAMES,
      openingAce: false,
      leader: 0,
      hands: [
        ['2s', '3d'],
        ['5s', '4d'],
        ['Ks', '6d'],
        ['9s', '7d'],
      ],
    });
    state = mustPlay(state, 0, '2s');
    state = mustPlay(state, 1, '5s');
    state = mustPlay(state, 2, 'Ks');
    state = mustPlay(state, 3, '9s');

    expect(state.lastRound?.kind).toBe('discard');
    expect(state.lastRound?.winnerSeat).toBe(2);
    expect(sorted(state.discarded)).toEqual(['2s', '5s', '9s', 'Ks']);
    for (const seat of state.seats) {
      expect(seat.hand.some((card) => card.endsWith('s'))).toBe(false);
    }
    expect(state.turn).toBe(2);
    expect(state.round).toBe(2);
    expect(state.plays).toEqual([]);
    expect(state.seats[2]!.cardsPickedUp).toBe(0);
  });

  it('skips a player who is already safe', () => {
    const state = beginDeal({
      names: NAMES,
      openingAce: false,
      leader: 0,
      hands: [
        ['2h', '3c'],
        [],
        ['4h', '5c'],
        ['6h', '7c'],
      ],
    });
    expect(state.seats[1]!.safe).toBe(true);
    expect(state.roundSeats).toEqual([0, 2, 3]);
    const led = mustPlay(state, 0, '2h');
    expect(led.turn).toBe(2);
    expect(led.plays.map((play) => play.seat)).toEqual([0]);
  });

  it('names the last player still holding cards as the Gadha', () => {
    let state = beginDeal({
      names: NAMES,
      openingAce: false,
      leader: 0,
      hands: [
        ['2s'],
        ['3s'],
        ['4s'],
        ['5s', '2h'],
      ],
    });
    state = mustPlay(state, 0, '2s');
    state = mustPlay(state, 1, '3s');
    state = mustPlay(state, 2, '4s');
    state = mustPlay(state, 3, '5s');

    expect(state.phase).toBe('finished');
    expect(state.noGadha).toBe(false);
    expect(state.gadhaSeat).toBe(3);
    expect(state.seats[3]!.hand).toEqual(['2h']);
    expect(state.seats[0]!.safe).toBe(true);
    expect(state.seats[1]!.safe).toBe(true);
    expect(state.seats[2]!.safe).toBe(true);
    expect(state.turn).toBeNull();
  });

  it('has no Gadha when every hand empties on the same round', () => {
    let state = beginDeal({
      names: NAMES,
      openingAce: false,
      leader: 0,
      hands: [['2s'], ['3s'], ['4s'], ['As']],
    });
    state = mustPlay(state, 0, '2s');
    state = mustPlay(state, 1, '3s');
    state = mustPlay(state, 2, '4s');
    state = mustPlay(state, 3, 'As');

    expect(state.phase).toBe('finished');
    expect(state.noGadha).toBe(true);
    expect(state.gadhaSeat).toBeNull();
    expect(state.seats.every((seat) => seat.safe && seat.hand.length === 0)).toBe(true);
    expect(state.seats.map((seat) => seat.safePlace)).toEqual([1, 2, 3, 4]);
  });

  it('gives Medium and Hard different cards in the same spot', () => {
    const hands = [
      ['Kh'],
      ['2h', 'Ah', '5h'],
      ['3h'],
      ['4h'],
    ] as const;
    const medium = mustPlay(
      beginDeal({
        names: NAMES,
        openingAce: false,
        leader: 0,
        difficulties: [null, 'medium', 'medium', 'medium'],
        hands,
      }),
      0,
      'Kh',
    );
    const hard = mustPlay(
      beginDeal({
        names: NAMES,
        openingAce: false,
        leader: 0,
        difficulties: [null, 'hard', 'hard', 'hard'],
        hands,
      }),
      0,
      'Kh',
    );
    expect(chooseBotCard(medium, 1)).toBe('2h');
    expect(chooseBotCard(hard, 1)).toBe('Ah');

    const mixed = createDeal({ names: NAMES, humanSeat: 0, botLevel: 'mixed', rng: () => 0 });
    expect(mixed.seats[0]!.isBot).toBe(false);
    expect(mixed.seats[1]!.difficulty).toBe('easy');
    expect(mixed.seats[2]!.difficulty).toBe('medium');
    expect(mixed.seats[3]!.difficulty).toBe('hard');
    expect(mixed.seats.slice(1).every((seat) => seat.isBot && seat.name.includes('Bot'))).toBe(true);
  });
});
