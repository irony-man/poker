import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import * as argon2 from 'argon2';
import { nanoid } from 'nanoid';
import { USERNAME_MAX, UsernameSchema, canUseStreamingMode, normalizeFeaturedTrophyIds } from '@poker/protocol';
import type { Queryable } from '../database/queryable.js';
import type { KvStore } from '../kv/kv.store.js';
import { avatarIdFromUserId, clampAvatarId } from '../avatars.js';
import { clampTableColorId } from '../table-colors.js';
import { clampUserKeyboardShortcuts } from '../keyboard-shortcuts.js';
import { clampSfxMuted } from '../sfx-muted.js';
import { DEFAULT_TABLE_LAYOUT, clampTableLayout } from '../table-layout.js';
import { clampUiTheme, type UiTheme } from '../ui-theme.js';
import { DEFAULT_CARD_THEME_ID } from '../card-face-theme.js';
import {
  defaultEconomy,
  type EconomyProvider,
  STARTING_CHIP_GRANT,
  STARTING_WHUFFIE_GRANT,
} from '../wallet/wallet.constants.js';
import {
  AuthError,
  type AuthSessionPayload,
  type EmailToken,
  type EmailTokenPurpose,
  type GoogleIdentity,
  type GoogleSignInResult,
  type InstagramIdentity,
  type InstagramSignInResult,
  type PublicUser,
  type Session,
  type User,
  type WsTicket,
} from './auth.types.js';

interface PersistedSnapshot {
  users: User[];
  sessions: Session[];
  tickets: WsTicket[];
  emailTokens?: EmailToken[];
}

export const VERIFY_EMAIL_TTL_MS = 24 * 60 * 60 * 1000;
export const RESET_PASSWORD_TTL_MS = 60 * 60 * 1000;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const WS_TICKET_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Redis key layout for auth state (used only when a KV store is attached). */
export const AUTH_KV_KEYS = {
  migrated: 'auth:migrated:v1',
  session: (token: string) => `auth:sess:${token}`,
  ticket: (ticket: string) => `auth:ticket:${ticket}`,
  emailToken: (purpose: EmailTokenPurpose, tokenHash: string) =>
    `auth:email:${purpose}:${tokenHash}`,
  userSessions: (userId: string) => `auth:user:${userId}:sess`,
  userTickets: (userId: string) => `auth:user:${userId}:tickets`,
  userEmailTokens: (userId: string) => `auth:user:${userId}:email`,
};

interface KvGrant {
  userId: string;
  expiresAt: number;
  createdAt?: number;
  lastSeenAt?: number;
  userAgent?: string | null;
  ip?: string | null;
}

interface KvEmailToken extends KvGrant {
  email: string;
}

/** Whole seconds until `expiresAt`; <= 0 means already expired. */
function ttlSecondsUntil(expiresAt: number): number {
  return Math.ceil((expiresAt - Date.now()) / 1000);
}

function parseKvJson<T extends KvGrant>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as T;
    if (typeof parsed.userId !== 'string' || typeof parsed.expiresAt !== 'number') return null;
    return parsed.expiresAt > Date.now() ? parsed : null;
  } catch {
    return null;
  }
}

function toEpochMs(value: Date | string): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

/** Former `ADMIN_USERNAMES` allowlist, promoted once at boot while no admin exists. */
const LEGACY_ADMIN_USERNAMES = ['shivam', 'slick'];
/** Initial superadmin allowlist, promoted once at boot while no superadmin exists. */
const LEGACY_SUPERADMIN_USERNAMES = ['shivam'];

function normalizeUserRole(value: unknown, isAdmin: boolean): 'player' | 'admin' | 'superadmin' {
  if (value === 'superadmin' || value === 'admin' || value === 'player') return value;
  return isAdmin ? 'admin' : 'player';
}

function hashEmailToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function normalizeEmail(email: string): string {
  return email.trim();
}

function emailKey(email: string): string {
  return email.trim().toLowerCase();
}

/** Turn a Google display name / email local part into something `UsernameSchema` accepts. */
export function usernameBaseFromGoogle(identity: Pick<GoogleIdentity, 'name' | 'email'>): string {
  const source = identity.name?.trim() || identity.email?.split('@')[0] || '';
  let base = source
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9_]/g, '')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (base.toLowerCase().startsWith('bot')) base = `p_${base}`;
  if (base.length < 3) base = `player${base}`;
  return base.slice(0, USERNAME_MAX - 4);
}

/** Turn an Instagram handle into something `UsernameSchema` accepts. */
export function usernameBaseFromInstagram(handle: string): string {
  let base = handle
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');
  if (base.startsWith('bot')) base = `p_${base}`;
  if (!base) base = 'player';
  return base.slice(0, USERNAME_MAX - 4).replace(/\.+$/, '');
}

function toPublic(u: User): PublicUser {
  return {
    id: u.id,
    username: u.username,
    name: u.name,
    avatarId: u.avatarId,
    avatarUrl: u.avatarUrl ?? null,
    tableColorId: u.tableColorId,
    createdAt: u.createdAt,
    chipBalance: u.chipBalance,
    whuffieBalance: u.whuffieBalance,
  };
}

function normalizeUser(
  u: User,
  fallbackChips = STARTING_CHIP_GRANT,
  fallbackWhuffies = STARTING_WHUFFIE_GRANT,
): User {
  return {
    ...u,
    passwordHash: typeof u.passwordHash === 'string' && u.passwordHash ? u.passwordHash : null,
    email: typeof u.email === 'string' && u.email.trim() ? normalizeEmail(u.email) : null,
    emailVerified: u.emailVerified === true && typeof u.email === 'string' && !!u.email.trim(),
    googleSub: typeof u.googleSub === 'string' && u.googleSub ? u.googleSub : null,
    googleEmail: typeof u.googleEmail === 'string' && u.googleEmail ? u.googleEmail : null,
    instagramId: typeof u.instagramId === 'string' && u.instagramId ? u.instagramId : null,
    instagramUsername:
      typeof u.instagramUsername === 'string' && u.instagramUsername ? u.instagramUsername : null,
    avatarId: clampAvatarId(u.avatarId),
    avatarUrl: u.avatarUrl ?? null,
    tableColorId: clampTableColorId(u.tableColorId),
    cardThemeId:
      typeof u.cardThemeId === 'string' && u.cardThemeId.trim()
        ? u.cardThemeId.trim().slice(0, 64)
        : DEFAULT_CARD_THEME_ID,
    uiTheme: clampUiTheme(u.uiTheme),
    tableLayout: clampTableLayout(u.tableLayout),
    sfxMuted: clampSfxMuted(u.sfxMuted),
    showWinModal: u.showWinModal !== false,
    streamingMode: canUseStreamingMode(u.username) && u.streamingMode === true,
    keyboardShortcuts: clampUserKeyboardShortcuts(u.keyboardShortcuts),
    chipBalance: normalizeNonNegInt(u.chipBalance, fallbackChips),
    whuffieBalance: normalizeNonNegInt(u.whuffieBalance, fallbackWhuffies),
    handsPlayed: normalizeNonNegInt(u.handsPlayed, 0),
    equippedBadgeId:
      typeof u.equippedBadgeId === 'string' && u.equippedBadgeId.trim()
        ? u.equippedBadgeId.trim().slice(0, 64)
        : null,
    featuredTrophyIds: normalizeFeaturedTrophyIds(u.featuredTrophyIds),
    name:
      typeof u.name === 'string' && u.name.trim() ? u.name.trim().slice(0, 32) : u.username,
    city: typeof u.city === 'string' && u.city.trim() ? u.city.trim().slice(0, 48) : null,
    bio: typeof u.bio === 'string' && u.bio.trim() ? u.bio.trim().slice(0, 160) : null,
    tableNickname:
      typeof u.tableNickname === 'string' && u.tableNickname.trim()
        ? u.tableNickname.trim().slice(0, 16)
        : null,
    privacy: u.privacy && typeof u.privacy === 'object' && !Array.isArray(u.privacy) ? u.privacy : {},
    dailyBonusOn:
      typeof u.dailyBonusOn === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(u.dailyBonusOn)
        ? u.dailyBonusOn
        : null,
    isAdmin: u.isAdmin === true || u.role === 'admin' || u.role === 'superadmin',
    role: normalizeUserRole(u.role, u.isAdmin === true),
  };
}

function normalizeNonNegInt(value: unknown, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.floor(value);
  }
  return Math.max(0, Math.floor(fallback));
}

/** File-backed (or Postgres-backed via Queryable) user + session + ticket store. */
export class AuthStore {
  private users = new Map<string, User>();
  private usernameIndex = new Map<string, string>(); // lower -> id
  private emailIndex = new Map<string, string>(); // verified email lower -> id
  private googleSubIndex = new Map<string, string>(); // google sub -> id
  private instagramIdIndex = new Map<string, string>(); // instagram user id -> id
  private tickets = new Map<string, WsTicket>();
  private sessions = new Map<string, Session>();
  /** File-backed mode only; Postgres mode reads/consumes `auth_email_tokens` directly. */
  private emailTokens = new Map<string, EmailToken>(); // token hash -> token
  private loaded = false;
  private readonly filePath: string;
  private pool: Queryable | null = null;
  /** When set, sessions / WS tickets / email tokens live only here, expired by key TTL. */
  private kv: KvStore | null = null;
  private writeChain: Promise<void> = Promise.resolve();
  private lastExpiredCleanupAt = 0;
  private static readonly EXPIRED_CLEANUP_INTERVAL_MS = 5 * 60 * 1000;
  private economyProvider: EconomyProvider = defaultEconomy;
  private defaultUiThemeProvider: () => UiTheme = () => 'v1';

