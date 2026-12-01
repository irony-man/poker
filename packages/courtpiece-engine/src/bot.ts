import { SUITS, type Card, type Suit } from './cards.js';
import { legalCards, partnerOf, teamOf, trickWinner } from './rules.js';
import type { BotDifficulty, CourtpieceState, TrickPlay } from './types.js';

export interface BotOpts {
  /** Overrides the seat / table difficulty. */
  difficulty?: BotDifficulty;
  /** Injectable RNG in [0, 1) for tests. */
  random?: () => number;
}

export type BotAction =
  | { type: 'set_trump'; suit: Suit }
  | { type: 'play'; card: Card }
  | { type: 'none' };

function suitStrength(hand: Card[], suit: Suit): number {
  const ofSuit = hand.filter((c) => c.suit === suit);
  if (ofSuit.length === 0) return -1;
  return ofSuit.length * 20 + ofSuit.reduce((n, c) => n + c.rank, 0);
}

function lowestCard(cards: Card[]): Card {
  return [...cards].sort((a, b) => a.rank - b.rank || a.suit.localeCompare(b.suit))[0]!;
}

function highestCard(cards: Card[]): Card {
  return [...cards].sort((a, b) => b.rank - a.rank || a.suit.localeCompare(b.suit))[0]!;
}

/** Prefer dumping non-trump, then lowest rank. */
function dumpCard(cards: Card[], trump: Suit): Card {
  const nonTrump = cards.filter((c) => c.suit !== trump);
  return lowestCard(nonTrump.length > 0 ? nonTrump : cards);
}

function chooseLead(hand: Card[], trump: Suit): Card {
  const nonTrumpSuits = SUITS.filter((s) => s !== trump);
  let bestSuit: Suit | null = null;
  let bestScore = -1;
  for (const suit of nonTrumpSuits) {
    const score = suitStrength(hand, suit);
    if (score > bestScore) {
      bestScore = score;
      bestSuit = suit;
    }
  }
  // Lead trump only when it is clearly the strongest holding (or only suit left).
  const trumpScore = suitStrength(hand, trump);
  if (bestSuit == null || trumpScore > bestScore + 40) {
    const trumpCards = hand.filter((c) => c.suit === trump);
    if (trumpCards.length > 0) return highestCard(trumpCards);
  }
  const leadSuit = bestSuit ?? trump;
  const ofSuit = hand.filter((c) => c.suit === leadSuit);
  return highestCard(ofSuit.length > 0 ? ofSuit : hand);
}

/**
 * Prefer longest/strongest suit for trump.
 * Play: win cheapest if possible; duck under partner; otherwise dump low.
 */
export function botDifficultyFor(state: CourtpieceState, seat: number): BotDifficulty {
  return state.seats[seat]?.botDifficulty ?? state.config.botDifficulty ?? 'medium';
}

export function chooseBotAction(state: CourtpieceState, opts: BotOpts = {}): BotAction {
  if (state.toAct == null) return { type: 'none' };
  const difficulty = opts.difficulty ?? botDifficultyFor(state, state.toAct);
  if (difficulty === 'easy') return chooseEasy(state, opts.random ?? Math.random);
  if (difficulty === 'hard') return chooseHard(state);
  return chooseMedium(state);
}

/** Easy: calls trump from a random card, plays a random legal card half the time. */
function chooseEasy(state: CourtpieceState, random: () => number): BotAction {
  const seat = state.toAct!;
  const hand = state.seats[seat]?.hand ?? [];
  if (state.phase === 'choosing_trump') {
    if (hand.length === 0) return { type: 'set_trump', suit: 's' };
    const pick = hand[Math.floor(random() * hand.length)]!;
    return { type: 'set_trump', suit: pick.suit };
  }
  if (state.phase !== 'playing') return { type: 'none' };
  const legal = legalCards(state, seat);
  if (legal.length === 0) return { type: 'none' };
  if (random() < 0.5) return { type: 'play', card: legal[Math.floor(random() * legal.length)]! };
  return { type: 'play', card: lowestCard(legal) };
}

function cardKey(c: Card): string {
  return `${c.rank}${c.suit}`;
}

/** Cards already seen this deal (completed tricks + the trick on the table). */
function seenCards(state: CourtpieceState): Set<string> {
  const seen = new Set<string>();
  for (const t of state.trickLog ?? []) for (const p of t.plays) seen.add(cardKey(p.card));
  for (const p of state.currentTrick) seen.add(cardKey(p.card));
  return seen;
}

/** True when no unseen card outside `hand` outranks `card` in its suit. */
function isMaster(card: Card, hand: Card[], seen: Set<string>): boolean {
  const mine = new Set(hand.map(cardKey));
  for (let r = card.rank + 1; r <= 14; r++) {
    const k = `${r}${card.suit}`;
    if (!seen.has(k) && !mine.has(k)) return false;
  }
  return true;
}

