import {
  DEFAULT_BOT_GROUP_DEFS,
  DEFAULT_BOT_GROUP_LABEL_DEFS,
  MAX_BOT_GROUP_DESCRIPTION_LEN,
  MAX_BOT_GROUP_LABELS,
  MAX_BOT_GROUP_LABEL_ID_LEN,
  MAX_BOT_GROUP_LABEL_NAME_LEN,
  resolveBotGroupLabelId,
  type BotGroupLabelDef,
} from '@poker/engine';
import {
  cloneBotPersona,
  defaultBotPersonas,
  normalizeBotPersonas,
  type BotPersona,
} from '../bot/bot-personas.js';
import {
  cloneGameCatalog,
  cloneLegalDocs,
  cloneLobbyNavConfig,
  cloneMobileTabBarConfig,
  cloneUiLooks,
  DEFAULT_GAME_CATALOG,
  DEFAULT_LEGAL_DOCS,
  DEFAULT_LOBBY_NAV,
  DEFAULT_MOBILE_TAB_BAR,
  DEFAULT_UI_LOOKS,
  normalizeGameCatalog,
  normalizeLegalDocs,
  normalizeLobbyNavConfig,
  normalizeMobileTabBarConfig,
  normalizeUiLooks,
  cloneTrophies,
  defaultTrophies,
  normalizeTrophies,
  type GameCatalogConfig,
  type LegalDocs,
  type LobbyNavConfig,
  type MobileTabBarConfig,
  type TrophyDefinition,
  type UiLooksConfig,
} from '@poker/protocol';
import {
  defaultEconomy,
  type EconomySnapshot,
  REFILL_GRANT,
  REFILL_THRESHOLD,
  STARTING_CHIP_GRANT,
  MAX_TABLE_GAME_MIN_HANDS,
  STARTING_WHUFFIE_GRANT,
  TABLE_GAME_MIN_HANDS,
  TABLE_GAME_WHUFFIES,
} from '../wallet/wallet.constants.js';
import { assetUrl } from '../assets.js';
import {
  type CardFaceTheme,
  defaultCardFaceThemes,
  normalizeCardFaceThemes,
} from '../card-face-theme.js';

export type {
  CardFaceTheme,
  CardFaceLayer,
  CardFaceLayerKind,
  CardFaceElementId,
  CardFaceElementLayout,
  CardFaceSuitColors,
} from '../card-face-theme.js';
export { defaultCardFaceThemes, normalizeCardFaceThemes, DEFAULT_CARD_THEME_ID } from '../card-face-theme.js';

export type { BotGroupLabelDef };
export type { BotPersona };
export { defaultBotPersonas, normalizeBotPersonas } from '../bot/bot-personas.js';
export type { LegalDoc, LegalDocKey, LegalDocs } from '@poker/protocol';
export { cloneLegalDocs, normalizeLegalDocs } from '@poker/protocol';
export type { LobbyNavConfig, LobbyNavId, LobbyNavItemConfig } from '@poker/protocol';
export { cloneLobbyNavConfig, isLobbyNavVisible, normalizeLobbyNavConfig } from '@poker/protocol';
export type { MobileTabBarConfig, MobileTabId } from '@poker/protocol';
export {
  cloneMobileTabBarConfig,
  isMobileTabId,
  normalizeMobileTabBarConfig,
} from '@poker/protocol';
export type { GameCatalogConfig, GameCatalogId, GameCatalogItemConfig } from '@poker/protocol';
export { cloneGameCatalog, isGameVisible, normalizeGameCatalog } from '@poker/protocol';
export type { UiLooksConfig } from '@poker/protocol';
export { cloneUiLooks, normalizeUiLooks } from '@poker/protocol';
export type { TrophyDefinition, TrophyMetric, TrophyShelfItem } from '@poker/protocol';
export {
  cloneTrophies,
  defaultTrophies,
  normalizeTrophies,
  TROPHY_METRICS,
  MAX_TROPHIES,
} from '@poker/protocol';

export interface SiteAnnouncement {
  enabled: boolean;
  text: string;
}

/** Home page feature blocks (Admin editable; defaults match original HomeLanding). */
export interface HomeLandingFeature {
  title: string;
  body: string;
  cta: string;
  href: string;
  image: string;
  imageAlt: string;
  /** Illustration on the left at desktop width. */
  imageFirst: boolean;
}

/** Lobby / auth page H1 + subtitle (admin “Pages” tab). */
export type PageCopyKey =
  | 'host'
  | 'join'
  | 'public'
  | 'contests'
  | 'friends'
  | 'solo'
  | 'chat'
  | 'arcade'
  | 'ludo'
  | 'snakes'
  | 'memory'
  | 'courtpiece'
  | 'signIn'
  | 'signUp'
  | 'homeAuthFooter';

export interface PageCopy {
  title: string;
  subtitle: string;
  /** Lobby split-card illustration. Empty on homeAuthFooter. */
  image?: string;
  imageAlt?: string;
}

export type PagesCopy = Record<PageCopyKey, PageCopy>;

/** Public matchmade poker table timings (admin-configurable, seconds). */
export interface PublicTableTimings {
  /** Queue wait before remaining seats are filled with bots. */
  botFillSeconds: number;
  /** Pause between hands (and before the first hand) — public tables auto-deal. */
  nextHandSeconds: number;
  /** Per-player action clock. */
  turnSeconds: number;
  /** Close a matchmade table after this long with no humans. */
  idleCloseSeconds: number;
}

/** Same timings in ms; snapshotted per table at creation. */
export interface PublicTableTimingsMs {
  botFillMs: number;
  nextHandMs: number;
  turnMs: number;
  idleCloseMs: number;
}

/** How many distinct tables one player may analyse per UTC day. */
export const DEFAULT_ANALYSIS_DAILY_LIMIT = 30;
export const MIN_ANALYSIS_DAILY_LIMIT = 0;
export const MAX_ANALYSIS_DAILY_LIMIT = 200;
export const MAX_ANALYSIS_COACH_PROMPT_CHARS = 8_000;

/** Default system prompt for the table analysis coach LLM. */
export const DEFAULT_ANALYSIS_COACH_PROMPT = `You are a Texas Hold'em coach with playful table banter. The player is always called "You".

Tone:
- Friendly, witty, lightly roasty (never mean, never toxic, never profane).
- Celebrate good plays with swagger; tease mistakes with warmth.
- Short punchy sentences. Keep advice clear under the jokes.
- Roast the decision, never the person.

Reply with JSON only, no markdown and no text outside the JSON object:
{"summary":"...","hands":[{"n":1,"text":"..."}]}
summary is 2-4 fun sentences about the table as a whole: how You played, the main leak, and one adjustment.
n is the hand number from the notes. Write one entry for every hand.
Each text is 2-4 plain sentences about that hand only: what You did, what the win chance suggests, and what You could have done differently — with a little banter.
Base every claim on the notes. Never invent cards or actions. Never promise a win or a profit.`;