  constructor(dataDir = path.join(process.cwd(), 'data')) {
    this.filePath = path.join(dataDir, 'users.json');
  }

  setPool(pool: Queryable | null): void {
    this.pool = pool;
  }

  /** Must be called before `init()` so legacy sessions are migrated on load. */
  setKv(kv: KvStore | null): void {
    this.kv = kv;
  }

  setEconomyProvider(provider: EconomyProvider): void {
    this.economyProvider = provider;
  }

  setDefaultUiThemeProvider(provider: () => UiTheme): void {
    this.defaultUiThemeProvider = provider;
  }

  private startingGrant(): number {
    return this.economyProvider().startingChipGrant;
  }

  private startingWhuffies(): number {
    return this.economyProvider().startingWhuffieGrant;
  }

  async init(): Promise<void> {
    await this.ensureLoaded();
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;

    if (this.pool) {
      await this.loadFromPostgres();
    } else {
      await mkdir(path.dirname(this.filePath), { recursive: true });
      await this.loadFromFile();
    }
    if (this.kv) await this.migrateAuthStateToKv(this.kv);
    this.loaded = true;
  }

  /**
   * Move unexpired sessions / tickets / email tokens from Postgres (or users.json) into the KV
   * store, then drop them from the legacy store so a later KV flush can't resurrect revoked
   * grants. Idempotent: subsequent boots find nothing left to move.
   */
  private async migrateAuthStateToKv(kv: KvStore): Promise<void> {
    const sessions = [...this.sessions.values()];
    const tickets = [...this.tickets.values()];
    let emailTokens = [...this.emailTokens.values()];
    if (this.pool) {
      const res = await this.pool.query(
        `SELECT token_hash, user_id, purpose, email, expires_at FROM auth_email_tokens
         WHERE used_at IS NULL AND expires_at > NOW()`,
      );
      emailTokens = (
        res.rows as {
          token_hash: string;
          user_id: string;
          purpose: EmailTokenPurpose;
          email: string;
          expires_at: Date | string;
        }[]
      ).map((row) => ({
        tokenHash: row.token_hash,
        userId: row.user_id,
        purpose: row.purpose,
        email: row.email,
        expiresAt: toEpochMs(row.expires_at),
        usedAt: null,
      }));
    }

    for (const s of sessions) await this.kvPutSession(kv, s);
    for (const t of tickets) await this.kvPutTicket(kv, t);
    for (const t of emailTokens) await this.kvPutEmailToken(kv, t);

    this.sessions.clear();
    this.tickets.clear();
    this.emailTokens.clear();

    const moved = sessions.length + tickets.length + emailTokens.length;
    if (moved > 0) {
      if (this.pool) {
        await Promise.all([
          this.pool.query(`DELETE FROM auth_sessions`),
          this.pool.query(`DELETE FROM auth_tickets`),
          this.pool.query(`DELETE FROM auth_email_tokens`),
        ]);
      } else {
        await this.persistFile();
      }
    }
    if (!(await kv.get(AUTH_KV_KEYS.migrated))) {
      await kv.set(AUTH_KV_KEYS.migrated, new Date().toISOString());
    }
  }

  private async kvIndexAdd(kv: KvStore, indexKey: string, member: string, ttlSec: number) {
    const current = await kv.ttl(indexKey);
    await kv.sAdd(indexKey, member, Math.max(ttlSec, current));
  }

  private async kvPutSession(kv: KvStore, s: Session): Promise<void> {
    const ttl = ttlSecondsUntil(s.expiresAt);
    if (ttl <= 0) return;
    const key = AUTH_KV_KEYS.session(s.token);
    const grant: KvGrant = {
      userId: s.userId,
      expiresAt: s.expiresAt,
      createdAt: s.createdAt ?? Date.now(),
      lastSeenAt: s.lastSeenAt ?? s.createdAt ?? Date.now(),
      userAgent: s.userAgent ?? null,
      ip: s.ip ?? null,
    };
    await kv.set(key, JSON.stringify(grant), ttl);
    await this.kvIndexAdd(kv, AUTH_KV_KEYS.userSessions(s.userId), key, ttl);
  }

  private async kvPutTicket(kv: KvStore, t: WsTicket): Promise<void> {
    const ttl = ttlSecondsUntil(t.expiresAt);
    if (ttl <= 0) return;
    const key = AUTH_KV_KEYS.ticket(t.ticket);
    const grant: KvGrant = { userId: t.userId, expiresAt: t.expiresAt };
    await kv.set(key, JSON.stringify(grant), ttl);
    await this.kvIndexAdd(kv, AUTH_KV_KEYS.userTickets(t.userId), key, ttl);
  }

  private async kvPutEmailToken(kv: KvStore, t: EmailToken): Promise<void> {
    const ttl = ttlSecondsUntil(t.expiresAt);
    if (ttl <= 0 || t.usedAt !== null) return;
    const key = AUTH_KV_KEYS.emailToken(t.purpose, t.tokenHash);
    const record: KvEmailToken = { userId: t.userId, email: t.email, expiresAt: t.expiresAt };
    await kv.set(key, JSON.stringify(record), ttl);
    await this.kvIndexAdd(kv, AUTH_KV_KEYS.userEmailTokens(t.userId), key, ttl);
  }

  /** Delete every indexed key for a user plus the index itself. */
  private async kvDeleteIndexed(kv: KvStore, indexKey: string): Promise<void> {
    const keys = await kv.sMembers(indexKey);
    await kv.del(...keys, indexKey);
  }

  private async loadFromFile(): Promise<void> {
    try {
      const raw = await readFile(this.filePath, 'utf8');
      const snap = JSON.parse(raw) as PersistedSnapshot;
      this.clearMemory();
      for (const u of snap.users ?? []) {
        this.indexUser(
          normalizeUser({
            ...u,
            tableColorId: (u as User).tableColorId ?? 0,
            cardThemeId: (u as User).cardThemeId ?? DEFAULT_CARD_THEME_ID,
            uiTheme: clampUiTheme((u as User).uiTheme),
            tableLayout: clampTableLayout((u as User).tableLayout),
            sfxMuted: clampSfxMuted((u as User).sfxMuted),
            keyboardShortcuts: clampUserKeyboardShortcuts((u as User).keyboardShortcuts),
            chipBalance: normalizeNonNegInt((u as User).chipBalance, STARTING_CHIP_GRANT),
            whuffieBalance: normalizeNonNegInt(
              (u as User).whuffieBalance,
              STARTING_WHUFFIE_GRANT,
            ),
            handsPlayed: normalizeNonNegInt((u as User).handsPlayed, 0),
          }),
        );
      }
      for (const s of snap.sessions ?? []) {
        if (s.expiresAt > Date.now()) this.sessions.set(s.token, s);
      }
      for (const t of snap.tickets ?? []) {
        if (t.expiresAt > Date.now()) this.tickets.set(t.ticket, t);
      }
      for (const t of snap.emailTokens ?? []) {
        if (t.expiresAt > Date.now() && t.usedAt === null) this.emailTokens.set(t.tokenHash, t);
      }
    } catch {
      this.clearMemory();
    }
    await this.backfillLegacyAdminsFile();
  }

  private async backfillLegacyAdminsFile(): Promise<void> {
    const users = [...this.users.values()];
    let changed = false;
    if (!users.some((u) => u.isAdmin)) {
      for (const u of users) {
        if (LEGACY_ADMIN_USERNAMES.includes(u.username.toLowerCase())) {
          u.isAdmin = true;
          if (u.role === 'player') u.role = 'admin';
          changed = true;
        }
      }
    }
    if (!users.some((u) => u.role === 'superadmin')) {
      for (const u of users) {
        if (LEGACY_SUPERADMIN_USERNAMES.includes(u.username.toLowerCase())) {
          u.role = 'superadmin';
          u.isAdmin = true;
          changed = true;
        }
      }
    }
    if (changed) await this.persistFile();
  }

  private clearMemory(): void {
    this.users.clear();
    this.usernameIndex.clear();
    this.emailIndex.clear();
    this.googleSubIndex.clear();
    this.instagramIdIndex.clear();
    this.sessions.clear();
    this.tickets.clear();
    this.emailTokens.clear();
  }

