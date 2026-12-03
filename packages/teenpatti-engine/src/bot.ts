import type { GameAction, HandState } from './game.js';
import { legal } from './game.js';
import { legalActions } from './match.js';
import { categoryStrength, rankHand } from './rank.js';
import type { BotDifficulty, SeatAction, TeenpattiState } from './types.js';

/**
 * Practice bots. They look at cards after a blind or two, pack weak seen hands,
 * and show once two players remain so a hand can finish.
 */
export function chooseBotAction(state: HandState, rng: () => number = Math.random): GameAction {
  if (state.phase === 'side-show-offer') {
    const seat = state.seats[state.toAct];
    if (!seat) return { type: 'respond-side-show', accept: false };
    const rank = rankHand(seat.cards);
    const pairOrBetter = categoryStrength(rank.category) >= categoryStrength('pair');
    const accept = pairOrBetter || (rank.kickers[0] === 14 && rng() < 0.45);
    return { type: 'respond-side-show', accept };
  }

  const options = legal(state);
  const seat = state.seats[state.toAct];
  if (!seat) return { type: 'pack' };

  const active = state.seats.filter((s) => s.status === 'active').length;

  if (!seat.seen) {
    if (active === 2 && options.show && (seat.blindActs >= 1 || rng() < 0.4)) return { type: 'show' };
    if (options.see && seat.blindActs >= 1 && rng() < 0.62) return { type: 'see' };
    if (options.see && rng() < 0.18) return { type: 'see' };
    if (options.raise && rng() < 0.12) return { type: 'raise' };
    if (options.chaal) return { type: 'chaal' };
    return { type: 'pack' };
  }

  const rank = rankHand(seat.cards);
  const strength = categoryStrength(rank.category);
  const pair = categoryStrength('pair');
  const color = categoryStrength('color');
  const high = categoryStrength('high-card');

  if (active === 2 && options.show) {
    if (strength >= pair || rng() < 0.55) return { type: 'show' };
    if (options.pack && rng() < 0.7) return { type: 'pack' };
    return { type: 'show' };
  }

  const weakHigh = strength <= high && (rank.kickers[0] ?? 0) < 12;
  if (weakHigh && options.pack && (state.stake > state.config.boot * 4 || rng() < 0.5)) {
    return { type: 'pack' };
  }

  if (options.sideShow && strength <= pair && rng() < 0.55) return { type: 'side-show' };
  if (strength <= pair && options.pack && state.pot > state.config.boot * active * 6 && rng() < 0.5) {
    return { type: 'pack' };
  }
  if (options.raise && strength >= color && rng() < 0.7) return { type: 'raise' };
  if (options.raise && strength === pair && rng() < 0.18) return { type: 'raise' };
  if (options.chaal) return { type: 'chaal' };
  if (options.show) return { type: 'show' };
  return { type: 'pack' };
}

/**
 * Table bot. Stays blind for a couple of bets, then looks.
 * Easy looks sooner and folds more. Hard keeps a medium hand in longer.
 */
export function chooseTeenpattiBot(
  state: TeenpattiState,
  seat: number,
  difficulty: BotDifficulty = 'medium',
  rng: () => number = Math.random,
): SeatAction {
  const options = legalActions(state, seat);
  const player = state.seats[seat];
  if (!player) return { type: 'pack' };

  if (options.answerSideshow) {
    const rank = rankHand(player.cards);
    const pairOrBetter = categoryStrength(rank.category) >= categoryStrength('pair');
    const aceHigh = rank.category === 'high-card' && (rank.kickers[0] ?? 0) === 14;
    if (difficulty === 'easy') return { type: 'sideshow_answer', accept: pairOrBetter };
    if (difficulty === 'hard') return { type: 'sideshow_answer', accept: pairOrBetter || aceHigh || rng() < 0.25 };
    return { type: 'sideshow_answer', accept: pairOrBetter || aceHigh };
  }

  const blindLimit = difficulty === 'easy' ? 1 : 2;
  if (!player.seen) {
    if (options.show && player.blindBets >= blindLimit && rng() < 0.35) return { type: 'show' };
    if (options.look && player.blindBets >= blindLimit) return { type: 'look' };
    if (options.blind) return { type: 'blind' };
    if (options.chaal) return { type: 'chaal' };
    return { type: 'pack' };
  }

  const rank = rankHand(player.cards);
  const strength = categoryStrength(rank.category);
  const pair = categoryStrength('pair');
  const color = categoryStrength('color');
  const weakHigh = strength <= categoryStrength('high-card') && (rank.kickers[0] ?? 0) < (difficulty === 'hard' ? 13 : 12);

  if (options.show && (strength >= pair || rng() < (difficulty === 'easy' ? 0.4 : 0.7))) return { type: 'show' };
  if (weakHigh && options.pack && (difficulty === 'easy' || state.stake > state.config.boot || rng() < 0.45)) {
    return { type: 'pack' };
  }
  if (options.sideshow && strength <= pair && difficulty !== 'easy' && rng() < (difficulty === 'hard' ? 0.55 : 0.35)) {
    return { type: 'sideshow' };
  }
  if (options.chaal && (strength >= color || !weakHigh)) return { type: 'chaal' };
  if (options.pack && strength < color && rng() < (difficulty === 'hard' ? 0.25 : 0.55)) return { type: 'pack' };
  if (options.chaal) return { type: 'chaal' };
  if (options.show) return { type: 'show' };
  if (options.blind) return { type: 'blind' };
  return { type: 'pack' };
}
