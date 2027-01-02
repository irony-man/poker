import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { dataSourceAsQueryable } from '../database/queryable.js';
import type { EconomySnapshot } from '../wallet/wallet.constants.js';
import { SiteConfigStore } from './site-config.store.js';
import {
  chromeGameCatalog,
  chromeLobbyNav,
  chromeMobileTabBar,
  loadSiteChrome,
} from './site-chrome.js';
import {
  isLobbyNavVisible,
  type SiteChromeConfig,
} from '@poker/protocol';
import { publicTableTimingsToMs } from './site-config.types.js';
import type {
  BotGroup,
  BotGroupLabels,
  BotPersona,
  BotSeatingConfig,
  CopyTheme,
  HomeFeaturesByTheme,
  GameCatalogConfig,
  HomeLandingFeature,
  LegalDocs,
  LobbyNavConfig,
  LobbyNavId,
  MobileTabBarConfig,
  PagesByTheme,
  PagesCopy,
  PublicTableTimingsMs,
  RoomSettings,
  RoomSettingsPatch,
  AvatarPresetsConfig,
  CardFaceTheme,
  SiteAnnouncement,
  SiteConfigPayload,
  TableSoundsConfig,
  TrophyDefinition,
  UiLooksConfig,
} from './site-config.types.js';

@Injectable()
export class SiteConfigService implements OnModuleInit {
  private readonly store: SiteConfigStore;

