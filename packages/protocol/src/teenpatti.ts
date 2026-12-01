import { z } from 'zod';

/**
 * Teen Patti socket messages.
 * Client: join_teenpatti, leave_teenpatti, teenpatti_sit, teenpatti_stand,
 * teenpatti_set_ready, teenpatti_look, teenpatti_chaal, teenpatti_blind,
 * teenpatti_pack, teenpatti_sideshow, teenpatti_sideshow_answer, teenpatti_show,
 * teenpatti_add_bot, teenpatti_remove_bot, teenpatti_chat.
 * Server: teenpatti_state_sync, teenpatti_chat.
 */

export const TEENPATTI_BOOTS = [10, 20, 50, 100] as const;
export const TeenpattiBootSchema = z.union([
  z.literal(10),
  z.literal(20),
  z.literal(50),
  z.literal(100),
]);
export const TeenpattiBotDifficultySchema = z.enum(['easy', 'medium', 'hard']);
export const TeenpattiSeatSchema = z.number().int().min(0).max(5);
export const TeenpattiCardSchema = z.string().regex(/^[2-9TJQKA][cdhs]$/i, 'Invalid card');
export const TeenpattiPhaseSchema = z.enum(['lobby', 'betting', 'sideshow', 'result']);
export const TeenpattiStatusSchema = z.enum(['waiting', 'playing', 'result']);

const TeenpattiIdSchema = z.string().min(1).max(64);
const SeqSchema = z.number().int().nonnegative().optional();

/** Client: join_teenpatti */
export const JoinTeenpattiSchema = z.object({
  type: z.literal('join_teenpatti'),
  teenpattiId: TeenpattiIdSchema,
  spectate: z.boolean().optional(),
});

/** Client: leave_teenpatti */
export const LeaveTeenpattiSchema = z.object({
  type: z.literal('leave_teenpatti'),
  teenpattiId: TeenpattiIdSchema,
});

/** Client: teenpatti_sit */
export const TeenpattiSitSchema = z.object({
  type: z.literal('teenpatti_sit'),
  teenpattiId: TeenpattiIdSchema,
  seat: TeenpattiSeatSchema,
});

/** Client: teenpatti_stand */
export const TeenpattiStandSchema = z.object({
  type: z.literal('teenpatti_stand'),
  teenpattiId: TeenpattiIdSchema,
  seat: TeenpattiSeatSchema,
});

/** Client: teenpatti_set_ready. Host ready in the lobby or after a hand deals again. */
export const TeenpattiSetReadySchema = z.object({
  type: z.literal('teenpatti_set_ready'),
  teenpattiId: TeenpattiIdSchema,
  ready: z.boolean(),
});

/** Client: teenpatti_look */
export const TeenpattiLookSchema = z.object({
  type: z.literal('teenpatti_look'),
  teenpattiId: TeenpattiIdSchema,
  seq: SeqSchema,
});

/** Client: teenpatti_chaal */
export const TeenpattiChaalSchema = z.object({
  type: z.literal('teenpatti_chaal'),
  teenpattiId: TeenpattiIdSchema,
  seq: SeqSchema,
});

/** Client: teenpatti_blind */
export const TeenpattiBlindSchema = z.object({
  type: z.literal('teenpatti_blind'),
  teenpattiId: TeenpattiIdSchema,
  seq: SeqSchema,
});

/** Client: teenpatti_pack */
export const TeenpattiPackSchema = z.object({
  type: z.literal('teenpatti_pack'),
  teenpattiId: TeenpattiIdSchema,
  seq: SeqSchema,
});

/** Client: teenpatti_sideshow */
export const TeenpattiSideshowSchema = z.object({
  type: z.literal('teenpatti_sideshow'),
  teenpattiId: TeenpattiIdSchema,
  seq: SeqSchema,
});

/** Client: teenpatti_sideshow_answer */
export const TeenpattiSideshowAnswerSchema = z.object({
  type: z.literal('teenpatti_sideshow_answer'),
  teenpattiId: TeenpattiIdSchema,
  accept: z.boolean(),
  seq: SeqSchema,
});

/** Client: teenpatti_show */
export const TeenpattiShowSchema = z.object({
  type: z.literal('teenpatti_show'),
  teenpattiId: TeenpattiIdSchema,
  seq: SeqSchema,
});

/** Client: teenpatti_add_bot */
export const TeenpattiAddBotSchema = z.object({
  type: z.literal('teenpatti_add_bot'),
  teenpattiId: TeenpattiIdSchema,
  seat: TeenpattiSeatSchema.optional(),
  difficulty: TeenpattiBotDifficultySchema.optional(),
});

/** Client: teenpatti_remove_bot */
export const TeenpattiRemoveBotSchema = z.object({
  type: z.literal('teenpatti_remove_bot'),
  teenpattiId: TeenpattiIdSchema,
  seat: TeenpattiSeatSchema,
});

/** Client: teenpatti_chat */
export const TeenpattiChatClientSchema = z.object({
  type: z.literal('teenpatti_chat'),
  teenpattiId: TeenpattiIdSchema,
  text: z.string().min(1).max(280),
});

