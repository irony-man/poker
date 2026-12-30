import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpException,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { isDevServer } from '../config/dev-env.js';
import {
  AvatarUploadUrlBodySchema,
  ChangePasswordBodySchema,
  GoogleLinkBodySchema,
  SetEmailBodySchema,
  GiftWhuffiesBodySchema,
  UpdateMeBodySchema,
  UsernameSchema,
  canUseStreamingMode,
  clampKeyboardShortcuts,
  isMilestoneBadgeUnlocked,
  normalizeFeaturedTrophyIds,
  parseRecapYear,
  resolveUiLook,
  type PlayerRating,
  type UiLooksConfig,
} from '@poker/protocol';
import { RatingService } from '../ratings/rating.service.js';
import { toAuthHttpError } from '../auth/auth.errors.js';
import { AuthError } from '../auth/auth.types.js';
import { CurrentUser } from '../common/session-auth.guard.js';
import { SessionAuthGuard } from '../common/session-auth.guard.js';
import type { User } from '../auth/auth.types.js';
import { AuthService } from '../auth/auth.service.js';
import { FriendsService } from '../friends/friends.service.js';
import {
  HistoryService,
  toOwnerHandRows,
  type AnalysisQuery,
} from '../history/history.service.js';
import { parseTogetherQuery } from '../history/tables-together.js';
import { ALLOWED_AVATAR_CONTENT_TYPES } from '../storage/storage.constants.js';
import { StorageService } from '../storage/storage.service.js';
import { WalletService } from '../wallet/wallet.service.js';
import { WalletError } from '../wallet/wallet.constants.js';
import { denyGiftWhuffies } from '../wallet/gift-whuffies.js';
import { listTrailFromQuery } from '../wallet/wallet-trail.query.js';
import { PrivacyService } from '../account/privacy.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { TrophyService } from '../trophies/trophy.service.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import { clampTableLayout } from '../table-layout.js';
import {
  clampCardThemeId,
  resolveDefaultCardThemeId,
} from '../card-face-theme.js';

function analysisQueryFrom(query: Record<string, unknown>): AnalysisQuery {
  const num = (raw: unknown): number | undefined => {
    if (typeof raw !== 'string' || raw === '') return undefined;
    const n = Number(raw);
    return Number.isFinite(n) ? n : undefined;
  };
  const vsRaw = typeof query.vs === 'string' ? query.vs.trim() : '';
  return {
    tableId: typeof query.tableId === 'string' && query.tableId ? query.tableId : undefined,
    opponents:
      query.opponents === 'bots' || query.opponents === 'players' ? query.opponents : undefined,
    vs: vsRaw || undefined,
    since: num(query.since),
    before: num(query.before),
    limit: num(query.limit),
  };
}

function toMeProfile(
  user: User,
  chipBalance: number,
  whuffieBalance: number,
  friendCount: number,
  uiLooks: UiLooksConfig,
  rating: PlayerRating,
) {
  return {
    id: user.id,
    username: user.username,
    name: user.name,
    avatarId: user.avatarId,
    avatarUrl: user.avatarUrl,
    tableColorId: user.tableColorId,
    cardThemeId: user.cardThemeId,
    uiTheme: resolveUiLook(uiLooks, user.uiTheme),
    tableLayout: clampTableLayout(user.tableLayout),
    sfxMuted: user.sfxMuted === true,
    showWinModal: user.showWinModal !== false,
    ...(canUseStreamingMode(user.username)
      ? { streamingMode: user.streamingMode === true }
      : {}),
    keyboardShortcuts: clampKeyboardShortcuts(user.keyboardShortcuts ?? {}),
    email: user.email,
    emailVerified: user.emailVerified,
    googleLinked: user.googleSub !== null,
    googleEmail: user.googleSub !== null ? user.googleEmail : null,
    instagramLinked: user.instagramId !== null,
    instagramUsername: user.instagramId !== null ? user.instagramUsername : null,
    hasPassword: user.passwordHash !== null,
    createdAt: user.createdAt,
    chipBalance,
    whuffieBalance,
    rating,
    handsPlayed: user.handsPlayed ?? 0,
    equippedBadgeId: user.equippedBadgeId ?? null,
    featuredTrophyIds: user.featuredTrophyIds ?? null,
    city: user.city ?? null,
    bio: user.bio ?? null,
    tableNickname: user.tableNickname ?? null,
    friendCount,
    role: user.role,
    isAdmin: user.isAdmin === true || user.role === 'admin' || user.role === 'superadmin',
    isSuperAdmin: user.role === 'superadmin',
  };
}

