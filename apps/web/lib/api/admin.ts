import type {
  ContestView,
  LegalDocs,
  UiLooksConfig,
  WalletTrailPage,
} from '@poker/protocol';
import { apiBase, apiFetch, authedFetch, parseError, sessionHeaders } from './client';
import { walletTrailQueryString, type WalletTrailQuery } from './wallet';
import type {
  CopyTheme,
  HomeFeaturesByTheme,
  HomeLandingFeature,
  PagesByTheme,
  SiteAnnouncement,
  SiteEconomy,
} from './site';
import type { TableSoundKind, TableSoundsConfig } from './sounds';

export interface AdminUserRow {
  id: string;
  username: string;
  name: string;
  avatarId: number;
  chipBalance: number;
  whuffieBalance: number;
  role: 'player' | 'admin' | 'superadmin';
  isAdmin: boolean;
  createdAt: number;
}

export interface AdminTableRow {
  tableId: string;
  inviteCode: string;
  name: string;
  isPrivate: boolean;
  matchmade: boolean;
  stakeId: string | null;
  seatedCount: number;
  maxSeats: number;
  hostUserId: string;
  handInProgress: boolean;
  street?: string;
  idle: boolean;
  playMoney: boolean;
  contestId: string | null;
  contestFrozen?: boolean;
  createdAt: number;
}

export type AdminContestRow = ContestView & {
  tableSeatedCount?: number;
  activePlayers?: number;
  eliminatedCount?: number;
};

/** Matchmade public table timings in seconds (applied to newly matched tables). */
export interface AdminPublicTableTimings {
  botFillSeconds: number;
  nextHandSeconds: number;
  turnSeconds: number;
  idleCloseSeconds: number;
}

export interface AdminRoomSettings {
  inactivityMinutes: number;
  /** Tables one player may analyse per day. */
  analysisDailyLimit: number;
  /** System prompt for the analysis coach LLM. */
  analysisCoachPrompt: string;
  publicTable: AdminPublicTableTimings;
}

export const MAX_ANALYSIS_COACH_PROMPT_CHARS = 8_000;

export type BotPersonalityId =
  | 'balanced'
  | 'tight'
  | 'loose'
  | 'aggro'
  | 'passive'
  | 'maniac'
  | 'caller'
  | 'nit'
  | 'lag'
  | 'humanoid'
  | 'exploiter';

export interface BotGroupLabel {
  id: string;
  name: string;
}

/** Ordered picker rows (admin CRUD). */
export type BotGroupLabels = BotGroupLabel[];

export const DEFAULT_BOT_GROUP_LABELS: BotGroupLabels = [
  { id: 'level', name: 'Level' },
  { id: 'groups', name: 'Groups' },
  { id: 'movies', name: 'Movies' },
];

export interface BotGroup {
  id: string;
  name: string;
  names: string[];
  isDefault: boolean;
  /** Picker row this pack appears on. */
  labelId: string;
  /** Short blurb shown under the selected pack. */
  description: string;
  /** Group style when a name has no override; null = auto (engine by name/hash). */
  defaultPersonality: BotPersonalityId | null;
  /** Per display-name style overrides. */
  namePersonalities: Record<string, BotPersonalityId>;
  /** Whuffies for winning the offline session vs this pack (0 = disabled). */
  winWhuffies: number;
  /** Featured offline shortcut in lobby nav and /solo. */
  hotOfflineNav: boolean;
}

export interface BotPersona {
  id: string;
  name: string;
  personality: BotPersonalityId;
  enabled: boolean;
}

export interface BotPersonaStats {
  hands: number;
  wins: number;
  net: number;
  vsHumans: number;
  publicHands: number;
  privateHands: number;
}

export interface BotPersonaAnalytics {
  personalities: Array<BotPersonaStats & { personality: BotPersonalityId }>;
  personas: Array<BotPersonaStats & { id: string; name: string; personality: BotPersonalityId }>;
}

