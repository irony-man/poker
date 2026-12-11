import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Optional,
  Param,
  Patch,
  Post,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import {
  GAME_CATALOG_IDS,
  LEGAL_DATE_RE,
  LOBBY_NAV_IDS,
  MAX_LEGAL_BODY_CHARS,
  MAX_LEGAL_TITLE_CHARS,
  MAX_MOBILE_TABS,
  MOBILE_TAB_IDS,
  SoundUploadUrlBodySchema,
  SiteImageUploadUrlBodySchema,
  UI_LOOK_IDS,
  UiThemeSchema,
  type GameCatalogId,
  type LobbyNavId,
  type MobileTabId,
} from '@poker/protocol';
import { z } from 'zod';
import { AuthService } from '../auth/auth.service.js';
import type { User } from '../auth/auth.types.js';
import { AdminGuard } from '../common/admin.guard.js';
import { CurrentUser, SessionAuthGuard } from '../common/session-auth.guard.js';
import { ContestsService } from '../contests/contests.service.js';
import { FriendsService } from '../friends/friends.service.js';
import { HistoryService } from '../history/history.service.js';
import { LudoRoomsService } from '../ludo/ludo.service.js';
import { PresenceService } from '../presence/presence.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { RoomsService } from '../rooms/rooms.service.js';
import { SiteConfigService } from '../site-config/site-config.service.js';
import { normalizeCardFaceThemes } from '../card-face-theme.js';
import { normalizeBotGroup, normalizeBotGroupLabels } from '../site-config/site-config.types.js';
import {
  ALLOWED_SITE_IMAGE_CONTENT_TYPES,
  ALLOWED_SOUND_CONTENT_TYPES,
} from '../storage/storage.constants.js';
import { StorageService } from '../storage/storage.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { MAX_TABLE_GAME_MIN_HANDS, WalletError } from '../wallet/wallet.constants.js';
import { WalletService } from '../wallet/wallet.service.js';
import { listTrailFromQuery } from '../wallet/wallet-trail.query.js';

const AnnouncementBody = z.object({
  enabled: z.boolean(),
  text: z.string().max(2000),
});

const BotChatStartersBody = z.object({
  starters: z.array(z.string().max(500)).min(1).max(20),
});

const TableChatPresetsBody = z.object({
  presets: z.array(z.string().max(60)).min(1).max(12),
});

const LegalDocBody = z.object({
  title: z.string().trim().min(1).max(MAX_LEGAL_TITLE_CHARS),
  lastUpdated: z.string().trim().regex(LEGAL_DATE_RE, 'Use YYYY-MM-DD'),
  body: z.string().trim().min(1).max(MAX_LEGAL_BODY_CHARS),
});

const LegalBody = z.object({
  privacy: LegalDocBody,
  terms: LegalDocBody,
});

const LobbyNavBody = z.object({
  items: z
    .array(
      z.object({
        id: z.enum(LOBBY_NAV_IDS as unknown as [LobbyNavId, ...LobbyNavId[]]),
        visible: z.boolean(),
      }),
    )
    .max(LOBBY_NAV_IDS.length)
    .refine((items) => new Set(items.map((i) => i.id)).size === items.length, {
      message: 'Duplicate sidebar item',
    }),
  games: z
    .array(
      z.object({
        id: z.enum(GAME_CATALOG_IDS as unknown as [GameCatalogId, ...GameCatalogId[]]),
        visible: z.boolean(),
      }),
    )
    .max(GAME_CATALOG_IDS.length)
    .refine((items) => new Set(items.map((i) => i.id)).size === items.length, {
      message: 'Duplicate game',
    })
    .optional(),
  mobileTabBar: z
    .array(z.enum(MOBILE_TAB_IDS as unknown as [MobileTabId, ...MobileTabId[]]))
    .max(MAX_MOBILE_TABS)
    .refine((tabs) => new Set(tabs).size === tabs.length, {
      message: 'Duplicate mobile tab',
    })
    .optional(),
});

