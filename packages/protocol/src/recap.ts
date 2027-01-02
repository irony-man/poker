import { z } from 'zod';

/** Minimum hands in a calendar year before the story UI unlocks. */
export const RECAP_MIN_HANDS = 10;

export const RecapOpponentSplitSchema = z.object({
  tables: z.number().int().nonnegative(),
  hands: z.number().int().nonnegative(),
  handsWon: z.number().int().nonnegative(),
});

export const RecapRivalSchema = z.object({
  name: z.string().min(1).max(64),
  hands: z.number().int().positive(),
});

export const RecapBusiestMonthSchema = z.object({
  /** 1–12 (UTC). */
  month: z.number().int().min(1).max(12),
  hands: z.number().int().positive(),
});

export const RecapYearPayloadSchema = z.object({
  year: z.number().int(),
  username: z.string().min(1).max(32),
  name: z.string().min(1).max(64),
  avatarId: z.number().int().nonnegative(),
  avatarUrl: z.string().nullable(),
  hands: z.number().int().nonnegative(),
  tables: z.number().int().nonnegative(),
  handsWon: z.number().int().nonnegative(),
  /** Win rate as a 0–1 fraction of hands won. */
  winRate: z.number().min(0).max(1),
  netChips: z.number(),
  biggestPot: z.number().nonnegative(),
  biggestPotTableName: z.string().nullable(),
  bestHandName: z.string().nullable(),
  vsBots: RecapOpponentSplitSchema,
  vsPlayers: RecapOpponentSplitSchema,
  rival: RecapRivalSchema.nullable(),
  busiestMonth: RecapBusiestMonthSchema.nullable(),
  /** False when the year hand scan hit the server budget. */
  complete: z.boolean(),
  trophyCount: z.number().int().nonnegative().default(0),
  favouriteTable: z.string().nullable().default(null),
  title: z.string().max(48).default('The River King'),
});

export const RecapBanterResponseSchema = z.object({
  text: z.string().min(1).max(800),
  source: z.enum(['llm', 'template']),
  cached: z.boolean(),
});

export type RecapOpponentSplit = z.infer<typeof RecapOpponentSplitSchema>;
export type RecapRival = z.infer<typeof RecapRivalSchema>;
export type RecapBusiestMonth = z.infer<typeof RecapBusiestMonthSchema>;
export type RecapYearPayload = z.infer<typeof RecapYearPayloadSchema>;
export type RecapBanterResponse = z.infer<typeof RecapBanterResponseSchema>;

/** UTC calendar-year window: `[since, before)`. */
export function recapYearBounds(year: number): { since: number; before: number } {
  return {
    since: Date.UTC(year, 0, 1),
    before: Date.UTC(year + 1, 0, 1),
  };
}

/** Accepts years from 2020 through next calendar year. */
export function parseRecapYear(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : NaN;
  if (!Number.isInteger(n)) return null;
  const current = new Date().getUTCFullYear();
  if (n < 2020 || n > current + 1) return null;
  return n;
}