export function clampAnalysisDailyLimit(value: unknown): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : DEFAULT_ANALYSIS_DAILY_LIMIT;
  if (n < MIN_ANALYSIS_DAILY_LIMIT) return MIN_ANALYSIS_DAILY_LIMIT;
  if (n > MAX_ANALYSIS_DAILY_LIMIT) return MAX_ANALYSIS_DAILY_LIMIT;
  return n;
}

export function normalizeAnalysisCoachPrompt(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_ANALYSIS_COACH_PROMPT;
  const trimmed = value.trim().slice(0, MAX_ANALYSIS_COACH_PROMPT_CHARS);
  return trimmed || DEFAULT_ANALYSIS_COACH_PROMPT;
}

/** Cash/public room idle timeout (admin-configurable). */
export interface RoomSettings {
  /** Minutes without human presence before the room is closed. Default 15. */
  inactivityMinutes: number;
  /** Tables a player may analyse per UTC day. Enforced on the server. */
  analysisDailyLimit: number;
  /** System prompt sent to the analysis coach LLM. */
  analysisCoachPrompt: string;
  publicTable: PublicTableTimings;
}

export type RoomSettingsPatch = Partial<Omit<RoomSettings, 'publicTable'>> & {
  publicTable?: Partial<PublicTableTimings>;
};

/** Playing styles admins can assign to a bot set or individual name. */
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

export const BOT_PERSONALITY_IDS: readonly BotPersonalityId[] = [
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
] as const;

export function isBotPersonalityId(value: string | null | undefined): value is BotPersonalityId {
  return !!value && (BOT_PERSONALITY_IDS as readonly string[]).includes(value);
}

/** Named list of bot display names; hosts can pick a group when seating bots. */
export interface BotGroup {
  id: string;
  name: string;
  names: string[];
  /** Exactly one group should be default; used when no group id is chosen. */
  isDefault: boolean;
  /** Picker row this pack appears on (`BotGroupLabel.id`). */
  labelId: string;
  /** Short blurb shown under the selected pack in host / offline pickers. */
  description: string;
  /**
   * Group-wide style when a name has no per-name override.
   * `null` = engine auto (built-in roster names, else stable hash).
   */
  defaultPersonality: BotPersonalityId | null;
  /** Per display-name style overrides (keys match `names`). */
  namePersonalities: Record<string, BotPersonalityId>;
  /** Whuffies when a signed-in player wins the offline session (all bots busted). 0 = disabled. */
  winWhuffies: number;
  /** Featured offline shortcut in lobby nav and /solo (max site-wide). */
  hotOfflineNav: boolean;
}

/** Name pool + styles used when seating bots from a group. */
export interface BotSeatingConfig {
  names: string[];
  defaultPersonality: BotPersonalityId | null;
  namePersonalities: Record<string, BotPersonalityId>;
}

export const DEFAULT_ROOM_INACTIVITY_MINUTES = 15;
/** Floor for admin control (at least 1 minute). */
export const MIN_ROOM_INACTIVITY_MINUTES = 1;
/** Cap at 24 hours. */
export const MAX_ROOM_INACTIVITY_MINUTES = 24 * 60;

export const DEFAULT_PUBLIC_TABLE_TIMINGS: PublicTableTimings = {
  botFillSeconds: 15,
  nextHandSeconds: 10,
  turnSeconds: 20,
  idleCloseSeconds: 60,
};

/** Inclusive [min, max] per public table timing. */
export const PUBLIC_TABLE_TIMING_LIMITS: Record<keyof PublicTableTimings, [number, number]> = {
  botFillSeconds: [3, 120],
  nextHandSeconds: [2, 60],
  turnSeconds: [5, 120],
  idleCloseSeconds: [10, 3600],
};

export function publicTableTimingsToMs(t: PublicTableTimings): PublicTableTimingsMs {
  return {
    botFillMs: t.botFillSeconds * 1000,
    nextHandMs: t.nextHandSeconds * 1000,
    turnMs: t.turnSeconds * 1000,
    idleCloseMs: t.idleCloseSeconds * 1000,
  };
}

export const DEFAULT_PUBLIC_TABLE_TIMINGS_MS = publicTableTimingsToMs(DEFAULT_PUBLIC_TABLE_TIMINGS);

export function normalizePublicTableTimings(raw: unknown): PublicTableTimings {
  const o = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const out = { ...DEFAULT_PUBLIC_TABLE_TIMINGS };
  for (const key of Object.keys(PUBLIC_TABLE_TIMING_LIMITS) as (keyof PublicTableTimings)[]) {
    const v = o[key];
    if (typeof v !== 'number' || !Number.isFinite(v)) continue;
    const [min, max] = PUBLIC_TABLE_TIMING_LIMITS[key];
    out[key] = Math.min(max, Math.max(min, Math.floor(v)));
  }
  return out;
}

export const MAX_BOT_GROUPS = 20;
export const MAX_BOT_NAMES_PER_GROUP = 40;
export const MAX_BOT_GROUP_NAME_LEN = 48;
export const MAX_BOT_DISPLAY_NAME_LEN = 24;
export const MAX_BOT_GROUP_WIN_WHUFFIES = 100_000;
export const MAX_HOT_OFFLINE_NAV = 5;

/** Matches engine DEFAULT_BOT_NAMES; fallback when config is empty. */
export const DEFAULT_BOT_DISPLAY_NAMES: string[] = [
  'AceBot',
  'RiverRat',
  'BluffByte',
  'PotOdds',
  'ChipShark',
  'FoldBot',
  'AllInAnnie',
  'NutsNova',
  'CallCart',
  'RaiseRex',
  'Humanoid',
];

/** Seed styles for the Medium / Mixed Field packs (mirrors engine `BOT_NAME_PERSONALITIES`). */
export const DEFAULT_BOT_NAME_PERSONALITIES: Record<string, BotPersonalityId> = {
  AceBot: 'aggro',
  RiverRat: 'caller',
  BluffByte: 'lag',
  PotOdds: 'balanced',
  ChipShark: 'aggro',
  FoldBot: 'nit',
  AllInAnnie: 'maniac',
  NutsNova: 'tight',
  CallCart: 'caller',
  RaiseRex: 'aggro',
  Humanoid: 'humanoid',
};