export const TeenpattiClientMessageSchema = z.discriminatedUnion('type', [
  JoinTeenpattiSchema,
  LeaveTeenpattiSchema,
  TeenpattiSitSchema,
  TeenpattiStandSchema,
  TeenpattiSetReadySchema,
  TeenpattiLookSchema,
  TeenpattiChaalSchema,
  TeenpattiBlindSchema,
  TeenpattiPackSchema,
  TeenpattiSideshowSchema,
  TeenpattiSideshowAnswerSchema,
  TeenpattiShowSchema,
  TeenpattiAddBotSchema,
  TeenpattiRemoveBotSchema,
  TeenpattiChatClientSchema,
]);

export const CreateTeenpattiBodySchema = z.object({
  name: z.string().min(1).max(64).default('Teen Patti'),
  boot: TeenpattiBootSchema.default(10),
  botCount: z.number().int().min(0).max(5).default(0),
  botDifficulty: TeenpattiBotDifficultySchema.default('medium'),
  inviteCode: z
    .string()
    .regex(/^\d{4,8}$/, 'Room code must be 4–8 digits')
    .optional(),
});

export const TeenpattiSeatViewSchema = z.object({
  seat: TeenpattiSeatSchema,
  userId: z.string().nullable(),
  name: z.string().nullable(),
  isBot: z.boolean(),
  ready: z.boolean(),
  connected: z.boolean(),
  stack: z.number().int().nonnegative(),
  seen: z.boolean(),
  packed: z.boolean(),
  inHand: z.boolean(),
  cardCount: z.number().int().nonnegative(),
  lastAction: z.string().nullable(),
  botDifficulty: TeenpattiBotDifficultySchema.optional(),
});

export const TeenpattiLegalSchema = z.object({
  look: z.boolean(),
  blind: z.boolean(),
  chaal: z.boolean(),
  pack: z.boolean(),
  sideshow: z.boolean(),
  show: z.boolean(),
  answerSideshow: z.boolean(),
  blindCost: z.number().int().nonnegative(),
  chaalCost: z.number().int().nonnegative(),
  showCost: z.number().int().nonnegative(),
  sideshowCost: z.number().int().nonnegative(),
  sideshowTarget: TeenpattiSeatSchema.nullable(),
});

export const TeenpattiHandViewSchema = z.object({
  seat: TeenpattiSeatSchema,
  name: z.string(),
  cards: z.array(TeenpattiCardSchema).max(3),
  label: z.string(),
  winner: z.boolean(),
});

/** Server: teenpatti_state_sync */
export const TeenpattiStateSyncSchema = z.object({
  type: z.literal('teenpatti_state_sync'),
  teenpatti: z.object({
    id: z.string(),
    inviteCode: z.string(),
    name: z.string(),
    hostUserId: z.string(),
    maxSeats: z.literal(6),
    boot: TeenpattiBootSchema,
    status: TeenpattiStatusSchema,
    phase: TeenpattiPhaseSchema,
    seats: z.array(TeenpattiSeatViewSchema).max(6),
    dealer: z.number().int(),
    toAct: TeenpattiSeatSchema.nullable(),
    pot: z.number().int().nonnegative(),
    stake: z.number().int().nonnegative(),
    handNumber: z.number().int().nonnegative(),
    sideshow: z
      .object({
        asker: TeenpattiSeatSchema,
        target: TeenpattiSeatSchema,
      })
      .nullable(),
    result: z
      .object({
        winnerSeat: TeenpattiSeatSchema,
        winnerName: z.string(),
        pot: z.number().int().nonnegative(),
        kind: z.enum(['show', 'unshown']),
        tie: z.boolean(),
        hands: z.array(TeenpattiHandViewSchema).max(2),
      })
      .nullable(),
    seq: z.number().int().nonnegative(),
    turnEndsAt: z.number().nullable(),
    turnTimeMs: z.number().int().nonnegative(),
    createdAt: z.number(),
  }),
  you: z.object({
    seat: TeenpattiSeatSchema.nullable(),
    seen: z.boolean(),
    hand: z.array(TeenpattiCardSchema).max(3).nullable(),
    stack: z.number().int().nullable(),
    legal: TeenpattiLegalSchema,
  }),
});

/** Server: teenpatti_chat */
export const TeenpattiChatServerSchema = z.object({
  type: z.literal('teenpatti_chat'),
  teenpattiId: z.string(),
  userId: z.string(),
  name: z.string(),
  text: z.string(),
  at: z.number(),
});

export const TeenpattiChatLineSchema = TeenpattiChatServerSchema.omit({ type: true, teenpattiId: true });

export type TeenpattiBoot = z.infer<typeof TeenpattiBootSchema>;
export type TeenpattiBotDifficulty = z.infer<typeof TeenpattiBotDifficultySchema>;
export type TeenpattiClientMessage = z.infer<typeof TeenpattiClientMessageSchema>;
export type CreateTeenpattiBody = z.infer<typeof CreateTeenpattiBodySchema>;
export type TeenpattiStateSync = z.infer<typeof TeenpattiStateSyncSchema>;
export type TeenpattiChatServer = z.infer<typeof TeenpattiChatServerSchema>;
