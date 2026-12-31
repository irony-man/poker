import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Queryable } from '../database/queryable.js';
import type { CardFaceTheme } from '../card-face-theme.js';
import { normalizeCardFaceThemes } from '../card-face-theme.js';
import type { EconomySnapshot } from '../wallet/wallet.constants.js';
import {
  clampCopyTheme,
  cloneGameCatalog,
  cloneHomeFeatures,
  cloneLegalDocs,
  cloneLobbyNavConfig,
  cloneMobileTabBarConfig,
  clonePagesCopy,
  cloneUiLooks,
  defaultSiteConfig,
  isGameVisible,
  isLobbyNavVisible,
  normalizeBotGroupLabels,
  normalizeBotGroups,
  normalizeBotPersonas,
  normalizeHomeFeatures,
  normalizeLegalDocs,
  normalizeGameCatalog,
  normalizeLobbyNavConfig,
  normalizeMobileTabBarConfig,
  normalizePagesCopy,
  normalizeRoomSettings,
  normalizeAvatarPresets,
  normalizeSiteConfig,
  normalizeBotChatStarters,
  normalizeTableChatPresets,
  normalizeTableSounds,
  cloneTrophies,
  normalizeTrophies,
  normalizeUiLooks,
  resolveBotNamePool,
  resolveBotSeatingConfig,
  type BotGroup,
  type BotGroupLabels,
  type BotPersona,
  type BotSeatingConfig,
  type CopyTheme,
  type HomeFeaturesByTheme,
  type HomeLandingFeature,
  type LegalDocs,
  type GameCatalogConfig,
  type LobbyNavConfig,
  type LobbyNavId,
  type MobileTabBarConfig,
  type PagesByTheme,
  type PagesCopy,
  type RoomSettings,
  type RoomSettingsPatch,
  type AvatarPresetsConfig,
  type SiteAnnouncement,
  type SiteConfigPayload,
  type TableSoundsConfig,
  type TrophyDefinition,
  type UiLooksConfig,
} from './site-config.types.js';

/** Durable site settings — Postgres `site_config` when pool is set, else data/site-config.json. */
export class SiteConfigStore {
  private cache: SiteConfigPayload = defaultSiteConfig();
  private loaded = false;
  private readonly filePath: string;
  private pool: Queryable | null = null;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(dataDir = path.join(process.cwd(), 'data'), pool: Queryable | null = null) {
    this.filePath = path.join(dataDir, 'site-config.json');
    this.pool = pool;
  }

  setPool(pool: Queryable | null): void {
    this.pool = pool;
  }

  async init(): Promise<void> {
    await this.ensureLoaded();
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    if (this.pool) {
      await this.loadFromPostgres();
    } else {
      await this.loadFromFile();
    }
    this.loaded = true;
  }

