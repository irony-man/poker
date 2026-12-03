import { z } from 'zod';

/**
 * WebSocket message type strings. The parent wires these into messages.ts
 * and packages/protocol/src/index.ts. Do not add them here as a second router.
 *
 * Client:
 * - join_gadha
 * - leave_gadha
 * - gadha_sit
 * - gadha_stand
 * - gadha_set_ready
 * - gadha_play
 * - gadha_add_bot
 * - gadha_remove_bot
 * - gadha_chat
 * - gadha_pause
 *
 * Server:
 * - gadha_state_sync
 * - gadha_chat
 */

export const GadhaSeatSchema = z.number().int().min(0).max(3);
export const GadhaStatusSchema = z.enum(['waiting', 'playing', 'finished']);
export const GadhaPhaseSchema = z.enum(['lobby', 'playing', 'finished']);
export const GadhaBotLevelSchema = z.enum(['easy', 'medium', 'hard', 'mixed']);
export const GadhaBotDifficultySchema = z.enum(['easy', 'medium', 'hard']);
export const GadhaSuitSchema = z.enum(['c', 'd', 'h', 's']);
/** Same card id as Court Piece: rank 2-9TJQKA plus suit c, d, h, s. Ace of spades is As. */
export const GadhaCardSchema = z.string().regex(/^[2-9TJQKA][cdhs]$/i, 'Invalid card');

export const GadhaPlayerViewSchema = z.object({
  seat: GadhaSeatSchema,
  userId: z.string().nullable(),
  name: z.string().nullable(),
  isBot: z.boolean(),
  ready: z.boolean(),
  connected: z.boolean(),
  avatarId: z.number().int().optional(),
  avatarUrl: z.string().nullable().optional(),
  cardCount: z.number().int().nonnegative(),
  safe: z.boolean(),
  safePlace: z.number().int().positive().nullable(),
  botDifficulty: GadhaBotDifficultySchema.optional(),
});

export const GadhaTrickPlaySchema = z.object({
  seat: GadhaSeatSchema,
  card: GadhaCardSchema,
  thulla: z.boolean(),
});

export const GadhaLogLineSchema = z.object({
  tone: z.enum(['info', 'play', 'discard', 'thulla', 'safe', 'gadha']),
  text: z.string(),
});

export const GadhaLastRoundSchema = z.object({
  round: z.number().int().positive(),
  kind: z.enum(['discard', 'thulla']),
  winnerSeat: GadhaSeatSchema,
  thullaSeat: GadhaSeatSchema.nullable(),
  summary: z.string(),
});

export const GadhaPublicViewSchema = z.object({
  id: z.string(),
  inviteCode: z.string(),
  name: z.string(),
  hostUserId: z.string(),
  maxSeats: z.literal(4),
  status: GadhaStatusSchema,
  phase: GadhaPhaseSchema,
  paused: z.boolean(),
  botLevel: GadhaBotLevelSchema,
  seats: z.array(GadhaPlayerViewSchema).max(4),
  toAct: GadhaSeatSchema.nullable(),
  leadSuit: GadhaSuitSchema.nullable(),
  mustLeadAce: z.boolean(),
  pile: z.array(GadhaTrickPlaySchema).max(4),
  lastRound: GadhaLastRoundSchema.nullable(),
  gadhaSeat: GadhaSeatSchema.nullable(),
  noGadha: z.boolean(),
  round: z.number().int().nonnegative(),
  log: z.array(GadhaLogLineSchema),
  seq: z.number().int().nonnegative(),
  turnEndsAt: z.number().nullable(),
  turnTimeMs: z.number().int().nonnegative(),
  createdAt: z.number(),
});

export const GadhaYouSchema = z.object({
  seat: GadhaSeatSchema.nullable(),
  hand: z.array(GadhaCardSchema).optional(),
  legal: z.array(GadhaCardSchema).optional(),
  safe: z.boolean().optional(),
});

export const CreateGadhaBodySchema = z.object({
  name: z.string().min(1).max(64).default('Gadha Ladan'),
  botCount: z.number().int().min(0).max(3).default(0),
  botLevel: GadhaBotLevelSchema.default('mixed'),
  inviteCode: z
    .string()
    .regex(/^\d{4,8}$/, 'Room code must be 4–8 digits')
    .optional(),
  /** Seats 1–3 to fill with bots. Overrides botCount when set. */
  botSeats: z.array(z.number().int().min(1).max(3)).max(3).optional(),
});

const gadhaId = z.string().min(1);

export const JoinGadhaSchema = z.object({
  type: z.literal('join_gadha'),
  gadhaId,
  spectate: z.boolean().optional(),
});

export const LeaveGadhaSchema = z.object({
  type: z.literal('leave_gadha'),
  gadhaId,
});

export const GadhaSitSchema = z.object({
  type: z.literal('gadha_sit'),
  gadhaId,
  seat: GadhaSeatSchema,
});

export const GadhaStandSchema = z.object({
  type: z.literal('gadha_stand'),
  gadhaId,
  seat: GadhaSeatSchema,
});

export const GadhaSetReadySchema = z.object({
  type: z.literal('gadha_set_ready'),
  gadhaId,
  ready: z.boolean(),
});

export const GadhaPlaySchema = z.object({
  type: z.literal('gadha_play'),
  gadhaId,
  card: GadhaCardSchema,
  seq: z.number().int().nonnegative().optional(),
});

export const GadhaAddBotSchema = z.object({
  type: z.literal('gadha_add_bot'),
  gadhaId,
  seat: GadhaSeatSchema.optional(),
});

export const GadhaRemoveBotSchema = z.object({
  type: z.literal('gadha_remove_bot'),
  gadhaId,
  seat: GadhaSeatSchema,
});

export const GadhaChatSchema = z.object({
  type: z.literal('gadha_chat'),
  gadhaId,
  text: z.string().min(1).max(280),
});

export const GadhaPauseSchema = z.object({
  type: z.literal('gadha_pause'),
  gadhaId,
  paused: z.boolean().optional(),
});

export const GadhaClientMessageSchema = z.discriminatedUnion('type', [
  JoinGadhaSchema,
  LeaveGadhaSchema,
  GadhaSitSchema,
  GadhaStandSchema,
  GadhaSetReadySchema,
  GadhaPlaySchema,
  GadhaAddBotSchema,
  GadhaRemoveBotSchema,
  GadhaChatSchema,
  GadhaPauseSchema,
]);

export const GadhaStateSyncSchema = z.object({
  type: z.literal('gadha_state_sync'),
  gadha: GadhaPublicViewSchema,
  you: GadhaYouSchema,
});

export const GadhaChatMessageSchema = z.object({
  type: z.literal('gadha_chat'),
  gadhaId: z.string(),
  userId: z.string(),
  name: z.string(),
  text: z.string(),
  at: z.number(),
});

export type GadhaPublicView = z.infer<typeof GadhaPublicViewSchema>;
export type GadhaYou = z.infer<typeof GadhaYouSchema>;
export type GadhaPlayerView = z.infer<typeof GadhaPlayerViewSchema>;
export type CreateGadhaBody = z.infer<typeof CreateGadhaBodySchema>;
export type GadhaBotLevel = z.infer<typeof GadhaBotLevelSchema>;
export type GadhaClientMessage = z.infer<typeof GadhaClientMessageSchema>;
export type GadhaStateSync = z.infer<typeof GadhaStateSyncSchema>;
export type GadhaChatMessage = z.infer<typeof GadhaChatMessageSchema>;
