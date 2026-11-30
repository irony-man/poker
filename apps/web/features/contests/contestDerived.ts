import type { ContestHandSummary } from '@poker/protocol';

export type StackPoint = { userId: string; name: string; stack: number };

export type HandStacks = { handNumber: number; players: StackPoint[] };

export type Elimination = {
  userId: string;
  name: string;
  handNumber: number;
  byName: string | null;
};

function parsedResult(raw: ContestHandSummary['resultJson']): {
  players?: { userId?: unknown; name?: unknown; stack?: unknown }[];
} | null {
  if (raw == null) return null;
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as { players?: { userId?: unknown; name?: unknown; stack?: unknown }[] };
    } catch {
      return null;
    }
  }
  return raw as { players?: { userId?: unknown; name?: unknown; stack?: unknown }[] };
}

/** Stack after each finished hand, oldest first. Skips hands that did not store stacks. */
export function contestStackSeries(hands: ContestHandSummary[]): HandStacks[] {
  const ordered = [...hands].sort((a, b) => a.handNumber - b.handNumber);
  const series: HandStacks[] = [];
  for (const hand of ordered) {
    const players = parsedResult(hand.resultJson)?.players;
    if (!Array.isArray(players)) continue;
    const points: StackPoint[] = [];
    for (const player of players) {
      if (typeof player?.userId !== 'string' || typeof player.stack !== 'number') continue;
      const name = typeof player.name === 'string' && player.name ? player.name : 'Player';
      points.push({ userId: player.userId, name, stack: player.stack });
    }
    if (points.length > 0) series.push({ handNumber: hand.handNumber, players: points });
  }
  return series;
}

/** Knockout busts: a player whose stack hits 0. `byName` is the sole winner of that hand, when there is one. */
export function contestEliminations(hands: ContestHandSummary[]): Elimination[] {
  const series = contestStackSeries(hands);
  const byHand = new Map(hands.map((hand) => [hand.handNumber, hand]));
  const last = new Map<string, number>();
  const out: Elimination[] = [];
  const seen = new Set<string>();
  for (const row of series) {
    for (const player of row.players) {
      const prev = last.get(player.userId);
      last.set(player.userId, player.stack);
      if (seen.has(player.userId)) continue;
      if (player.stack > 0) continue;
      if (prev == null || prev <= 0) continue;
      seen.add(player.userId);
      const winners = byHand.get(row.handNumber)?.winners ?? [];
      const names = [...new Set(winners.map((winner) => winner.name).filter(Boolean))];
      out.push({
        userId: player.userId,
        name: player.name,
        handNumber: row.handNumber,
        byName: names.length === 1 ? names[0]! : null,
      });
    }
  }
  return out;
}

export function contestDuration(startedAt: number | null, completedAt: number | null): string | null {
  if (startedAt == null || completedAt == null || completedAt < startedAt) return null;
  const mins = Math.round((completedAt - startedAt) / 60_000);
  if (mins < 1) return 'Under a minute';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  const rest = mins % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}