export const DEFAULT_BOT_GROUPS: BotGroup[] = DEFAULT_BOT_GROUP_DEFS.map((g) => ({
  id: g.id,
  name: g.name,
  labelId: g.labelId,
  description: g.description,
  names: [...g.names],
  isDefault: g.isDefault,
  defaultPersonality: g.defaultPersonality,
  namePersonalities: { ...g.namePersonalities },
  winWhuffies: 0,
  hotOfflineNav: false,
}));

/** Table SFX kinds played during a hand (admin-editable URLs). */
export type TableSoundKind =
  | 'fold'
  | 'check'
  | 'call'
  | 'bet'
  | 'raise'
  | 'allin'
  | 'deal'
  | 'flop'
  | 'turn'
  | 'river'
  | 'win';

export const TABLE_SOUND_KINDS: readonly TableSoundKind[] = [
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
] as const;

export const DEFAULT_TABLE_SOUND_URLS: Record<TableSoundKind, string> = {
  fold: assetUrl('/sounds/fold.mp3'),
  check: assetUrl('/sounds/check.mp3'),
  call: assetUrl('/sounds/call.mp3'),
  bet: assetUrl('/sounds/bet.mp3'),
  raise: assetUrl('/sounds/raise.mp3'),
  allin: assetUrl('/sounds/allin.mp3'),
  deal: assetUrl('/sounds/deal.mp3'),
  flop: assetUrl('/sounds/flop.mp3'),
  turn: assetUrl('/sounds/turn.mp3'),
  river: assetUrl('/sounds/river.mp3'),
  win: assetUrl('/sounds/win.mp3'),
};

export const MAX_TABLE_SOUND_URL_LEN = 512;

export interface TableSoundsConfig {
  enabled: boolean;
  /** Absolute path or full URL per kind; missing keys fall back to defaults. Empty string disables that kind. */
  urls: Partial<Record<TableSoundKind, string>>;
}

/** Built-in profile picture presets (sign-up / profile picker). */
export const AVATAR_PRESET_COUNT = 8;
export const MAX_AVATAR_PRESET_URL_LEN = 512;

export interface AvatarPresetsConfig {
  /** Exactly eight image paths or URLs (index 0–7). */
  urls: string[];
}

export function defaultAvatarPresetUrls(): string[] {
  return Array.from({ length: AVATAR_PRESET_COUNT }, (_, i) =>
    assetUrl(`/avatars/avatar-${i}.webp`),
  );
}

export function defaultAvatarPresets(): AvatarPresetsConfig {
  return { urls: defaultAvatarPresetUrls() };
}

/** Lobby `/chat` “Try saying” starter prompts (admin-editable). */
export const MAX_BOT_CHAT_STARTERS = 20;
export const MAX_BOT_CHAT_STARTER_CHARS = 500;

export const DEFAULT_BOT_CHAT_STARTERS: readonly string[] = [
  'I slow-played pocket aces and still lost.',
  'Is open-limping ever defensible?',
  'I min-raised UTG with jack-ten suited. Roast me.',
  'Rate my bluff: I had seven-high.',
  'I called a river bet with middle pair. Again.',
] as const;

export function normalizeBotChatStarters(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_BOT_CHAT_STARTERS];
  }
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const text = item.trim().slice(0, MAX_BOT_CHAT_STARTER_CHARS);
    if (!text) continue;
    out.push(text);
    if (out.length >= MAX_BOT_CHAT_STARTERS) break;
  }
  return out.length > 0 ? out : [...DEFAULT_BOT_CHAT_STARTERS];
}

/** Table quick-chat preset phrases (admin-editable defaults; players can override locally). */
export const MAX_TABLE_CHAT_PRESETS = 12;
export const MAX_TABLE_CHAT_PRESET_CHARS = 60;

export const DEFAULT_TABLE_CHAT_PRESETS: readonly string[] = [
  'Nice hand',
  'GG',
  'All in?',
  'Unlucky',
  'Good luck!',
  'Well played',
] as const;

export function normalizeTableChatPresets(raw: unknown): string[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_TABLE_CHAT_PRESETS];
  }
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const text = item.trim().slice(0, MAX_TABLE_CHAT_PRESET_CHARS);
    if (!text) continue;
    out.push(text);
    if (out.length >= MAX_TABLE_CHAT_PRESETS) break;
  }
  return out.length > 0 ? out : [...DEFAULT_TABLE_CHAT_PRESETS];
}

/** Classic vs Arcade content bags. Independent of table felt color. */
export type CopyTheme = 'v1' | 'v2';

export type PagesByTheme = { v1: PagesCopy; v2: PagesCopy };
export type HomeFeaturesByTheme = { v1: HomeLandingFeature[]; v2: HomeLandingFeature[] };

export interface SiteConfigPayload {
  announcement: SiteAnnouncement;
  economy: EconomySnapshot;
  /** Alias of `homeFeaturesByTheme.v1` for older `/api/site` clients. */
  homeFeatures: HomeLandingFeature[];
  /** Alias of `pagesByTheme.v1` for older `/api/site` clients. */
  pages: PagesCopy;
  pagesByTheme: PagesByTheme;
  homeFeaturesByTheme: HomeFeaturesByTheme;
  rooms: RoomSettings;
  botGroups: BotGroup[];
  /** Named table-only bots with human-like names. */
  botPersonas: BotPersona[];
  /** Picker section titles on host / offline (Level vs Groups rows). */
  botGroupLabels: BotGroupLabels;
  sounds: TableSoundsConfig;
  avatarPresets: AvatarPresetsConfig;
  /** Admin-designed playing card face themes (users pick in profile). */
  cardThemes: CardFaceTheme[];
  botChatStarters: string[];
  tableChatPresets: string[];
  /** Privacy Policy and Terms & Conditions (served via `/api/site/legal`, not `/api/site`). */
  legal: LegalDocs;
  /** Lobby sidebar order + visibility; hidden items' pages 404 for players. Admins can still open them. */
  lobbyNav: LobbyNavConfig;
  /** Shortcuts in the mobile tab bar, between fixed Home and Profile slots. */
  mobileTabBar: MobileTabBarConfig;
  /** Games catalog visibility. Hidden games leave /games and their routes 404 for players. */
  gameCatalog: GameCatalogConfig;
  /** App looks players can pick + the default for new players and hidden choices. */
  uiLooks: UiLooksConfig;
  /** Profile trophy catalog. Players earn a trophy when the metric reaches the threshold. */
  trophies: TrophyDefinition[];
}

