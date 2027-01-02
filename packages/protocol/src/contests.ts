import { z } from 'zod';

/**
 * Contest play mode:
 * - `rounds`: fixed hand count, equal start stacks, no top-ups; chip leader wins.
 * - `chips`: knockout freezeout — equal start stacks, no top-ups; last player with chips wins.
 *
 * New contests are paid: `entryFee` is debited from each entrant's wallet on registration.
 * Finish awards podium Whuffies only; entry chips are not returned as prizes.
 * Contests saved before paid entries have `entryFee` 0.
 */
export const ContestModeSchema = z.enum(['rounds', 'chips']);
export type ContestMode = z.infer<typeof ContestModeSchema>;

export const ContestStatusSchema = z.enum([
  'registering',
  'running',
  'completed',
  'cancelled',
]);
export type ContestStatus = z.infer<typeof ContestStatusSchema>;

/** Blind level schedule entry (advanced between hands only). */
export interface BlindLevel {
  smallBlind: number;
  bigBlind: number;
  /** Hands at this level before advancing (minimum 1). */
  durationHands: number;
}

/**
 * Contest blind schedule: a single level, so the configured blinds stay fixed for the whole contest.
 */
export function buildBlindSchedule(smallBlind: number, bigBlind: number): BlindLevel[] {
  return [{ smallBlind, bigBlind, durationHands: 1 }];
}

export const ContestEntrantSchema = z.object({
  userId: z.string(),
  name: z.string(),
  isBot: z.boolean().optional(),
  registeredAt: z.number(),
  /** Profile picture preset, when the player has an account. */
  avatarId: z.number().int().optional(),
  /** Custom profile photo URL, when the player uploaded one. */
  avatarUrl: z.string().nullable().optional(),
});
export type ContestEntrant = z.infer<typeof ContestEntrantSchema>;

/** Friend who was invited but has not registered yet. */
export const ContestPendingInviteSchema = z.object({
  userId: z.string(),
  name: z.string(),
  invitedAt: z.number(),
});
export type ContestPendingInvite = z.infer<typeof ContestPendingInviteSchema>;

export const ContestPlacementSchema = z.object({
  userId: z.string(),
  name: z.string(),
  place: z.number().int().positive(),
  /** Whuffies (rating) awarded for finishing this contest (0 if none). */
  prizeWhuffies: z.number().int().nonnegative().optional(),
  /** Wallet chips won from a contest pot. Always 0: contests award Whuffies only. */
  prizeChips: z.number().int().nonnegative().optional(),
  /** Skill rating before and after this contest, when it was rated. */
  ratingBefore: z.number().int().optional(),
  ratingAfter: z.number().int().optional(),
});
export type ContestPlacement = z.infer<typeof ContestPlacementSchema>;

/**
 * Fallback Whuffies shown for a completed contest when a placement has no stored award.
 * Live payouts use `contestWhuffieForPlace`. Cancelled contests award nothing.
 */
export const CONTEST_COMPLETION_WHUFFIES = 0;

/** One finished hand in a contest, for the contest page's hand list. */
export interface ContestHandSummary {
  id: string;
  /** 1-based, in play order across the contest. */
  handNumber: number;
  startedAt: number | null;
  endedAt: number | null;
  winners: { name: string; amount: number; handName: string | null }[];
  /** Public- or owner-redacted hand payload (hole cards only when revealed / viewer). */
  resultJson?: string | Record<string, unknown>;
}

export const ContestBlindInfoSchema = z.object({
  levelIndex: z.number().int().nonnegative(),
  smallBlind: z.number().int().positive(),
  bigBlind: z.number().int().positive(),
  handsAtLevel: z.number().int().nonnegative(),
  handsUntilNext: z.number().int().nonnegative(),
});
export type ContestBlindInfo = z.infer<typeof ContestBlindInfoSchema>;

export const ContestPlayerAssignmentSchema = z.object({
  userId: z.string(),
  tableId: z.string().nullable(),
  matchId: z.string().nullable(),
  eliminated: z.boolean(),
  place: z.number().int().positive().nullable(),
});
export type ContestPlayerAssignment = z.infer<typeof ContestPlayerAssignmentSchema>;

