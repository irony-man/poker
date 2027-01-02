import { z } from 'zod';
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  type NotificationCategory,
  type NotificationPreferences,
} from '@poker/db';

export type { NotificationCategory, NotificationPreferences };

export type NotificationType =
  | 'friend_request'
  | 'friend_accepted'
  | 'crew_invite'
  | 'crew_accepted'
  | 'challenge_invite'
  | 'challenge_accepted'
  | 'dm_message'
  | 'contest_registered'
  | 'contest_starting'
  | 'contest_started'
  | 'contest_result'
  | 'contest_cancelled'
  | 'table_invite'
  | 'your_turn'
  | 'wallet_credit'
  | 'whuffie_gift'
  | 'analysis_ready'
  | 'analysis_failed'
  | 'announcement'
  | 'security_password_changed'
  | 'security_email_verified'
  | 'welcome';

export const NOTIFICATION_CATEGORY: Record<NotificationType, NotificationCategory> = {
  friend_request: 'social',
  friend_accepted: 'social',
  crew_invite: 'social',
  crew_accepted: 'social',
  challenge_invite: 'social',
  challenge_accepted: 'social',
  dm_message: 'social',
  contest_registered: 'game',
  contest_starting: 'game',
  contest_started: 'game',
  contest_result: 'game',
  contest_cancelled: 'game',
  table_invite: 'social',
  your_turn: 'game',
  wallet_credit: 'game',
  whuffie_gift: 'social',
  analysis_ready: 'game',
  analysis_failed: 'game',
  announcement: 'system',
  security_password_changed: 'system',
  security_email_verified: 'system',
  welcome: 'system',
};

export interface NotificationDto {
  id: string;
  userId: string;
  type: NotificationType | string;
  category: NotificationCategory;
  title: string;
  body: string;
  href: string | null;
  actorUserId: string | null;
  payload: Record<string, unknown>;
  readAt: string | null;
  createdAt: string;
}

export interface NotifyInput {
  type: NotificationType;
  title: string;
  body: string;
  href?: string | null;
  actorUserId?: string | null;
  payload?: Record<string, unknown>;
  dedupeKey?: string | null;
  /** Force/suppress channels regardless of stored prefs (still respects inApp=false via prefs merge). */
  pushOnly?: boolean;
}

export function mergePreferences(
  raw: Partial<NotificationPreferences> | null | undefined,
): NotificationPreferences {
  const d = DEFAULT_NOTIFICATION_PREFERENCES;
  if (!raw || typeof raw !== 'object') return structuredClone(d);
  const cat = (
    v: Partial<{ inApp: boolean; push: boolean }> | undefined,
    fallback: { inApp: boolean; push: boolean },
  ) => ({
    inApp: typeof v?.inApp === 'boolean' ? v.inApp : fallback.inApp,
    push: typeof v?.push === 'boolean' ? v.push : fallback.push,
  });
  return {
    social: cat(raw.social, d.social),
    game: {
      ...cat(raw.game, d.game),
      yourTurn:
        typeof (raw.game as { yourTurn?: unknown } | undefined)?.yourTurn === 'boolean'
          ? (raw.game as { yourTurn: boolean }).yourTurn
          : d.game.yourTurn,
    },
    system: cat(raw.system, d.system),
  };
}

/** Whether push should be attempted for this notification under prefs. */
export function isPushEnabled(prefs: NotificationPreferences, input: NotifyInput): boolean {
  const category = NOTIFICATION_CATEGORY[input.type];
  if (input.type === 'your_turn') return prefs.game.push && prefs.game.yourTurn;
  return prefs[category].push;
}

export function isInAppEnabled(prefs: NotificationPreferences, input: NotifyInput): boolean {
  if (input.pushOnly) return false;
  const category = NOTIFICATION_CATEGORY[input.type];
  if (input.type === 'your_turn') return false; // turn alerts are push-only by design
  return prefs[category].inApp;
}

/** Only internal absolute paths are allowed as notification targets. */
export function sanitizeHref(href: string | null | undefined): string | null {
  if (!href) return null;
  const trimmed = href.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  if (trimmed.includes('\\')) return null;
  return trimmed.slice(0, 512);
}

const CategoryPrefsSchema = z.object({
  inApp: z.boolean(),
  push: z.boolean(),
});

export const UpdatePreferencesBodySchema = z.object({
  social: CategoryPrefsSchema.partial().optional(),
  game: CategoryPrefsSchema.extend({ yourTurn: z.boolean().optional() }).partial().optional(),
  system: CategoryPrefsSchema.partial().optional(),
});

export const PushSubscribeBodySchema = z.object({
  endpoint: z.string().url().max(2048),
  keys: z.object({
    p256dh: z.string().min(1).max(512),
    auth: z.string().min(1).max(512),
  }),
  userAgent: z.string().max(512).optional(),
});

export const PushUnsubscribeBodySchema = z.object({
  endpoint: z.string().url().max(2048),
});

export type UpdatePreferencesBody = z.infer<typeof UpdatePreferencesBodySchema>;

/** Deep-partial prefs patch accepted by the service (controller + internal callers). */
export type NotificationPreferencesPatch = {
  social?: Partial<NotificationPreferences['social']>;
  game?: Partial<NotificationPreferences['game']>;
  system?: Partial<NotificationPreferences['system']>;
};
export type PushSubscribeBody = z.infer<typeof PushSubscribeBodySchema>;