  constructor(
    private readonly config: ConfigService,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {
    const dataDir = this.config.get<string>('DATA_DIR') ?? `${process.cwd()}/data`;
    this.store = new SiteConfigStore(dataDir);
    this.store.setPool(dataSourceAsQueryable(this.dataSource));
  }

  async onModuleInit(): Promise<void> {
    await this.store.init();
  }

  /** Unit-test escape hatch. */
  asStore(): SiteConfigStore {
    return this.store;
  }

  getSnapshot(): SiteConfigPayload {
    return this.store.getSnapshot();
  }

  getAnnouncement(): SiteAnnouncement {
    return this.store.getAnnouncement();
  }

  getEconomy(): EconomySnapshot {
    return this.store.getEconomy();
  }

  getHomeFeatures(theme?: CopyTheme): HomeLandingFeature[] {
    return this.store.getHomeFeatures(theme);
  }

  getHomeFeaturesByTheme(): HomeFeaturesByTheme {
    return this.store.getHomeFeaturesByTheme();
  }

  getSiteChrome(): SiteChromeConfig {
    return loadSiteChrome();
  }

  getPages(theme?: CopyTheme): PagesCopy {
    return overlayPageHeadings(this.store.getPages(theme));
  }

  getPagesByTheme(): PagesByTheme {
    const pages = this.store.getPagesByTheme();
    return {
      v1: overlayPageHeadings(pages.v1),
      v2: overlayPageHeadings(pages.v2),
    };
  }

  getRoomSettings(): RoomSettings {
    return this.store.getRoomSettings();
  }

  getBotGroups(): BotGroup[] {
    return this.store.getBotGroups();
  }

  getBotPersonas(): BotPersona[] {
    return this.store.getBotPersonas();
  }

  getBotGroupLabels(): BotGroupLabels {
    return this.store.getBotGroupLabels();
  }

  getSounds(): TableSoundsConfig {
    return this.store.getSounds();
  }

  getAvatarPresets(): AvatarPresetsConfig {
    return this.store.getAvatarPresets();
  }

  getCardThemes(): CardFaceTheme[] {
    return this.store.getCardThemes();
  }

  getBotChatStarters(): string[] {
    return this.store.getBotChatStarters();
  }

  getTableChatPresets(): string[] {
    return this.store.getTableChatPresets();
  }

  getBotNamePool(groupId?: string | null): string[] {
    return this.store.getBotNamePool(groupId);
  }

  getBotSeatingConfig(groupId?: string | null): BotSeatingConfig {
    return this.store.getBotSeatingConfig(groupId);
  }

  /** Idle timeout in ms for terminate sweeps (derived). */
  getRoomInactivityMs(): number {
    return Math.max(60_000, this.store.getRoomSettings().inactivityMinutes * 60_000);
  }

  setAnnouncement(next: SiteAnnouncement): Promise<SiteAnnouncement> {
    return this.store.setAnnouncement(next);
  }

  setEconomy(partial: Partial<EconomySnapshot>): Promise<EconomySnapshot> {
    return this.store.setEconomy(partial);
  }

  setHomeFeatures(
    features: HomeLandingFeature[],
    theme?: CopyTheme,
  ): Promise<HomeLandingFeature[]> {
    return this.store.setHomeFeatures(features, theme);
  }

  setPages(pages: PagesCopy, theme?: CopyTheme): Promise<PagesCopy> {
    return this.store.setPages(pages, theme);
  }

  /** Matchmade public table timings in ms (snapshotted per table at creation). */
  getPublicTableTimings(): PublicTableTimingsMs {
    return publicTableTimingsToMs(this.store.getRoomSettings().publicTable);
  }

  setRoomSettings(partial: RoomSettingsPatch): Promise<RoomSettings> {
    return this.store.setRoomSettings(partial);
  }

  setBotGroups(
    groups: BotGroup[],
    labels?: BotGroupLabels | null,
  ): Promise<{ groups: BotGroup[]; labels: BotGroupLabels }> {
    return this.store.setBotGroups(groups, labels);
  }

  setBotPersonas(personas: BotPersona[]): Promise<BotPersona[]> {
    return this.store.setBotPersonas(personas);
  }

  setSounds(next: TableSoundsConfig): Promise<TableSoundsConfig> {
    return this.store.setSounds(next);
  }

  setAvatarPresets(next: AvatarPresetsConfig): Promise<AvatarPresetsConfig> {
    return this.store.setAvatarPresets(next);
  }

  setCardThemes(themes: CardFaceTheme[]): Promise<CardFaceTheme[]> {
    return this.store.setCardThemes(themes);
  }

  setBotChatStarters(starters: string[]): Promise<string[]> {
    return this.store.setBotChatStarters(starters);
  }

  setTableChatPresets(presets: string[]): Promise<string[]> {
    return this.store.setTableChatPresets(presets);
  }

  getLegal(): LegalDocs {
    return this.store.getLegal();
  }

  setLegal(next: LegalDocs): Promise<LegalDocs> {
    return this.store.setLegal(next);
  }

  getLobbyNav(): LobbyNavConfig {
    return chromeLobbyNav();
  }

  isLobbyNavVisible(id: LobbyNavId): boolean {
    return isLobbyNavVisible(chromeLobbyNav(), id);
  }

  setLobbyNav(next: LobbyNavConfig): Promise<LobbyNavConfig> {
    return this.store.setLobbyNav(next);
  }

  getMobileTabBar(): MobileTabBarConfig {
    return chromeMobileTabBar();
  }

  setMobileTabBar(next: MobileTabBarConfig): Promise<MobileTabBarConfig> {
    return this.store.setMobileTabBar(next);
  }

  getGameCatalog(): GameCatalogConfig {
    return chromeGameCatalog();
  }

  setGameCatalog(next: GameCatalogConfig): Promise<GameCatalogConfig> {
    return this.store.setGameCatalog(next);
  }

  getUiLooks(): UiLooksConfig {
    return this.store.getUiLooks();
  }

  setUiLooks(next: UiLooksConfig): Promise<UiLooksConfig> {
    return this.store.setUiLooks(next);
  }

  getTrophies(): TrophyDefinition[] {
    return this.store.getTrophies();
  }

  setTrophies(next: TrophyDefinition[]): Promise<TrophyDefinition[]> {
    return this.store.setTrophies(next);
  }
}

const PAGE_COPY_FROM_CHROME: Partial<Record<keyof PagesCopy, keyof SiteChromeConfig['pages']>> = {
  host: 'host',
  join: 'join',
  public: 'public',
  contests: 'contests',
  friends: 'friends',
  solo: 'solo',
  chat: 'chat',
  arcade: 'games',
  ludo: 'ludo',
  snakes: 'snakes',
  memory: 'memory',
  courtpiece: 'courtpiece',
  signIn: 'signIn',
  signUp: 'signUp',
};

function overlayPageHeadings(pages: PagesCopy): PagesCopy {
  const chrome = loadSiteChrome();
  const next = { ...pages };
  for (const [copyKey, chromeKey] of Object.entries(PAGE_COPY_FROM_CHROME) as [
    keyof PagesCopy,
    keyof SiteChromeConfig['pages'],
  ][]) {
    const heading = chrome.pages[chromeKey];
    const current = next[copyKey];
    if (!heading || !current) continue;
    next[copyKey] = {
      ...current,
      title: heading.heading.replace(/\n/g, ' '),
      subtitle: heading.subtitle,
    };
  }
  return next;
}
