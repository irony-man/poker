import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'users' })
@Index('users_username_lower_uidx', ['usernameLower'], {
  unique: true,
  where: 'username_lower IS NOT NULL',
})
@Index('users_email_lower_verified_uidx', ['emailLower'], {
  unique: true,
  where: 'email_lower IS NOT NULL AND email_verified',
})
@Index('users_google_sub_uidx', ['googleSub'], {
  unique: true,
  where: 'google_sub IS NOT NULL',
})
@Index('users_instagram_id_uidx', ['instagramId'], {
  unique: true,
  where: 'instagram_id IS NOT NULL',
})
export class UserEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ type: 'text' })
  name!: string;

  @Column({ type: 'text', nullable: true })
  username!: string | null;

  @Column({ name: 'username_lower', type: 'text', nullable: true })
  usernameLower!: string | null;

  /** Null for accounts that only sign in with Google or Instagram. */
  @Column({ name: 'password_hash', type: 'text', nullable: true })
  passwordHash!: string | null;

  /** Recovery email (original casing). Only verified emails receive reset links. */
  @Column({ type: 'text', nullable: true })
  email!: string | null;

  @Column({ name: 'email_lower', type: 'text', nullable: true })
  emailLower!: string | null;

  @Column({ name: 'email_verified', type: 'boolean', default: false })
  emailVerified!: boolean;

  /** Google account subject id when linked. */
  @Column({ name: 'google_sub', type: 'text', nullable: true })
  googleSub!: string | null;

  /** Email of the linked Google account (display only). */
  @Column({ name: 'google_email', type: 'text', nullable: true })
  googleEmail!: string | null;

  /** Instagram user id when linked. */
  @Column({ name: 'instagram_id', type: 'text', nullable: true })
  instagramId!: string | null;

  /** Handle of the linked Instagram account (display only). */
  @Column({ name: 'instagram_username', type: 'text', nullable: true })
  instagramUsername!: string | null;

  @Column({ name: 'avatar_id', type: 'int', default: 0 })
  avatarId!: number;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl!: string | null;

  /** Viewer table felt theme preset (0–8). */
  @Column({ name: 'table_color_id', type: 'int', default: 0 })
  tableColorId!: number;

  /** Playing card face theme id from site config. */
  @Column({ name: 'card_theme_id', type: 'text', default: 'classic' })
  cardThemeId!: string;

  /** App chrome look: Classic (`v1`) or Arcade (`v2`). */
  @Column({ name: 'ui_theme', type: 'text', default: 'v1' })
  uiTheme!: string;

  /** Table layout: stacked HUD (`v2`, default) or Classic oval (`v1`). */
  @Column({ name: 'table_layout', type: 'text', default: 'v2' })
  tableLayout!: string;

  /** Viewer mute for table SFX. */
  @Column({ name: 'sfx_muted', type: 'boolean', default: false })
  sfxMuted!: boolean;

  /** Show the hand-result modal after each poker hand. */
  @Column({ name: 'show_win_modal', type: 'boolean', default: true })
  showWinModal!: boolean;

  /** Livelier private-table deals for an allowlisted account. */
  @Column({ name: 'streaming_mode', type: 'boolean', default: false })
  streamingMode!: boolean;

  /** Remappable table keyboard shortcuts (partial overrides; empty = defaults). */
  @Column({ name: 'keyboard_shortcuts', type: 'jsonb', default: () => "'{}'::jsonb" })
  keyboardShortcuts!: Record<string, string>;

  /** Account-synced Learn hub progress snapshot. */
  @Column({ name: 'learn_progress', type: 'jsonb', default: () => "'{}'::jsonb" })
  learnProgress!: Record<string, unknown>;

  @Column({ name: 'chip_balance', type: 'int', default: 10_000 })
  chipBalance!: number;

  /** Contest ranking rating (Whuffies); not spendable bankroll. */
  @Column({ name: 'whuffie_balance', type: 'int', default: 0 })
  whuffieBalance!: number;

  /** Completed online hands this user was dealt into. */
  @Column({ name: 'hands_played', type: 'int', default: 0 })
  handsPlayed!: number;

  @Column({ type: 'text', nullable: true })
  city!: string | null;

  @Column({ type: 'text', nullable: true })
  bio!: string | null;

  @Column({ name: 'table_nickname', type: 'text', nullable: true })
  tableNickname!: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  privacy!: Record<string, unknown>;

  /** IST calendar day of the last daily bonus claim, `YYYY-MM-DD`. */
  @Column({ name: 'daily_bonus_on', type: 'text', nullable: true })
  dailyBonusOn!: string | null;

  /** Grants access to /admin and the admin API. */
  @Column({ name: 'is_admin', type: 'boolean', default: false })
  isAdmin!: boolean;

  /** Account role: 'player', 'admin', or 'superadmin'. */
  @Column({ name: 'role', type: 'text', default: 'player' })
  role!: 'player' | 'admin' | 'superadmin';

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