/** Ordered picker rows; packs reference a row via `BotGroup.labelId`. */
export type BotGroupLabels = BotGroupLabelDef[];

export const MAX_BOT_GROUP_LABEL_LEN = MAX_BOT_GROUP_LABEL_NAME_LEN;

export const DEFAULT_BOT_GROUP_LABELS: BotGroupLabels = DEFAULT_BOT_GROUP_LABEL_DEFS.map(
  (l) => ({ ...l }),
);

function slugLabelId(raw: string, fallback: string): string {
  const s = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_BOT_GROUP_LABEL_ID_LEN);
  return s.length > 0 ? s : fallback;
}

function normalizeOneBotGroupLabel(
  raw: unknown,
  index: number,
  usedIds: Set<string>,
): BotGroupLabelDef | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const fallback = `label-${index + 1}`;
  const idRaw = typeof o.id === 'string' ? o.id.trim() : '';
  let id = slugLabelId(idRaw || fallback, fallback);
  let n = 2;
  while (usedIds.has(id)) {
    id = slugLabelId(`${idRaw || fallback}-${n++}`, `${fallback}-${n}`);
  }
  usedIds.add(id);
  const nameRaw = typeof o.name === 'string' ? o.name.trim() : '';
  const name = (nameRaw || id).slice(0, MAX_BOT_GROUP_LABEL_NAME_LEN);
  return { id, name };
}

/**
 * Accepts an array of `{ id, name }`, or the legacy
 * `{ level, groups, movies }` object.
 */
export function normalizeBotGroupLabels(raw: unknown): BotGroupLabels {
  if (Array.isArray(raw)) {
    const usedIds = new Set<string>();
    const out: BotGroupLabelDef[] = [];
    const max = Math.min(raw.length, MAX_BOT_GROUP_LABELS);
    for (let i = 0; i < max; i++) {
      const label = normalizeOneBotGroupLabel(raw[i], i, usedIds);
      if (label) out.push(label);
    }
    return out.length > 0 ? out : DEFAULT_BOT_GROUP_LABELS.map((l) => ({ ...l }));
  }

  if (raw && typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    // Legacy fixed three-row shape
    if ('level' in o || 'groups' in o || 'movies' in o) {
      const legacy: BotGroupLabelDef[] = [];
      for (const [id, fallbackName] of [
        ['level', 'Level'],
        ['groups', 'Groups'],
        ['movies', 'Movies'],
      ] as const) {
        const name =
          typeof o[id] === 'string' && (o[id] as string).trim()
            ? (o[id] as string).trim().slice(0, MAX_BOT_GROUP_LABEL_NAME_LEN)
            : fallbackName;
        legacy.push({ id, name });
      }
      return legacy;
    }
  }

  return DEFAULT_BOT_GROUP_LABELS.map((l) => ({ ...l }));
}

export const MAX_HOME_FEATURES = 12;

export const BLANK_HOME_FEATURE: HomeLandingFeature = {
  title: 'New feature',
  body: 'Describe this feature for players landing on the home page.',
  cta: 'Learn more',
  href: '/',
  image: '/home-host.webp',
  imageAlt: 'POKR feature illustration',
  imageFirst: true,
};

export const DEFAULT_HOME_FEATURES: HomeLandingFeature[] = [
  {
    title: 'Play Contests',
    body: "Knockout tables where you play until your stack is gone, and fixed-hand games where you choose how many deals run before anyone looks at a card. Everyone buys in for the same stack and the winner takes the whole pot.",
    cta: 'Browse Contests',
    href: '/contests',
    image: '/home-knockout.webp',
    imageAlt: 'Stylish player holding pocket cards at a green felt table',
    imageFirst: true,
  },
  {
    title: 'Open Tables',
    body: "Hold'em that runs the way a home game does, no set number of hands and no cap on buy-ins, so you can add chips whenever your stack runs low and leave when the night feels done.",
    cta: 'Join a Table',
    href: '/join',
    image: '/poker-chip-shuffle.svg',
    imageAlt: 'POKR chips stacking for a fixed-round session',
    imageFirst: false,
  },
  {
    title: 'Community and Social',
    body: 'Add friends by username, gather them into groups for the different circles you play with, and pull a group straight to a table when it is time to deal.',
    cta: 'Play with Friends',
    href: '/friends',
    image: '/home-host.webp',
    imageAlt: 'Gloved hand holding a branded chip token',
    imageFirst: true,
  },
  {
    title: 'Challenge 1v1',
    body: 'When you only want one opponent, open your friends list, choose the person, and send a challenge that leaves the table to the two of you and the board between you.',
    cta: 'Challenge a Friend',
    href: '/friends',
    image: '/home-challenge.webp',
    imageAlt: 'Two players in a heads-up challenge',
    imageFirst: false,
  },
  {
    title: 'You vs Bots',
    body: "Play Hold'em against bots with no connection. Practice lines and timing offline, then jump into live modes when you're ready.",
    cta: 'Offline',
    href: '/solo',
    image: '/home-offline.webp',
    imageAlt: 'Stack of red and white chips',
    imageFirst: true,
  }
];

export const PAGE_COPY_KEYS: PageCopyKey[] = [
  'host',
  'join',
  'public',
  'contests',
  'friends',
  'solo',
  'chat',
  'arcade',
  'ludo',
  'snakes',
  'memory',
  'courtpiece',
  'signIn',
  'signUp',
  'homeAuthFooter',
];