/** Public list of bot groups for host / table / offline. */
export interface PublicBotGroup {
  id: string;
  name: string;
  isDefault: boolean;
  labelId?: string;
  description?: string;
  /** @deprecated Prefer labelId. */
  kind?: string;
  nameCount: number;
  /** Display names used when seating bots (offline needs these client-side). */
  names?: string[];
  defaultPersonality?: BotPersonalityId | null;
  namePersonalities?: Record<string, BotPersonalityId>;
  winWhuffies?: number;
  hotOfflineNav?: boolean;
}

export async function fetchAdminHomeFeatures(sessionToken: string) {
  return authedFetch('/api/admin/home-features', { sessionToken }) as Promise<{
    features: HomeLandingFeature[];
    featuresByTheme?: HomeFeaturesByTheme;
  }>;
}

export async function patchAdminHomeFeatures(
  sessionToken: string,
  features: HomeLandingFeature[],
  theme: CopyTheme = 'v1',
): Promise<{
  features: HomeLandingFeature[];
  theme?: CopyTheme;
  featuresByTheme?: HomeFeaturesByTheme;
}> {
  return authedFetch('/api/admin/home-features', {
    sessionToken,
    method: 'PATCH',
    body: { features, theme },
  }) as Promise<{
    features: HomeLandingFeature[];
    theme?: CopyTheme;
    featuresByTheme?: HomeFeaturesByTheme;
  }>;
}

export async function fetchAdminOverview(sessionToken: string) {
  return authedFetch('/api/admin/overview', { sessionToken }) as Promise<{
    userCount: number;
    economy: SiteEconomy;
    announcement: SiteAnnouncement;
    liveTables: number;
    liveContests: number;
    pagesByTheme?: PagesByTheme;
    homeFeaturesByTheme?: HomeFeaturesByTheme;
  }>;
}

export async function fetchAdminAnnouncement(sessionToken: string) {
  return authedFetch('/api/admin/announcement', { sessionToken }) as Promise<SiteAnnouncement>;
}

export async function patchAdminAnnouncement(
  sessionToken: string,
  body: SiteAnnouncement,
): Promise<SiteAnnouncement> {
  return authedFetch('/api/admin/announcement', {
    sessionToken,
    method: 'PATCH',
    body,
  }) as Promise<SiteAnnouncement>;
}

export const MAX_BOT_CHAT_STARTERS = 20;
export const MAX_BOT_CHAT_STARTER_CHARS = 500;

export async function fetchAdminBotChatStarters(sessionToken: string) {
  return authedFetch('/api/admin/bot-chat-starters', { sessionToken }) as Promise<{
    starters: string[];
  }>;
}

export async function patchAdminBotChatStarters(
  sessionToken: string,
  starters: string[],
): Promise<{ starters: string[] }> {
  return authedFetch('/api/admin/bot-chat-starters', {
    sessionToken,
    method: 'PATCH',
    body: { starters },
  }) as Promise<{ starters: string[] }>;
}

export async function fetchAdminTableChatPresets(
  sessionToken: string,
): Promise<{ presets: string[] }> {
  return authedFetch('/api/admin/table-chat-presets', { sessionToken }) as Promise<{
    presets: string[];
  }>;
}

export async function patchAdminTableChatPresets(
  sessionToken: string,
  presets: string[],
): Promise<{ presets: string[] }> {
  return authedFetch('/api/admin/table-chat-presets', {
    sessionToken,
    method: 'PATCH',
    body: { presets },
  }) as Promise<{ presets: string[] }>;
}

export async function fetchAdminLegal(sessionToken: string) {
  return authedFetch('/api/admin/legal', { sessionToken }) as Promise<LegalDocs>;
}

export async function patchAdminLegal(sessionToken: string, docs: LegalDocs): Promise<LegalDocs> {
  return authedFetch('/api/admin/legal', {
    sessionToken,
    method: 'PATCH',
    body: docs,
  }) as Promise<LegalDocs>;
}

export async function fetchAdminUiLooks(sessionToken: string) {
  return authedFetch('/api/admin/ui-looks', { sessionToken }) as Promise<UiLooksConfig>;
}