  private async loadFromPostgres(): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS hands_played integer NOT NULL DEFAULT 0`,
    );
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS ui_theme text NOT NULL DEFAULT 'v1'`,
    );
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS table_layout text NOT NULL DEFAULT 'v2'`,
    );
    await this.pool.query(`ALTER TABLE users ALTER COLUMN table_layout SET DEFAULT 'v2'`);
    await this.pool.query(
      `CREATE TABLE IF NOT EXISTS app_migrations (
         id text PRIMARY KEY,
         applied_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
    // Claim + update in one statement so the switch runs once, even with several servers booting.
    await this.pool.query(
      `WITH claimed AS (
         INSERT INTO app_migrations (id) VALUES ('table_layout_default_v2')
         ON CONFLICT (id) DO NOTHING
         RETURNING id
       )
       UPDATE users SET table_layout = 'v2'
       WHERE table_layout <> 'v2' AND EXISTS (SELECT 1 FROM claimed)`,
    );
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS sfx_muted boolean NOT NULL DEFAULT false`,
    );
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS show_win_modal boolean NOT NULL DEFAULT true`,
    );
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS streaming_mode boolean NOT NULL DEFAULT false`,
    );
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS keyboard_shortcuts jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS learn_progress jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS card_theme_id text NOT NULL DEFAULT 'classic'`,
    );
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS equipped_badge_id text`);
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS featured_trophy_ids jsonb`);
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS city text`);
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS bio text`);
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS table_nickname text`);
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy jsonb NOT NULL DEFAULT '{}'::jsonb`,
    );
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS daily_bonus_on text`);
    await this.pool.query(`ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS created_at timestamptz`);
    await this.pool.query(`ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS last_seen_at timestamptz`);
    await this.pool.query(`ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS user_agent text`);
    await this.pool.query(`ALTER TABLE auth_sessions ADD COLUMN IF NOT EXISTS ip text`);
    await this.pool.query(
      `CREATE TABLE IF NOT EXISTS user_blocks (
         id text PRIMARY KEY,
         blocker_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
         blocked_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
         reason text,
         created_at timestamptz NOT NULL DEFAULT now(),
         UNIQUE (blocker_id, blocked_id)
       )`,
    );
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email text`);
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_lower text`);
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false`,
    );
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS google_sub text`);
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS instagram_id text`);
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS google_email text`);
    await this.pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS instagram_username text`);
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false`,
    );
    await this.pool.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS role text NOT NULL DEFAULT 'player'`,
    );
    await this.pool.query(
      `UPDATE users SET is_admin = true
       WHERE username_lower = ANY($1)
         AND NOT EXISTS (SELECT 1 FROM users WHERE is_admin)`,
      [LEGACY_ADMIN_USERNAMES],
    );
    await this.pool.query(
      `UPDATE users SET role = 'admin' WHERE is_admin AND role = 'player'`,
    );
    await this.pool.query(
      `UPDATE users SET role = 'superadmin', is_admin = true
       WHERE username_lower = ANY($1)
         AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'superadmin')`,
      [LEGACY_SUPERADMIN_USERNAMES],
    );
    await this.pool.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_verified_uidx ON users (email_lower)
       WHERE email_lower IS NOT NULL AND email_verified`,
    );
    await this.pool.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS users_google_sub_uidx ON users (google_sub)
       WHERE google_sub IS NOT NULL`,
    );
    await this.pool.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS users_instagram_id_uidx ON users (instagram_id)
       WHERE instagram_id IS NOT NULL`,
    );
    await this.pool.query(
      `CREATE TABLE IF NOT EXISTS auth_email_tokens (
         token_hash text PRIMARY KEY,
         user_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
         purpose text NOT NULL,
         email text NOT NULL,
         expires_at timestamptz NOT NULL,
         used_at timestamptz
       )`,
    );
    await this.pool.query(
      `CREATE INDEX IF NOT EXISTS auth_email_tokens_user_idx ON auth_email_tokens (user_id)`,
    );
    const result = await this.pool.query(
      `SELECT id, name, username, password_hash, email, email_verified, google_sub, google_email, instagram_id, instagram_username, avatar_id, avatar_url, table_color_id, card_theme_id, ui_theme, table_layout, sfx_muted, show_win_modal, streaming_mode, keyboard_shortcuts, learn_progress, chip_balance, whuffie_balance, hands_played, equipped_badge_id, featured_trophy_ids, city, bio, table_nickname, privacy, daily_bonus_on, is_admin, role, created_at
       FROM users
       WHERE username IS NOT NULL AND (password_hash IS NOT NULL OR google_sub IS NOT NULL OR instagram_id IS NOT NULL)`,
    );
    this.clearMemory();

    for (const row of result.rows as {
      id: string;
      name: string;
      username: string;
      password_hash: string | null;
      email?: string | null;
      email_verified?: boolean | null;
      google_sub?: string | null;
      google_email?: string | null;
      instagram_id?: string | null;
      instagram_username?: string | null;
      avatar_id: number;
      avatar_url?: string | null;
      table_color_id?: number | null;
      card_theme_id?: string | null;
      ui_theme?: string | null;
      table_layout?: string | null;
      sfx_muted?: boolean | null;
      show_win_modal?: boolean | null;
      streaming_mode?: boolean | null;
      keyboard_shortcuts?: Record<string, string> | null;
      learn_progress?: Record<string, unknown> | null;
      chip_balance?: number | null;
      whuffie_balance?: number | null;
      hands_played?: number | null;
      equipped_badge_id?: string | null;
      featured_trophy_ids?: unknown;
      city?: string | null;
      bio?: string | null;
      table_nickname?: string | null;
      privacy?: Record<string, unknown> | null;
      daily_bonus_on?: string | null;
      is_admin?: boolean | null;
      role?: string | null;
      created_at: Date | string;
    }[]) {
      const createdAt =
        row.created_at instanceof Date
          ? row.created_at.getTime()
          : new Date(row.created_at).getTime();
      const user: User = {
        id: row.id,
        username: row.username,
        name: row.name?.trim() || row.username,
        passwordHash: row.password_hash || null,
        email: row.email?.trim() ? normalizeEmail(row.email) : null,
        emailVerified: row.email_verified === true && !!row.email?.trim(),
        googleSub: row.google_sub || null,
        googleEmail: row.google_email || null,
        instagramId: row.instagram_id || null,
        instagramUsername: row.instagram_username || null,
        avatarId: clampAvatarId(row.avatar_id ?? 0),
        avatarUrl: row.avatar_url ?? null,
        tableColorId: clampTableColorId(row.table_color_id ?? 0),
        cardThemeId:
          typeof row.card_theme_id === 'string' && row.card_theme_id.trim()
            ? row.card_theme_id.trim().slice(0, 64)
            : DEFAULT_CARD_THEME_ID,
        uiTheme: clampUiTheme(row.ui_theme),
        tableLayout: clampTableLayout(row.table_layout),
        sfxMuted: clampSfxMuted(row.sfx_muted),
        showWinModal: row.show_win_modal !== false,
        streamingMode: canUseStreamingMode(row.username) && row.streaming_mode === true,
        keyboardShortcuts: clampUserKeyboardShortcuts(row.keyboard_shortcuts),
        learnProgress:
          row.learn_progress && typeof row.learn_progress === 'object' && !Array.isArray(row.learn_progress)
            ? (row.learn_progress as Record<string, unknown>)
            : {},
        chipBalance: normalizeNonNegInt(row.chip_balance, STARTING_CHIP_GRANT),
        whuffieBalance: normalizeNonNegInt(row.whuffie_balance, STARTING_WHUFFIE_GRANT),
        handsPlayed: normalizeNonNegInt(row.hands_played, 0),
        equippedBadgeId:
          typeof row.equipped_badge_id === 'string' && row.equipped_badge_id.trim()
            ? row.equipped_badge_id.trim().slice(0, 64)
            : null,
        featuredTrophyIds: normalizeFeaturedTrophyIds(row.featured_trophy_ids),
        city: typeof row.city === 'string' && row.city.trim() ? row.city.trim().slice(0, 48) : null,
        bio: typeof row.bio === 'string' && row.bio.trim() ? row.bio.trim().slice(0, 160) : null,
        tableNickname:
          typeof row.table_nickname === 'string' && row.table_nickname.trim()
            ? row.table_nickname.trim().slice(0, 16)
            : null,
        privacy:
          row.privacy && typeof row.privacy === 'object' && !Array.isArray(row.privacy)
            ? row.privacy
            : {},
        dailyBonusOn:
          typeof row.daily_bonus_on === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.daily_bonus_on)
            ? row.daily_bonus_on
            : null,
        isAdmin: row.is_admin === true || row.role === 'admin' || row.role === 'superadmin',
        role: normalizeUserRole(row.role, row.is_admin === true),
        createdAt,
      };
      this.indexUser(user);
    }

    const sessions = await this.pool.query(
      `SELECT token, user_id, expires_at, created_at, last_seen_at, user_agent, ip FROM auth_sessions WHERE expires_at > NOW()`,
    );
    for (const row of sessions.rows as {
      token: string;
      user_id: string;
      expires_at: Date | string;
      created_at?: Date | string | null;
      last_seen_at?: Date | string | null;
      user_agent?: string | null;
      ip?: string | null;
    }[]) {
      const expiresAt =
        row.expires_at instanceof Date
          ? row.expires_at.getTime()
          : new Date(row.expires_at).getTime();
      const ms = (value: Date | string | null | undefined) =>
        value ? (value instanceof Date ? value.getTime() : new Date(value).getTime()) : Date.now();
      this.sessions.set(row.token, {
        token: row.token,
        userId: row.user_id,
        expiresAt,
        createdAt: ms(row.created_at),
        lastSeenAt: ms(row.last_seen_at),
        userAgent: row.user_agent ?? null,
        ip: row.ip ?? null,
      });
    }

    const tickets = await this.pool.query(
      `SELECT ticket, user_id, expires_at FROM auth_tickets WHERE expires_at > NOW()`,
    );
    for (const row of tickets.rows as {
      ticket: string;
      user_id: string;
      expires_at: Date | string;
    }[]) {
      const expiresAt =
        row.expires_at instanceof Date
          ? row.expires_at.getTime()
          : new Date(row.expires_at).getTime();
      this.tickets.set(row.ticket, {
        ticket: row.ticket,
        userId: row.user_id,
        expiresAt,
      });
    }
  }

  private indexUser(user: User): void {
    this.users.set(user.id, user);
    this.usernameIndex.set(user.username.toLowerCase(), user.id);
    if (user.email && user.emailVerified) this.emailIndex.set(emailKey(user.email), user.id);
    if (user.googleSub) this.googleSubIndex.set(user.googleSub, user.id);
    if (user.instagramId) this.instagramIdIndex.set(user.instagramId, user.id);
  }

  private unindexEmail(user: User): void {
    if (!user.email) return;
    const key = emailKey(user.email);
    if (this.emailIndex.get(key) === user.id) this.emailIndex.delete(key);
  }

  private async persistFile(): Promise<void> {
    if (this.pool) return;
    const run = async () => {
      const snap: PersistedSnapshot = {
        users: [...this.users.values()],
        sessions: [...this.sessions.values()],
        tickets: [...this.tickets.values()],
        emailTokens: [...this.emailTokens.values()],
      };
      await this.writeAtomic(snap);
    };
    this.writeChain = this.writeChain.then(run, run);
    await this.writeChain;
  }

  private async maybeCleanupExpiredPostgres(): Promise<void> {
    if (!this.pool) return;
    const now = Date.now();
    if (now - this.lastExpiredCleanupAt < AuthStore.EXPIRED_CLEANUP_INTERVAL_MS) return;
    this.lastExpiredCleanupAt = now;
    for (const [token, s] of this.sessions) {
      if (s.expiresAt <= now) this.sessions.delete(token);
    }
    for (const [ticket, t] of this.tickets) {
      if (t.expiresAt <= now) this.tickets.delete(ticket);
    }
    await Promise.all([
      this.pool.query(`DELETE FROM auth_sessions WHERE expires_at <= NOW()`),
      this.pool.query(`DELETE FROM auth_tickets WHERE expires_at <= NOW()`),
      this.pool.query(
        `DELETE FROM auth_email_tokens WHERE expires_at <= NOW() OR used_at IS NOT NULL`,
      ),
    ]);
  }

  private async upsertSessionPostgres(session: Session): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(
      `INSERT INTO auth_sessions (token, user_id, expires_at, created_at, last_seen_at, user_agent, ip)
       VALUES ($1, $2, to_timestamp($3 / 1000.0), to_timestamp($4 / 1000.0), to_timestamp($5 / 1000.0), $6, $7)
       ON CONFLICT (token) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         expires_at = EXCLUDED.expires_at,
         last_seen_at = EXCLUDED.last_seen_at,
         user_agent = COALESCE(EXCLUDED.user_agent, auth_sessions.user_agent),
         ip = COALESCE(EXCLUDED.ip, auth_sessions.ip)`,
      [
        session.token,
        session.userId,
        session.expiresAt,
        session.createdAt ?? Date.now(),
        session.lastSeenAt ?? Date.now(),
        session.userAgent ?? null,
        session.ip ?? null,
      ],
    );
  }

  private async upsertTicketPostgres(ticket: WsTicket): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(
      `INSERT INTO auth_tickets (ticket, user_id, expires_at)
       VALUES ($1, $2, to_timestamp($3 / 1000.0))
       ON CONFLICT (ticket) DO UPDATE SET
         user_id = EXCLUDED.user_id,
         expires_at = EXCLUDED.expires_at`,
      [ticket.ticket, ticket.userId, ticket.expiresAt],
    );
  }

  private async deleteSessionPostgres(token: string): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(`DELETE FROM auth_sessions WHERE token = $1`, [token]);
  }

  private async writeAtomic(snap: PersistedSnapshot): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
    await writeFile(tmp, JSON.stringify(snap, null, 2), 'utf8');
    await rename(tmp, this.filePath);
  }

  private async persistUserToPostgres(user: User): Promise<void> {
    if (!this.pool) return;
    await this.pool.query(
      `INSERT INTO users (id, name, username, username_lower, password_hash, avatar_id, avatar_url, table_color_id, card_theme_id, ui_theme, table_layout, sfx_muted, keyboard_shortcuts, chip_balance, whuffie_balance, hands_played, created_at, email, email_lower, email_verified, google_sub, instagram_id, google_email, instagram_username, city, bio, table_nickname, privacy, daily_bonus_on)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13::jsonb, $14, $15, $16, to_timestamp($17 / 1000.0), $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28::jsonb, $29)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         username = EXCLUDED.username,
         username_lower = EXCLUDED.username_lower,
         password_hash = EXCLUDED.password_hash,
         email = EXCLUDED.email,
         email_lower = EXCLUDED.email_lower,
         email_verified = EXCLUDED.email_verified,
         google_sub = EXCLUDED.google_sub,
         instagram_id = EXCLUDED.instagram_id,
         google_email = EXCLUDED.google_email,
         instagram_username = EXCLUDED.instagram_username,
         avatar_id = EXCLUDED.avatar_id,
         avatar_url = EXCLUDED.avatar_url,
         table_color_id = EXCLUDED.table_color_id,
         card_theme_id = EXCLUDED.card_theme_id,
         ui_theme = EXCLUDED.ui_theme,
         table_layout = EXCLUDED.table_layout,
         sfx_muted = EXCLUDED.sfx_muted,
         keyboard_shortcuts = EXCLUDED.keyboard_shortcuts,
         chip_balance = EXCLUDED.chip_balance,
         whuffie_balance = EXCLUDED.whuffie_balance,
         hands_played = EXCLUDED.hands_played,
         city = EXCLUDED.city,
         bio = EXCLUDED.bio,
         table_nickname = EXCLUDED.table_nickname,
         privacy = EXCLUDED.privacy,
         daily_bonus_on = EXCLUDED.daily_bonus_on`,
      [
        user.id,
        user.name,
        user.username,
        user.username.toLowerCase(),
        user.passwordHash,
        user.avatarId,
        user.avatarUrl,
        user.tableColorId,
        user.cardThemeId,
        user.uiTheme,
        user.tableLayout,
        user.sfxMuted,
        JSON.stringify(user.keyboardShortcuts ?? {}),
        user.chipBalance,
        user.whuffieBalance,
        user.handsPlayed,
        user.createdAt,
        user.email,
        user.email ? emailKey(user.email) : null,
        user.emailVerified,
        user.googleSub,
        user.instagramId,
        user.googleEmail,
        user.instagramUsername,
        user.city ?? null,
        user.bio ?? null,
        user.tableNickname ?? null,
        JSON.stringify(user.privacy ?? {}),
        user.dailyBonusOn ?? null,
      ],
    );
  }

  private async persistIdentity(user: User): Promise<void> {
    if (this.pool) {
      const cols = [
        'password_hash',
        'email',
        'email_lower',
        'email_verified',
        'google_sub',
        'instagram_id',
        'google_email',
        'instagram_username',
      ];
      const setClause = cols.map((col, i) => `${col} = $${i + 1}`).join(', ');
      await this.pool.query(`UPDATE users SET ${setClause} WHERE id = $${cols.length + 1}`, [
        user.passwordHash,
        user.email,
        user.email ? emailKey(user.email) : null,
        user.emailVerified,
        user.googleSub,
        user.instagramId,
        user.googleEmail,
        user.instagramUsername,
        user.id,
      ]);
    } else {
      await this.persistFile();
    }
  }

  private newUser(
    id: string,
    username: string,
    passwordHash: string | null,
    avatarId: number,
  ): User {
    return {
      id,
      username,
      name: username,
      passwordHash,
      email: null,
      emailVerified: false,
      googleSub: null,
      googleEmail: null,
      instagramId: null,
      instagramUsername: null,
      avatarId,
      avatarUrl: null,
      tableColorId: 0,
      cardThemeId: DEFAULT_CARD_THEME_ID,
      uiTheme: this.defaultUiThemeProvider(),
      tableLayout: DEFAULT_TABLE_LAYOUT,
      sfxMuted: false,
      showWinModal: true,
      streamingMode: false,
      keyboardShortcuts: clampUserKeyboardShortcuts({}),
      chipBalance: this.startingGrant(),
      whuffieBalance: this.startingWhuffies(),
      handsPlayed: 0,
      isAdmin: false,
      role: 'player',
      createdAt: Date.now(),
    };
  }

  async signup(
    username: string,
    password: string,
    avatarId?: number,
    email?: string,
    meta?: { userAgent?: string | null; ip?: string | null },
  ): Promise<AuthSessionPayload> {
    await this.ensureLoaded();
    const trimmed = username.trim();
    const key = trimmed.toLowerCase();
    if (this.usernameIndex.has(key)) {
      throw new AuthError('username_taken', 'Username already taken');
    }
    const recoveryEmail = email?.trim() ? normalizeEmail(email) : null;
    if (recoveryEmail && this.emailIndex.has(emailKey(recoveryEmail))) {
      throw new AuthError('email_taken', 'That email is already used by another account');
    }

    const id = nanoid(12);
    const user = this.newUser(
      id,
      trimmed,
      await argon2.hash(password),
      avatarId !== undefined ? clampAvatarId(avatarId) : avatarIdFromUserId(id),
    );
    if (recoveryEmail) {
      user.email = recoveryEmail;
      user.emailVerified = false;
    }
    this.indexUser(user);
    await this.persistUserToPostgres(user);
    if (!this.pool) await this.persistFile();
    return this.issueAuthSession(user, meta);
  }

  async login(
    username: string,
    password: string,
    meta?: { userAgent?: string | null; ip?: string | null },
  ): Promise<AuthSessionPayload> {
    await this.ensureLoaded();
    const key = username.trim().toLowerCase();
    const id = this.usernameIndex.get(key);
    if (!id) {
      throw new AuthError('invalid_credentials', 'Invalid username or password');
    }
    const user = this.users.get(id)!;
    let ok = false;
    if (user.passwordHash) {
      try {
        ok = await argon2.verify(user.passwordHash, password);
      } catch {
        ok = false;
      }
    }
    if (!ok) {
      throw new AuthError('invalid_credentials', 'Invalid username or password');
    }
    return this.issueAuthSession(user, meta);
  }

  private async issueAuthSession(
    user: User,
    meta?: { userAgent?: string | null; ip?: string | null },
  ): Promise<AuthSessionPayload> {
    const sessionToken = await this.createSession(user.id, SESSION_TTL_MS, meta);
    const ticket = await this.issueTicket(user.id);
    if (this.kv) {
      // Already written to the KV store with TTLs.
    } else if (this.pool) {
      const session = this.sessions.get(sessionToken)!;
      const wsTicket = this.tickets.get(ticket)!;
      await Promise.all([
        this.upsertSessionPostgres(session),
        this.upsertTicketPostgres(wsTicket),
      ]);
      void this.maybeCleanupExpiredPostgres();
    } else {
      await this.persistFile();
    }
    return {
      userId: user.id,
      username: user.username,
      name: user.name,
      ticket,
      sessionToken,
      avatarId: user.avatarId,
      avatarUrl: user.avatarUrl,
      chipBalance: user.chipBalance,
      whuffieBalance: user.whuffieBalance,
    };
  }

  getUserByGoogleSub(sub: string): User | undefined {
    const id = this.googleSubIndex.get(sub);
    return id ? this.users.get(id) : undefined;
  }

  getUserByVerifiedEmail(email: string): User | undefined {
    const id = this.emailIndex.get(emailKey(email));
    return id ? this.users.get(id) : undefined;
  }

  /** First free username built from `base` (assumed valid), adding a numeric suffix if needed. */
  suggestUsername(base: string): string {
    if (!this.usernameIndex.has(base.toLowerCase())) return base;
    const stem = base.replace(/\.+$/, '');
    for (let i = 0; i < 50; i++) {
      const suffix = String(Math.floor(10 + Math.random() * 9990));
      const candidate = `${stem.slice(0, USERNAME_MAX - suffix.length)}${suffix}`;
      if (!this.usernameIndex.has(candidate.toLowerCase())) return candidate;
    }
    return `${stem.slice(0, USERNAME_MAX - 8)}${nanoid(8).replace(/[^a-zA-Z0-9]/g, '0')}`;
  }

  /**
   * Sign in with a verified Google identity. Existing links win, then a user whose
   * *verified* recovery email matches Google's verified email is linked. Otherwise a new
   * password-less account is created once the caller supplies a username.
   */
  async googleSignIn(
    identity: GoogleIdentity,
    opts: { username?: string; avatarId?: number } = {},
  ): Promise<GoogleSignInResult> {
    await this.ensureLoaded();
    const linked = this.getUserByGoogleSub(identity.sub);
    if (linked) {
      if (identity.email && linked.googleEmail !== identity.email) {
        linked.googleEmail = identity.email;
        await this.persistIdentity(linked);
      }
      return { kind: 'session', session: await this.issueAuthSession(linked), created: false };
    }

    if (identity.email && identity.emailVerified) {
      const byEmail = this.getUserByVerifiedEmail(identity.email);
      if (byEmail && !byEmail.googleSub) {
        byEmail.googleSub = identity.sub;
        byEmail.googleEmail = identity.email;
        this.googleSubIndex.set(identity.sub, byEmail.id);
        await this.persistIdentity(byEmail);
        return { kind: 'session', session: await this.issueAuthSession(byEmail), created: false };
      }
    }

    const username = opts.username?.trim();
    if (!username) {
      return {
        kind: 'needs_username',
        suggestedUsername: this.suggestUsername(usernameBaseFromGoogle(identity)),
      };
    }
    if (this.usernameIndex.has(username.toLowerCase())) {
      throw new AuthError('username_taken', 'Username already taken');
    }

    const id = nanoid(12);
    const user = this.newUser(
      id,
      username,
      null,
      opts.avatarId !== undefined ? clampAvatarId(opts.avatarId) : avatarIdFromUserId(id),
    );
    user.googleSub = identity.sub;
    user.googleEmail = identity.email;
    if (identity.email && !this.emailIndex.has(emailKey(identity.email))) {
      user.email = normalizeEmail(identity.email);
      user.emailVerified = identity.emailVerified;
    }
    this.indexUser(user);
    await this.persistUserToPostgres(user);
    if (!this.pool) await this.persistFile();
    return { kind: 'session', session: await this.issueAuthSession(user), created: true };
  }

  async linkGoogle(userId: string, identity: GoogleIdentity): Promise<User> {
    await this.ensureLoaded();
    const user = this.requireUser(userId);
    const owner = this.googleSubIndex.get(identity.sub);
    if (owner && owner !== userId) {
      throw new AuthError('google_taken', 'That Google account is linked to another user');
    }
    if (user.googleSub && user.googleSub !== identity.sub) {
      this.googleSubIndex.delete(user.googleSub);
    }
    user.googleSub = identity.sub;
    user.googleEmail = identity.email;
    this.googleSubIndex.set(identity.sub, userId);
    if (
      !user.email &&
      identity.email &&
      identity.emailVerified &&
      !this.emailIndex.has(emailKey(identity.email))
    ) {
      user.email = normalizeEmail(identity.email);
      user.emailVerified = true;
      this.emailIndex.set(emailKey(user.email), userId);
    }
    await this.persistIdentity(user);
    return user;
  }

  async unlinkGoogle(userId: string): Promise<User> {
    await this.ensureLoaded();
    const user = this.requireUser(userId);
    this.assertCanUnlinkSocial(user, 'google');
    if (user.googleSub) this.googleSubIndex.delete(user.googleSub);
    user.googleSub = null;
    user.googleEmail = null;
    await this.persistIdentity(user);
    return user;
  }

  getUserByInstagramId(id: string): User | undefined {
    const userId = this.instagramIdIndex.get(id);
    return userId ? this.users.get(userId) : undefined;
  }

  async instagramSignIn(
    identity: InstagramIdentity,
    opts: { username?: string; avatarId?: number } = {},
  ): Promise<InstagramSignInResult> {
    await this.ensureLoaded();
    const linked = this.getUserByInstagramId(identity.id);
    if (linked) {
      if (identity.username && linked.instagramUsername !== identity.username) {
        linked.instagramUsername = identity.username;
        await this.persistIdentity(linked);
      }
      return { kind: 'session', session: await this.issueAuthSession(linked), created: false };
    }

    let username = opts.username?.trim();
    if (!username) {
      const handle = identity.username.trim();
      if (!UsernameSchema.safeParse(handle).success || this.usernameIndex.has(handle.toLowerCase())) {
        return {
          kind: 'needs_username',
          suggestedUsername: this.suggestUsername(usernameBaseFromInstagram(handle)),
          identity,
        };
      }
      username = handle;
    }
    if (this.usernameIndex.has(username.toLowerCase())) {
      throw new AuthError('username_taken', 'Username already taken');
    }

    const id = nanoid(12);
    const user = this.newUser(
      id,
      username,
      null,
      opts.avatarId !== undefined ? clampAvatarId(opts.avatarId) : avatarIdFromUserId(id),
    );
    user.instagramId = identity.id;
    user.instagramUsername = identity.username || null;
    this.indexUser(user);
    await this.persistUserToPostgres(user);
    if (!this.pool) await this.persistFile();
    return { kind: 'session', session: await this.issueAuthSession(user), created: true };
  }

  async linkInstagram(userId: string, identity: InstagramIdentity): Promise<User> {
    await this.ensureLoaded();
    const user = this.requireUser(userId);
    const owner = this.instagramIdIndex.get(identity.id);
    if (owner && owner !== userId) {
      throw new AuthError('instagram_taken', 'That Instagram account is linked to another user');
    }
    if (user.instagramId && user.instagramId !== identity.id) {
      this.instagramIdIndex.delete(user.instagramId);
    }
    user.instagramId = identity.id;
    user.instagramUsername = identity.username || null;
    this.instagramIdIndex.set(identity.id, userId);
    await this.persistIdentity(user);
    return user;
  }

  async unlinkInstagram(userId: string): Promise<User> {
    await this.ensureLoaded();
    const user = this.requireUser(userId);
    this.assertCanUnlinkSocial(user, 'instagram');
    if (user.instagramId) this.instagramIdIndex.delete(user.instagramId);
    user.instagramId = null;
    user.instagramUsername = null;
    await this.persistIdentity(user);
    return user;
  }

  private assertCanUnlinkSocial(user: User, provider: 'google' | 'instagram'): void {
    const hasPassword = Boolean(user.passwordHash);
    const hasOtherSocial =
      provider === 'google' ? Boolean(user.instagramId) : Boolean(user.googleSub);
    if (hasPassword || hasOtherSocial) return;
    throw new AuthError(
      'password_required',
      'Use Forgot password or keep another sign-in method before disconnecting this provider',
    );
  }

  /** Store a new (unverified) recovery email. Unchanged verified emails stay verified. */
  async setEmail(userId: string, email: string): Promise<User> {
    await this.ensureLoaded();
    const user = this.requireUser(userId);
    const next = normalizeEmail(email);
    const key = emailKey(next);
    if (user.email && emailKey(user.email) === key && user.emailVerified) return user;
    const owner = this.emailIndex.get(key);
    if (owner && owner !== userId) {
      throw new AuthError('email_taken', 'That email is already used by another account');
    }
    this.unindexEmail(user);
    user.email = next;
    user.emailVerified = false;
    await this.persistIdentity(user);
    return user;
  }

  /** Create a single-use token; only its sha256 is stored. Returns the raw token for the email link. */
  async createEmailToken(
    userId: string,
    purpose: EmailTokenPurpose,
    email: string,
    ttlMs = purpose === 'reset_password' ? RESET_PASSWORD_TTL_MS : VERIFY_EMAIL_TTL_MS,
  ): Promise<string> {
    const token = randomBytes(32).toString('hex');
    const record: EmailToken = {
      tokenHash: hashEmailToken(token),
      userId,
      purpose,
      email,
      expiresAt: Date.now() + ttlMs,
      usedAt: null,
    };
    if (this.kv) {
      await this.kvPutEmailToken(this.kv, record);
    } else if (this.pool) {
      await this.pool.query(
        `INSERT INTO auth_email_tokens (token_hash, user_id, purpose, email, expires_at)
         VALUES ($1, $2, $3, $4, to_timestamp($5 / 1000.0))`,
        [record.tokenHash, userId, purpose, email, record.expiresAt],
      );
      void this.maybeCleanupExpiredPostgres();
    } else {
      this.emailTokens.set(record.tokenHash, record);
      await this.persistFile();
    }
    return token;
  }

  private async consumeEmailToken(
    token: string,
    purpose: EmailTokenPurpose,
  ): Promise<{ userId: string; email: string }> {
    const invalid = new AuthError('invalid_token', 'This link is invalid or has expired');
    if (!token) throw invalid;
    const tokenHash = hashEmailToken(token);
    if (this.kv) {
      const key = AUTH_KV_KEYS.emailToken(purpose, tokenHash);
      const record = parseKvJson<KvEmailToken>(await this.kv.getDel(key));
      if (!record || typeof record.email !== 'string') throw invalid;
      await this.kv.sRem(AUTH_KV_KEYS.userEmailTokens(record.userId), key);
      return { userId: record.userId, email: record.email };
    }
    if (this.pool) {
      const res = await this.pool.query(
        `UPDATE auth_email_tokens SET used_at = NOW()
         WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > NOW()
         RETURNING user_id, email`,
        [tokenHash, purpose],
      );
      const row = res.rows[0] as { user_id: string; email: string } | undefined;
      if (!row) throw invalid;
      return { userId: row.user_id, email: row.email };
    }
    const record = this.emailTokens.get(tokenHash);
    if (
      !record ||
      record.purpose !== purpose ||
      record.usedAt !== null ||
      record.expiresAt <= Date.now()
    ) {
      throw invalid;
    }
    this.emailTokens.delete(tokenHash);
    await this.persistFile();
    return { userId: record.userId, email: record.email };
  }

  /** Read-only lookup of an unused, unexpired token (does not consume it). */
  private async peekEmailToken(
    token: string,
    purpose: EmailTokenPurpose,
  ): Promise<{ userId: string; email: string } | null> {
    if (!token) return null;
    const tokenHash = hashEmailToken(token);
    if (this.kv) {
      const record = parseKvJson<KvEmailToken>(
        await this.kv.get(AUTH_KV_KEYS.emailToken(purpose, tokenHash)),
      );
      return record && typeof record.email === 'string'
        ? { userId: record.userId, email: record.email }
        : null;
    }
    if (this.pool) {
      const res = await this.pool.query(
        `SELECT user_id, email FROM auth_email_tokens
         WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > NOW()`,
        [tokenHash, purpose],
      );
      const row = res.rows[0] as { user_id: string; email: string } | undefined;
      return row ? { userId: row.user_id, email: row.email } : null;
    }
    const record = this.emailTokens.get(tokenHash);
    if (
      !record ||
      record.purpose !== purpose ||
      record.usedAt !== null ||
      record.expiresAt <= Date.now()
    ) {
      return null;
    }
    return { userId: record.userId, email: record.email };
  }

  /** True when `resetPassword` would accept this token right now. */
  async isResetTokenValid(token: string): Promise<boolean> {
    await this.ensureLoaded();
    const found = await this.peekEmailToken(token, 'reset_password');
    if (!found) return false;
    const user = this.users.get(found.userId);
    return Boolean(
      user?.email && user.emailVerified && emailKey(user.email) === emailKey(found.email),
    );
  }

  async verifyEmail(token: string): Promise<User> {
    await this.ensureLoaded();
    const { userId, email } = await this.consumeEmailToken(token, 'verify_email');
    const user = this.users.get(userId);
    if (!user || !user.email || emailKey(user.email) !== emailKey(email)) {
      throw new AuthError('invalid_token', 'This link is invalid or has expired');
    }
    const owner = this.emailIndex.get(emailKey(email));
    if (owner && owner !== userId) {
      throw new AuthError('email_taken', 'That email is already used by another account');
    }
    user.emailVerified = true;
    this.emailIndex.set(emailKey(email), userId);
    await this.persistIdentity(user);
    return user;
  }

  /** Account to email a reset link to: by username or verified email, and only if it has a verified email. */
  findRecoverableUser(identifier: string): User | undefined {
    const trimmed = identifier.trim();
    const user = trimmed.includes('@')
      ? this.getUserByVerifiedEmail(trimmed)
      : this.getUserByUsername(trimmed);
    return user?.email && user.emailVerified ? user : undefined;
  }

  async resetPassword(token: string, password: string): Promise<User> {
    await this.ensureLoaded();
    const { userId, email } = await this.consumeEmailToken(token, 'reset_password');
    const user = this.users.get(userId);
    if (!user || !user.email || !user.emailVerified || emailKey(user.email) !== emailKey(email)) {
      throw new AuthError('invalid_token', 'This link is invalid or has expired');
    }
    user.passwordHash = await argon2.hash(password);
    await this.persistIdentity(user);
    await this.revokeAllSessions(userId);
    return user;
  }

  /**
   * Change (or, for social-only accounts, set) the password. Every existing session is
   * revoked; the caller gets a fresh one so this device stays signed in.
   */
  async changePassword(
    userId: string,
    currentPassword: string | undefined,
    newPassword: string,
  ): Promise<AuthSessionPayload> {
    await this.ensureLoaded();
    const user = this.requireUser(userId);
    if (user.passwordHash) {
      let ok = false;
      try {
        ok = Boolean(currentPassword) && (await argon2.verify(user.passwordHash, currentPassword!));
      } catch {
        ok = false;
      }
      if (!ok) throw new AuthError('invalid_credentials', 'Current password is incorrect');
    }
    user.passwordHash = await argon2.hash(newPassword);
    await this.persistIdentity(user);
    await this.revokeAllSessions(userId);
    return this.issueAuthSession(user);
  }

  async revokeAllSessions(userId: string): Promise<void> {
    if (this.kv) {
      await this.kvDeleteIndexed(this.kv, AUTH_KV_KEYS.userSessions(userId));
      await this.kvDeleteIndexed(this.kv, AUTH_KV_KEYS.userTickets(userId));
      return;
    }
    for (const [token, session] of this.sessions) {
      if (session.userId === userId) this.sessions.delete(token);
    }
    for (const [ticket, wsTicket] of this.tickets) {
      if (wsTicket.userId === userId) this.tickets.delete(ticket);
    }
    if (this.pool) {
      await this.pool.query(`DELETE FROM auth_sessions WHERE user_id = $1`, [userId]);
      await this.pool.query(`DELETE FROM auth_tickets WHERE user_id = $1`, [userId]);
    } else {
      await this.persistFile();
    }
  }

  private requireUser(userId: string): User {
    const user = this.users.get(userId);
    if (!user) throw new AuthError('invalid_credentials', 'Unknown user');
    return user;
  }

  /** Without a KV store the session is only in memory until the caller persists it. */
  async createSession(
    userId: string,
    ttlMs = SESSION_TTL_MS,
    meta?: { userAgent?: string | null; ip?: string | null },
  ): Promise<string> {
    const token = randomBytes(32).toString('hex');
    const now = Date.now();
    const session: Session = {
      token,
      userId,
      expiresAt: now + ttlMs,
      createdAt: now,
      lastSeenAt: now,
      userAgent: meta?.userAgent?.slice(0, 240) ?? null,
      ip: meta?.ip?.slice(0, 64) ?? null,
    };
    if (this.kv) await this.kvPutSession(this.kv, session);
    else this.sessions.set(token, session);
    return token;
  }

  async resolveSession(token: string): Promise<User | null> {
    if (!token) return null;
    if (this.kv) {
      const grant = parseKvJson<KvGrant>(await this.kv.get(AUTH_KV_KEYS.session(token)));
      return grant ? (this.users.get(grant.userId) ?? null) : null;
    }
    const s = this.sessions.get(token);
    if (!s) return null;
    if (Date.now() > s.expiresAt) {
      this.sessions.delete(token);
      return null;
    }
    return this.users.get(s.userId) ?? null;
  }

  async revokeSession(token: string): Promise<void> {
    if (!token) return;
    if (this.kv) {
      const key = AUTH_KV_KEYS.session(token);
      const raw = await this.kv.getDel(key);
      if (!raw) return;
      try {
        const { userId } = JSON.parse(raw) as KvGrant;
        if (typeof userId === 'string') await this.kv.sRem(AUTH_KV_KEYS.userSessions(userId), key);
      } catch {
        // Malformed record is already deleted.
      }
      return;
    }
    if (!this.sessions.delete(token)) return;
    if (this.pool) {
      await this.deleteSessionPostgres(token);
    } else {
      await this.persistFile();
    }
  }

  getUser(id: string): User | undefined {
    return this.users.get(id);
  }

  hasUser(userId: string): boolean {
    return this.users.has(userId);
  }

  getChipBalance(userId: string): number | undefined {
    return this.users.get(userId)?.chipBalance;
  }

  async setChipBalance(userId: string, balance: number): Promise<void> {
    const user = this.users.get(userId);
    if (!user) return;
    user.chipBalance = Math.max(0, Math.floor(balance));
    if (this.pool) {
      await this.pool.query(`UPDATE users SET chip_balance = $1 WHERE id = $2`, [
        user.chipBalance,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
  }

  getWhuffieBalance(userId: string): number | undefined {
    return this.users.get(userId)?.whuffieBalance;
  }

  async setWhuffieBalance(userId: string, balance: number): Promise<void> {
    const user = this.users.get(userId);
    if (!user) return;
    user.whuffieBalance = Math.max(0, Math.floor(balance));
    if (this.pool) {
      await this.pool.query(`UPDATE users SET whuffie_balance = $1 WHERE id = $2`, [
        user.whuffieBalance,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
  }

  async setAvatarId(userId: string, avatarId: number): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.avatarId = clampAvatarId(avatarId);
    user.avatarUrl = null;
    if (this.pool) {
      await this.pool.query(
        `UPDATE users SET avatar_id = $1, avatar_url = NULL WHERE id = $2`,
        [user.avatarId, userId],
      );
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setAvatarUrl(userId: string, avatarUrl: string | null): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.avatarUrl = avatarUrl;
    if (this.pool) {
      await this.pool.query(`UPDATE users SET avatar_url = $1 WHERE id = $2`, [
        avatarUrl,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setTableColorId(userId: string, tableColorId: number): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.tableColorId = clampTableColorId(tableColorId);
    if (this.pool) {
      await this.pool.query(`UPDATE users SET table_color_id = $1 WHERE id = $2`, [
        user.tableColorId,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setCardThemeId(userId: string, cardThemeId: string): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.cardThemeId =
      typeof cardThemeId === 'string' && cardThemeId.trim()
        ? cardThemeId.trim().slice(0, 64)
        : DEFAULT_CARD_THEME_ID;
    if (this.pool) {
      await this.pool.query(`UPDATE users SET card_theme_id = $1 WHERE id = $2`, [
        user.cardThemeId,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setEquippedBadgeId(userId: string, equippedBadgeId: string | null): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.equippedBadgeId =
      typeof equippedBadgeId === 'string' && equippedBadgeId.trim()
        ? equippedBadgeId.trim().slice(0, 64)
        : null;
    if (this.pool) {
      await this.pool.query(`UPDATE users SET equipped_badge_id = $1 WHERE id = $2`, [
        user.equippedBadgeId,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setFeaturedTrophyIds(userId: string, featuredTrophyIds: string[] | null): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.featuredTrophyIds = normalizeFeaturedTrophyIds(featuredTrophyIds);
    if (this.pool) {
      await this.pool.query(`UPDATE users SET featured_trophy_ids = $1::jsonb WHERE id = $2`, [
        user.featuredTrophyIds == null ? null : JSON.stringify(user.featuredTrophyIds),
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setUiTheme(userId: string, uiTheme: string): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.uiTheme = clampUiTheme(uiTheme);
    if (this.pool) {
      await this.pool.query(`UPDATE users SET ui_theme = $1 WHERE id = $2`, [
        user.uiTheme,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setTableLayout(userId: string, tableLayout: string): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.tableLayout = clampTableLayout(tableLayout);
    if (this.pool) {
      await this.pool.query(`UPDATE users SET table_layout = $1 WHERE id = $2`, [
        user.tableLayout,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setSfxMuted(userId: string, sfxMuted: boolean): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.sfxMuted = clampSfxMuted(sfxMuted);
    if (this.pool) {
      await this.pool.query(`UPDATE users SET sfx_muted = $1 WHERE id = $2`, [
        user.sfxMuted,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setShowWinModal(userId: string, showWinModal: boolean): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.showWinModal = showWinModal !== false;
    if (this.pool) {
      await this.pool.query(`UPDATE users SET show_win_modal = $1 WHERE id = $2`, [
        user.showWinModal,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setStreamingMode(userId: string, streamingMode: boolean): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user || !canUseStreamingMode(user.username)) return null;
    user.streamingMode = streamingMode === true;
    if (this.pool) {
      await this.pool.query(`UPDATE users SET streaming_mode = $1 WHERE id = $2`, [
        user.streamingMode,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setKeyboardShortcuts(
    userId: string,
    shortcuts: Record<string, string>,
  ): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.keyboardShortcuts = clampUserKeyboardShortcuts(shortcuts);
    if (this.pool) {
      await this.pool.query(`UPDATE users SET keyboard_shortcuts = $1::jsonb WHERE id = $2`, [
        JSON.stringify(user.keyboardShortcuts),
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setLearnProgress(
    userId: string,
    progress: Record<string, unknown>,
  ): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.learnProgress = progress;
    if (this.pool) {
      await this.pool.query(`UPDATE users SET learn_progress = $1::jsonb WHERE id = $2`, [
        JSON.stringify(user.learnProgress),
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async incrementHandsPlayed(userId: string): Promise<void> {
    const user = this.users.get(userId);
    if (!user) return;
    user.handsPlayed = (user.handsPlayed ?? 0) + 1;
    if (this.pool) {
      await this.pool.query(
        `UPDATE users SET hands_played = hands_played + 1 WHERE id = $1`,
        [userId],
      );
    } else {
      await this.persistFile();
    }
  }

  async applyHandsPlayedCounts(counts: Map<string, number>): Promise<void> {
    if (counts.size === 0) return;
    for (const [userId, n] of counts) {
      const user = this.users.get(userId);
      if (!user) continue;
      user.handsPlayed = Math.max(0, Math.floor(n));
    }
    if (this.pool) {
      for (const [userId, n] of counts) {
        if (!this.users.has(userId)) continue;
        await this.pool.query(`UPDATE users SET hands_played = $1 WHERE id = $2`, [
          Math.max(0, Math.floor(n)),
          userId,
        ]);
      }
    } else {
      await this.persistFile();
    }
  }

  getUserByUsername(username: string): User | undefined {
    const id = this.usernameIndex.get(username.trim().toLowerCase());
    return id ? this.users.get(id) : undefined;
  }

  getPublicUser(id: string): PublicUser | undefined {
    const u = this.users.get(id);
    return u ? toPublic(u) : undefined;
  }

  listUsers(): User[] {
    return [...this.users.values()];
  }

  /** Update a user's role between 'player' and 'admin' (superadmin cannot be demoted here). */
  async setUserRole(userId: string, role: 'player' | 'admin'): Promise<User | null> {
    await this.ensureLoaded();
    const user = this.users.get(userId);
    if (!user) return null;
    if (user.role === 'superadmin') return user;
    const isAdmin = role === 'admin';
    user.role = role;
    user.isAdmin = isAdmin;
    if (this.pool) {
      await this.pool.query(`UPDATE users SET role = $1, is_admin = $2 WHERE id = $3`, [
        role,
        isAdmin,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setProfile(
    userId: string,
    patch: {
      displayName?: string;
      city?: string | null;
      bio?: string | null;
      tableNickname?: string | null;
    },
  ): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    if (patch.displayName !== undefined) user.name = patch.displayName.trim().slice(0, 32) || user.username;
    if (patch.city !== undefined) user.city = patch.city?.trim() ? patch.city.trim().slice(0, 48) : null;
    if (patch.bio !== undefined) user.bio = patch.bio?.trim() ? patch.bio.trim().slice(0, 160) : null;
    if (patch.tableNickname !== undefined) {
      user.tableNickname = patch.tableNickname?.trim() ? patch.tableNickname.trim().slice(0, 16) : null;
    }
    if (this.pool) {
      await this.pool.query(
        `UPDATE users SET name = $1, city = $2, bio = $3, table_nickname = $4 WHERE id = $5`,
        [user.name, user.city ?? null, user.bio ?? null, user.tableNickname ?? null, userId],
      );
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setUsername(userId: string, username: string): Promise<User | null> {
    await this.ensureLoaded();
    const user = this.users.get(userId);
    if (!user) return null;
    const parsed = UsernameSchema.safeParse(username.trim());
    if (!parsed.success) throw new AuthError('invalid_username', 'Enter a valid username');
    const next = parsed.data;
    const key = next.toLowerCase();
    const taken = this.usernameIndex.get(key);
    if (taken && taken !== userId) throw new AuthError('username_taken', 'Username already taken');
    this.usernameIndex.delete(user.username.toLowerCase());
    user.username = next;
    this.usernameIndex.set(key, userId);
    if (this.pool) {
      await this.pool.query(`UPDATE users SET username = $1, username_lower = $2 WHERE id = $3`, [
        next,
        key,
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setPrivacy(userId: string, privacy: Record<string, unknown>): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.privacy = privacy;
    if (this.pool) {
      await this.pool.query(`UPDATE users SET privacy = $1::jsonb WHERE id = $2`, [
        JSON.stringify(privacy),
        userId,
      ]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async setDailyBonusOn(userId: string, day: string): Promise<User | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.dailyBonusOn = day;
    if (this.pool) {
      await this.pool.query(`UPDATE users SET daily_bonus_on = $1 WHERE id = $2`, [day, userId]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  async listSessions(userId: string): Promise<Session[]> {
    const now = Date.now();
    if (this.kv) {
      const keys = await this.kv.sMembers(AUTH_KV_KEYS.userSessions(userId));
      const sessions: Session[] = [];
      for (const key of keys) {
        const grant = parseKvJson<KvGrant>(await this.kv.get(key));
        if (!grant || grant.userId !== userId) continue;
        const token = key.startsWith('auth:sess:') ? key.slice('auth:sess:'.length) : key;
        sessions.push({
          token,
          userId,
          expiresAt: grant.expiresAt,
          createdAt: grant.createdAt ?? grant.expiresAt - SESSION_TTL_MS,
          lastSeenAt: grant.lastSeenAt ?? grant.createdAt ?? now,
          userAgent: grant.userAgent ?? null,
          ip: grant.ip ?? null,
        });
      }
      return sessions.sort((a, b) => (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0));
    }
    return [...this.sessions.values()]
      .filter((s) => s.userId === userId && s.expiresAt > now)
      .sort((a, b) => (b.lastSeenAt ?? 0) - (a.lastSeenAt ?? 0));
  }

  async touchSession(token: string, meta?: { userAgent?: string | null; ip?: string | null }): Promise<void> {
    if (this.kv) {
      const key = AUTH_KV_KEYS.session(token);
      const grant = parseKvJson<KvGrant>(await this.kv.get(key));
      if (!grant) return;
      grant.lastSeenAt = Date.now();
      if (meta?.userAgent) grant.userAgent = meta.userAgent.slice(0, 240);
      if (meta?.ip) grant.ip = meta.ip.slice(0, 64);
      const ttl = ttlSecondsUntil(grant.expiresAt);
      if (ttl > 0) await this.kv.set(key, JSON.stringify(grant), ttl);
      return;
    }
    const session = this.sessions.get(token);
    if (!session) return;
    session.lastSeenAt = Date.now();
    if (meta?.userAgent) session.userAgent = meta.userAgent.slice(0, 240);
    if (meta?.ip) session.ip = meta.ip.slice(0, 64);
    if (this.pool) await this.upsertSessionPostgres(session);
  }

  poolOrNull(): Queryable | null {
    return this.pool;
  }

  /**
   * Permanently remove an account, its sessions, and WS tickets.
   * Username becomes available again. Returns the deleted user, or null if missing.
   */
  async deleteUser(userId: string): Promise<User | null> {
    await this.ensureLoaded();
    const user = this.users.get(userId);
    if (!user) return null;
    this.users.delete(userId);
    this.usernameIndex.delete(user.username.toLowerCase());
    this.unindexEmail(user);
    if (user.googleSub && this.googleSubIndex.get(user.googleSub) === userId) {
      this.googleSubIndex.delete(user.googleSub);
    }
    if (user.instagramId && this.instagramIdIndex.get(user.instagramId) === userId) {
      this.instagramIdIndex.delete(user.instagramId);
    }
    for (const [token, session] of this.sessions) {
      if (session.userId === userId) this.sessions.delete(token);
    }
    for (const [ticket, wsTicket] of this.tickets) {
      if (wsTicket.userId === userId) this.tickets.delete(ticket);
    }
    for (const [hash, record] of this.emailTokens) {
      if (record.userId === userId) this.emailTokens.delete(hash);
    }
    if (this.kv) {
      await this.kvDeleteIndexed(this.kv, AUTH_KV_KEYS.userSessions(userId));
      await this.kvDeleteIndexed(this.kv, AUTH_KV_KEYS.userTickets(userId));
      await this.kvDeleteIndexed(this.kv, AUTH_KV_KEYS.userEmailTokens(userId));
    }
    if (this.pool) {
      await this.pool.query(`DELETE FROM auth_sessions WHERE user_id = $1`, [userId]);
      await this.pool.query(`DELETE FROM auth_tickets WHERE user_id = $1`, [userId]);
      await this.pool.query(`DELETE FROM auth_email_tokens WHERE user_id = $1`, [userId]);
      await this.pool.query(`DELETE FROM table_chip_balances WHERE user_id = $1`, [userId]);
      await this.pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
    } else {
      await this.persistFile();
    }
    return user;
  }

  /** Without a KV store the ticket is only in memory; use `issueTicketAndPersist` to persist it. */
  async issueTicket(userId: string, ttlMs = WS_TICKET_TTL_MS): Promise<string> {
    const ticket = randomBytes(24).toString('hex');
    const wsTicket: WsTicket = { ticket, userId, expiresAt: Date.now() + ttlMs };
    if (this.kv) await this.kvPutTicket(this.kv, wsTicket);
    else this.tickets.set(ticket, wsTicket);
    return ticket;
  }

  async issueTicketAndPersist(userId: string, ttlMs = WS_TICKET_TTL_MS): Promise<string> {
    const ticket = await this.issueTicket(userId, ttlMs);
    if (this.kv) return ticket;
    const wsTicket = this.tickets.get(ticket)!;
    if (this.pool) {
      await this.upsertTicketPostgres(wsTicket);
      void this.maybeCleanupExpiredPostgres();
    } else {
      await this.persistFile();
    }
    return ticket;
  }

  async consumeTicket(ticket: string): Promise<User | null> {
    if (!ticket) return null;
    if (this.kv) {
      const grant = parseKvJson<KvGrant>(await this.kv.get(AUTH_KV_KEYS.ticket(ticket)));
      return grant ? (this.users.get(grant.userId) ?? null) : null;
    }
    const t = this.tickets.get(ticket);
    if (!t) return null;
    if (Date.now() > t.expiresAt) {
      this.tickets.delete(ticket);
      return null;
    }
    return this.users.get(t.userId) ?? null;
  }

  async seedUser(
    id: string,
    username: string,
    password: string,
    avatarId = 0,
  ): Promise<User> {
    await this.ensureLoaded();
    const key = username.toLowerCase();
    if (this.usernameIndex.has(key) || this.users.has(id)) {
      throw new AuthError('username_taken', 'Username or id already taken');
    }
    const user = this.newUser(id, username, await argon2.hash(password), clampAvatarId(avatarId));
    this.indexUser(user);
    await this.persistUserToPostgres(user);
    await this.persistFile();
    return user;
  }
}
