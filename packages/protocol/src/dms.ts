import { z } from 'zod';

export const DM_TEXT_MAX = 1000;

export const SendDmBodySchema = z.object({
  text: z.string().trim().min(1).max(DM_TEXT_MAX),
});
export type SendDmBody = z.infer<typeof SendDmBodySchema>;

export const DmPeerSchema = z.object({
  userId: z.string(),
  name: z.string(),
  username: z.string().optional(),
  avatarId: z.number().int(),
  avatarUrl: z.string().nullable().optional(),
  online: z.boolean().optional(),
});
export type DmPeer = z.infer<typeof DmPeerSchema>;

export const DmMessageSchema = z.object({
  id: z.string(),
  conversationId: z.string(),
  senderId: z.string(),
  text: z.string(),
  createdAt: z.string(),
});
export type DmMessage = z.infer<typeof DmMessageSchema>;

export const DmConversationSchema = z.object({
  id: z.string(),
  peer: DmPeerSchema,
  lastMessageText: z.string().nullable(),
  lastMessageAt: z.string().nullable(),
  lastMessageSenderId: z.string().nullable(),
  unreadCount: z.number().int().nonnegative(),
});
export type DmConversation = z.infer<typeof DmConversationSchema>;

/** Live push when a friend DM is sent. */
export const DmMessageCreatedMessageSchema = z.object({
  type: z.literal('dm_message'),
  message: DmMessageSchema,
  conversation: DmConversationSchema,
});