const UiLooksBody = z
  .object({
    visible: z.array(UiThemeSchema).min(1).max(UI_LOOK_IDS.length),
    defaultLook: UiThemeSchema,
  })
  .refine((b) => b.visible.includes(b.defaultLook), {
    message: 'The default look must be visible',
  });

const EconomyBody = z.object({
  startingChipGrant: z.number().int().positive().optional(),
  refillThreshold: z.number().int().positive().optional(),
  refillGrant: z.number().int().positive().optional(),
  startingWhuffieGrant: z.number().int().nonnegative().optional(),
  tableGameWhuffies: z.number().int().nonnegative().max(100_000).optional(),
  tableGameMinHands: z.number().int().nonnegative().max(MAX_TABLE_GAME_MIN_HANDS).optional(),
});

/** Out-of-range public table timings are clamped by `normalizePublicTableTimings`. */
const RoomSettingsBody = z.object({
  inactivityMinutes: z.number().int().min(1).max(24 * 60).optional(),
  analysisDailyLimit: z.number().int().min(0).max(200).optional(),
  analysisCoachPrompt: z.string().max(8_000).optional(),
  publicTable: z
    .object({
      botFillSeconds: z.number().int().positive().optional(),
      nextHandSeconds: z.number().int().positive().optional(),
      turnSeconds: z.number().int().positive().optional(),
      idleCloseSeconds: z.number().int().positive().optional(),
    })
    .optional(),
});

const CreditBody = z.object({
  amount: z.number().int().positive().max(100_000_000),
});

const HomeFeatureBody = z.object({
  title: z.string().min(1).max(120),
  body: z.string().min(1).max(2000),
  cta: z.string().min(1).max(80),
  href: z.string().min(1).max(500),
  image: z.string().min(1).max(500),
  imageAlt: z.string().min(1).max(200),
  imageFirst: z.boolean(),
});

const CopyThemeBody = z.enum(['v1', 'v2']);

const HomeFeaturesBody = z.object({
  features: z.array(HomeFeatureBody).min(1).max(12),
  theme: CopyThemeBody.optional(),
});

const PageCopyBody = z.object({
  title: z.string().min(1).max(200),
  subtitle: z.string().min(1).max(2000),
  image: z.string().max(500).optional(),
  imageAlt: z.string().max(200).optional(),
});

const PagesBody = z.object({
  pages: z.object({
    host: PageCopyBody,
    join: PageCopyBody,
    public: PageCopyBody,
    contests: PageCopyBody,
    friends: PageCopyBody,
    solo: PageCopyBody,
    chat: PageCopyBody,
    arcade: PageCopyBody,
    ludo: PageCopyBody,
    snakes: PageCopyBody,
    memory: PageCopyBody,
    courtpiece: PageCopyBody,
    signIn: PageCopyBody,
    signUp: PageCopyBody,
    homeAuthFooter: PageCopyBody,
  }),
  theme: CopyThemeBody.optional(),
});

const BotPersonalityIdSchema = z.enum([
  'balanced',
  'tight',
  'loose',
  'aggro',
  'passive',
  'maniac',
  'caller',
  'nit',
  'lag',
  'humanoid',
  'exploiter',
]);

const BotGroupBody = z.object({
  id: z.string().min(1).max(64).optional(),
  name: z.string().min(1).max(48),
  names: z.array(z.string().min(1).max(24)).min(1).max(40),
  isDefault: z.boolean().optional(),
  labelId: z.string().min(1).max(32).optional(),
  /** @deprecated Prefer labelId; still accepted for older clients. */
  kind: z.string().min(1).max(32).optional(),
  description: z.string().max(120).optional(),
  defaultPersonality: BotPersonalityIdSchema.nullable().optional(),
  namePersonalities: z.record(BotPersonalityIdSchema).optional(),
  winWhuffies: z.number().int().min(0).max(100_000).optional(),
  hotOfflineNav: z.boolean().optional(),
});

const BotGroupLabelBody = z.object({
  id: z.string().min(1).max(32),
  name: z.string().min(1).max(32),
});

