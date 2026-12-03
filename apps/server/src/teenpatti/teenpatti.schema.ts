import { z } from 'zod';

/** Mirrors packages/protocol/src/teenpatti.ts. Kept local so this module does not need a protocol export. */

export const TeenpattiBootSchema = z.union([
  z.literal(10),
  z.literal(20),
  z.literal(50),
  z.literal(100),
]);
export const TeenpattiBotDifficultySchema = z.enum(['easy', 'medium', 'hard']);
const TeenpattiSeatSchema = z.number().int().min(0).max(5);
const TeenpattiIdSchema = z.string().min(1).max(64);
const SeqSchema = z.number().int().nonnegative().optional();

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

export const TeenpattiClientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('join_teenpatti'),
    teenpattiId: TeenpattiIdSchema,
    spectate: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('leave_teenpatti'),
    teenpattiId: TeenpattiIdSchema,
  }),
  z.object({
    type: z.literal('teenpatti_sit'),
    teenpattiId: TeenpattiIdSchema,
    seat: TeenpattiSeatSchema,
  }),
  z.object({
    type: z.literal('teenpatti_stand'),
    teenpattiId: TeenpattiIdSchema,
    seat: TeenpattiSeatSchema,
  }),
  z.object({
    type: z.literal('teenpatti_set_ready'),
    teenpattiId: TeenpattiIdSchema,
    ready: z.boolean(),
  }),
  z.object({
    type: z.literal('teenpatti_look'),
    teenpattiId: TeenpattiIdSchema,
    seq: SeqSchema,
  }),
  z.object({
    type: z.literal('teenpatti_chaal'),
    teenpattiId: TeenpattiIdSchema,
    seq: SeqSchema,
  }),
  z.object({
    type: z.literal('teenpatti_blind'),
    teenpattiId: TeenpattiIdSchema,
    seq: SeqSchema,
  }),
  z.object({
    type: z.literal('teenpatti_pack'),
    teenpattiId: TeenpattiIdSchema,
    seq: SeqSchema,
  }),
  z.object({
    type: z.literal('teenpatti_sideshow'),
    teenpattiId: TeenpattiIdSchema,
    seq: SeqSchema,
  }),
  z.object({
    type: z.literal('teenpatti_sideshow_answer'),
    teenpattiId: TeenpattiIdSchema,
    accept: z.boolean(),
    seq: SeqSchema,
  }),
  z.object({
    type: z.literal('teenpatti_show'),
    teenpattiId: TeenpattiIdSchema,
    seq: SeqSchema,
  }),
  z.object({
    type: z.literal('teenpatti_add_bot'),
    teenpattiId: TeenpattiIdSchema,
    seat: TeenpattiSeatSchema.optional(),
    difficulty: TeenpattiBotDifficultySchema.optional(),
  }),
  z.object({
    type: z.literal('teenpatti_remove_bot'),
    teenpattiId: TeenpattiIdSchema,
    seat: TeenpattiSeatSchema,
  }),
  z.object({
    type: z.literal('teenpatti_chat'),
    teenpattiId: TeenpattiIdSchema,
    text: z.string().min(1).max(280),
  }),
]);

export type TeenpattiClientMessage = z.infer<typeof TeenpattiClientMessageSchema>;
export type CreateTeenpattiBody = z.infer<typeof CreateTeenpattiBodySchema>;