@Entity({ name: 'auth_sessions' })
@Index('auth_sessions_user_idx', ['userId'])
@Index('auth_sessions_expires_idx', ['expiresAt'])
export class AuthSessionEntity {
  @PrimaryColumn({ type: 'text' })
  token!: string;

  @Column({ name: 'user_id', type: 'text' })
  userId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'created_at', type: 'timestamptz', nullable: true })
  createdAt!: Date | null;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt!: Date | null;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent!: string | null;

  @Column({ type: 'text', nullable: true })
  ip!: string | null;
}

@Entity({ name: 'auth_tickets' })
@Index('auth_tickets_user_idx', ['userId'])
@Index('auth_tickets_expires_idx', ['expiresAt'])
export class AuthTicketEntity {
  @PrimaryColumn({ type: 'text' })
  ticket!: string;

  @Column({ name: 'user_id', type: 'text' })
  userId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;
}

export type AuthEmailTokenPurpose = 'verify_email' | 'reset_password';

/** Single-use email verification / password reset tokens (only the sha256 hash is stored). */
@Entity({ name: 'auth_email_tokens' })
@Index('auth_email_tokens_user_idx', ['userId'])
export class AuthEmailTokenEntity {
  @PrimaryColumn({ name: 'token_hash', type: 'text' })
  tokenHash!: string;

  @Column({ name: 'user_id', type: 'text' })
  userId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;

  @Column({ type: 'text' })
  purpose!: AuthEmailTokenPurpose;

  @Column({ type: 'text' })
  email!: string;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'used_at', type: 'timestamptz', nullable: true })
  usedAt!: Date | null;
}

@Entity({ name: 'tables' })
export class TableEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  /** Recycled among live rooms; not unique in history (codes are 6-digit). */
  @Column({ name: 'invite_code', type: 'text' })
  inviteCode!: string;

  @Column({ type: 'text' })
  name!: string;

  @Column({ name: 'small_blind', type: 'int' })
  smallBlind!: number;

  @Column({ name: 'big_blind', type: 'int' })
  bigBlind!: number;

  @Column({ name: 'min_buy_in', type: 'int' })
  minBuyIn!: number;

  @Column({ name: 'max_buy_in', type: 'int' })
  maxBuyIn!: number;

  @Column({ name: 'turn_time_ms', type: 'int' })
  turnTimeMs!: number;

  @Column({ name: 'max_seats', type: 'int' })
  maxSeats!: number;

  @Column({ name: 'is_private', type: 'boolean', default: true })
  isPrivate!: boolean;

  @Column({ name: 'host_user_id', type: 'text' })
  hostUserId!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

export type HandHistorySource = 'online' | 'offline';
export type ChatMessageKind = 'user' | 'system' | 'emoji';