const BotGroupsBody = z.object({
  groups: z.array(BotGroupBody).min(1).max(20),
  labels: z
    .union([
      z.array(BotGroupLabelBody).min(1).max(12),
      // Legacy fixed three-row shape
      z.object({
        level: z.string().min(1).max(32),
        groups: z.string().min(1).max(32),
        movies: z.string().min(1).max(32).optional(),
      }),
    ])
    .optional(),
});

const TableSoundKindSchema = z.enum([
  'fold',
  'check',
  'call',
  'bet',
  'raise',
  'allin',
  'deal',
  'flop',
  'turn',
  'river',
  'win',
]);

const SoundsBody = z.object({
  enabled: z.boolean(),
  urls: z.record(TableSoundKindSchema, z.string().max(512)).optional(),
});

const AvatarPresetsBody = z.object({
  urls: z.array(z.string().max(512)).length(8),
});

const CardFaceElementLayoutBody = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  size: z.number().min(0.02).max(0.8),
});

const CardFaceLayerBody = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(['rank', 'suit', 'svg']),
  name: z.string().max(48),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  size: z.number().min(0.02).max(0.8),
  opacity: z.number().min(0).max(1).optional(),
  svg: z.string().max(12000).optional(),
});

const CardFaceLayersBySuitBody = z.object({
  h: z.array(CardFaceLayerBody).max(24),
  d: z.array(CardFaceLayerBody).max(24),
  c: z.array(CardFaceLayerBody).max(24),
  s: z.array(CardFaceLayerBody).max(24),
});

const CardThemeBody = z
  .object({
    id: z.string().min(1).max(64),
    name: z.string().min(1).max(48),
    isDefault: z.boolean().optional(),
    suitColors: z.object({
      h: z.string().max(7),
      d: z.string().max(7),
      c: z.string().max(7),
      s: z.string().max(7),
    }),
    layers: z.array(CardFaceLayerBody).max(24).optional(),
    layersBySuit: CardFaceLayersBySuitBody.optional(),
    elements: z
      .object({
        rank: CardFaceElementLayoutBody,
        cornerSuit: CardFaceElementLayoutBody,
        centerSuit: CardFaceElementLayoutBody,
      })
      .optional(),
  })
  .refine(
    (t) => {
      if (t.elements !== undefined) return true;
      if ((t.layers?.length ?? 0) > 0) return true;
      if (t.layersBySuit) {
        return (
          t.layersBySuit.h.length > 0 &&
          t.layersBySuit.d.length > 0 &&
          t.layersBySuit.c.length > 0 &&
          t.layersBySuit.s.length > 0
        );
      }
      return false;
    },
    { message: 'Each theme needs layers, layersBySuit, or legacy elements' },
  );

const CardThemesBody = z.object({
  themes: z.array(CardThemeBody).min(1).max(12),
});