  private async loadFromFile(): Promise<void> {
    await mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await readFile(this.filePath, 'utf8');
      this.cache = normalizeSiteConfig(JSON.parse(raw) as unknown);
    } catch {
      this.cache = defaultSiteConfig();
    }
  }

  private async loadFromPostgres(): Promise<void> {
    if (!this.pool) return;
    const res = await this.pool.query(`SELECT payload FROM site_config WHERE id = 'default'`);
    const row = res.rows[0] as { payload?: unknown } | undefined;
    if (row?.payload != null) {
      this.cache = normalizeSiteConfig(row.payload);
    } else {
      this.cache = defaultSiteConfig();
      await this.persist();
    }
  }

  private async persist(): Promise<void> {
    const snap = this.cache;
    if (this.pool) {
      await this.pool.query(
        `INSERT INTO site_config (id, payload, updated_at)
         VALUES ('default', $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET
           payload = EXCLUDED.payload,
           updated_at = NOW()`,
        [JSON.stringify(snap)],
      );
      return;
    }
    await mkdir(path.dirname(this.filePath), { recursive: true });
    await writeFile(this.filePath, JSON.stringify(snap, null, 2), 'utf8');
  }

  private serialized(fn: () => Promise<void>): Promise<void> {
    const run = this.writeChain.then(fn, fn);
    this.writeChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  getSnapshot(): SiteConfigPayload {
    const homeFeaturesByTheme = this.cloneHomeFeaturesByTheme();
    const pagesByTheme = this.clonePagesByTheme();
    return {
      announcement: { ...this.cache.announcement },
      economy: { ...this.cache.economy },
      homeFeatures: cloneHomeFeatures(homeFeaturesByTheme.v1),
      pages: clonePagesCopy(pagesByTheme.v1),
      homeFeaturesByTheme,
      pagesByTheme,
      rooms: { ...this.cache.rooms },
      botGroups: this.cache.botGroups.map((g) => ({
        id: g.id,
        name: g.name,
        names: [...g.names],
        isDefault: g.isDefault,
        labelId: g.labelId,
        description: g.description,
        defaultPersonality: g.defaultPersonality,
        namePersonalities: { ...g.namePersonalities },
        winWhuffies: g.winWhuffies,
        hotOfflineNav: g.hotOfflineNav,
      })),
      botPersonas: (this.cache.botPersonas ?? []).map((p) => ({ ...p })),
      botGroupLabels: this.cache.botGroupLabels.map((l) => ({ ...l })),
      sounds: {
        enabled: this.cache.sounds.enabled,
        urls: { ...this.cache.sounds.urls },
      },
      avatarPresets: { urls: [...this.cache.avatarPresets.urls] },
      cardThemes: this.cache.cardThemes.map((t) => ({
        id: t.id,
        name: t.name,
        isDefault: t.isDefault,
        suitColors: { ...t.suitColors },
        layersBySuit: {
          h: t.layersBySuit.h.map((l) => ({ ...l })),
          d: t.layersBySuit.d.map((l) => ({ ...l })),
          c: t.layersBySuit.c.map((l) => ({ ...l })),
          s: t.layersBySuit.s.map((l) => ({ ...l })),
        },
      })),
      botChatStarters: [...this.cache.botChatStarters],
      tableChatPresets: [...this.cache.tableChatPresets],
      legal: cloneLegalDocs(this.cache.legal),
      lobbyNav: cloneLobbyNavConfig(this.cache.lobbyNav),
      mobileTabBar: cloneMobileTabBarConfig(this.cache.mobileTabBar),
      gameCatalog: cloneGameCatalog(this.cache.gameCatalog),
      uiLooks: cloneUiLooks(this.cache.uiLooks),
      trophies: cloneTrophies(this.cache.trophies ?? []),
    };
  }

  private cloneHomeFeaturesByTheme(): HomeFeaturesByTheme {
    return {
      v1: cloneHomeFeatures(this.cache.homeFeaturesByTheme.v1),
      v2: cloneHomeFeatures(this.cache.homeFeaturesByTheme.v2),
    };
  }

  private clonePagesByTheme(): PagesByTheme {
    return {
      v1: clonePagesCopy(this.cache.pagesByTheme.v1),
      v2: clonePagesCopy(this.cache.pagesByTheme.v2),
    };
  }

  getAnnouncement(): SiteAnnouncement {
    return { ...this.cache.announcement };
  }

  getEconomy(): EconomySnapshot {
    return { ...this.cache.economy };
  }

  getHomeFeatures(theme?: CopyTheme): HomeLandingFeature[] {
    const t = clampCopyTheme(theme);
    return cloneHomeFeatures(this.cache.homeFeaturesByTheme[t]);
  }

  getHomeFeaturesByTheme(): HomeFeaturesByTheme {
    return this.cloneHomeFeaturesByTheme();
  }

  getPages(theme?: CopyTheme): PagesCopy {
    const t = clampCopyTheme(theme);
    return clonePagesCopy(this.cache.pagesByTheme[t]);
  }

  getPagesByTheme(): PagesByTheme {
    return this.clonePagesByTheme();
  }

  getRoomSettings(): RoomSettings {
    return { ...this.cache.rooms, publicTable: { ...this.cache.rooms.publicTable } };
  }

  getBotPersonas(): BotPersona[] {
    return (this.cache.botPersonas ?? []).map((p) => ({ ...p }));
  }

  getBotGroups(): BotGroup[] {
    return this.cache.botGroups.map((g) => ({
      id: g.id,
      name: g.name,
      names: [...g.names],
      isDefault: g.isDefault,
      labelId: g.labelId,
      description: g.description,
      defaultPersonality: g.defaultPersonality,
      namePersonalities: { ...g.namePersonalities },
      winWhuffies: g.winWhuffies,
      hotOfflineNav: g.hotOfflineNav,
    }));
  }

  getBotGroupLabels(): BotGroupLabels {
    return this.cache.botGroupLabels.map((l) => ({ ...l }));
  }

  getSounds(): TableSoundsConfig {
    return {
      enabled: this.cache.sounds.enabled,
      urls: { ...this.cache.sounds.urls },
    };
  }

  getAvatarPresets(): AvatarPresetsConfig {
    return { urls: [...this.cache.avatarPresets.urls] };
  }

  getCardThemes() {
    return this.cache.cardThemes.map((t) => ({
      id: t.id,
      name: t.name,
      isDefault: t.isDefault,
      suitColors: { ...t.suitColors },
      layersBySuit: {
        h: t.layersBySuit.h.map((l) => ({ ...l })),
        d: t.layersBySuit.d.map((l) => ({ ...l })),
        c: t.layersBySuit.c.map((l) => ({ ...l })),
        s: t.layersBySuit.s.map((l) => ({ ...l })),
      },
    }));
  }

  getBotChatStarters(): string[] {
    return [...this.cache.botChatStarters];
  }

  getTableChatPresets(): string[] {
    return [...this.cache.tableChatPresets];
  }

  getLegal(): LegalDocs {
    return cloneLegalDocs(this.cache.legal);
  }

  getLobbyNav(): LobbyNavConfig {
    return cloneLobbyNavConfig(this.cache.lobbyNav);
  }

  isLobbyNavVisible(id: LobbyNavId): boolean {
    return isLobbyNavVisible(this.cache.lobbyNav, id);
  }

  getMobileTabBar(): MobileTabBarConfig {
    return cloneMobileTabBarConfig(this.cache.mobileTabBar);
  }

  getGameCatalog(): GameCatalogConfig {
    return cloneGameCatalog(this.cache.gameCatalog);
  }

  isGameVisible(id: GameCatalogConfig[number]['id']): boolean {
    return isGameVisible(this.cache.gameCatalog, id);
  }

  getUiLooks(): UiLooksConfig {
    return cloneUiLooks(this.cache.uiLooks);
  }

  getTrophies(): TrophyDefinition[] {
    return cloneTrophies(this.cache.trophies ?? []);
  }

  /** Display-name pool for seating; uses default group when id is missing. */
  getBotNamePool(groupId?: string | null): string[] {
    return resolveBotNamePool(this.cache.botGroups, groupId);
  }

  /** Name pool + personality styles for seating bots from a group. */
  getBotSeatingConfig(groupId?: string | null): BotSeatingConfig {
    return resolveBotSeatingConfig(this.cache.botGroups, groupId);
  }

  async setAnnouncement(next: SiteAnnouncement): Promise<SiteAnnouncement> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      announcement: {
        enabled: Boolean(next.enabled),
        text: typeof next.text === 'string' ? next.text.slice(0, 2000) : '',
      },
    };
    await this.serialized(() => this.persist());
    return this.getAnnouncement();
  }

  async setEconomy(partial: Partial<EconomySnapshot>): Promise<EconomySnapshot> {
    await this.ensureLoaded();
    const merged = normalizeSiteConfig({
      ...this.cache,
      economy: { ...this.cache.economy, ...partial },
    });
    this.cache = merged;
    await this.serialized(() => this.persist());
    return this.getEconomy();
  }

  async setHomeFeatures(
    features: HomeLandingFeature[],
    theme: CopyTheme = 'v1',
  ): Promise<HomeLandingFeature[]> {
    await this.ensureLoaded();
    const t = clampCopyTheme(theme);
    const homeFeaturesByTheme = this.cloneHomeFeaturesByTheme();
    homeFeaturesByTheme[t] = normalizeHomeFeatures(features);
    this.cache = {
      ...this.cache,
      homeFeaturesByTheme,
      homeFeatures: cloneHomeFeatures(homeFeaturesByTheme.v1),
    };
    await this.serialized(() => this.persist());
    return this.getHomeFeatures(t);
  }

  async setPages(pages: PagesCopy, theme: CopyTheme = 'v1'): Promise<PagesCopy> {
    await this.ensureLoaded();
    const t = clampCopyTheme(theme);
    const pagesByTheme = this.clonePagesByTheme();
    pagesByTheme[t] = normalizePagesCopy(pages);
    this.cache = {
      ...this.cache,
      pagesByTheme,
      pages: clonePagesCopy(pagesByTheme.v1),
    };
    await this.serialized(() => this.persist());
    return this.getPages(t);
  }

  async setRoomSettings(partial: RoomSettingsPatch): Promise<RoomSettings> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      rooms: normalizeRoomSettings({
        ...this.cache.rooms,
        ...partial,
        publicTable: { ...this.cache.rooms.publicTable, ...partial.publicTable },
      }),
    };
    await this.serialized(() => this.persist());
    return this.getRoomSettings();
  }

  async setBotGroups(
    groups: BotGroup[],
    labels?: BotGroupLabels | null,
  ): Promise<{ groups: BotGroup[]; labels: BotGroupLabels }> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      botGroups: normalizeBotGroups(groups),
      ...(labels !== undefined && labels !== null
        ? { botGroupLabels: normalizeBotGroupLabels(labels) }
        : {}),
    };
    await this.serialized(() => this.persist());
    return { groups: this.getBotGroups(), labels: this.getBotGroupLabels() };
  }

  async setBotPersonas(personas: BotPersona[]): Promise<BotPersona[]> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      botPersonas: normalizeBotPersonas(personas),
    };
    await this.serialized(() => this.persist());
    return this.getBotPersonas();
  }

  async setSounds(next: TableSoundsConfig): Promise<TableSoundsConfig> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      sounds: normalizeTableSounds(next),
    };
    await this.serialized(() => this.persist());
    return this.getSounds();
  }

  async setAvatarPresets(next: AvatarPresetsConfig): Promise<AvatarPresetsConfig> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      avatarPresets: normalizeAvatarPresets(next),
    };
    await this.serialized(() => this.persist());
    return this.getAvatarPresets();
  }

  async setCardThemes(themes: CardFaceTheme[]) {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      cardThemes: normalizeCardFaceThemes(themes),
    };
    await this.serialized(() => this.persist());
    return this.getCardThemes();
  }

  async setBotChatStarters(starters: string[]): Promise<string[]> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      botChatStarters: normalizeBotChatStarters(starters),
    };
    await this.serialized(() => this.persist());
    return this.getBotChatStarters();
  }

  async setTableChatPresets(presets: string[]): Promise<string[]> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      tableChatPresets: normalizeTableChatPresets(presets),
    };
    await this.serialized(() => this.persist());
    return this.getTableChatPresets();
  }

  async setLegal(next: LegalDocs): Promise<LegalDocs> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      legal: normalizeLegalDocs(next),
    };
    await this.serialized(() => this.persist());
    return this.getLegal();
  }

  async setUiLooks(next: UiLooksConfig): Promise<UiLooksConfig> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      uiLooks: normalizeUiLooks(next),
    };
    await this.serialized(() => this.persist());
    return this.getUiLooks();
  }

  async setLobbyNav(next: LobbyNavConfig): Promise<LobbyNavConfig> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      lobbyNav: normalizeLobbyNavConfig(next),
    };
    await this.serialized(() => this.persist());
    return this.getLobbyNav();
  }

  async setMobileTabBar(next: MobileTabBarConfig): Promise<MobileTabBarConfig> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      mobileTabBar: normalizeMobileTabBarConfig(next),
    };
    await this.serialized(() => this.persist());
    return this.getMobileTabBar();
  }

  async setGameCatalog(next: GameCatalogConfig): Promise<GameCatalogConfig> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      gameCatalog: normalizeGameCatalog(next),
    };
    await this.serialized(() => this.persist());
    return this.getGameCatalog();
  }

  async setTrophies(next: TrophyDefinition[]): Promise<TrophyDefinition[]> {
    await this.ensureLoaded();
    this.cache = {
      ...this.cache,
      trophies: normalizeTrophies(next),
    };
    await this.serialized(() => this.persist());
    return this.getTrophies();
  }
}