export const ContestViewSchema = z.object({
  id: z.string(),
  inviteCode: z.string(),
  name: z.string(),
  mode: ContestModeSchema,
  status: ContestStatusSchema,
  hostUserId: z.string(),
  fieldSize: z.number().int().positive(),
  startingStack: z.number().int().positive(),
  smallBlind: z.number().int().positive(),
  bigBlind: z.number().int().positive(),
  turnTimeMs: z.number().int().positive(),
  /** Wallet chips each entrant pays to register; 0 only for contests created before paid entries. */
  entryFee: z.number().int().nonnegative().default(0),
  /** Entry fees collected. Not paid back as chip prizes. */
  prizePool: z.number().int().nonnegative().default(0),
  isPrivate: z.boolean(),
  entrants: z.array(ContestEntrantSchema),
  /** Invited friends who have not registered yet (cleared when they join). */
  pendingInvites: z.array(ContestPendingInviteSchema).default([]),
  placements: z.array(ContestPlacementSchema),
  /** Active contest table, or null before start. */
  tableId: z.string().nullable(),
  blinds: ContestBlindInfoSchema.nullable(),
  /** Hands completed so far (both modes). */
  handsPlayed: z.number().int().nonnegative(),
  /** Fixed hand budget for rounds mode; null for chips. */
  handLimit: z.number().int().positive().nullable(),
  assignments: z.array(ContestPlayerAssignmentSchema),
  createdAt: z.number(),
  startedAt: z.number().nullable(),
  completedAt: z.number().nullable(),
  /** Scheduled start, or null when the host starts the contest. */
  startsAt: z.number().nullable().default(null),
  payouts: z
    .array(
      z.object({
        placeFrom: z.number().int().positive(),
        placeTo: z.number().int().positive(),
        chipsEach: z.number().int().nonnegative(),
        whuffiesEach: z.number().int().nonnegative(),
      }),
    )
    .default([]),
});
export type ContestView = z.infer<typeof ContestViewSchema>;

export const CreateContestBodySchema = z.object({
  name: z.string().min(1).max(64).default('Contest'),
  mode: ContestModeSchema,
  /** Table max seats: 2–9. */
  fieldSize: z.number().int().min(2).max(9),
  startingStack: z.number().int().positive().default(1000),
  smallBlind: z.number().int().positive().default(5),
  bigBlind: z.number().int().positive().default(10),
  turnTimeMs: z.number().int().positive().default(20000),
  /** Wallet entry fee; must equal `startingStack` (see `validateContestEntryFee`). */
  entryFee: z.number().int().positive(),
  /**
   * Deprecated — contests are humans-only. Accepted for API compatibility; server ignores it.
   */
  botCount: z.number().int().min(0).max(8).default(0),
  isPrivate: z.boolean().default(true),
  inviteCode: z
    .string()
    .regex(/^\d{4,8}$/, 'Room code must be 4–8 digits')
    .optional(),
  /** Auto-start when field is full. Default false — host starts manually. */
  autoStart: z.boolean().default(false),
  /**
   * Hands to play in rounds mode (ignored for chips).
   * Defaults to 20 when mode is rounds.
   */
  handLimit: z.number().int().min(5).max(100).optional(),
  /** Friends to receive a contest invite when created. */
  inviteFriendIds: z.array(z.string().min(1).max(128)).max(8).default([]),
  /** Unix ms scheduled start. Null/omitted means the host starts manually. */
  startsAt: z.number().int().positive().nullable().optional(),
});
export type CreateContestBody = z.infer<typeof CreateContestBodySchema>;

export const DEFAULT_ROUNDS_HAND_LIMIT = 20;

export function validateContestFieldSize(_mode: ContestMode, fieldSize: number): string | null {
  if (fieldSize < 2 || fieldSize > 9) {
    return 'Contest field size must be 2–9';
  }
  return null;
}

/** Paid entries buy exactly the starting stack, so the pot equals the chips in play. */
export function validateContestEntryFee(entryFee: number, startingStack: number): string | null {
  if (entryFee === startingStack) return null;
  return 'Entry fee must equal the starting stack';
}

export function resolveHandLimit(mode: ContestMode, handLimit?: number): number | null {
  if (mode !== 'rounds') return null;
  return handLimit ?? DEFAULT_ROUNDS_HAND_LIMIT;
}
