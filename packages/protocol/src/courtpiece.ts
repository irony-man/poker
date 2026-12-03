import { z } from 'zod';

export const CourtpieceSeatSchema = z.number().int().min(0).max(3);
export const CourtpieceMatchStatusSchema = z.enum(['waiting', 'playing', 'finished']);
export const CourtpieceRulesVariantSchema = z.enum([
  'classic',
  'classic_full',
  'hokm',
  'single_sir',
  'double_sir',
]);
export const CourtpieceMatchLengthSchema = z.enum([
  'best_of_5',
  'best_of_7',
  'best_of_9',
  'first_to_court',
]);
/** Chips per deal offered by the host form. */
export const COURTPIECE_STAKES = [0, 100, 250, 500, 1000] as const;
export const CourtpieceStakeSchema = z.union([
  z.literal(0),
  z.literal(100),
  z.literal(250),
  z.literal(500),
  z.literal(1000),
]);
/** Turn timer in seconds; 0 = off. */
export const COURTPIECE_TURN_SECONDS = [15, 30, 45, 0] as const;
export const CourtpieceTurnSecondsSchema = z.union([
  z.literal(15),
  z.literal(30),
  z.literal(45),
  z.literal(0),
]);
/**
 * Same values as the shared protocol BotDifficulty (messages.ts). Kept local until
 * that export lands, then this becomes a re-export.
 */
export const CourtpieceBotDifficultySchema = z.enum(['easy', 'medium', 'hard']);
export const CourtpieceVisibilitySchema = z.enum(['private', 'public']);
export const CourtpieceSuitSchema = z.enum(['c', 'd', 'h', 's']);
export const CourtpiecePhaseSchema = z.enum([
  'lobby',
  'choosing_trump',
  'playing',
  'between_hands',
  'finished',
]);
export const CourtpieceCardSchema = z
  .string()
  .regex(/^[2-9TJQKA][cdhs]$/i, 'Invalid card');

export const CourtpiecePlayerViewSchema = z.object({
  seat: CourtpieceSeatSchema,
  userId: z.string().nullable(),
  name: z.string().nullable(),
  isBot: z.boolean().optional(),
  ready: z.boolean(),
  connected: z.boolean().optional(),
  avatarId: z.number().int().optional(),
  avatarUrl: z.string().url().nullable().optional(),
  cardCount: z.number().int().nonnegative(),
  tricksThisHand: z.number().int().nonnegative(),
  team: z.union([z.literal(0), z.literal(1)]),
  botDifficulty: CourtpieceBotDifficultySchema.optional(),
});

export const CourtpieceTrickPlaySchema = z.object({
  seat: CourtpieceSeatSchema,
  card: CourtpieceCardSchema,
});

const TeamSchema = z.union([z.literal(0), z.literal(1)]);
const PairSchema = z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]);

export const CourtpieceDealSummarySchema = z.object({
  handNumber: z.number().int().positive(),
  callerSeat: CourtpieceSeatSchema.nullable(),
  trump: CourtpieceSuitSchema.nullable(),
  tricks: PairSchema,
  winningTeam: TeamSchema,
  court: z.boolean(),
  handsAwarded: z.number().int().nonnegative(),
  stakeMultiplier: z.number().int().nonnegative(),
});

export const CourtpieceSeatStatsSchema = z.object({
  tricks: z.number().int().nonnegative(),
  pickups: z.number().int().nonnegative(),
  cuts: z.number().int().nonnegative(),
  trumpCalls: z.number().int().nonnegative(),
  trumpCallsWon: z.number().int().nonnegative(),
  chips: z.number().int(),
});

export const CourtpieceLastTrickSchema = z.object({
  plays: z.array(CourtpieceTrickPlaySchema).max(4),
  winner: CourtpieceSeatSchema,
  collected: z.number().int().nonnegative(),
});