@Controller('api/admin')
@UseGuards(SessionAuthGuard, AdminGuard)
export class AdminController {
  constructor(
    private readonly site: SiteConfigService,
    private readonly auth: AuthService,
    private readonly wallet: WalletService,
    private readonly rooms: RoomsService,
    private readonly ludo: LudoRoomsService,
    private readonly contests: ContestsService,
    private readonly friends: FriendsService,
    private readonly history: HistoryService,
    private readonly presence: PresenceService,
    private readonly realtime: RealtimeService,
    private readonly storage: StorageService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  @Get('overview')
  overview() {
    const snap = this.site.getSnapshot();
    const tables = this.rooms.listAllAdmin();
    const contests = this.contests.listLive();
    return {
      userCount: this.auth.listUsers().length,
      economy: snap.economy,
      announcement: snap.announcement,
      liveTables: tables.length,
      liveContests: contests.length,
      pagesByTheme: snap.pagesByTheme,
      homeFeaturesByTheme: snap.homeFeaturesByTheme,
    };
  }

  @Get('announcement')
  getAnnouncement() {
    return this.site.getAnnouncement();
  }

  @Patch('announcement')
  async patchAnnouncement(@Body() body: unknown) {
    const parsed = AnnouncementBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const result = await this.site.setAnnouncement(parsed.data);
    if (this.notifications && result.enabled && result.text.trim()) {
      const stamp = result.text.trim().slice(0, 80);
      void this.notifications.notifyMany(
        this.auth.listUsers().map((u) => u.id),
        {
          type: 'announcement',
          title: 'Announcement',
          body: result.text.trim().slice(0, 500),
          href: '/',
          payload: { text: result.text.trim().slice(0, 500) },
          dedupeKey: `announcement:${stamp}`,
        },
      );
    }
    return result;
  }

  @Get('bot-chat-starters')
  getBotChatStarters() {
    return { starters: this.site.getBotChatStarters() };
  }

  @Patch('bot-chat-starters')
  async patchBotChatStarters(@Body() body: unknown) {
    const parsed = BotChatStartersBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const starters = await this.site.setBotChatStarters(parsed.data.starters);
    return { starters };
  }

  @Get('table-chat-presets')
  getTableChatPresets() {
    return { presets: this.site.getTableChatPresets() };
  }

  @Patch('table-chat-presets')
  async patchTableChatPresets(@Body() body: unknown) {
    const parsed = TableChatPresetsBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const presets = await this.site.setTableChatPresets(parsed.data.presets);
    return { presets };
  }

  @Get('legal')
  getLegal() {
    return this.site.getLegal();
  }

  @Patch('legal')
  async patchLegal(@Body() body: unknown) {
    const parsed = LegalBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    return this.site.setLegal(parsed.data);
  }

  @Get('ui-looks')
  getUiLooks() {
    return this.site.getUiLooks();
  }

  @Patch('ui-looks')
  async patchUiLooks(@Body() body: unknown) {
    const parsed = UiLooksBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    return this.site.setUiLooks(parsed.data);
  }

  @Get('lobby-nav')
  getLobbyNav() {
    return {
      items: this.site.getLobbyNav(),
      games: this.site.getGameCatalog(),
      mobileTabBar: this.site.getMobileTabBar(),
    };
  }

  @Patch('lobby-nav')
  async patchLobbyNav(@Body() body: unknown) {
    const parsed = LobbyNavBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const items = await this.site.setLobbyNav(parsed.data.items);
    const games = parsed.data.games
      ? await this.site.setGameCatalog(parsed.data.games)
      : this.site.getGameCatalog();
    const mobileTabBar = parsed.data.mobileTabBar
      ? await this.site.setMobileTabBar(parsed.data.mobileTabBar)
      : this.site.getMobileTabBar();
    return { items, games, mobileTabBar };
  }

  @Get('economy')
  getEconomy() {
    return this.site.getEconomy();
  }

  @Patch('economy')
  async patchEconomy(@Body() body: unknown) {
    const parsed = EconomyBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    if (
      parsed.data.startingChipGrant === undefined &&
      parsed.data.refillThreshold === undefined &&
      parsed.data.refillGrant === undefined &&
      parsed.data.startingWhuffieGrant === undefined &&
      parsed.data.tableGameWhuffies === undefined &&
      parsed.data.tableGameMinHands === undefined
    ) {
      throw new BadRequestException({ error: 'No economy fields provided' });
    }
    return this.site.setEconomy(parsed.data);
  }

  @Get('room-settings')
  getRoomSettings() {
    return this.site.getRoomSettings();
  }

  @Patch('room-settings')
  async patchRoomSettings(@Body() body: unknown) {
    const parsed = RoomSettingsBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    return this.site.setRoomSettings(parsed.data);
  }

  @Get('home-features')
  getHomeFeatures() {
    return {
      features: this.site.getHomeFeatures(),
      featuresByTheme: this.site.getHomeFeaturesByTheme(),
    };
  }

  @Patch('home-features')
  async patchHomeFeatures(@Body() body: unknown) {
    const parsed = HomeFeaturesBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const theme = parsed.data.theme ?? 'v1';
    const features = await this.site.setHomeFeatures(parsed.data.features, theme);
    return { features, theme, featuresByTheme: this.site.getHomeFeaturesByTheme() };
  }

  @Get('pages')
  getPages() {
    return {
      pages: this.site.getPages(),
      pagesByTheme: this.site.getPagesByTheme(),
    };
  }

  @Patch('pages')
  async patchPages(@Body() body: unknown) {
    const parsed = PagesBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const theme = parsed.data.theme ?? 'v1';
    const pages = await this.site.setPages(parsed.data.pages, theme);
    return { pages, theme, pagesByTheme: this.site.getPagesByTheme() };
  }

  @Get('bot-groups')
  getBotGroups() {
    return {
      groups: this.site.getBotGroups(),
      labels: this.site.getBotGroupLabels(),
    };
  }

  @Patch('bot-groups')
  async patchBotGroups(@Body() body: unknown) {
    const parsed = BotGroupsBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const groups = parsed.data.groups
      .map((g, i) =>
        normalizeBotGroup({ ...g, id: g.id ?? `group-${i + 1}` }, i),
      )
      .filter((g): g is NonNullable<typeof g> => g != null);
    return this.site.setBotGroups(
      groups,
      parsed.data.labels ? normalizeBotGroupLabels(parsed.data.labels) : null,
    );
  }

  @Get('sounds')
  getSounds() {
    return this.site.getSounds();
  }

  @Patch('sounds')
  async patchSounds(@Body() body: unknown) {
    const parsed = SoundsBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    return this.site.setSounds({
      enabled: parsed.data.enabled,
      urls: parsed.data.urls ?? {},
    });
  }

  @Get('avatar-presets')
  getAvatarPresets() {
    return this.site.getAvatarPresets();
  }

  @Patch('avatar-presets')
  async patchAvatarPresets(@Body() body: unknown) {
    const parsed = AvatarPresetsBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    return this.site.setAvatarPresets({ urls: parsed.data.urls });
  }

  @Get('card-themes')
  getCardThemes() {
    return { themes: this.site.getCardThemes() };
  }

  @Patch('card-themes')
  async patchCardThemes(@Body() body: unknown) {
    const parsed = CardThemesBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const themes = await this.site.setCardThemes(normalizeCardFaceThemes(parsed.data.themes));
    return { themes };
  }

  @Post('sounds/upload-url')
  async soundUploadUrl(@Body() body: unknown) {
    if (!this.storage.isConfigured()) {
      throw new ServiceUnavailableException({ error: 'File storage is not configured' });
    }
    const parsed = SoundUploadUrlBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const ext = ALLOWED_SOUND_CONTENT_TYPES[parsed.data.contentType];
    const key = this.storage.soundUploadKey(parsed.data.kind, ext);
    return this.storage.createPresignedUpload({
      key,
      contentType: parsed.data.contentType,
      contentLength: parsed.data.contentLength,
    });
  }

  @Post('images/upload-url')
  async imageUploadUrl(@Body() body: unknown) {
    if (!this.storage.isConfigured()) {
      throw new ServiceUnavailableException({ error: 'File storage is not configured' });
    }
    const parsed = SiteImageUploadUrlBodySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const ext = ALLOWED_SITE_IMAGE_CONTENT_TYPES[parsed.data.contentType];
    const key = this.storage.siteImageUploadKey(parsed.data.purpose, ext);
    return this.storage.createPresignedUpload({
      key,
      contentType: parsed.data.contentType,
      contentLength: parsed.data.contentLength,
    });
  }

  @Get('users')
  listUsers(@Query('q') q?: string) {
    const query = (q ?? '').trim().toLowerCase();
    let users = this.auth.listUsers();
    if (query) {
      users = users.filter(
        (u) =>
          u.username.toLowerCase().includes(query) ||
          u.name.toLowerCase().includes(query) ||
          u.id.toLowerCase().includes(query),
      );
    }
    users = users
      .slice()
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 50);
    return {
      users: users.map((u) => ({
        id: u.id,
        username: u.username,
        name: u.name,
        avatarId: u.avatarId,
        avatarUrl: u.avatarUrl,
        chipBalance: this.wallet.getBalance(u.id),
        whuffieBalance: this.wallet.getWhuffieBalance(u.id),
        role: u.role,
        isAdmin: u.isAdmin,
        createdAt: u.createdAt,
      })),
    };
  }