export async function patchAdminUiLooks(
  sessionToken: string,
  config: UiLooksConfig,
): Promise<UiLooksConfig> {
  return authedFetch('/api/admin/ui-looks', {
    sessionToken,
    method: 'PATCH',
    body: config,
  }) as Promise<UiLooksConfig>;
}

export async function fetchAdminEconomy(sessionToken: string) {
  return authedFetch('/api/admin/economy', { sessionToken }) as Promise<SiteEconomy>;
}

export async function patchAdminEconomy(
  sessionToken: string,
  body: Partial<SiteEconomy>,
): Promise<SiteEconomy> {
  return authedFetch('/api/admin/economy', {
    sessionToken,
    method: 'PATCH',
    body,
  }) as Promise<SiteEconomy>;
}

export async function fetchAdminRoomSettings(sessionToken: string) {
  return authedFetch('/api/admin/room-settings', { sessionToken }) as Promise<AdminRoomSettings>;
}

export async function patchAdminRoomSettings(
  sessionToken: string,
  body: AdminRoomSettings,
): Promise<AdminRoomSettings> {
  return authedFetch('/api/admin/room-settings', {
    sessionToken,
    method: 'PATCH',
    body,
  }) as Promise<AdminRoomSettings>;
}

export async function fetchAdminUsers(sessionToken: string, q?: string) {
  const qs = q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : '';
  return authedFetch(`/api/admin/users${qs}`, { sessionToken }) as Promise<{
    users: AdminUserRow[];
  }>;
}

export async function creditAdminUser(
  sessionToken: string,
  userId: string,
  amount: number,
): Promise<{ ok: true; userId: string; username: string; balance: number; credited: number }> {
  return authedFetch(`/api/admin/users/${encodeURIComponent(userId)}/credit`, {
    sessionToken,
    method: 'POST',
    body: { amount },
  }) as Promise<{
    ok: true;
    userId: string;
    username: string;
    balance: number;
    credited: number;
  }>;
}

export async function resetAdminUserChips(
  sessionToken: string,
  userId: string,
): Promise<{
  ok: true;
  userId: string;
  username: string;
  balance: number;
  previousBalance: number;
  resetTo: number;
}> {
  return authedFetch(`/api/admin/users/${encodeURIComponent(userId)}/reset-chips`, {
    sessionToken,
    method: 'POST',
    body: {},
  }) as Promise<{
    ok: true;
    userId: string;
    username: string;
    balance: number;
    previousBalance: number;
    resetTo: number;
  }>;
}

export async function creditAdminUserWhuffies(
  sessionToken: string,
  userId: string,
  amount: number,
): Promise<{ ok: true; userId: string; username: string; balance: number; credited: number }> {
  return authedFetch(`/api/admin/users/${encodeURIComponent(userId)}/credit-whuffies`, {
    sessionToken,
    method: 'POST',
    body: { amount },
  }) as Promise<{
    ok: true;
    userId: string;
    username: string;
    balance: number;
    credited: number;
  }>;
}

export async function resetAdminUserWhuffies(
  sessionToken: string,
  userId: string,
): Promise<{
  ok: true;
  userId: string;
  username: string;
  balance: number;
  previousBalance: number;
  resetTo: number;
}> {
  return authedFetch(`/api/admin/users/${encodeURIComponent(userId)}/reset-whuffies`, {
    sessionToken,
    method: 'POST',
    body: {},
  }) as Promise<{
    ok: true;
    userId: string;
    username: string;
    balance: number;
    previousBalance: number;
    resetTo: number;
  }>;
}

export async function fetchAdminUserTrail(
  sessionToken: string,
  userId: string,
  q: WalletTrailQuery,
): Promise<WalletTrailPage> {
  return authedFetch(
    `/api/admin/users/${encodeURIComponent(userId)}/trail?${walletTrailQueryString(q)}`,
    { sessionToken, silent: true },
  ) as Promise<WalletTrailPage>;
}