export const DEFAULT_PAGES_COPY: PagesCopy = {
  host: {
    title: 'Create a table',
    subtitle:
      "Set stakes and seats, choose starting bots, and open a private Hold'em room with a code you pick or we generate.",
    image: '/host-table.webp',
    imageAlt: 'Host a private table for your group',
  },
  join: {
    title: 'Join a Table',
    subtitle:
      'Enter the invite code you were sent to take a seat or watch — private table, contest, or an arcade game.',
    image: '/join-table.webp',
    imageAlt: 'Enter a table with an invite code',
  },
  public: {
    title: 'Public tables',
    subtitle:
      "Open Hold'em at the stakes you choose; sit down when a seat is free or spectate if you would rather watch.",
    image: '/public-tables.webp',
    imageAlt: 'Open public ring games ready to join',
  },
  contests: {
    title: 'Host Contests',
    subtitle:
      'Host a room for friends in a Knockout freezeout or a fixed run of hands, set the max table size, invite people, and start when the seats look right.',
    image: '/home-knockout.webp',
    imageAlt: 'Multi-seat tournament table ready to fill',
  },
  friends: {
    title: 'Community and Social',
    subtitle:
      'Find people by username, build groups for the tables you play together, invite a group to sit down, or challenge a friend to heads-up.',
    image: '/home-host.webp',
    imageAlt: 'Invite friends to your table',
  },
  solo: {
    title: 'Offline Arena',
    subtitle:
      "Train against bots on this device with the same Hold'em rules as live tables, no connection or lobby, and a seat count you choose before the first deal.",
    image: '/home-offline.webp',
    imageAlt: 'You versus a bot at a private practice table',
  },
  chat: {
    title: 'Chat with Bots',
    subtitle:
      'Talk to BanterBot for sharp roasts — no table required.',
    image: '/home-offline.webp',
    imageAlt: 'Chat with BanterBot',
  },
  arcade: {
    title: 'Arcade',
    subtitle:
      'Side quests with no stakes — Ludo, Snakes & Ladders, Memory Match, and Court Piece. Pick a board and share a code.',
    image: '/home-ludo.webp',
    imageAlt: 'Arcade side quests on POKR',
  },
  ludo: {
    title: 'Ludo',
    subtitle:
      'A side quest — race four tokens home with friends or bots. No stakes, no wallet, just a 2–4 player board and a code you share.',
    image: '/home-ludo.webp',
    imageAlt: 'Host a Ludo side quest with no stakes',
  },
  snakes: {
    title: 'Snakes & Ladders',
    subtitle:
      'Climb ladders, dodge snakes, and race to 100. Dice luck, optional bots, and a code you share — no stakes.',
    image: '/home-offline.webp',
    imageAlt: 'Host Snakes & Ladders with no stakes',
  },
  memory: {
    title: 'Memory Match',
    subtitle:
      'Flip cards, find pairs, and outscore the table on a 4×4 or 6×6 grid. Friends or bots, no stakes.',
    image: '/home-offline.webp',
    imageAlt: 'Host Memory Match with no stakes',
  },
  courtpiece: {
    title: 'Court Piece',
    subtitle:
      'Trump, tricks, and team play — Classic or Hokm with friends or bots. No stakes, just a code you share.',
    image: '/home-offline.webp',
    imageAlt: 'Host Court Piece with no stakes',
  },
  signIn: {
    title: 'Sign in',
    subtitle: 'Sign in with your username',
    image: '/home-challenge.webp',
    imageAlt: 'Sit down and sign in to play',
  },
  signUp: {
    title: 'Create account',
    subtitle: 'Create a username and password',
    image: '/home-knockout.webp',
    imageAlt: 'Join the table — create your account',
  },
  homeAuthFooter: {
    title: 'Ready to play?',
    subtitle: 'Sign in · Create account',
  },
};

export const PAGE_COPY_LABELS: Record<PageCopyKey, string> = {
  host: 'Host (/host)',
  join: 'Join (/join)',
  public: 'Public tables (/public)',
  contests: 'Contests (/contests)',
  friends: 'Friends (/friends)',
  solo: 'Offline setup (/solo)',
  chat: 'Bots (/chat)',
  arcade: 'Arcade (/arcade)',
  ludo: 'Ludo (/ludo)',
  snakes: 'Snakes & Ladders (/snakes)',
  memory: 'Memory Match (/memory)',
  courtpiece: 'Court Piece (/courtpiece)',
  signIn: 'Sign in',
  signUp: 'Sign up',
  homeAuthFooter: 'Home auth footer',
};

export function defaultTableSounds(): TableSoundsConfig {
  return {
    enabled: true,
    urls: { ...DEFAULT_TABLE_SOUND_URLS },
  };
}

export function clampCopyTheme(value: unknown): CopyTheme {
  return value === 'v2' ? 'v2' : 'v1';
}

export function cloneHomeFeatures(features: HomeLandingFeature[]): HomeLandingFeature[] {
  return features.map((f) => ({ ...f }));
}

export function clonePagesCopy(pages: PagesCopy): PagesCopy {
  return clonePages(pages);
}

export function defaultSiteConfig(): SiteConfigPayload {
  const homeFeatures = cloneHomeFeatures(DEFAULT_HOME_FEATURES);
  const pages = clonePages(DEFAULT_PAGES_COPY);
  return {
    announcement: { enabled: false, text: '' },
    economy: defaultEconomy(),
    homeFeatures,
    pages,
    homeFeaturesByTheme: {
      v1: cloneHomeFeatures(homeFeatures),
      v2: cloneHomeFeatures(homeFeatures),
    },
    pagesByTheme: {
      v1: clonePages(pages),
      v2: clonePages(pages),
    },
    rooms: {
      inactivityMinutes: DEFAULT_ROOM_INACTIVITY_MINUTES,
      analysisDailyLimit: DEFAULT_ANALYSIS_DAILY_LIMIT,
      analysisCoachPrompt: DEFAULT_ANALYSIS_COACH_PROMPT,
      publicTable: { ...DEFAULT_PUBLIC_TABLE_TIMINGS },
    },
    botGroups: DEFAULT_BOT_GROUPS.map((g) => cloneBotGroup(g)),
    botPersonas: defaultBotPersonas().map(cloneBotPersona),
    botGroupLabels: DEFAULT_BOT_GROUP_LABELS.map((l) => ({ ...l })),
    sounds: defaultTableSounds(),
    avatarPresets: defaultAvatarPresets(),
    cardThemes: defaultCardFaceThemes(),
    botChatStarters: [...DEFAULT_BOT_CHAT_STARTERS],
    tableChatPresets: [...DEFAULT_TABLE_CHAT_PRESETS],
    legal: cloneLegalDocs(DEFAULT_LEGAL_DOCS),
    lobbyNav: cloneLobbyNavConfig(DEFAULT_LOBBY_NAV),
    mobileTabBar: cloneMobileTabBarConfig(DEFAULT_MOBILE_TAB_BAR),
    gameCatalog: cloneGameCatalog(DEFAULT_GAME_CATALOG),
    uiLooks: cloneUiLooks(DEFAULT_UI_LOOKS),
    trophies: defaultTrophies(),
  };
}

function cloneBotGroup(g: BotGroup): BotGroup {
  return {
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
  };
}

function normalizeWinWhuffies(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  const n = Math.floor(raw);
  if (n <= 0) return 0;
  return Math.min(n, MAX_BOT_GROUP_WIN_WHUFFIES);
}

