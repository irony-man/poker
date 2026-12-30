import { z } from 'zod';
import { UsernameSchema } from './messages.js';

export const ProfileVisibilitySchema = z.enum(['everyone', 'friends', 'only_me']);
export type ProfileVisibility = z.infer<typeof ProfileVisibilitySchema>;

export const ReachScopeSchema = z.enum(['everyone', 'friends']);
export type ReachScope = z.infer<typeof ReachScopeSchema>;

export const PrivacySettingsSchema = z.object({
  profileVisibility: ProfileVisibilitySchema.default('everyone'),
  tableInvitesFrom: ReachScopeSchema.default('friends'),
  challengesFrom: ReachScopeSchema.default('everyone'),
  showOnlineStatus: z.boolean().default(true),
  allowFriendSuggestions: z.boolean().default(true),
  shareHandsWithFriends: z.boolean().default(false),
});
export type PrivacySettings = z.infer<typeof PrivacySettingsSchema>;

export const DEFAULT_PRIVACY: PrivacySettings = PrivacySettingsSchema.parse({});

export function normalizePrivacy(raw: unknown): PrivacySettings {
  const parsed = PrivacySettingsSchema.safeParse(raw && typeof raw === 'object' ? raw : {});
  return parsed.success ? parsed.data : { ...DEFAULT_PRIVACY };
}

export const UpdatePrivacyBodySchema = PrivacySettingsSchema.partial().refine(
  (body) => Object.keys(body).length > 0,
  { message: 'At least one privacy field is required' },
);
export type UpdatePrivacyBody = z.infer<typeof UpdatePrivacyBodySchema>;

export const BlockUserBodySchema = z.object({
  userId: z.string().min(1).max(128),
  reason: z.string().max(120).optional(),
});
export type BlockUserBody = z.infer<typeof BlockUserBodySchema>;

export const BlockedPlayerSchema = z.object({
  userId: z.string(),
  username: z.string(),
  name: z.string(),
  avatarId: z.number().int().min(0).max(7),
  avatarUrl: z.string().nullable(),
  reason: z.string().nullable(),
  blockedAt: z.number(),
});
export type BlockedPlayer = z.infer<typeof BlockedPlayerSchema>;

export const AuthSessionInfoSchema = z.object({
  id: z.string(),
  current: z.boolean(),
  userAgent: z.string().nullable(),
  ip: z.string().nullable(),
  createdAt: z.number(),
  lastSeenAt: z.number(),
});
export type AuthSessionInfo = z.infer<typeof AuthSessionInfoSchema>;

export const DeleteAccountBodySchema = z.object({
  confirm: z.literal('DELETE'),
  password: z.string().max(128).optional(),
});
export type DeleteAccountBody = z.infer<typeof DeleteAccountBodySchema>;

export const DAILY_BONUS_CHIPS = 500;

export const DailyBonusStatusSchema = z.object({
  amount: z.number().int().positive(),
  ready: z.boolean(),
  claimedOn: z.string().nullable(),
  nextClaimAt: z.number().nullable(),
});
export type DailyBonusStatus = z.infer<typeof DailyBonusStatusSchema>;

/** IST calendar day `YYYY-MM-DD`. */
export function istDayKey(now = Date.now()): string {
  const ist = new Date(now + 5.5 * 60 * 60 * 1000);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Next IST midnight as unix ms. */
export function nextIstMidnight(now = Date.now()): number {
  const day = istDayKey(now);
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y!, m! - 1, d! + 1) - 5.5 * 60 * 60 * 1000;
}

export const ContestPayoutRowSchema = z.object({
  placeFrom: z.number().int().positive(),
  placeTo: z.number().int().positive(),
  chipsEach: z.number().int().nonnegative(),
  whuffiesEach: z.number().int().nonnegative(),
});
export type ContestPayoutRow = z.infer<typeof ContestPayoutRowSchema>;

/** Chip split for a paid contest pot: 50% / 25% / 12.5% / remainder across 4th–10th. Dust goes to 1st. */
export function contestChipPayouts(pot: number, places: number): number[] {
  const n = Math.max(0, Math.floor(places));
  const pool = Math.max(0, Math.floor(pot));
  const out = Array.from({ length: n }, () => 0);
  if (n === 0 || pool === 0) return out;
  out[0] = Math.floor(pool * 0.5);
  if (n >= 2) out[1] = Math.floor(pool * 0.25);
  if (n >= 3) out[2] = Math.floor(pool * 0.125);
  const lastPaid = Math.min(n, 10);
  const restPlaces = Math.max(0, lastPaid - 3);
  const assigned = out.reduce((sum, value) => sum + value, 0);
  const rest = Math.max(0, pool - assigned);
  if (restPlaces > 0) {
    const each = Math.floor(rest / restPlaces);
    for (let i = 3; i < lastPaid; i++) out[i] = each;
  }
  const paid = out.reduce((sum, value) => sum + value, 0);
  out[0] += pool - paid;
  return out;
}

export function contestWhuffieForPlace(place: number): number {
  if (place === 1) return 500;
  if (place === 2) return 300;
  if (place === 3) return 200;
  if (place >= 4 && place <= 10) return 100;
  return 25;
}

export function contestPayoutTable(pot: number, fieldSize: number): ContestPayoutRow[] {
  const chips = contestChipPayouts(pot, Math.max(fieldSize, 1));
  const rows: ContestPayoutRow[] = [];
  const push = (from: number, to: number) => {
    if (from > fieldSize) return;
    const end = Math.min(to, fieldSize);
    rows.push({
      placeFrom: from,
      placeTo: end,
      chipsEach: chips[from - 1] ?? 0,
      whuffiesEach: contestWhuffieForPlace(from),
    });
  };
  push(1, 1);
  push(2, 2);
  push(3, 3);
  push(4, 10);
  if (fieldSize > 10) {
    rows.push({
      placeFrom: 11,
      placeTo: fieldSize,
      chipsEach: 0,
      whuffiesEach: 25,
    });
  }
  return rows;
}

export const UpdateProfileBodySchema = z.object({
  displayName: z.string().trim().min(1).max(32).optional(),
  username: UsernameSchema.optional(),
  city: z.string().trim().max(48).nullable().optional(),
  bio: z.string().trim().max(160).nullable().optional(),
  tableNickname: z.string().trim().max(16).nullable().optional(),
});
export type UpdateProfileBody = z.infer<typeof UpdateProfileBodySchema>;