export async function setAdminUserRole(
  sessionToken: string,
  userId: string,
  role: 'player' | 'admin',
): Promise<{
  ok: true;
  userId: string;
  username: string;
  role: 'player' | 'admin' | 'superadmin';
  isAdmin: boolean;
}> {
  return authedFetch(`/api/admin/users/${encodeURIComponent(userId)}/role`, {
    sessionToken,
    method: 'PATCH',
    body: { role },
  }) as Promise<{
    ok: true;
    userId: string;
    username: string;
    role: 'player' | 'admin' | 'superadmin';
    isAdmin: boolean;
  }>;
}

export async function deleteAdminUser(
  sessionToken: string,
  userId: string,
): Promise<{ ok: true; userId: string; username: string }> {
  return authedFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    sessionToken,
    method: 'DELETE',
  }) as Promise<{ ok: true; userId: string; username: string }>;
}

export async function fetchAdminGames(sessionToken: string) {
  return authedFetch('/api/admin/games', { sessionToken }) as Promise<{
    tables: AdminTableRow[];
    contests: AdminContestRow[];
  }>;
}

export async function fetchAdminBotGroups(sessionToken: string) {
  return authedFetch('/api/admin/bot-groups', { sessionToken }) as Promise<{
    groups: BotGroup[];
    labels: BotGroupLabels;
  }>;
}

export async function patchAdminBotGroups(
  sessionToken: string,
  groups: BotGroup[],
  labels?: BotGroupLabels,
): Promise<{ groups: BotGroup[]; labels: BotGroupLabels }> {
  return authedFetch('/api/admin/bot-groups', {
    sessionToken,
    method: 'PATCH',
    body: { groups, ...(labels ? { labels } : {}) },
  }) as Promise<{ groups: BotGroup[]; labels: BotGroupLabels }>;
}

export async function fetchAdminBotPersonas(sessionToken: string) {
  return authedFetch('/api/admin/bot-personas', { sessionToken }) as Promise<{
    personas: BotPersona[];
  }>;
}

export async function patchAdminBotPersonas(sessionToken: string, personas: BotPersona[]) {
  return authedFetch('/api/admin/bot-personas', {
    sessionToken,
    method: 'PATCH',
    body: { personas },
  }) as Promise<{ personas: BotPersona[] }>;
}

export async function fetchAdminBotPersonaAnalytics(sessionToken: string) {
  return authedFetch('/api/admin/bot-persona-analytics', {
    sessionToken,
  }) as Promise<BotPersonaAnalytics>;
}

export async function fetchAdminSounds(sessionToken: string): Promise<TableSoundsConfig> {
  return authedFetch('/api/admin/sounds', { sessionToken }) as Promise<TableSoundsConfig>;
}

export async function patchAdminSounds(
  sessionToken: string,
  body: TableSoundsConfig,
): Promise<TableSoundsConfig> {
  return authedFetch('/api/admin/sounds', {
    sessionToken,
    method: 'PATCH',
    body,
  }) as Promise<TableSoundsConfig>;
}

export type AvatarPresetsConfig = {
  urls: string[];
};

export async function fetchAdminAvatarPresets(
  sessionToken: string,
): Promise<AvatarPresetsConfig> {
  return authedFetch('/api/admin/avatar-presets', { sessionToken }) as Promise<AvatarPresetsConfig>;
}

export async function patchAdminAvatarPresets(
  sessionToken: string,
  body: AvatarPresetsConfig,
): Promise<AvatarPresetsConfig> {
  return authedFetch('/api/admin/avatar-presets', {
    sessionToken,
    method: 'PATCH',
    body,
  }) as Promise<AvatarPresetsConfig>;
}

export type { CardFaceTheme } from '@/lib/cardFaceTheme';

export async function fetchAdminTrophies(sessionToken: string) {
  return authedFetch('/api/admin/trophies', { sessionToken }) as Promise<{
    trophies: import('@poker/protocol').TrophyDefinition[];
  }>;
}

export async function patchAdminTrophies(
  sessionToken: string,
  trophies: import('@poker/protocol').TrophyDefinition[],
): Promise<{ trophies: import('@poker/protocol').TrophyDefinition[] }> {
  return authedFetch('/api/admin/trophies', {
    sessionToken,
    method: 'PATCH',
    body: { trophies },
  }) as Promise<{ trophies: import('@poker/protocol').TrophyDefinition[] }>;
}