function normalizeNamePersonalities(
  raw: unknown,
  names: string[],
): Record<string, BotPersonalityId> {
  const out: Record<string, BotPersonalityId> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  const map = raw as Record<string, unknown>;
  const byLower = new Map(names.map((n) => [n.toLowerCase(), n] as const));
  for (const [key, value] of Object.entries(map)) {
    if (typeof value !== 'string' || !isBotPersonalityId(value)) continue;
    const canonical = byLower.get(key.trim().toLowerCase());
    if (!canonical) continue;
    out[canonical] = value;
  }
  return out;
}

function slugId(raw: string, fallback: string): string {
  const s = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return s.length > 0 ? s : fallback;
}

function normalizeBotDisplayName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const t = raw.trim().slice(0, MAX_BOT_DISPLAY_NAME_LEN);
  return t.length > 0 ? t : null;
}

export function normalizeBotGroup(raw: unknown, index: number): BotGroup | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const fallbackId = `group-${index + 1}`;
  const id =
    typeof o.id === 'string' && o.id.trim()
      ? slugId(o.id.trim(), fallbackId)
      : fallbackId;
  const name = asTrimmedString(o.name, MAX_BOT_GROUP_NAME_LEN, `Group ${index + 1}`);
  const namesRaw = Array.isArray(o.names) ? o.names : [];
  const names: string[] = [];
  const seen = new Set<string>();
  for (const n of namesRaw) {
    if (names.length >= MAX_BOT_NAMES_PER_GROUP) break;
    const nameStr = normalizeBotDisplayName(n);
    if (!nameStr) continue;
    const key = nameStr.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    names.push(nameStr);
  }
  if (names.length === 0) {
    names.push(...DEFAULT_BOT_DISPLAY_NAMES);
  }
  const defaultPersonality =
    typeof o.defaultPersonality === 'string' && isBotPersonalityId(o.defaultPersonality)
      ? o.defaultPersonality
      : null;
  const namePersonalities = normalizeNamePersonalities(o.namePersonalities, names);
  // Seed classic-style overrides for groups that never had personality config yet.
  if (
    Object.keys(namePersonalities).length === 0 &&
    o.namePersonalities === undefined &&
    o.defaultPersonality === undefined
  ) {
    for (const n of names) {
      const seed = DEFAULT_BOT_NAME_PERSONALITIES[n];
      if (seed) namePersonalities[n] = seed;
    }
  }
  const labelId = resolveBotGroupLabelId(
    id,
    name,
    typeof o.labelId === 'string' ? o.labelId : null,
    typeof o.kind === 'string' ? o.kind : null,
  );
  const description =
    typeof o.description === 'string'
      ? o.description.trim().slice(0, MAX_BOT_GROUP_DESCRIPTION_LEN)
      : '';
  const winWhuffies = normalizeWinWhuffies(o.winWhuffies);
  const hotOfflineNav = Boolean(o.hotOfflineNav);
  return {
    id,
    name,
    names,
    isDefault: Boolean(o.isDefault),
    labelId,
    description,
    defaultPersonality,
    namePersonalities,
    winWhuffies,
    hotOfflineNav,
  };
}

/** Keep at most {@link MAX_HOT_OFFLINE_NAV} hot flags (list order wins). */
export function capHotOfflineNav(groups: BotGroup[]): BotGroup[] {
  let hotCount = 0;
  return groups.map((g) => {
    if (!g.hotOfflineNav) return g;
    hotCount += 1;
    if (hotCount <= MAX_HOT_OFFLINE_NAV) return g;
    return { ...g, hotOfflineNav: false };
  });
}

export function normalizeBotGroups(raw: unknown): BotGroup[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_BOT_GROUPS.map((g) => cloneBotGroup(g));
  }
  const out: BotGroup[] = [];
  const usedIds = new Set<string>();
  const max = Math.min(raw.length, MAX_BOT_GROUPS);
  for (let i = 0; i < max; i++) {
    const g = normalizeBotGroup(raw[i], i);
    if (!g) continue;
    let id = g.id;
    let n = 2;
    while (usedIds.has(id)) {
      id = `${g.id}-${n++}`.slice(0, 64);
    }
    usedIds.add(id);
    out.push({ ...g, id });
  }
  if (out.length === 0) {
    return DEFAULT_BOT_GROUPS.map((g) => cloneBotGroup(g));
  }
  // Exactly one default: prefer first marked, else first group.
  const defaultIdx = out.findIndex((g) => g.isDefault);
  for (let i = 0; i < out.length; i++) {
    out[i]!.isDefault = i === (defaultIdx >= 0 ? defaultIdx : 0);
  }
  return capHotOfflineNav(out);
}

function pickBotGroup(groups: BotGroup[], groupId?: string | null): BotGroup {
  const list = groups.length > 0 ? groups : DEFAULT_BOT_GROUPS;
  if (groupId) {
    const match = list.find((g) => g.id === groupId);
    if (match) return match;
  }
  return list.find((g) => g.isDefault) ?? list[0]!;
}

/** Resolve name list for seating bots (default group if id missing/invalid). */
export function resolveBotNamePool(groups: BotGroup[], groupId?: string | null): string[] {
  return [...pickBotGroup(groups, groupId).names];
}

/** Name pool + personality settings for seating bots from a group. */
export function resolveBotSeatingConfig(
  groups: BotGroup[],
  groupId?: string | null,
): BotSeatingConfig {
  const g = pickBotGroup(groups, groupId);
  return {
    names: [...g.names],
    defaultPersonality: g.defaultPersonality,
    namePersonalities: { ...g.namePersonalities },
  };
}

/** Whuffies awarded for winning an offline hand vs bots in this pack (0 if disabled). */
export function resolveBotWinWhuffies(groups: BotGroup[], groupId?: string | null): number {
  return pickBotGroup(groups, groupId).winWhuffies;
}

function clonePages(pages: PagesCopy): PagesCopy {
  const out = {} as PagesCopy;
  for (const key of PAGE_COPY_KEYS) {
    out[key] = { ...pages[key] };
  }
  return out;
}

function clampPositiveInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const n = Math.floor(value);
  return n > 0 ? n : fallback;
}

/** Non-negative int (allows 0), e.g. starting Whuffies. */
function clampNonNegInt(value: unknown, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return Math.max(0, Math.floor(fallback));
  const n = Math.floor(value);
  return n >= 0 ? n : Math.max(0, Math.floor(fallback));
}

function asTrimmedString(value: unknown, max: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const t = value.trim().slice(0, max);
  return t.length > 0 ? t : fallback;
}