@Controller('api')
@UseGuards(SessionAuthGuard)
export class UsersController {
  constructor(
    private readonly auth: AuthService,
    private readonly wallet: WalletService,
    private readonly friends: FriendsService,
    private readonly history: HistoryService,
    private readonly storage: StorageService,
    private readonly site: SiteConfigService,
    private readonly trophies: TrophyService,
    private readonly privacy: PrivacyService,
    private readonly realtime: RealtimeService,
    private readonly notifications: NotificationsService,
    private readonly ratings: RatingService,
  ) {}

  @Get('me')
  async me(@CurrentUser() user: User) {
    await this.wallet.ensureStartingBalance(user.id);
    await this.wallet.ensureStartingWhuffies(user.id);
    const fresh = this.auth.getUser(user.id);
    if (!fresh) {
      throw new UnauthorizedException({ error: 'Unknown user' });
    }
    return this.profileFor(fresh);
  }

  private async profileFor(user: User) {
    const [friendCount, rating] = await Promise.all([
      this.friends.countFriends(user.id),
      this.ratings.ratingFor(user.id),
    ]);
    return toMeProfile(
      user,
      this.wallet.getBalance(user.id),
      this.wallet.getWhuffieBalance(user.id),
      friendCount,
      this.site.getUiLooks(),
      rating,
    );
  }

  @Get('me/rating')
  myRating(@CurrentUser() user: User) {
    return this.ratings.overview(user.id);
  }