  @Patch('users/:userId/role')
  async setUserRole(
    @CurrentUser() actor: User,
    @Param('userId') userId: string,
    @Body() body: unknown,
  ) {
    if (actor.role !== 'superadmin') {
      throw new ForbiddenException({ error: 'Superadmin access required' });
    }
    const parsed = z.object({ role: z.enum(['player', 'admin']) }).safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    if (actor.id === userId) {
      throw new ForbiddenException({ error: 'You cannot change your own role' });
    }
    const target = this.auth.getUser(userId);
    if (!target) {
      throw new NotFoundException({ error: 'User not found' });
    }
    if (target.role === 'superadmin') {
      throw new ForbiddenException({ error: 'Cannot change a superadmin role' });
    }
    const updated = await this.auth.setUserRole(userId, parsed.data.role);
    if (!updated) {
      throw new NotFoundException({ error: 'User not found' });
    }
    return {
      ok: true as const,
      userId: updated.id,
      username: updated.username,
      role: updated.role,
      isAdmin: updated.isAdmin,
    };
  }

  @Get('users/:userId/trail')
  userTrail(@Param('userId') userId: string, @Query() query: Record<string, unknown>) {
    if (!this.auth.getUser(userId)) {
      throw new NotFoundException({ error: 'User not found' });
    }
    return listTrailFromQuery(this.wallet, userId, query);
  }