/** Hard: remembers played cards, cashes masters, protects partner, breaks Double Sir streaks. */
function chooseHard(state: CourtpieceState): BotAction {
  const seat = state.toAct!;
  const hand = state.seats[seat]?.hand ?? [];
  if (state.phase === 'choosing_trump') {
    let best: Suit = 's';
    let bestScore = -1;
    for (const suit of SUITS) {
      const ofSuit = hand.filter((c) => c.suit === suit);
      const honours = ofSuit.filter((c) => c.rank >= 11).length;
      const score = ofSuit.length * 30 + honours * 15 + ofSuit.reduce((n, c) => n + c.rank, 0);
      if (score > bestScore) {
        bestScore = score;
        best = suit;
      }
    }
    return { type: 'set_trump', suit: best };
  }
  if (state.phase !== 'playing') return { type: 'none' };
  const legal = legalCards(state, seat);
  if (legal.length === 0) return { type: 'none' };
  const trump = state.trump!;
  const seen = seenCards(state);

  if (state.currentTrick.length === 0) {
    const masters = legal.filter((c) => c.suit !== trump && isMaster(c, hand, seen));
    if (masters.length > 0) return { type: 'play', card: highestCard(masters) };
    const trumps = legal.filter((c) => c.suit === trump);
    const trumpsOut = 13 - trumps.length - [...seen].filter((k) => k.endsWith(trump)).length;
    if (trumps.length >= 4 && trumpsOut > 0) return { type: 'play', card: highestCard(trumps) };
    // Lead low from the longest side suit to keep honours back.
    const side = legal.filter((c) => c.suit !== trump);
    if (side.length > 0) {
      const bySuit = new Map<Suit, Card[]>();
      for (const c of side) bySuit.set(c.suit, [...(bySuit.get(c.suit) ?? []), c]);
      const longest = [...bySuit.values()].sort((a, b) => b.length - a.length)[0]!;
      return { type: 'play', card: lowestCard(longest) };
    }
    return { type: 'play', card: lowestCard(legal) };
  }

  const partner = partnerOf(seat);
  const currentWinner = trickWinner(state.currentTrick, trump);
  const partnerWinning = currentWinner === partner;
  const lastToAct = state.currentTrick.length === 3;
  const winning: Card[] = [];
  for (const card of legal) {
    const trial: TrickPlay[] = [...state.currentTrick, { seat, card }];
    if (trickWinner(trial, trump) === seat) winning.push(card);
  }

  if (partnerWinning) {
    const partnerCard = state.currentTrick.find((p) => p.seat === partner)!.card;
    const safe = lastToAct || isMaster(partnerCard, hand, seen) || partnerCard.suit === trump;
    if (safe || winning.length === 0) return { type: 'play', card: dumpCard(legal, trump) };
  }

  if (winning.length > 0) {
    // Double Sir: an opponent one trick from collecting a big pile — win at any cost.
    const opponentStreak =
      state.config.rulesVariant === 'double_sir' &&
      state.streakSeat != null &&
      teamOf(state.streakSeat) !== teamOf(seat) &&
      state.pile >= 1;
    if (opponentStreak || lastToAct) return { type: 'play', card: lowestCard(winning) };
    // Not last: prefer a winner that can't be overtaken by the unseen cards.
    const solid = winning.filter((c) => c.suit === trump || isMaster(c, hand, seen));
    return { type: 'play', card: lowestCard(solid.length > 0 ? solid : winning) };
  }
  return { type: 'play', card: dumpCard(legal, trump) };
}

/** Medium (default): longest suit for trump, win cheaply, duck under partner. */
function chooseMedium(state: CourtpieceState): BotAction {
  const seat = state.toAct!;
  const hand = state.seats[seat]?.hand ?? [];

  if (state.phase === 'choosing_trump') {
    let best: Suit = 's';
    let bestScore = -1;
    for (const suit of SUITS) {
      const score = suitStrength(hand, suit);
      if (score > bestScore) {
        bestScore = score;
        best = suit;
      }
    }
    return { type: 'set_trump', suit: best };
  }

  if (state.phase !== 'playing') return { type: 'none' };
  const legal = legalCards(state, seat);
  if (legal.length === 0) return { type: 'none' };
  const trump = state.trump!;

  if (state.currentTrick.length === 0) {
    return { type: 'play', card: chooseLead(legal, trump) };
  }

  const partner = partnerOf(seat);
  const partnerWinning =
    state.currentTrick.length > 0 &&
    trickWinner(state.currentTrick, trump) === partner &&
    teamOf(partner) === teamOf(seat);

  const winningPlays: Card[] = [];
  for (const card of legal) {
    const trial: TrickPlay[] = [...state.currentTrick, { seat, card }];
    if (trickWinner(trial, trump) === seat) winningPlays.push(card);
  }

  if (winningPlays.length > 0 && !partnerWinning) {
    // Cheapest card that still takes the trick
    return { type: 'play', card: lowestCard(winningPlays) };
  }

  if (partnerWinning) {
    return { type: 'play', card: dumpCard(legal, trump) };
  }

  // Cannot win (or would rather not) — dump lowest, prefer non-trump
  return { type: 'play', card: dumpCard(legal, trump) };
}
