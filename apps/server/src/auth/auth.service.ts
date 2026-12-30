import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { dataSourceAsQueryable } from '../database/queryable.js';
import { KvService } from '../kv/kv.service.js';
import { MailService } from '../mail/mail.service.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import { GoogleIdTokenVerifier } from './auth.google.js';
import { InstagramOAuth } from './auth.instagram.js';
import { AuthStore } from './auth.store.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { canUseStreamingMode } from '@poker/protocol';
import { AuthError } from './auth.types.js';
import type {
  AuthSessionPayload,
  GoogleSignInResult,
  InstagramIdentity,
  PublicUser,
  Session,
  User,
} from './auth.types.js';

/**
 * Nest-managed AuthStore wired to TypeORM on boot.
 * File-backed AuthStore remains available for unit tests via direct construction.
 */
@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);
  private readonly store: AuthStore;

  constructor(
    private readonly config: ConfigService,
    private readonly siteConfig: SiteConfigService,
    private readonly google: GoogleIdTokenVerifier,
    private readonly instagram: InstagramOAuth,
    private readonly mail: MailService,
    private readonly kv: KvService,
    @InjectDataSource() private readonly dataSource: DataSource,
    @Optional() private readonly notifications?: NotificationsService,
  ) {
    const dataDir = this.config.get<string>('DATA_DIR') ?? `${process.cwd()}/data`;
    this.store = new AuthStore(dataDir);
    this.store.setPool(dataSourceAsQueryable(this.dataSource));
    this.store.setEconomyProvider(() => this.siteConfig.getEconomy());
    this.store.setDefaultUiThemeProvider(() => this.siteConfig.getUiLooks().defaultLook);
  }

  async onModuleInit(): Promise<void> {
    // Ensure site config defaults are loaded before any signup uses the grant.
    await this.siteConfig.asStore().init();
    this.store.setEconomyProvider(() => this.siteConfig.getEconomy());
    this.store.setDefaultUiThemeProvider(() => this.siteConfig.getUiLooks().defaultLook);
    await this.kv.ready();
    this.store.setKv(this.kv.isRedis() ? this.kv.asStore() : null);
    await this.store.init();
    this.logger.log(`Auth sessions stored in ${this.kv.isRedis() ? 'Redis' : 'Postgres/file'}`);
  }

  /** Escape hatch for modules that still take AuthStore (friends profiles). */
  asStore(): AuthStore {
    return this.store;
  }

  async signup(
    username: string,
    password: string,
    avatarId?: number,
    email?: string,
    meta?: { userAgent?: string | null; ip?: string | null },
  ): Promise<AuthSessionPayload> {
    const session = await this.store.signup(username, password, avatarId, email, meta);
    this.sendWelcomeInBackground(session.userId);
    return session;
  }

  /**
   * Welcome email for a brand-new account that has an email. An unconfirmed address gets a
   * confirm link in the same message. Never blocks or fails the sign-up.
   */
  private sendWelcomeInBackground(userId: string): void {
    if (this.notifications) {
      void this.notifications.notify(userId, {
        type: 'welcome',
        title: 'Welcome to Pokr',
        body: 'Your account is ready. Host a table, join friends with a room code, or jump into a contest.',
        href: '/',
        dedupeKey: `welcome:${userId}`,
      });
    }
    void (async () => {
      const user = this.store.getUser(userId);
      if (!user?.email) return;
      const confirmToken = user.emailVerified
        ? null
        : await this.store.createEmailToken(user.id, 'verify_email', user.email);
      await this.mail.sendWelcome(user.email, user.username, confirmToken);
    })().catch((err) => {
      this.logger.error(`Welcome email failed for user ${userId}`, err as Error);
    });
  }

  login(
    username: string,
    password: string,
    meta?: { userAgent?: string | null; ip?: string | null },
  ): Promise<AuthSessionPayload> {
    return this.store.login(username, password, meta);
  }

  setProfile(
    userId: string,
    patch: {
      displayName?: string;
      city?: string | null;
      bio?: string | null;
      tableNickname?: string | null;
    },
  ): Promise<User | null> {
    return this.store.setProfile(userId, patch);
  }

  setUsername(userId: string, username: string): Promise<User | null> {
    return this.store.setUsername(userId, username);
  }

  setPrivacy(userId: string, privacy: Record<string, unknown>): Promise<User | null> {
    return this.store.setPrivacy(userId, privacy);
  }

  setDailyBonusOn(userId: string, day: string): Promise<User | null> {
    return this.store.setDailyBonusOn(userId, day);
  }

  listSessions(userId: string): Promise<Session[]> {
    return this.store.listSessions(userId);
  }

  touchSession(token: string, meta?: { userAgent?: string | null; ip?: string | null }): Promise<void> {
    return this.store.touchSession(token, meta);
  }

  poolOrNull() {
    return this.store.poolOrNull();
  }

  async googleSignIn(
    idToken: string,
    opts: { username?: string; avatarId?: number },
  ): Promise<GoogleSignInResult & { email?: string | null }> {
    const identity = await this.google.verify(idToken);
    const result = await this.store.googleSignIn(identity, opts);
    if (result.kind === 'needs_username') return { ...result, email: identity.email };
    if (result.created) this.sendWelcomeInBackground(result.session.userId);
    return result;
  }

  async linkGoogle(userId: string, idToken: string): Promise<User> {
    const identity = await this.google.verify(idToken);
    return this.store.linkGoogle(userId, identity);
  }

  unlinkGoogle(userId: string): Promise<User> {
    return this.store.unlinkGoogle(userId);
  }

  instagramAuthorizeUrl(input: {
    intent: 'login' | 'link';
    next: string;
    userId?: string;
  }): string {
    const state = this.instagram.createState(input);
    return this.instagram.authorizeUrl(state);
  }

  async instagramSignInFromCode(
    code: string,
    state: string,
    opts: { username?: string; avatarId?: number; sessionUserId?: string },
  ): Promise<
    | { kind: 'session'; session: AuthSessionPayload; next: string }
    | {
        kind: 'needs_username';
        suggestedUsername: string;
        instagramUsername: string;
        pendingToken: string;
        next: string;
      }
    | { kind: 'linked'; user: User; next: string }
  > {
    const parsed = this.instagram.parseState(state);
    if (parsed.intent === 'link') {
      if (!opts.sessionUserId || opts.sessionUserId !== parsed.userId) {
        throw new AuthError('invalid_token', 'Sign in to connect Instagram');
      }
      const identity = await this.instagram.exchangeCode(code);
      return {
        kind: 'linked',
        user: await this.store.linkInstagram(opts.sessionUserId, identity),
        next: parsed.next,
      };
    }
    const identity = await this.instagram.exchangeCode(code);
    return this.finishInstagramSignIn(identity, opts, parsed.next);
  }

  async instagramSignInFromPending(
    pendingToken: string,
    opts: { username?: string; avatarId?: number },
  ) {
    const identity = this.instagram.parsePending(pendingToken);
    return this.finishInstagramSignIn(identity, opts, identity.next);
  }

  private async finishInstagramSignIn(
    identity: InstagramIdentity,
    opts: { username?: string; avatarId?: number },
    next: string,
  ): Promise<
    | { kind: 'session'; session: AuthSessionPayload; next: string }
    | {
        kind: 'needs_username';
        suggestedUsername: string;
        instagramUsername: string;
        pendingToken: string;
        next: string;
      }
  > {
    const result = await this.store.instagramSignIn(identity, opts);
    if (result.kind === 'needs_username') {
      return {
        kind: 'needs_username',
        suggestedUsername: result.suggestedUsername,
        instagramUsername: identity.username,
        pendingToken: this.instagram.createPending(identity, next),
        next,
      };
    }
    if (result.created) this.sendWelcomeInBackground(result.session.userId);
    return { kind: 'session', session: result.session, next };
  }

  unlinkInstagram(userId: string): Promise<User> {
    return this.store.unlinkInstagram(userId);
  }

  /** Save a recovery email and send a confirmation link (no-op send if already verified). */
  async setEmail(userId: string, email: string): Promise<User> {
    const user = await this.store.setEmail(userId, email);
    if (!user.emailVerified) await this.sendVerification(user);
    return user;
  }

  async resendVerification(userId: string): Promise<User | null> {
    const user = this.store.getUser(userId);
    if (!user?.email || user.emailVerified) return user ?? null;
    await this.sendVerification(user);
    return user;
  }

  private async sendVerification(user: User): Promise<void> {
    if (!user.email) return;
    const token = await this.store.createEmailToken(user.id, 'verify_email', user.email);
    await this.mail.sendVerifyEmail(user.email, user.username, token);
  }

  async verifyEmail(token: string): Promise<User> {
    const user = await this.store.verifyEmail(token);
    if (this.notifications) {
      await this.notifications.notify(user.id, {
        type: 'security_email_verified',
        title: 'Email confirmed',
        body: 'Your recovery email is confirmed. You can now reset your password by email.',
        href: '/profile',
      });
    }
    return user;
  }

  /** Emails a reset link when the account has a verified email; silently does nothing otherwise. */
  async requestPasswordReset(identifier: string): Promise<void> {
    const user = this.store.findRecoverableUser(identifier);
    if (!user?.email) return;
    const token = await this.store.createEmailToken(user.id, 'reset_password', user.email);
    try {
      await this.mail.sendPasswordReset(user.email, user.username, token);
    } catch (err) {
      this.logger.error(`Password reset email failed for user ${user.id}`, err as Error);
    }
  }

  isResetTokenValid(token: string): Promise<boolean> {
    return this.store.isResetTokenValid(token);
  }

  async resetPassword(token: string, password: string): Promise<User> {
    const user = await this.store.resetPassword(token, password);
    if (this.notifications) {
      await this.notifications.notify(user.id, {
        type: 'security_password_changed',
        title: 'Password changed',
        body: 'Your Pokr password was reset. If this was not you, contact support immediately.',
        href: '/profile',
      });
    }
    return user;
  }

  async changePassword(
    userId: string,
    currentPassword: string | undefined,
    newPassword: string,
  ): Promise<AuthSessionPayload> {
    const session = await this.store.changePassword(userId, currentPassword, newPassword);
    if (this.notifications) {
      await this.notifications.notify(userId, {
        type: 'security_password_changed',
        title: 'Password changed',
        body: 'Your Pokr password was changed. If this was not you, reset it right away.',
        href: '/profile',
      });
    }
    return session;
  }

  resolveSession(token: string): Promise<User | null> {
    return this.store.resolveSession(token);
  }

  revokeSession(token: string): Promise<void> {
    return this.store.revokeSession(token);
  }

  revokeAllSessions(userId: string): Promise<void> {
    return this.store.revokeAllSessions(userId);
  }

  getUser(id: string): User | undefined {
    return this.store.getUser(id);
  }

  hasUser(userId: string): boolean {
    return this.store.hasUser(userId);
  }

  getChipBalance(userId: string): number | undefined {
    return this.store.getChipBalance(userId);
  }

  setChipBalance(userId: string, balance: number): Promise<void> {
    return this.store.setChipBalance(userId, balance);
  }

  getWhuffieBalance(userId: string): number | undefined {
    return this.store.getWhuffieBalance(userId);
  }

  setWhuffieBalance(userId: string, balance: number): Promise<void> {
    return this.store.setWhuffieBalance(userId, balance);
  }

  setAvatarId(userId: string, avatarId: number): Promise<User | null> {
    return this.store.setAvatarId(userId, avatarId);
  }

  setAvatarUrl(userId: string, avatarUrl: string | null): Promise<User | null> {
    return this.store.setAvatarUrl(userId, avatarUrl);
  }

  setTableColorId(userId: string, tableColorId: number): Promise<User | null> {
    return this.store.setTableColorId(userId, tableColorId);
  }

  setCardThemeId(userId: string, cardThemeId: string): Promise<User | null> {
    return this.store.setCardThemeId(userId, cardThemeId);
  }

  setEquippedBadgeId(userId: string, equippedBadgeId: string | null): Promise<User | null> {
    return this.store.setEquippedBadgeId(userId, equippedBadgeId);
  }

  setFeaturedTrophyIds(userId: string, featuredTrophyIds: string[] | null): Promise<User | null> {
    return this.store.setFeaturedTrophyIds(userId, featuredTrophyIds);
  }

  setUiTheme(userId: string, uiTheme: string): Promise<User | null> {
    return this.store.setUiTheme(userId, uiTheme);
  }

  setTableLayout(userId: string, tableLayout: string): Promise<User | null> {
    return this.store.setTableLayout(userId, tableLayout);
  }

  setSfxMuted(userId: string, sfxMuted: boolean): Promise<User | null> {
    return this.store.setSfxMuted(userId, sfxMuted);
  }

  setShowWinModal(userId: string, showWinModal: boolean): Promise<User | null> {
    return this.store.setShowWinModal(userId, showWinModal);
  }

  setStreamingMode(userId: string, streamingMode: boolean): Promise<User | null> {
    return this.store.setStreamingMode(userId, streamingMode);
  }

  isStreamingMode(userId: string): boolean {
    const user = this.getUser(userId);
    return !!user && canUseStreamingMode(user.username) && user.streamingMode === true;
  }

  setKeyboardShortcuts(
    userId: string,
    shortcuts: Record<string, string>,
  ): Promise<User | null> {
    return this.store.setKeyboardShortcuts(userId, shortcuts);
  }

  setLearnProgress(
    userId: string,
    progress: Record<string, unknown>,
  ): Promise<User | null> {
    return this.store.setLearnProgress(userId, progress);
  }

  incrementHandsPlayed(userId: string): Promise<void> {
    return this.store.incrementHandsPlayed(userId);
  }

  applyHandsPlayedCounts(counts: Map<string, number>): Promise<void> {
    return this.store.applyHandsPlayedCounts(counts);
  }

  getUserByUsername(username: string): User | undefined {
    return this.store.getUserByUsername(username);
  }

  getPublicUser(id: string): PublicUser | undefined {
    return this.store.getPublicUser(id);
  }

  listUsers(): User[] {
    return this.store.listUsers();
  }

  deleteUser(userId: string): Promise<User | null> {
    return this.store.deleteUser(userId);
  }

  setUserRole(userId: string, role: 'player' | 'admin'): Promise<User | null> {
    return this.store.setUserRole(userId, role);
  }

  issueTicket(userId: string, ttlMs?: number): Promise<string> {
    return this.store.issueTicket(userId, ttlMs);
  }

  issueTicketAndPersist(userId: string, ttlMs?: number): Promise<string> {
    return this.store.issueTicketAndPersist(userId, ttlMs);
  }

  consumeTicket(ticket: string): Promise<User | null> {
    return this.store.consumeTicket(ticket);
  }
}
