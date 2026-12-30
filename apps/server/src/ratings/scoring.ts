import { isBotUserId } from '../bot.js';

export const MAX_HAND_WEIGHT = 0.05;
export const FULL_WEIGHT_BIG_BLINDS = 10;

export interface ScoredOutcome {
  opponentId: string;
  score: number;
  weight: number;
}

export type ScoredEvent = Map<string, ScoredOutcome[]>;

export interface HandPlayerNet {
  userId: string;
  net: number;
}

export interface ContestFinish {
  userId: string;
  place: number;
  /** Players sharing a tie key are scored as draws against each other. */
  tieKey?: string | null;
}

function push(event: ScoredEvent, userId: string, outcome: ScoredOutcome): void {
  const list = event.get(userId);
  if (list) list.push(outcome);
  else event.set(userId, [outcome]);
}

export function scoreContest(finishes: readonly ContestFinish[]): ScoredEvent {
  const event: ScoredEvent = new Map();
  const humans = finishes.filter((f) => f.userId && !isBotUserId(f.userId));
  if (humans.length < 2) return event;
  const weight = 1 / (humans.length - 1);
  for (const a of humans) {
    for (const b of humans) {
      if (a.userId === b.userId) continue;
      const tied = a.place === b.place || (a.tieKey != null && a.tieKey === b.tieKey);
      push(event, a.userId, {
        opponentId: b.userId,
        score: tied ? 0.5 : a.place < b.place ? 1 : 0,
        weight,
      });
    }
  }
  return event;
}

export function scoreHand(players: readonly HandPlayerNet[], bigBlind: number): ScoredEvent {
  const event: ScoredEvent = new Map();
  if (!(bigBlind > 0)) return event;
  const winners = players.filter((p) => p.net > 0);
  const losers = players.filter((p) => p.net < 0);
  const totalLost = losers.reduce((sum, p) => sum - p.net, 0);
  if (!(totalLost > 0)) return event;

  for (const winner of winners) {
    if (isBotUserId(winner.userId)) continue;
    for (const loser of losers) {
      if (isBotUserId(loser.userId)) continue;
      const exchanged = (winner.net * -loser.net) / totalLost;
      const share = Math.min(1, exchanged / bigBlind / FULL_WEIGHT_BIG_BLINDS);
      const weight = MAX_HAND_WEIGHT * share;
      if (!(weight > 0)) continue;
      push(event, winner.userId, { opponentId: loser.userId, score: 1, weight });
      push(event, loser.userId, { opponentId: winner.userId, score: 0, weight });
    }
  }

  for (const outcomes of event.values()) {
    const total = outcomes.reduce((sum, o) => sum + o.weight, 0);
    if (total > MAX_HAND_WEIGHT) {
      const scale = MAX_HAND_WEIGHT / total;
      for (const o of outcomes) o.weight *= scale;
    }
  }
  return event;
}