function normalizeHref(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const t = value.trim().slice(0, 500);
  if (!t) return fallback;
  if (t === '/play' || t.startsWith('/play?')) {
    const params = new URLSearchParams(t.slice('/play'.length));
    const target = params.get('mode') === 'join' ? '/join' : '/host';
    params.delete('mode');
    const qs = params.toString();
    return qs ? `${target}?${qs}` : target;
  }
  if (t.startsWith('/') || /^https:\/\//i.test(t)) return t;
  return fallback;
}

/** Stored copy predates the standard "Whuffies" spelling. */
function spellWhuffies(text: string): string {
  return text.replace(/\bwuffie/gi, (m) => (m[0] === 'W' ? 'Whuffie' : 'whuffie'));
}

export function normalizeHomeFeature(
  raw: unknown,
  fallback: HomeLandingFeature = BLANK_HOME_FEATURE,
): HomeLandingFeature {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const o = raw as Record<string, unknown>;
  return {
    title: spellWhuffies(asTrimmedString(o.title, 120, fallback.title)),
    body: spellWhuffies(asTrimmedString(o.body, 2000, fallback.body)),
    cta: spellWhuffies(asTrimmedString(o.cta, 80, fallback.cta)),
    href: normalizeHref(o.href, fallback.href),
    image: asTrimmedString(o.image, 500, fallback.image),
    imageAlt: spellWhuffies(asTrimmedString(o.imageAlt, 200, fallback.imageAlt)),
    imageFirst: typeof o.imageFirst === 'boolean' ? o.imageFirst : fallback.imageFirst,
  };
}

export function normalizeHomeFeatures(raw: unknown): HomeLandingFeature[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_HOME_FEATURES.map((f) => ({ ...f }));
  }
  const max = Math.min(raw.length, MAX_HOME_FEATURES);
  const out: HomeLandingFeature[] = [];
  for (let i = 0; i < max; i++) {
    const fallback =
      DEFAULT_HOME_FEATURES[i] ??
      DEFAULT_HOME_FEATURES[DEFAULT_HOME_FEATURES.length - 1] ??
      BLANK_HOME_FEATURE;
    out.push(normalizeHomeFeature(raw[i], fallback));
  }
  return out.length > 0 ? out : DEFAULT_HOME_FEATURES.map((f) => ({ ...f }));
}

function normalizeImageRef(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const t = value.trim().slice(0, 500);
  if (!t) return fallback;
  if (t.startsWith('/') || /^https:\/\//i.test(t)) return t;
  return fallback;
}

export function normalizePageCopy(raw: unknown, fallback: PageCopy): PageCopy {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const o = raw as Record<string, unknown>;
  const imageFallback = fallback.image ?? '';
  const altFallback = fallback.imageAlt ?? '';
  const image = imageFallback
    ? normalizeImageRef(o.image, imageFallback)
    : typeof o.image === 'string'
      ? normalizeImageRef(o.image, '')
      : '';
  const imageAlt = asTrimmedString(o.imageAlt, 200, altFallback);
  return {
    title: asTrimmedString(o.title, 200, fallback.title),
    subtitle: asTrimmedString(o.subtitle, 2000, fallback.subtitle),
    ...(image ? { image } : {}),
    ...(imageAlt ? { imageAlt } : {}),
  };
}

export function normalizePagesCopy(raw: unknown): PagesCopy {
  const defaults = clonePages(DEFAULT_PAGES_COPY);
  if (!raw || typeof raw !== 'object') return defaults;
  const o = raw as Record<string, unknown>;
  const out = {} as PagesCopy;
  for (const key of PAGE_COPY_KEYS) {
    out[key] = normalizePageCopy(o[key], defaults[key]);
  }
  return out;
}

/** Missing by-theme keys seed both looks from Classic (`v1Fallback`). */
export function normalizeHomeFeaturesByTheme(
  raw: unknown,
  v1Fallback: HomeLandingFeature[],
): HomeFeaturesByTheme {
  const seed = cloneHomeFeatures(v1Fallback);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { v1: seed, v2: cloneHomeFeatures(seed) };
  }
  const o = raw as Record<string, unknown>;
  const hasV1 = o.v1 !== undefined;
  const hasV2 = o.v2 !== undefined;
  if (!hasV1 && !hasV2) {
    return { v1: seed, v2: cloneHomeFeatures(seed) };
  }
  const v1 = hasV1 ? normalizeHomeFeatures(o.v1) : seed;
  const v2 = hasV2 ? normalizeHomeFeatures(o.v2) : cloneHomeFeatures(v1);
  return { v1, v2 };
}

/** Missing by-theme keys seed both looks from Classic (`v1Fallback`). */
export function normalizePagesByTheme(raw: unknown, v1Fallback: PagesCopy): PagesByTheme {
  const seed = clonePages(v1Fallback);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { v1: seed, v2: clonePages(seed) };
  }
  const o = raw as Record<string, unknown>;
  const hasV1 = o.v1 !== undefined;
  const hasV2 = o.v2 !== undefined;
  if (!hasV1 && !hasV2) {
    return { v1: seed, v2: clonePages(seed) };
  }
  const v1 = hasV1 ? normalizePagesCopy(o.v1) : seed;
  const v2 = hasV2 ? normalizePagesCopy(o.v2) : clonePages(v1);
  return { v1, v2 };
}

export function normalizeRoomSettings(raw: unknown): RoomSettings {
  const defaults: RoomSettings = {
    inactivityMinutes: DEFAULT_ROOM_INACTIVITY_MINUTES,
    analysisDailyLimit: DEFAULT_ANALYSIS_DAILY_LIMIT,
    analysisCoachPrompt: DEFAULT_ANALYSIS_COACH_PROMPT,
    publicTable: { ...DEFAULT_PUBLIC_TABLE_TIMINGS },
  };
  if (!raw || typeof raw !== 'object') return defaults;
  const o = raw as Record<string, unknown>;
  let minutes = defaults.inactivityMinutes;
  if (typeof o.inactivityMinutes === 'number' && Number.isFinite(o.inactivityMinutes)) {
    minutes = Math.floor(o.inactivityMinutes);
  }
  if (minutes < MIN_ROOM_INACTIVITY_MINUTES) minutes = MIN_ROOM_INACTIVITY_MINUTES;
  if (minutes > MAX_ROOM_INACTIVITY_MINUTES) minutes = MAX_ROOM_INACTIVITY_MINUTES;
  return {
    inactivityMinutes: minutes,
    analysisDailyLimit: clampAnalysisDailyLimit(o.analysisDailyLimit),
    analysisCoachPrompt: normalizeAnalysisCoachPrompt(o.analysisCoachPrompt),
    publicTable: normalizePublicTableTimings(o.publicTable),
  };
}

