import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { dataSourceAsQueryable } from '../database/queryable.js';
import type { EconomySnapshot } from '../wallet/wallet.constants.js';
import { SiteConfigStore } from './site-config.store.js';
import { publicTableTimingsToMs } from './site-config.types.js';
import type {
  BotGroup,
  BotGroupLabels,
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

  getPages(theme?: CopyTheme): PagesCopy {
    return this.store.getPages(theme);
  }

  getPagesByTheme(): PagesByTheme {
    return this.store.getPagesByTheme();
  }

  getRoomSettings(): RoomSettings {
    return this.store.getRoomSettings();
  }

  getBotGroups(): BotGroup[] {
    return this.store.getBotGroups();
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
    return this.store.getLobbyNav();
  }

  isLobbyNavVisible(id: LobbyNavId): boolean {
    return this.store.isLobbyNavVisible(id);
  }

  setLobbyNav(next: LobbyNavConfig): Promise<LobbyNavConfig> {
    return this.store.setLobbyNav(next);
  }

  getMobileTabBar(): MobileTabBarConfig {
    return this.store.getMobileTabBar();
  }

  setMobileTabBar(next: MobileTabBarConfig): Promise<MobileTabBarConfig> {
    return this.store.setMobileTabBar(next);
  }

  getGameCatalog(): GameCatalogConfig {
    return this.store.getGameCatalog();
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
}