  @Post('users/:userId/credit')
  async creditUser(@Param('userId') userId: string, @Body() body: unknown) {
    const parsed = CreditBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const user = this.auth.getUser(userId);
    if (!user) {
      throw new NotFoundException({ error: 'User not found' });
    }
    try {
      const result = await this.wallet.credit(userId, parsed.data.amount, 'admin_credit');
      return {
        ok: true as const,
        userId,
        username: user.username,
        balance: result.balance,
        credited: parsed.data.amount,
      };
    } catch (err) {
      if (err instanceof WalletError) {
        throw new BadRequestException({ error: err.message, code: err.code });
      }
      throw err;
    }
  }

  @Post('users/:userId/credit-whuffies')
  async creditUserWhuffies(@Param('userId') userId: string, @Body() body: unknown) {
    const parsed = CreditBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({ error: parsed.error.message });
    }
    const user = this.auth.getUser(userId);
    if (!user) {
      throw new NotFoundException({ error: 'User not found' });
    }
    try {
      const result = await this.wallet.creditWhuffies(
        userId,
        parsed.data.amount,
        'admin_credit',
      );
      return {
        ok: true as const,
        userId,
        username: user.username,
        balance: result.balance,
        credited: parsed.data.amount,
      };
    } catch (err) {
      if (err instanceof WalletError) {
        throw new BadRequestException({ error: err.message, code: err.code });
      }
      throw err;
    }
  }

  /**
   * Reset bankroll to the configured starting grant (admin_reset ledger delta).
   */
  @Post('users/:userId/reset-chips')
  async resetUserChips(@Param('userId') userId: string) {
    const user = this.auth.getUser(userId);
    if (!user) {
      throw new NotFoundException({ error: 'User not found' });
    }
    const target = this.site.getEconomy().startingChipGrant;
    const current = this.wallet.getBalance(userId);
    const delta = target - current;
    try {
      if (delta > 0) {
        await this.wallet.credit(userId, delta, 'admin_reset');
      } else if (delta < 0) {
        await this.wallet.debit(userId, -delta, 'admin_reset');
      }
      return {
        ok: true as const,
        userId,
        username: user.username,
        balance: this.wallet.getBalance(userId),
        previousBalance: current,
        resetTo: target,
      };
    } catch (err) {
      if (err instanceof WalletError) {
        throw new BadRequestException({ error: err.message, code: err.code });
      }
      throw err;
    }
  }

  @Delete('users/:userId')
  async deleteUser(@CurrentUser() actor: User, @Param('userId') userId: string) {
    if (actor.id === userId) {
      throw new ForbiddenException({ error: 'You cannot delete your own account' });
    }
    const user = this.auth.getUser(userId);
    if (!user) {
      throw new NotFoundException({ error: 'User not found' });
    }
    this.realtime.sendToUser(userId, {
      type: 'error',
      message: 'This account was deleted',
      code: 'account_deleted',
    });
    this.rooms.leaveUser(userId);
    this.ludo.leaveUser(userId);
    await this.contests.removeUser(userId);
    await this.friends.purgeUser(userId);
    this.presence.clear(userId);
    const deleted = await this.auth.deleteUser(userId);
    if (!deleted) {
      throw new NotFoundException({ error: 'User not found' });
    }
    return { ok: true as const, userId: deleted.id, username: deleted.username };
  }

  /** Reset Whuffies rating to the configured starting grant. */
  @Post('users/:userId/reset-whuffies')
  async resetUserWhuffies(@Param('userId') userId: string) {
    const user = this.auth.getUser(userId);
    if (!user) {
      throw new NotFoundException({ error: 'User not found' });
    }
    const target = this.site.getEconomy().startingWhuffieGrant;
    const current = this.wallet.getWhuffieBalance(userId);
    const delta = target - current;
    try {
      if (delta > 0) {
        await this.wallet.creditWhuffies(userId, delta, 'admin_reset');
      } else if (delta < 0) {
        await this.wallet.debitWhuffies(userId, -delta, 'admin_reset');
      }
      return {
        ok: true as const,
        userId,
        username: user.username,
        balance: this.wallet.getWhuffieBalance(userId),
        previousBalance: current,
        resetTo: target,
      };
    } catch (err) {
      if (err instanceof WalletError) {
        throw new BadRequestException({ error: err.message, code: err.code });
      }
      throw err;
    }
  }

  @Get('games')
  listGames() {
    const liveContests = this.contests.listLive();
    const liveContestIds = new Set(liveContests.map((c) => c.id));
    // Skip public stake lobbies (already) and rooms left over from finished contests.
    const tables = this.rooms.listAllAdmin().filter((t) => {
      if (t.contestId && !liveContestIds.has(t.contestId)) return false;
      if (t.contestFrozen) return false;
      return true;
    });
    const tablesById = new Map(tables.map((t) => [t.tableId, t]));
    const contests = liveContests.map((c) => {
      const table = c.tableId ? tablesById.get(c.tableId) : undefined;
      const seatedAtTable = table?.seatedCount ?? 0;
      const stillAssigned = c.assignments.filter((a) => a.tableId != null).length;
      const eliminated = c.assignments.filter((a) => a.eliminated).length;
      return {
        ...c,
        /** Players currently sitting at the contest table room. */
        tableSeatedCount: seatedAtTable,
        /** Entrants still assigned to a match table (not eliminated). */
        activePlayers: stillAssigned,
        eliminatedCount: eliminated,
      };
    });
    return { tables, contests };
  }

  @Get('hands')
  async listHands(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('source') source?: string,
    @Query('tableId') tableId?: string,
    @Query('q') q?: string,
  ) {
    const src = source === 'offline' || source === 'online' ? source : undefined;
    return this.history.listHandsPageSummaries({
      page: page ? Number(page) : 1,
      pageSize: pageSize ? Number(pageSize) : 25,
      source: src,
      tableId: tableId?.trim() || undefined,
      q: q?.trim() || undefined,
    });
  }

  @Get('hands/:id')
  async getHand(@Param('id') id: string) {
    const hand = await this.history.getHandById(id);
    if (!hand) throw new NotFoundException({ error: 'Hand not found' });
    let result: unknown = null;
    try {
      result = JSON.parse(hand.resultJson) as unknown;
    } catch {
      result = null;
    }
    return { hand: { ...hand, result } };
  }
}