@Entity({ name: 'hand_history' })
@Index('hand_history_table_idx', ['tableId'])
@Index('hand_history_contest_idx', ['contestId'])
export class HandHistoryEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'table_id', type: 'text' })
  tableId!: string;

  @ManyToOne(() => TableEntity)
  @JoinColumn({ name: 'table_id' })
  table?: TableEntity;

  @Column({ name: 'hand_id', type: 'text' })
  handId!: string;

  @Column({ name: 'contest_id', type: 'text', nullable: true })
  contestId!: string | null;

  @Column({ name: 'source', type: 'text', default: 'online' })
  source!: HandHistorySource;

  @Column({ name: 'started_at', type: 'timestamptz' })
  startedAt!: Date;

  @Column({ name: 'ended_at', type: 'timestamptz', nullable: true })
  endedAt!: Date | null;

  @Column({ name: 'result_json', type: 'text' })
  resultJson!: string;
}

@Entity({ name: 'chat_messages' })
@Index('chat_messages_table_at_idx', ['tableId', 'at'])
@Index('chat_messages_contest_at_idx', ['contestId', 'at'])
export class ChatMessageEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'table_id', type: 'text' })
  tableId!: string;

  @Column({ name: 'contest_id', type: 'text', nullable: true })
  contestId!: string | null;

  @Column({ name: 'hand_id', type: 'text', nullable: true })
  handId!: string | null;

  @Column({ name: 'user_id', type: 'text' })
  userId!: string;

  @Column({ type: 'text' })
  name!: string;

  @Column({ type: 'text' })
  text!: string;

  @Column({ type: 'timestamptz' })
  at!: Date;

  @Column({ type: 'text' })
  kind!: ChatMessageKind;

  @Column({ type: 'text', default: 'online' })
  source!: HandHistorySource;
}

export type ChipLedgerReason =
  | 'signup_grant'
  | 'free_refill'
  | 'buy_in'
  | 'cash_out'
  | 'table_cash_out'
  | 'top_up'
  | 'hand_win'
  | 'hand_loss'
  | 'contest_entry'
  | 'contest_payout'
  | 'admin_credit'
  | 'admin_reset'
  | 'opening_balance';

@Entity({ name: 'chip_ledger' })
@Index('chip_ledger_user_idx', ['userId'])
@Index('chip_ledger_user_created_idx', ['userId', 'createdAt'])
export class ChipLedgerEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'user_id', type: 'text' })
  userId!: string;

  @Column({ name: 'table_id', type: 'text' })
  tableId!: string;

  @Column({ type: 'int' })
  delta!: number;

  @Column({ type: 'text' })
  reason!: ChipLedgerReason;

  /** Null on rows written before balances were tracked per entry. */
  @Column({ name: 'balance_after', type: 'int', nullable: true })
  balanceAfter!: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

export type WhuffieLedgerReason =
  | 'signup_grant'
  | 'contest_prize'
  | 'offline_win'
  | 'table_game'
  | 'admin_credit'
  | 'admin_reset'
  | 'opening_balance'
  | 'gift_sent'
  | 'gift_received';

@Entity({ name: 'whuffie_ledger' })
@Index('whuffie_ledger_user_created_idx', ['userId', 'createdAt'])
export class WhuffieLedgerEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'user_id', type: 'text' })
  userId!: string;

  @Column({ name: 'table_id', type: 'text' })
  tableId!: string;

  @Column({ type: 'int' })
  delta!: number;

  @Column({ type: 'text' })
  reason!: WhuffieLedgerReason;

  @Column({ name: 'balance_after', type: 'int', nullable: true })
  balanceAfter!: number | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

@Entity({ name: 'table_chip_balances' })
@Index('table_chip_balances_table_idx', ['tableId'])
export class TableChipBalanceEntity {
  @PrimaryColumn({ name: 'user_id', type: 'text' })
  userId!: string;

  @PrimaryColumn({ name: 'table_id', type: 'text' })
  tableId!: string;

