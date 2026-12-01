import { cardSuit, highestCard, lowestCard, rankValue } from './cards.js';
import { legalCards } from './rules.js';
import { SUITS, type Card, type GadhaState, type Suit } from './types.js';

function pick(cards: readonly Card[], rng: () => number): Card {
  const index = Math.min(cards.length - 1, Math.floor(rng() * cards.length));
  return cards[index]!;
}

function unseenOfSuit(state: GadhaState, seat: number, suit: Suit): number {
  const known = new Set<Card>([
    ...state.seats[seat]!.hand,
    ...state.plays.map((play) => play.card),
    ...state.discarded,
  ]);
  let left = 0;
  for (const rank of ['2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K', 'A']) {
    const card = `${rank}${suit}` as Card;
    if (!known.has(card)) left += 1;
  }
  return left;
}

function laterSeats(state: GadhaState): number[] {
  return state.roundSeats.slice(state.plays.length + 1);
}

function leadHard(state: GadhaState, seat: number, legal: readonly Card[]): Card {
  const others = state.seats.filter((other) => other.seat !== seat && other.hand.length > 0);
  let bestSuit: Suit | null = null;
  let bestCount = -1;
  for (const suit of SUITS) {
    const mine = legal.filter((card) => cardSuit(card) === suit);
    if (mine.length === 0) continue;
    const dead = others.length > 0 && others.every((other) => other.voids.includes(suit));
    if (dead) continue;
    if (mine.length > bestCount) {
      bestCount = mine.length;
      bestSuit = suit;
    }
  }
  const pool = bestSuit ? legal.filter((card) => cardSuit(card) === bestSuit) : legal;
  return lowestCard(pool);
}

/**
 * Easy plays a random legal card.
 * Medium sheds: lowest card when it must follow or lead, highest card on a thulla.
 * Hard counts voids and remaining cards of the led suit.
 */
export function chooseBotCard(state: GadhaState, seat: number, rng: () => number = Math.random): Card {
  const legal = legalCards(state, seat);
  if (legal.length === 0) throw new Error('No legal card');
  const difficulty = state.seats[seat]?.difficulty ?? 'easy';
  if (difficulty === 'easy' || state.mustLeadAce) return state.mustLeadAce ? legal[0]! : pick(legal, rng);

  const leading = state.plays.length === 0;
  if (leading) {
    return difficulty === 'medium' ? lowestCard(legal) : leadHard(state, seat, legal);
  }

  const lead = state.leadSuit!;
  const follow = legal.filter((card) => cardSuit(card) === lead);
  if (follow.length === 0) return highestCard(legal);

  if (difficulty === 'medium') return lowestCard(follow);

  const lastToPlay = state.plays.length + 1 >= state.roundSeats.length;
  if (lastToPlay) return highestCard(follow);

  const later = laterSeats(state);
  const forcedThulla =
    unseenOfSuit(state, seat, lead) === 0 || later.some((other) => state.seats[other]!.voids.includes(lead));
  if (forcedThulla) return lowestCard(follow);

  const ledPlays = state.plays.filter((play) => cardSuit(play.card) === lead).map((play) => play.card);
  const currentHigh = highestCard(ledPlays);
  const beaters = follow.filter((card) => rankValue(card) > rankValue(currentHigh));
  if (beaters.length > 0) return lowestCard(beaters);
  return highestCard(follow);
}