export async function fetchAdminCardThemes(
  sessionToken: string,
): Promise<{ themes: import('@/lib/cardFaceTheme').CardFaceTheme[] }> {
  return authedFetch('/api/admin/card-themes', { sessionToken }) as Promise<{
    themes: import('@/lib/cardFaceTheme').CardFaceTheme[];
  }>;
}

export async function patchAdminCardThemes(
  sessionToken: string,
  themes: import('@/lib/cardFaceTheme').CardFaceTheme[],
): Promise<{ themes: import('@/lib/cardFaceTheme').CardFaceTheme[] }> {
  return authedFetch('/api/admin/card-themes', {
    sessionToken,
    method: 'PATCH',
    body: { themes },
  }) as Promise<{ themes: import('@/lib/cardFaceTheme').CardFaceTheme[] }>;
}

export async function requestAdminSoundUploadUrl(
  sessionToken: string,
  body: {
    kind: TableSoundKind;
    contentType: 'audio/mpeg' | 'audio/mp3';
    contentLength: number;
  },
): Promise<{ uploadUrl: string; publicUrl: string; expiresIn: number }> {
  const res = await apiFetch(`${apiBase()}/api/admin/sounds/upload-url`, {
    method: 'POST',
    headers: sessionHeaders(sessionToken),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseError(res, 'Could not start sound upload'));
  return res.json() as Promise<{ uploadUrl: string; publicUrl: string; expiresIn: number }>;
}

export type SiteImagePurpose =
  | 'home'
  | 'host'
  | 'join'
  | 'public'
  | 'contests'
  | 'friends'
  | 'solo'
  | 'signIn'
  | 'signUp'
  | 'avatarPreset'
  | 'trophy';

export async function requestAdminImageUploadUrl(
  sessionToken: string,
  body: {
    purpose: SiteImagePurpose;
    contentType: 'image/jpeg' | 'image/png' | 'image/webp';
    contentLength: number;
  },
): Promise<{ uploadUrl: string; publicUrl: string; expiresIn: number }> {
  const res = await apiFetch(`${apiBase()}/api/admin/images/upload-url`, {
    method: 'POST',
    headers: sessionHeaders(sessionToken),
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(await parseError(res, 'Could not start image upload'));
  return res.json() as Promise<{ uploadUrl: string; publicUrl: string; expiresIn: number }>;
}

export interface AdminHandWinner {
  seat: number;
  amount: number;
  name?: string;
  handName?: string;
}

export interface AdminHandSummary {
  id: string;
  tableId: string;
  handId: string;
  contestId: string | null;
  source: string;
  startedAt: string;
  endedAt: string | null;
  playerNames: string[];
  winners: AdminHandWinner[];
}

export interface AdminHandsPage {
  items: AdminHandSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminHandDetail {
  hand: AdminHandSummary & {
    resultJson?: string;
    result: unknown;
  };
}

export async function fetchAdminHands(
  sessionToken: string,
  opts: { page?: number; pageSize?: number; source?: string; tableId?: string; q?: string } = {},
): Promise<AdminHandsPage> {
  const params = new URLSearchParams();
  if (opts.page) params.set('page', String(opts.page));
  if (opts.pageSize) params.set('pageSize', String(opts.pageSize));
  if (opts.source) params.set('source', opts.source);
  if (opts.tableId) params.set('tableId', opts.tableId);
  if (opts.q) params.set('q', opts.q);
  const qs = params.toString();
  return authedFetch(`/api/admin/hands${qs ? `?${qs}` : ''}`, { sessionToken, silent: true }) as Promise<AdminHandsPage>;
}

export async function fetchAdminHand(sessionToken: string, id: string): Promise<AdminHandDetail> {
  return authedFetch(`/api/admin/hands/${encodeURIComponent(id)}`, {
    sessionToken,
    silent: true,
  }) as Promise<AdminHandDetail>;
}