export const CourtpiecePublicViewSchema = z.object({
  id: z.string(),
  inviteCode: z.string(),
  name: z.string(),
  hostUserId: z.string(),
  maxSeats: z.literal(4),
  rulesVariant: CourtpieceRulesVariantSchema,
  status: CourtpieceMatchStatusSchema,
  phase: CourtpiecePhaseSchema,
  seats: z.array(CourtpiecePlayerViewSchema).max(4),
  dealer: CourtpieceSeatSchema,
  hakem: CourtpieceSeatSchema.nullable(),
  trumpSetter: CourtpieceSeatSchema.nullable(),
  trump: CourtpieceSuitSchema.nullable(),
  currentTrick: z.array(CourtpieceTrickPlaySchema).max(4),
  trickLeader: CourtpieceSeatSchema.nullable(),
  toAct: CourtpieceSeatSchema.nullable(),
  teamHands: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
  handsToWin: z.number().int().positive(),
  handNumber: z.number().int().nonnegative(),
  winnerTeam: z.union([z.literal(0), z.literal(1)]).nullable().optional(),
  lastHand: z
    .object({
      winningTeam: z.union([z.literal(0), z.literal(1)]),
      handsAwarded: z.number().int().positive(),
      tricks: z.tuple([z.number().int().nonnegative(), z.number().int().nonnegative()]),
      court: z.boolean().optional(),
      stakeMultiplier: z.number().int().nonnegative().optional(),
    })
    .nullable()
    .optional(),
  seq: z.number().int().nonnegative(),
  turnEndsAt: z.number().nullable().optional(),
  /** 0 = no turn timer. */
  turnTimeMs: z.number().int().nonnegative().optional(),
  createdAt: z.number(),
  /* —— Sir tables / redesign (all optional so older clients keep parsing) —— */
  visibility: CourtpieceVisibilitySchema.optional(),
  matchLength: CourtpieceMatchLengthSchema.nullable().optional(),
  stakePerDeal: z.number().int().nonnegative().optional(),
  /** Chips actually move this match (stake > 0 and four humans). */
  stakesLive: z.boolean().optional(),
  botDifficulty: CourtpieceBotDifficultySchema.optional(),
  /** Double Sir: tricks waiting in the middle, and who is on a streak. */
  pile: z.number().int().nonnegative().optional(),
  streakSeat: CourtpieceSeatSchema.nullable().optional(),
  streakCount: z.number().int().nonnegative().optional(),
  lastTrick: CourtpieceLastTrickSchema.nullable().optional(),
  deals: z.array(CourtpieceDealSummarySchema).optional(),
  courts: PairSchema.optional(),
  stats: z.array(CourtpieceSeatStatsSchema).max(4).optional(),
  /** Between deals: when the next deal starts on its own (epoch ms). */
  nextDealAt: z.number().nullable().optional(),
  /** Set when the finished match was saved to history (for the replay link). */
  historyId: z.string().nullable().optional(),
});

export const CourtpieceYouSchema = z.object({
  seat: CourtpieceSeatSchema.nullable(),
  hand: z.array(CourtpieceCardSchema).optional(),
  legal: z.array(CourtpieceCardSchema).optional(),
  partnerSeat: CourtpieceSeatSchema.optional(),
  team: z.union([z.literal(0), z.literal(1)]).optional(),
});

export const CreateCourtpieceBodySchema = z.object({
  name: z.string().min(1).max(64).default('Court Piece'),
  rulesVariant: CourtpieceRulesVariantSchema.default('classic'),
  botCount: z.number().int().min(0).max(3).default(0),
  inviteCode: z
    .string()
    .regex(/^\d{4,8}$/, 'Room code must be 4–8 digits')
    .optional(),
  inviteFriendIds: z.array(z.string().min(1).max(128)).max(8).default([]),
  matchLength: CourtpieceMatchLengthSchema.optional(),
  stakePerDeal: CourtpieceStakeSchema.optional(),
  turnSeconds: CourtpieceTurnSecondsSchema.optional(),
  botDifficulty: CourtpieceBotDifficultySchema.optional(),
  visibility: CourtpieceVisibilitySchema.default('private'),
  /** Seats (1–3) to fill with bots — the teams diagram. Overrides botCount when set. */
  botSeats: z.array(z.number().int().min(1).max(3)).max(3).optional(),
});

/** Host-only rule changes between matches (REST: PATCH /api/courtpiece/:id/rules). */
export const CourtpieceRulesPatchSchema = z
  .object({
    rulesVariant: CourtpieceRulesVariantSchema.optional(),
    matchLength: CourtpieceMatchLengthSchema.optional(),
    stakePerDeal: CourtpieceStakeSchema.optional(),
    turnSeconds: CourtpieceTurnSecondsSchema.optional(),
    botDifficulty: CourtpieceBotDifficultySchema.optional(),
    visibility: CourtpieceVisibilitySchema.optional(),
  })
  .strict();

/** REST: POST /api/courtpiece/:id/bots — add a bot (optionally to a seat, at a difficulty). */
export const CourtpieceAddBotBodySchema = z.object({
  seat: CourtpieceSeatSchema.optional(),
  difficulty: CourtpieceBotDifficultySchema.optional(),
});

export const CourtpiecePublicTableSchema = z.object({
  courtpieceId: z.string(),
  inviteCode: z.string(),
  name: z.string(),
  rulesVariant: CourtpieceRulesVariantSchema,
  matchLength: CourtpieceMatchLengthSchema.nullable(),
  stakePerDeal: z.number().int().nonnegative(),
  status: CourtpieceMatchStatusSchema,
  seated: z.number().int().min(0).max(4),
  seats: z
    .array(
      z.object({
        seat: CourtpieceSeatSchema,
        name: z.string().nullable(),
        isBot: z.boolean(),
        avatarId: z.number().int().optional(),
        avatarUrl: z.string().nullable().optional(),
        team: TeamSchema,
      }),
    )
    .max(4),
  createdAt: z.number(),
});

export const CourtpiecePublicTablesResponseSchema = z.object({
  tables: z.array(CourtpiecePublicTableSchema),
  openSeats: z.number().int().nonnegative(),
});