  @Column({ type: 'int' })
  stack!: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

/** Chips a player has on a hosted wallet table, refunded on boot if the process died. */
@Entity({ name: 'table_stakes' })
export class TableStakeEntity {
  @PrimaryColumn({ name: 'user_id', type: 'text' })
  userId!: string;

  @PrimaryColumn({ name: 'table_id', type: 'text' })
  tableId!: string;

  @Column({ type: 'int' })
  stack!: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

@Entity({ name: 'social_store' })
export class SocialStoreEntity {
  @PrimaryColumn({ type: 'text', default: 'default' })
  id!: string;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  payload!: Record<string, unknown>;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

/** Single-row site settings (announcement + economy) for admin panel. */
@Entity({ name: 'site_config' })
export class SiteConfigEntity {
  @PrimaryColumn({ type: 'text', default: 'default' })
  id!: string;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  payload!: Record<string, unknown>;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

/** One Cohere coaching write-up per user, table and UTC day. */
@Entity({ name: 'hand_coach_reviews' })
export class HandCoachReviewEntity {
  @PrimaryColumn({ name: 'user_id', type: 'text' })
  userId!: string;

  @PrimaryColumn({ name: 'table_id', type: 'text' })
  tableId!: string;

  @PrimaryColumn({ type: 'text' })
  day!: string;

  @Column({ name: 'hands_key', type: 'text' })
  handsKey!: string;

  @Column({ type: 'text' })
  review!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

/** Saved Poker Year Recap snapshot + optional LLM roast per user/year. */
@Entity({ name: 'user_recap_years' })
export class UserRecapYearEntity {
  @PrimaryColumn({ name: 'user_id', type: 'text' })
  userId!: string;

  @PrimaryColumn({ type: 'int' })
  year!: number;

  @Column({ type: 'jsonb' })
  payload!: Record<string, unknown>;

  @Column({ type: 'text', nullable: true })
  banter!: string | null;

  @Column({ name: 'banter_source', type: 'text', nullable: true })
  banterSource!: string | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

/** Contest state snapshot (one JSON payload per contest) so contests survive restarts. */
@Entity({ name: 'contests' })
@Index('contests_status_idx', ['status'])
export class ContestEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ type: 'text' })
  status!: string;

  @Column({ type: 'jsonb' })
  payload!: Record<string, unknown>;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'NOW()' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

export type NotificationCategory = 'social' | 'game' | 'system';

export interface NotificationCategoryPrefs {
  inApp: boolean;
  push: boolean;
}

export interface NotificationPreferences {
  social: NotificationCategoryPrefs;
  game: NotificationCategoryPrefs & { yourTurn: boolean };
  system: NotificationCategoryPrefs;
}

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  social: { inApp: true, push: true },
  game: { inApp: true, push: true, yourTurn: false },
  system: { inApp: true, push: true },
};

@Entity({ name: 'notifications' })
@Index('notifications_user_created_idx', ['userId', 'createdAt'])
@Index('notifications_user_read_idx', ['userId', 'readAt'])
@Index('notifications_user_dedupe_uidx', ['userId', 'dedupeKey'], {
  unique: true,
  where: 'dedupe_key IS NOT NULL',
})
export class NotificationEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'user_id', type: 'text' })
  userId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;

  @Column({ type: 'text' })
  type!: string;

  @Column({ type: 'text' })
  category!: NotificationCategory;

  @Column({ type: 'text' })
  title!: string;

  @Column({ type: 'text' })
  body!: string;

  /** Internal app path only (e.g. `/friends?tab=pending`). */
  @Column({ type: 'text', nullable: true })
  href!: string | null;

  @Column({ name: 'actor_user_id', type: 'text', nullable: true })
  actorUserId!: string | null;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  payload!: Record<string, unknown>;

  @Column({ name: 'dedupe_key', type: 'text', nullable: true })
  dedupeKey!: string | null;