  /** Set the recovery email and send a confirmation link. */
  @Put('me/email')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async setEmail(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = SetEmailBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: 'Enter a valid email address' });
    }
    let updated: User;
    try {
      updated = await this.auth.setEmail(user.id, parsed.data.email);
    } catch (err) {
      if (err instanceof AuthError) throw toAuthHttpError(err, 'Could not save email');
      throw new ServiceUnavailableException({
        error: 'Email saved, but the confirmation email could not be sent. Try "Resend" later.',
      });
    }
    return this.profileFor(updated);
  }

  @Post('me/email/resend')
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async resendEmail(@CurrentUser() user: User) {
    try {
      const updated = await this.auth.resendVerification(user.id);
      if (!updated) throw new UnauthorizedException({ error: 'Unknown user' });
      return this.profileFor(updated);
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new ServiceUnavailableException({
        error: 'Could not send the confirmation email. Try again later.',
      });
    }
  }

  /** Change the password (or set one on a social-only account); returns a fresh session. */
  @Post('me/password')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async changePassword(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = ChangePasswordBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: 'New password must be 6–128 characters' });
    }
    try {
      return await this.auth.changePassword(
        user.id,
        parsed.data.currentPassword,
        parsed.data.newPassword,
      );
    } catch (err) {
      // 400, not 401: a wrong current password must not look like an expired session.
      if (err instanceof AuthError && err.code === 'invalid_credentials') {
        throw new BadRequestException({ error: err.message });
      }
      throw toAuthHttpError(err, 'Could not change password');
    }
  }

  @Post('me/google')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async linkGoogle(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = GoogleLinkBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    try {
      return this.profileFor(await this.auth.linkGoogle(user.id, parsed.data.idToken));
    } catch (err) {
      throw toAuthHttpError(err, 'Could not connect Google');
    }
  }

  @Delete('me/google')
  async unlinkGoogle(@CurrentUser() user: User) {
    try {
      return this.profileFor(await this.auth.unlinkGoogle(user.id));
    } catch (err) {
      throw toAuthHttpError(err, 'Could not disconnect Google');
    }
  }

  @Delete('me/instagram')
  async unlinkInstagram(@CurrentUser() user: User) {
    try {
      return this.profileFor(await this.auth.unlinkInstagram(user.id));
    } catch (err) {
      throw toAuthHttpError(err, 'Could not disconnect Instagram');
    }
  }

  @Get('me/tables')
  async myTables(@CurrentUser() user: User, @Query() query: Record<string, unknown>) {
    return this.history.presentSharedTables({
      viewerId: user.id,
      otherId: null,
      query: parseTogetherQuery(query),
      headsUpTableIds: (ids, metas) => this.friends.headsUpTableIds(ids, metas),
    });
  }

  @Get('me/recap/:year')
  async myRecap(
    @CurrentUser() user: User,
    @Param('year') rawYear: string,
    @Query('refresh') refresh?: string,
  ) {
    const year = parseRecapYear(rawYear);
    if (year == null) throw new BadRequestException({ error: 'Invalid year' });
    return this.history.recapYear(
      user.id,
      year,
      {
        username: user.username,
        name: user.name,
        avatarId: user.avatarId,
        avatarUrl: user.avatarUrl,
      },
      { refresh: refresh === '1' || refresh === 'true' },
    );
  }

  @Post('me/recap/:year/banter')
  @HttpCode(200)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  async myRecapBanter(
    @CurrentUser() user: User,
    @Param('year') rawYear: string,
    @Body() body: unknown,
  ) {
    const year = parseRecapYear(rawYear);
    if (year == null) throw new BadRequestException({ error: 'Invalid year' });
    const force =
      !!body && typeof body === 'object' && (body as { force?: unknown }).force === true;
    return this.history.recapBanter(
      user.id,
      year,
      {
        username: user.username,
        name: user.name,
        avatarId: user.avatarId,
        avatarUrl: user.avatarUrl,
      },
      { force: force || undefined },
    );
  }

  @Get('me/recap/:year/banter')
  async myRecapBanterCached(@CurrentUser() user: User, @Param('year') rawYear: string) {
    const year = parseRecapYear(rawYear);
    if (year == null) throw new BadRequestException({ error: 'Invalid year' });
    const cached = await this.history.getCachedRecapBanter(user.id, year);
    if (cached) return cached;
    return this.history.recapBanter(user.id, year, {
      username: user.username,
      name: user.name,
      avatarId: user.avatarId,
      avatarUrl: user.avatarUrl,
    });
  }

  @Get('me/hands')
  async myHands(@CurrentUser() user: User, @Query('limit') limit?: string) {
    const n = limit ? Number(limit) : 50;
    const hands = toOwnerHandRows(
      await this.history.listHandsForUser(user.id, Number.isFinite(n) ? n : 50),
      user.id,
    );
    return { hands };
  }

  @Get('me/analysis/hands')
  async myAnalysisHands(@CurrentUser() user: User, @Query() query: Record<string, unknown>) {
    return this.history.listAnalysisHands(user.id, analysisQueryFrom(query));
  }

  @Get('me/analysis/tables')
  async myAnalysisTables(@CurrentUser() user: User, @Query() query: Record<string, unknown>) {
    return this.history.listAnalysisTables(user.id, analysisQueryFrom(query));
  }

  @Get('me/analysis/coach/quota')
  myCoachQuota(@CurrentUser() user: User, @Query('tableId') tableId?: string) {
    const id = typeof tableId === 'string' && tableId ? tableId : undefined;
    return this.history.coachQuotaFor(user.id, id);
  }

  @Post('me/analysis/coach')
  async coachTable(@CurrentUser() user: User, @Body() body: unknown) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException({ error: 'tableId is required' });
    }
    const record = body as Record<string, unknown>;
    if (Object.keys(record).some((key) => key !== 'tableId' && key !== 'rerun')) {
      throw new BadRequestException({ error: 'Only tableId and rerun are accepted' });
    }
    const tableId = typeof record.tableId === 'string' ? record.tableId.trim() : '';
    if (!tableId || tableId.length > 200) throw new BadRequestException({ error: 'tableId is required' });
    if (record.rerun !== undefined && typeof record.rerun !== 'boolean') {
      throw new BadRequestException({ error: 'rerun must be a boolean' });
    }
    const rerun = record.rerun === true;
    if (rerun && !isDevServer()) {
      throw new ForbiddenException({ error: 'Rerunning analysis is only available on the dev server' });
    }
    const outcome = await this.history.queueCoachTable(user.id, tableId, new Date(), { rerun });
    if (outcome.ok) return outcome;
    const payload = {
      error: outcome.message,
      limit: outcome.limit,
      used: outcome.used,
      remaining: outcome.remaining,
    };
    if (outcome.code === 'limit') throw new HttpException(payload, 429);
    if (outcome.code === 'unconfigured' || outcome.code === 'llm') {
      throw new ServiceUnavailableException(payload);
    }
    throw new BadRequestException(payload);
  }

  @Get('me/wallet/trail')
  myWalletTrail(@CurrentUser() user: User, @Query() query: Record<string, unknown>) {
    return listTrailFromQuery(this.wallet, user.id, query);
  }

  @Get('me/learn')
  myLearnProgress(@CurrentUser() user: User) {
    const fresh = this.auth.getUser(user.id);
    return { progress: fresh?.learnProgress ?? {} };
  }

  @Put('me/learn')
  async saveLearnProgress(@CurrentUser() user: User, @Body() body: unknown) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw new BadRequestException({ error: 'Invalid learn progress payload' });
    }
    const raw = (body as { progress?: unknown }).progress ?? body;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      throw new BadRequestException({ error: 'Invalid learn progress payload' });
    }
    const serialized = JSON.stringify(raw);
    if (serialized.length > 16_384) {
      throw new BadRequestException({ error: 'Learn progress payload too large' });
    }
    const updated = await this.auth.setLearnProgress(user.id, raw as Record<string, unknown>);
    return { progress: updated?.learnProgress ?? {} };
  }

  @Post('me/avatar/upload-url')
  async avatarUploadUrl(@CurrentUser() user: User, @Body() body: unknown) {
    if (!this.storage.isConfigured()) {
      throw new ServiceUnavailableException({ error: 'File storage is not configured' });
    }
    const parsed = AvatarUploadUrlBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const ext = ALLOWED_AVATAR_CONTENT_TYPES[parsed.data.contentType];
    const key = this.storage.avatarUploadKey(user.id, ext);
    const result = await this.storage.createPresignedUpload({
      key,
      contentType: parsed.data.contentType,
      contentLength: parsed.data.contentLength,
    });
    return result;
  }

  @Patch('me')
  async patchMe(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = UpdateMeBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    let updated: User | null = this.auth.getUser(user.id) ?? null;
    if (!updated) {
      throw new UnauthorizedException({ error: 'Unknown user' });
    }

    if (parsed.data.avatarUrl !== undefined) {
      if (parsed.data.avatarUrl === null) {
        const previous = updated.avatarUrl;
        updated = await this.auth.setAvatarUrl(user.id, null);
        if (previous) {
          const key = this.storage.keyFromPublicUrl(previous);
          if (key) void this.storage.deleteObject(key);
        }
      } else {
        if (!this.storage.isConfigured()) {
          throw new ServiceUnavailableException({ error: 'File storage is not configured' });
        }
        if (!this.storage.isAllowedAvatarUrl(parsed.data.avatarUrl)) {
          throw new BadRequestException({ error: 'Invalid avatar URL' });
        }
        const key = this.storage.keyFromPublicUrl(parsed.data.avatarUrl);
        if (!key || !key.startsWith(`uploads/avatars/${user.id}/`)) {
          throw new BadRequestException({ error: 'Avatar URL must belong to your account' });
        }
        const exists = await this.storage.headObject(key);
        if (!exists) {
          throw new BadRequestException({ error: 'Uploaded avatar not found' });
        }
        const previous = updated.avatarUrl;
        updated = await this.auth.setAvatarUrl(user.id, parsed.data.avatarUrl);
        if (previous && previous !== parsed.data.avatarUrl) {
          const oldKey = this.storage.keyFromPublicUrl(previous);
          if (oldKey) void this.storage.deleteObject(oldKey);
        }
      }
    }

    if (parsed.data.avatarId !== undefined) {
      updated = await this.auth.setAvatarId(user.id, parsed.data.avatarId);
    }
    if (parsed.data.tableColorId !== undefined) {
      updated = await this.auth.setTableColorId(user.id, parsed.data.tableColorId);
    }
    if (parsed.data.cardThemeId !== undefined) {
      const themes = this.site.getCardThemes();
      const allowed = themes.map((t) => t.id);
      const fallback = resolveDefaultCardThemeId(themes);
      const nextId = clampCardThemeId(parsed.data.cardThemeId, allowed, fallback);
      updated = await this.auth.setCardThemeId(user.id, nextId);
    }
    if (parsed.data.uiTheme !== undefined) {
      const nextLook = resolveUiLook(this.site.getUiLooks(), parsed.data.uiTheme);
      updated = await this.auth.setUiTheme(user.id, nextLook);
    }
    if (parsed.data.tableLayout !== undefined) {
      updated = await this.auth.setTableLayout(user.id, parsed.data.tableLayout);
    }
    if (parsed.data.sfxMuted !== undefined) {
      updated = await this.auth.setSfxMuted(user.id, parsed.data.sfxMuted);
    }
    if (parsed.data.showWinModal !== undefined) {
      updated = await this.auth.setShowWinModal(user.id, parsed.data.showWinModal);
    }
    if (parsed.data.streamingMode !== undefined) {
      if (!canUseStreamingMode(user.username)) {
        throw new ForbiddenException({ error: 'Streaming mode is not available on this account' });
      }
      updated = await this.auth.setStreamingMode(user.id, parsed.data.streamingMode);
    }
    if (parsed.data.keyboardShortcuts !== undefined) {
      updated = await this.auth.setKeyboardShortcuts(
        user.id,
        clampKeyboardShortcuts(parsed.data.keyboardShortcuts),
      );
    }
    if (parsed.data.username !== undefined) {
      try {
        updated = await this.auth.setUsername(user.id, parsed.data.username);
      } catch (err) {
        if (err instanceof AuthError) throw toAuthHttpError(err, 'Could not change username');
        throw err;
      }
    }
    if (
      parsed.data.displayName !== undefined ||
      parsed.data.city !== undefined ||
      parsed.data.bio !== undefined ||
      parsed.data.tableNickname !== undefined
    ) {
      updated = await this.auth.setProfile(user.id, {
        displayName: parsed.data.displayName,
        city: parsed.data.city,
        bio: parsed.data.bio,
        tableNickname: parsed.data.tableNickname,
      });
    }
    if (parsed.data.equippedBadgeId !== undefined) {
      const nextBadge = parsed.data.equippedBadgeId;
      if (nextBadge !== null && !isMilestoneBadgeUnlocked(nextBadge, user.handsPlayed ?? 0)) {
        throw new BadRequestException({ error: 'Badge is not unlocked yet' });
      }
      updated = await this.auth.setEquippedBadgeId(user.id, nextBadge);
    }
    if (parsed.data.featuredTrophyIds !== undefined) {
      const requested = normalizeFeaturedTrophyIds(parsed.data.featuredTrophyIds);
      if (requested && requested.length > 0) {
        const earned = new Set(
          (await this.trophies.shelfFor(user.id, { includeLocked: false })).map((trophy) => trophy.id),
        );
        if (requested.some((id) => !earned.has(id))) {
          throw new BadRequestException({ error: 'Only earned trophies can be featured' });
        }
      }
      updated = await this.auth.setFeaturedTrophyIds(user.id, requested);
    }
    if (!updated) {
      throw new UnauthorizedException({ error: 'Unknown user' });
    }
    return this.profileFor(updated);
  }

  @Get('me/hands/stats')
  async myHandStats(@CurrentUser() user: User) {
    return this.history.handStatsForUser(user.id);
  }

  @Post('users/:username/gift-whuffies')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async giftWhuffies(
    @CurrentUser() user: User,
    @Param('username') rawUsername: string,
    @Body() body: unknown,
  ) {
    const parsedBody = GiftWhuffiesBodySchema.safeParse(body);
    if (!parsedBody.success) {
      throw new BadRequestException({ error: 'Enter a whole number of Whuffies to gift' });
    }
    const parsedName = UsernameSchema.safeParse(rawUsername);
    const recipient = parsedName.success ? this.auth.getUserByUsername(parsedName.data) : undefined;
    const rel = recipient
      ? await this.friends.getRelationship(user.id, recipient.id)
      : { relationship: 'none' as const };
    const areFriends = rel.relationship === 'friends' || rel.relationship === 'self';
    const canSee = recipient
      ? this.privacy.canSeeProfile(user.id, recipient, areFriends)
      : false;
    const denied = denyGiftWhuffies({
      senderId: user.id,
      rawUsername,
      recipient,
      canSeeProfile: canSee,
    });
    if (denied) {
      if (denied.status === 404) throw new NotFoundException({ error: denied.error });
      throw new BadRequestException({ error: denied.error });
    }
    const target = recipient!;
    try {
      await this.wallet.ensureStartingWhuffies(user.id);
      await this.wallet.ensureStartingWhuffies(target.id);
      const result = await this.wallet.transferWhuffies(user.id, target.id, parsedBody.data.amount);
      this.realtime.sendToUser(user.id, {
        type: 'wallet_update',
        whuffieBalance: result.fromBalance,
      });
      this.realtime.sendToUser(target.id, {
        type: 'wallet_update',
        whuffieBalance: result.toBalance,
      });
      const amount = parsedBody.data.amount;
      const unit = amount === 1 ? 'Whuffie' : 'Whuffies';
      await this.notifications.notify(target.id, {
        type: 'whuffie_gift',
        title: 'Whuffies received',
        body: `${user.username} gifted you ${amount.toLocaleString()} ${unit}`,
        href: '/profile?tab=wallet&currency=whuffies',
        actorUserId: user.id,
        payload: {
          amount,
          fromUserId: user.id,
          fromUsername: user.username,
          balance: result.toBalance,
        },
      });
      return {
        ok: true as const,
        amount,
        balance: result.fromBalance,
        recipientBalance: result.toBalance,
        username: target.username,
      };
    } catch (err) {
      if (err instanceof WalletError) {
        throw new BadRequestException({ error: err.message, code: err.code });
      }
      throw err;
    }
  }
}
