import {
  committedChipsBySeat,
  isBotUserId,
  personalityForBot,
  type HandResultPayload,
} from '@poker/engine';
import {
  attributeBotVsHumans,
  resolveAnalyticsPersonaId,
  type BotHandResult,
  type BotPersona,
} from './bot-personas.js';

export const GAME_COMPLETE_HAND_ID = '__game_complete__';

export interface HistoryHandRow {
  tableId: string;
  handId: string;
  startedAt: number;
  endedAt: number | null;
  isPrivate: boolean;
  buyIn: number;
  result: unknown;
}

export interface PlayerNet {
  userId: string;
  name: string;
  seat: number;
  net: number;
  stack: number | null;
}

function asResult(raw: unknown): HandResultPayload | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      return asResult(JSON.parse(raw) as unknown);
    } catch {
      return null;
    }
  }
  if (typeof raw !== 'object') return null;
  return raw as HandResultPayload;
}

function awardedBySeat(result: HandResultPayload): Map<number, number> {
  const awarded = new Map<number, number>();
  for (const winner of result.winners ?? []) {
    if (!winner || typeof winner.seat !== 'number') continue;
    const amount = typeof winner.amount === 'number' ? winner.amount : 0;
    awarded.set(winner.seat, (awarded.get(winner.seat) ?? 0) + amount);
  }
  return awarded;
}

export function playerNetsFromBets(result: HandResultPayload): PlayerNet[] {
  const committed = committedChipsBySeat(result);
  const awarded = awardedBySeat(result);
  const out: PlayerNet[] = [];
  for (const player of result.players ?? []) {
    if (!player?.userId || typeof player.seat !== 'number') continue;
    out.push({
      userId: player.userId,
      name: typeof player.name === 'string' && player.name.trim() ? player.name : player.userId,
      seat: player.seat,
      net: (awarded.get(player.seat) ?? 0) - (committed.get(player.seat) ?? 0),
      stack: typeof player.stack === 'number' ? player.stack : null,
    });
  }
  return out;
}

export function playerNetsFromStacks(
  result: HandResultPayload,
  previousStacks: ReadonlyMap<string, number>,
  buyIn: number,
): PlayerNet[] {
  const out: PlayerNet[] = [];
  for (const player of result.players ?? []) {
    if (!player?.userId || typeof player.seat !== 'number') continue;
    const stack = typeof player.stack === 'number' ? player.stack : null;
    if (stack === null) continue;
    const previous = previousStacks.get(player.userId);
    const start = previous ?? (buyIn > 0 ? buyIn : null);
    if (start === null) continue;
    out.push({
      userId: player.userId,
      name: typeof player.name === 'string' && player.name.trim() ? player.name : player.userId,
      seat: player.seat,
      net: stack - start,
      stack,
    });
  }
  return out;
}

export function stacksFromResult(result: HandResultPayload): Map<string, number> {
  const stacks = new Map<string, number>();
  for (const player of result.players ?? []) {
    if (!player?.userId || typeof player.stack !== 'number') continue;
    stacks.set(player.userId, player.stack);
  }
  return stacks;
}

export function historyHandHasBets(result: HandResultPayload): boolean {
  return Array.isArray(result.actions) && result.actions.length > 0;
}

export function botHandFromHistory(
  row: HistoryHandRow,
  personas: readonly BotPersona[],
  previousStacks: ReadonlyMap<string, number>,
): { hand: BotHandResult | null; stacks: Map<string, number> } {
  const result = asResult(row.result);
  if (!result || row.handId === GAME_COMPLETE_HAND_ID) {
    return { hand: null, stacks: new Map(previousStacks) };
  }
  if ((result as { gameComplete?: unknown }).gameComplete) {
    return { hand: null, stacks: new Map(previousStacks) };
  }

  const players = historyHandHasBets(result)
    ? playerNetsFromBets(result)
    : playerNetsFromStacks(result, previousStacks, row.buyIn);
  const stacks = stacksFromResult(result);
  if (players.length === 0) return { hand: null, stacks };

  const vsHumans = attributeBotVsHumans(players);
  const bots = players
    .filter((player) => isBotUserId(player.userId))
    .map((player) => ({
      personaId: resolveAnalyticsPersonaId(player.userId, player.name, personas),
      userId: player.userId,
      name: player.name,
      personality: personalityForBot(player.userId, player.name).id,
      net: player.net,
      vsHumans: vsHumans.get(player.userId) ?? 0,
    }))
    .filter((bot): bot is typeof bot & { personaId: string } => Boolean(bot.personaId));
  if (bots.length === 0) return { hand: null, stacks };

  return {
    hand: {
      tableId: row.tableId,
      handId: row.handId,
      isPrivate: row.isPrivate,
      matchmade: !row.isPrivate,
      bots,
      at: row.endedAt ?? row.startedAt,
    },
    stacks,
  };
}

export function botHandsFromHistory(
  rows: readonly HistoryHandRow[],
  personas: readonly BotPersona[],
): BotHandResult[] {
  const ordered = [...rows].sort((a, b) => {
    if (a.tableId !== b.tableId) return a.tableId.localeCompare(b.tableId);
    return a.startedAt - b.startedAt;
  });
  const stacksByTable = new Map<string, Map<string, number>>();
  const out: BotHandResult[] = [];
  for (const row of ordered) {
    const previous = stacksByTable.get(row.tableId) ?? new Map<string, number>();
    const converted = botHandFromHistory(row, personas, previous);
    stacksByTable.set(row.tableId, converted.stacks.size > 0 ? converted.stacks : previous);
    if (converted.hand) out.push(converted.hand);
  }
  return out;
}
