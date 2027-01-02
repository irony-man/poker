import { z } from 'zod';

export const NotificationCategorySchema = z.enum(['social', 'game', 'system']);
export type NotificationCategory = z.infer<typeof NotificationCategorySchema>;

export const NotificationTypeSchema = z.enum([
  'friend_request',
  'friend_accepted',
  'crew_invite',
  'crew_accepted',
  'challenge_invite',
  'challenge_accepted',
  'dm_message',
  'contest_registered',
  'contest_starting',
  'contest_started',
  'contest_result',
  'contest_cancelled',
  'table_invite',
  'your_turn',
  'wallet_credit',
  'whuffie_gift',
  'analysis_ready',
  'analysis_failed',
  'announcement',
  'security_password_changed',
  'security_email_verified',
  'welcome',
]);
export type NotificationType = z.infer<typeof NotificationTypeSchema>;

export const NotificationDtoSchema = z.object({
  id: z.string(),
  userId: z.string(),
  type: z.string(),
  category: NotificationCategorySchema,
  title: z.string(),
  body: z.string(),
  href: z.string().nullable(),
  actorUserId: z.string().nullable(),
  payload: z.record(z.string(), z.unknown()),
  readAt: z.string().nullable(),
  createdAt: z.string(),
});
export type NotificationDto = z.infer<typeof NotificationDtoSchema>;

export const NotificationCategoryPrefsSchema = z.object({
  inApp: z.boolean(),
  push: z.boolean(),
});

export const NotificationPreferencesSchema = z.object({
  social: NotificationCategoryPrefsSchema,
  game: NotificationCategoryPrefsSchema.extend({ yourTurn: z.boolean() }),
  system: NotificationCategoryPrefsSchema,
});
export type NotificationPreferences = z.infer<typeof NotificationPreferencesSchema>;

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  social: { inApp: true, push: true },
  game: { inApp: true, push: true, yourTurn: false },
  system: { inApp: true, push: true },
};

export const NotificationCreatedMessageSchema = z.object({
  type: z.literal('notification_created'),
  notification: NotificationDtoSchema,
  unreadCount: z.number().int().nonnegative(),
});

export const NotificationsSyncMessageSchema = z.object({
  type: z.literal('notifications_sync'),
  notifications: z.array(NotificationDtoSchema),
  unreadCount: z.number().int().nonnegative(),
});