export const CourtpieceHistoryPlayerSchema = z.object({
  seat: CourtpieceSeatSchema,
  userId: z.string().nullable(),
  name: z.string().nullable(),
  isBot: z.boolean(),
  team: TeamSchema,
  stats: CourtpieceSeatStatsSchema,
});

export const CourtpieceTrickRecordSchema = z.object({
  trick: z.number().int().positive(),
  plays: z.array(CourtpieceTrickPlaySchema).max(4),
  winner: CourtpieceSeatSchema,
  collected: z.number().int().nonnegative(),
  cuts: z.array(CourtpieceSeatSchema),
});

export const CourtpieceHistoryDealSchema = CourtpieceDealSummarySchema.extend({
  dealer: CourtpieceSeatSchema,
  trickLog: z.array(CourtpieceTrickRecordSchema),
});

/** One finished match as stored for stats / history / replay. */
export const CourtpieceMatchRecordSchema = z.object({
  id: z.string(),
  courtpieceId: z.string(),
  name: z.string(),
  finishedAt: z.number(),
  startedAt: z.number().nullable(),
  rulesVariant: CourtpieceRulesVariantSchema,
  matchLength: CourtpieceMatchLengthSchema.nullable(),
  stakePerDeal: z.number().int().nonnegative(),
  stakesLive: z.boolean(),
  winnerTeam: TeamSchema,
  teamHands: PairSchema,
  courts: PairSchema,
  mvpSeat: CourtpieceSeatSchema,
  players: z.array(CourtpieceHistoryPlayerSchema).length(4),
  deals: z.array(CourtpieceHistoryDealSchema),
});

/** List row (no trick logs). */
export const CourtpieceMatchListItemSchema = CourtpieceMatchRecordSchema.omit({ deals: true }).extend({
  dealCount: z.number().int().nonnegative(),
  /** The viewer's seat in this match. */
  youSeat: CourtpieceSeatSchema.nullable(),
});

export const CourtpieceStatsSchema = z.object({
  matches: z.number().int().nonnegative(),
  wins: z.number().int().nonnegative(),
  /** 0–1. */
  winRate: z.number().min(0).max(1),
  courts: z.number().int().nonnegative(),
  deals: z.number().int().nonnegative(),
  tricks: z.number().int().nonnegative(),
  tricksPerDeal: z.number().nonnegative(),
  bestPartner: z
    .object({
      userId: z.string().nullable(),
      name: z.string(),
      isBot: z.boolean(),
      matches: z.number().int().positive(),
      wins: z.number().int().nonnegative(),
      /** Win rate together, 0–1. */
      winRate: z.number().min(0).max(1),
    })
    .nullable(),
});

export type CourtpieceSeat = z.infer<typeof CourtpieceSeatSchema>;
export type CourtpieceMatchStatus = z.infer<typeof CourtpieceMatchStatusSchema>;
export type CourtpieceRulesVariant = z.infer<typeof CourtpieceRulesVariantSchema>;
export type CourtpieceSuit = z.infer<typeof CourtpieceSuitSchema>;
export type CourtpiecePhase = z.infer<typeof CourtpiecePhaseSchema>;
export type CourtpiecePlayerView = z.infer<typeof CourtpiecePlayerViewSchema>;
export type CourtpieceTrickPlay = z.infer<typeof CourtpieceTrickPlaySchema>;
export type CourtpiecePublicView = z.infer<typeof CourtpiecePublicViewSchema>;
export type CourtpieceYou = z.infer<typeof CourtpieceYouSchema>;
export type CreateCourtpieceBody = z.infer<typeof CreateCourtpieceBodySchema>;
export type CourtpieceMatchLength = z.infer<typeof CourtpieceMatchLengthSchema>;
export type CourtpieceBotDifficulty = z.infer<typeof CourtpieceBotDifficultySchema>;
export type CourtpieceVisibility = z.infer<typeof CourtpieceVisibilitySchema>;
export type CourtpieceStake = z.infer<typeof CourtpieceStakeSchema>;
export type CourtpieceTurnSeconds = z.infer<typeof CourtpieceTurnSecondsSchema>;
export type CourtpieceDealSummary = z.infer<typeof CourtpieceDealSummarySchema>;
export type CourtpieceSeatStats = z.infer<typeof CourtpieceSeatStatsSchema>;
export type CourtpieceLastTrick = z.infer<typeof CourtpieceLastTrickSchema>;
export type CourtpieceRulesPatch = z.infer<typeof CourtpieceRulesPatchSchema>;
export type CourtpieceAddBotBody = z.infer<typeof CourtpieceAddBotBodySchema>;
export type CourtpiecePublicTable = z.infer<typeof CourtpiecePublicTableSchema>;
export type CourtpiecePublicTablesResponse = z.infer<typeof CourtpiecePublicTablesResponseSchema>;
export type CourtpieceTrickRecord = z.infer<typeof CourtpieceTrickRecordSchema>;
export type CourtpieceMatchRecord = z.infer<typeof CourtpieceMatchRecordSchema>;
export type CourtpieceMatchListItem = z.infer<typeof CourtpieceMatchListItemSchema>;
export type CourtpieceStats = z.infer<typeof CourtpieceStatsSchema>;