function isAllowedSoundUrl(value: string): boolean {
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const u = new URL(value);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/** Merge overrides with defaults; invalid entries keep the default for that index. */
export function normalizeAvatarPresets(raw: unknown): AvatarPresetsConfig {
  const defaults = defaultAvatarPresetUrls();
  const urls = [...defaults];
  let src: unknown[] | null = null;
  if (Array.isArray(raw)) {
    src = raw;
  } else if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const list = (raw as Record<string, unknown>).urls;
    if (Array.isArray(list)) src = list;
  }
  if (src) {
    for (let i = 0; i < AVATAR_PRESET_COUNT && i < src.length; i++) {
      const v = src[i];
      if (typeof v !== 'string') continue;
      const trimmed = v.trim().slice(0, MAX_AVATAR_PRESET_URL_LEN);
      if (trimmed === '') continue;
      if (isAllowedSoundUrl(trimmed)) {
        urls[i] = trimmed;
      }
    }
  }
  return { urls };
}

/** Merge overrides with defaults; empty string keeps that kind disabled. */
export function normalizeTableSounds(raw: unknown): TableSoundsConfig {
  const defaults = defaultTableSounds();
  if (!raw || typeof raw !== 'object') return defaults;
  const o = raw as Record<string, unknown>;
  const enabled = o.enabled === undefined ? true : Boolean(o.enabled);
  const urls: Partial<Record<TableSoundKind, string>> = { ...defaults.urls };
  const rawUrls = o.urls;
  if (rawUrls && typeof rawUrls === 'object') {
    const src = rawUrls as Record<string, unknown>;
    for (const kind of TABLE_SOUND_KINDS) {
      if (!(kind in src)) continue;
      const v = src[kind];
      if (typeof v !== 'string') continue;
      const trimmed = v.trim().slice(0, MAX_TABLE_SOUND_URL_LEN);
      if (trimmed === '') {
        urls[kind] = '';
        continue;
      }
      if (isAllowedSoundUrl(trimmed)) {
        urls[kind] = trimmed;
      }
    }
  }
  return { enabled, urls };
}

export function normalizeSiteConfig(raw: unknown): SiteConfigPayload {
  const defaults = defaultSiteConfig();
  if (!raw || typeof raw !== 'object') return defaults;
  const o = raw as Record<string, unknown>;

  let announcement = defaults.announcement;
  if (o.announcement && typeof o.announcement === 'object') {
    const a = o.announcement as Record<string, unknown>;
    announcement = {
      enabled: Boolean(a.enabled),
      text: typeof a.text === 'string' ? a.text.slice(0, 2000) : '',
    };
  }

  let economy = defaults.economy;
  if (o.economy && typeof o.economy === 'object') {
    const e = o.economy as Record<string, unknown>;
    economy = {
      startingChipGrant: clampPositiveInt(e.startingChipGrant, STARTING_CHIP_GRANT),
      refillThreshold: clampPositiveInt(e.refillThreshold, REFILL_THRESHOLD),
      refillGrant: clampPositiveInt(e.refillGrant, REFILL_GRANT),
      startingWhuffieGrant: clampNonNegInt(e.startingWhuffieGrant, STARTING_WHUFFIE_GRANT),
      tableGameWhuffies: clampNonNegInt(e.tableGameWhuffies, TABLE_GAME_WHUFFIES),
      tableGameMinHands: Math.min(
        clampNonNegInt(e.tableGameMinHands, TABLE_GAME_MIN_HANDS),
        MAX_TABLE_GAME_MIN_HANDS,
      ),
    };
  }

  const homeFeatures =
    o.homeFeatures !== undefined ? normalizeHomeFeatures(o.homeFeatures) : defaults.homeFeatures;

  const pages = o.pages !== undefined ? normalizePagesCopy(o.pages) : defaults.pages;

  const homeFeaturesByTheme = normalizeHomeFeaturesByTheme(o.homeFeaturesByTheme, homeFeatures);
  const pagesByTheme = normalizePagesByTheme(o.pagesByTheme, pages);

  const rooms = o.rooms !== undefined ? normalizeRoomSettings(o.rooms) : defaults.rooms;

  const botGroups =
    o.botGroups !== undefined ? normalizeBotGroups(o.botGroups) : defaults.botGroups;

  const botPersonas =
    o.botPersonas !== undefined ? normalizeBotPersonas(o.botPersonas) : defaults.botPersonas;

  const botGroupLabels = normalizeBotGroupLabels(o.botGroupLabels);

  const sounds = o.sounds !== undefined ? normalizeTableSounds(o.sounds) : defaults.sounds;

  const avatarPresets =
    o.avatarPresets !== undefined ? normalizeAvatarPresets(o.avatarPresets) : defaults.avatarPresets;

  const cardThemes =
    o.cardThemes !== undefined ? normalizeCardFaceThemes(o.cardThemes) : defaults.cardThemes;

  const botChatStarters =
    o.botChatStarters !== undefined
      ? normalizeBotChatStarters(o.botChatStarters)
      : defaults.botChatStarters;

  const tableChatPresets =
    o.tableChatPresets !== undefined
      ? normalizeTableChatPresets(o.tableChatPresets)
      : defaults.tableChatPresets;

  const legal = o.legal !== undefined ? normalizeLegalDocs(o.legal) : defaults.legal;

  const lobbyNav = normalizeLobbyNavConfig(o.lobbyNav);
  const mobileTabBar = normalizeMobileTabBarConfig(o.mobileTabBar);
  const gameCatalog = normalizeGameCatalog(o.gameCatalog);

  const uiLooks = normalizeUiLooks(o.uiLooks);

  const trophies = o.trophies !== undefined ? normalizeTrophies(o.trophies) : defaults.trophies;

  return {
    announcement,
    economy,
    homeFeatures: cloneHomeFeatures(homeFeaturesByTheme.v1),
    pages: clonePages(pagesByTheme.v1),
    homeFeaturesByTheme,
    pagesByTheme,
    rooms,
    botGroups,
    botPersonas,
    botGroupLabels,
    sounds,
    avatarPresets,
    cardThemes,
    botChatStarters,
    tableChatPresets,
    legal,
    lobbyNav,
    mobileTabBar,
    gameCatalog,
    uiLooks,
    trophies,
  };
}