  @Column({ name: 'read_at', type: 'timestamptz', nullable: true })
  readAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

@Entity({ name: 'push_subscriptions' })
@Index('push_subscriptions_user_idx', ['userId'])
@Index('push_subscriptions_endpoint_uidx', ['endpoint'], { unique: true })
export class PushSubscriptionEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'user_id', type: 'text' })
  userId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;

  @Column({ type: 'text' })
  endpoint!: string;

  @Column({ type: 'text' })
  p256dh!: string;

  @Column({ type: 'text' })
  auth!: string;

  @Column({ name: 'user_agent', type: 'text', nullable: true })
  userAgent!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'last_seen_at', type: 'timestamptz' })
  lastSeenAt!: Date;
}

@Entity({ name: 'notification_preferences' })
export class NotificationPreferenceEntity {
  @PrimaryColumn({ name: 'user_id', type: 'text' })
  userId!: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: UserEntity;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  prefs!: Partial<NotificationPreferences>;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}

/** 1:1 friend DM thread. `userLowId` / `userHighId` are lexicographically ordered. */
@Entity({ name: 'dm_conversations' })
@Index('dm_conversations_pair_uidx', ['userLowId', 'userHighId'], { unique: true })
@Index('dm_conversations_low_last_idx', ['userLowId', 'lastMessageAt'])
@Index('dm_conversations_high_last_idx', ['userHighId', 'lastMessageAt'])
export class DmConversationEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'user_low_id', type: 'text' })
  userLowId!: string;

  @Column({ name: 'user_high_id', type: 'text' })
  userHighId!: string;

  @Column({ name: 'last_message_at', type: 'timestamptz', nullable: true })
  lastMessageAt!: Date | null;

  @Column({ name: 'last_message_text', type: 'text', nullable: true })
  lastMessageText!: string | null;

  @Column({ name: 'last_message_sender_id', type: 'text', nullable: true })
  lastMessageSenderId!: string | null;

  @Column({ name: 'user_low_last_read_at', type: 'timestamptz', nullable: true })
  userLowLastReadAt!: Date | null;

  @Column({ name: 'user_high_last_read_at', type: 'timestamptz', nullable: true })
  userHighLastReadAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

@Entity({ name: 'user_blocks' })
@Index('user_blocks_pair_uidx', ['blockerId', 'blockedId'], { unique: true })
@Index('user_blocks_blocked_idx', ['blockedId'])
export class UserBlockEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'blocker_id', type: 'text' })
  blockerId!: string;

  @Column({ name: 'blocked_id', type: 'text' })
  blockedId!: string;

  @Column({ type: 'text', nullable: true })
  reason!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

@Entity({ name: 'dm_messages' })
@Index('dm_messages_conversation_at_idx', ['conversationId', 'createdAt'])
export class DmMessageEntity {
  @PrimaryColumn({ type: 'text' })
  id!: string;

  @Column({ name: 'conversation_id', type: 'text' })
  conversationId!: string;

  @ManyToOne(() => DmConversationEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'conversation_id' })
  conversation?: DmConversationEntity;

  @Column({ name: 'sender_id', type: 'text' })
  senderId!: string;

  @Column({ type: 'text' })
  text!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}

/** All TypeORM entities registered by the server. */
export const ALL_ENTITIES = [
  UserEntity,
  AuthSessionEntity,
  AuthTicketEntity,
  AuthEmailTokenEntity,
  TableEntity,
  HandHistoryEntity,
  ChatMessageEntity,
  ChipLedgerEntity,
  WhuffieLedgerEntity,
  TableChipBalanceEntity,
  TableStakeEntity,
  SocialStoreEntity,
  SiteConfigEntity,
  ContestEntity,
  HandCoachReviewEntity,
  UserRecapYearEntity,
  NotificationEntity,
  PushSubscriptionEntity,
  NotificationPreferenceEntity,
  UserBlockEntity,
  DmConversationEntity,
  DmMessageEntity,
] as const;
