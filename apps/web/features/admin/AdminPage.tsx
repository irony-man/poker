'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import {
  DEFAULT_TABLE_CHAT_PRESETS,
  MAX_TABLE_CHAT_PRESETS,
  MAX_TABLE_CHAT_PRESET_CHARS,
} from '@/lib/tableChatPresets';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { PageSkeleton } from '@/components/skeleton';
import { useConfirm } from '@/components/ConfirmPopover';
import { adminBasePath } from '@/lib/adminHost';
import { authHref } from '@/lib/authRedirect';
import { BOT_PERSONALITY_IDS, type BotPersonalityId } from '@poker/engine';
import {
  cloneLegalDocs,
  cloneUiLooks,
  DEFAULT_LEGAL_DOCS,
  DEFAULT_UI_LOOKS,
  normalizeUiLooks,
  cloneTrophies,
  defaultTrophies,
  type TrophyDefinition,
  type LegalDoc,
  type LegalDocKey,
  type LegalDocs,
  type UiLooksConfig,
} from '@poker/protocol';
import {
  creditAdminUser,
  creditAdminUserWhuffies,
  fetchAdminBotGroups,
  fetchAdminBotPersonas,
  fetchAdminBotPersonaAnalytics,
  fetchAdminEconomy,
  fetchAdminGames,
  fetchAdminHomeFeatures,
  fetchAdminOverview,
  fetchAdminRoomSettings,
  fetchAdminSounds,
  fetchAdminAvatarPresets,
  fetchAdminCardThemes,
  fetchAdminTrophies,
  fetchAdminBotChatStarters,
  fetchAdminTableChatPresets,
  fetchAdminLegal,
  fetchAdminUiLooks,
  fetchAdminUsers,
  fetchMe,
  patchAdminAnnouncement,
  patchAdminBotChatStarters,
  patchAdminTableChatPresets,
  patchAdminLegal,
  patchAdminUiLooks,
  patchAdminBotGroups,
  patchAdminBotPersonas,
  patchAdminEconomy,
  patchAdminHomeFeatures,
  patchAdminRoomSettings,
  patchAdminSounds,
  patchAdminAvatarPresets,
  patchAdminCardThemes,
  patchAdminTrophies,
  requestAdminSoundUploadUrl,
  requestAdminImageUploadUrl,
  resetAdminUserChips,
  resetAdminUserWhuffies,
  fetchAdminUserTrail,
  deleteAdminUser,
  setAdminUserRole,
  type AdminContestRow,
  type AdminRoomSettings,
  type AdminTableRow,
  type AdminUserRow,
  type BotGroup,
  type BotGroupLabels,
  type BotPersona,
  type BotPersonaAnalytics,
  type CopyTheme,
  type HomeFeaturesByTheme,
  type HomeLandingFeature,
  type SiteAnnouncement,
  type SiteEconomy,
  type SiteImagePurpose,
  type TableSoundKind,
  type TableSoundsConfig,
  type AvatarPresetsConfig,
  DEFAULT_TABLE_SOUND_URLS,
  TABLE_SOUND_KINDS,
  TABLE_SOUND_LABELS,
  defaultTableSoundsConfig,
} from '@/lib/api';
import { formatMoneyLabel } from '@/lib/currency';
import { DEFAULT_HOME_FEATURES } from '@/components/HomeLanding';
import { DEFAULT_AVATAR_PRESET_URLS } from '@/lib/avatars';
import { optimizeImageFile } from '@/lib/optimizeUploadImage';
import { readStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';
import { toast } from '@/lib/toast';
import { useLobbySession } from '@/lib/useLobbySession';
import {
  applyBotGroupsImport,
  capHotOfflineNav,
  defaultBotGroupLabels,
  defaultBotGroups,
  emptyBotGroup,
  emptyBotGroupLabel,
  groupBulkText,
  normalizeAdminBotGroup,
  parseBotGroupsJson,
  parseBulkBotRoster,
  pruneNamePersonalities,
  remapGroupsAfterLabelDelete,
  rosterToBulkText,
  serializeBotGroupsJson,
  slugBotGroupId,
  slugBotGroupLabelId,
  MAX_BOT_GROUPS,
  type BotGroupsImportMode,
} from './botRoster';
import {
  applyTrophiesImport,
  parseTrophiesJson,
  serializeTrophiesJson,
  type TrophiesImportMode,
} from './trophyJson';
import { parseAdminTab, MAX_HOME_BLOCKS, type AdminTab } from './tabs';
import { AdminShell } from './AdminShell';
import { Section } from './ui';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { UsersSection } from './sections/Users';
import { ContentSection } from './sections/Content';
import { BLANK_HOME_BLOCK, HomeSection } from './sections/Home';
import { AvatarPresetsSection } from './sections/AvatarPresets';
import { BotsSection } from './sections/Bots';
import { BotPersonasSection } from './sections/BotPersonas';
import {
  applyBotPersonasImport,
  defaultBotPersonas,
  emptyBotPersona,
  parseBotPersonasJson,
  serializeBotPersonasJson,
  type BotPersonasImportMode,
} from './botPersonas';
import { EconomySection } from './sections/Economy';
import { SoundsSection } from './sections/Sounds';
import { GamesSection } from './sections/Games';
import { HandsSection } from './sections/Hands';
import { ChatStartersSection } from './sections/ChatStarters';
import { LegalSection } from './sections/Legal';
import { AppLooksSection } from './sections/AppLooks';
import { CardPlaygroundSection, cloneThemesForAdmin } from './sections/CardPlayground';
import { blankTrophy, TrophiesSection } from './sections/Trophies';
import { BOT_CHAT_STARTER_PROMPTS } from '@/lib/api/botChat';
import { defaultCardFaceThemes, type CardFaceTheme } from '@/lib/cardFaceTheme';
import { configureCardThemes } from '@/lib/cardThemesRegistry';

function cloneHomeBag(list: HomeLandingFeature[]): HomeLandingFeature[] {
  return list.map((f) => ({ ...f }));
}

function defaultHomeBags(): HomeFeaturesByTheme {
  const seed = DEFAULT_HOME_FEATURES.map((f) => ({ ...f }));
  return { v1: seed, v2: seed.map((f) => ({ ...f })) };
}

function otherCopyTheme(theme: CopyTheme): CopyTheme {
  return theme === 'v2' ? 'v1' : 'v2';
}

function bagsFromHomeResponse(home: {
  features?: HomeLandingFeature[];
  featuresByTheme?: HomeFeaturesByTheme;
}): HomeFeaturesByTheme {
  const v1 = cloneHomeBag(
    home.featuresByTheme?.v1?.length
      ? home.featuresByTheme.v1
      : home.features?.length
        ? home.features
        : DEFAULT_HOME_FEATURES.map((f) => ({ ...f })),
  );
  const v2 = cloneHomeBag(
    home.featuresByTheme?.v2?.length ? home.featuresByTheme.v2 : v1,
  );
  return { v1, v2 };
}

function AdminPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { authReady, signedIn } = useLobbySession();
  const confirm = useConfirm();
  const sessionToken = useSession((s) => s.sessionToken);
  const selfUserId = useSession((s) => s.userId);
  const isSuperAdmin = useSession((s) => s.isSuperAdmin);
  const token = sessionToken ?? readStoredSession()?.sessionToken ?? null;

  const [isAdmin, setIsAdmin] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<AdminTab>(() => parseAdminTab(searchParams.get('tab')));
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [announcement, setAnnouncement] = useState<SiteAnnouncement>({
    enabled: false,
    text: '',
  });
  const [botChatStarters, setBotChatStarters] = useState<string[]>(() => [
    ...BOT_CHAT_STARTER_PROMPTS,
  ]);
  const [tableChatPresets, setTableChatPresets] = useState<string[]>(() => [
    ...DEFAULT_TABLE_CHAT_PRESETS,
  ]);
  const [legalDocs, setLegalDocs] = useState<LegalDocs>(() => cloneLegalDocs(DEFAULT_LEGAL_DOCS));
  const [uiLooks, setUiLooks] = useState<UiLooksConfig>(() => cloneUiLooks(DEFAULT_UI_LOOKS));
  const [economy, setEconomy] = useState<SiteEconomy>({
    startingChipGrant: 25000,
    refillThreshold: 1000,
    refillGrant: 5000,
    startingWhuffieGrant: 0,
    tableGameWhuffies: 1,
    tableGameMinHands: 10,
  });
  const [roomSettings, setRoomSettings] = useState<AdminRoomSettings>({
    inactivityMinutes: 15,
    analysisDailyLimit: 30,
    analysisCoachPrompt: '',
    publicTable: {
      botFillSeconds: 15,
      nextHandSeconds: 10,
      turnSeconds: 20,
      idleCloseSeconds: 60,
    },
  });
  const [sounds, setSounds] = useState<TableSoundsConfig>(() => defaultTableSoundsConfig());
  const [uploadingSound, setUploadingSound] = useState<TableSoundKind | null>(null);
  const [soundUploadDisabled, setSoundUploadDisabled] = useState(false);
  const soundUploadKindRef = useRef<TableSoundKind | null>(null);
  const soundFileInputRef = useRef<HTMLInputElement>(null);
  const imageFileInputRef = useRef<HTMLInputElement>(null);
  const imageUploadTargetRef = useRef<
    | { type: 'home'; index: number }
    | { type: 'avatarPreset'; index: number }
    | { type: 'trophy'; index: number }
    | null
  >(null);
  const [imageUploadDisabled, setImageUploadDisabled] = useState(false);
  const [uploadingImage, setUploadingImage] = useState<string | null>(null);
  const [homeCopyTheme, setHomeCopyTheme] = useState<CopyTheme>('v1');
  const [homeFeaturesByTheme, setHomeFeaturesByTheme] =
    useState<HomeFeaturesByTheme>(defaultHomeBags);
  const [avatarPresets, setAvatarPresets] = useState<AvatarPresetsConfig>(() => ({
    urls: [...DEFAULT_AVATAR_PRESET_URLS],
  }));
  const [cardThemes, setCardThemes] = useState<CardFaceTheme[]>(() => defaultCardFaceThemes());
  const [trophies, setTrophies] = useState<TrophyDefinition[]>(() => defaultTrophies());
  const [uploadingAvatarPresetIndex, setUploadingAvatarPresetIndex] = useState<number | null>(
    null,
  );
  const [botGroups, setBotGroups] = useState<BotGroup[]>(() => defaultBotGroups());
  const [botGroupLabels, setBotGroupLabels] = useState<BotGroupLabels>(() =>
    defaultBotGroupLabels(),
  );
  const [botNameDrafts, setBotNameDrafts] = useState<Record<string, string>>(() => {
    const groups = defaultBotGroups();
    return Object.fromEntries(
      groups.map((g) => [g.id, rosterToBulkText(g.names, g.namePersonalities)]),
    );
  });
  const [botPersonas, setBotPersonas] = useState<BotPersona[]>(() => defaultBotPersonas());
  const [botPersonaAnalytics, setBotPersonaAnalytics] = useState<BotPersonaAnalytics | null>(null);
  const [showPersonaJsonImport, setShowPersonaJsonImport] = useState(false);
  const [personaImportJsonText, setPersonaImportJsonText] = useState('');
  const [personaImportMode, setPersonaImportMode] = useState<BotPersonasImportMode>('merge');
  const [openBotGroup, setOpenBotGroup] = useState<string | null>('medium');
  const [botNameInput, setBotNameInput] = useState('');
  const [showBulkEdit, setShowBulkEdit] = useState(false);
  const [showJsonImport, setShowJsonImport] = useState(false);
  const [importJsonText, setImportJsonText] = useState('');
  const [importMode, setImportMode] = useState<BotGroupsImportMode>('merge');
  const [showTrophyJsonImport, setShowTrophyJsonImport] = useState(false);
  const [trophyImportJsonText, setTrophyImportJsonText] = useState('');
  const [trophyImportMode, setTrophyImportMode] = useState<TrophiesImportMode>('merge');
  const [openBlocks, setOpenBlocks] = useState<Record<number, boolean>>({ 0: true });
  const [userQuery, setUserQuery] = useState('');
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [creditAmounts, setCreditAmounts] = useState<Record<string, string>>({});
  const [whuffieCreditAmounts, setWhuffieCreditAmounts] = useState<Record<string, string>>({});
  const [tables, setTables] = useState<AdminTableRow[]>([]);
  const [contests, setContests] = useState<AdminContestRow[]>([]);
  const [stats, setStats] = useState<{ userCount: number; liveTables: number; liveContests: number } | null>(
    null,
  );

  const busy = busyKey !== null;

  useEffect(() => {
    setTab(parseAdminTab(searchParams.get('tab')));
  }, [searchParams]);

  const selectTab = useCallback(
    (next: AdminTab) => {
      setTab(next);
      const params = new URLSearchParams(searchParams.toString());
      if (next === 'users') params.delete('tab');
      else params.set('tab', next);
      const q = params.toString();
      const base = adminBasePath();
      router.replace(q ? `${base}?${q}` : base, { scroll: false });
    },
    [router, searchParams],
  );

  const flash = useCallback((msg: string) => {
    toast.success(msg);
    setError(null);
  }, []);

  const load = useCallback(async () => {
    if (!token) {
      setIsAdmin(false);
      setChecking(false);
      return;
    }
    setChecking(true);
    setError(null);
    try {
      const me = await fetchMe(token);
      if (!me.isAdmin) {
        setIsAdmin(false);
        setChecking(false);
        return;
      }
      setIsAdmin(true);
      const [overview, eco, games, userList, home, rooms, bots, personas, personaAnalytics, soundCfg, avatarCfg, cardCfg, trophyCfg, chatStarters, chatPresets, legal, looks] =
        await Promise.all([
        fetchAdminOverview(token),
        fetchAdminEconomy(token),
        fetchAdminGames(token),
        fetchAdminUsers(token),
        fetchAdminHomeFeatures(token),
        fetchAdminRoomSettings(token),
        fetchAdminBotGroups(token),
        fetchAdminBotPersonas(token),
        fetchAdminBotPersonaAnalytics(token),
        fetchAdminSounds(token),
        fetchAdminAvatarPresets(token),
        fetchAdminCardThemes(token),
        fetchAdminTrophies(token),
        fetchAdminBotChatStarters(token),
        fetchAdminTableChatPresets(token),
        fetchAdminLegal(token),
        fetchAdminUiLooks(token),
      ]);
      setAnnouncement(overview.announcement);
      setLegalDocs(cloneLegalDocs(legal));
      setUiLooks(normalizeUiLooks(looks));
      setBotChatStarters(
        chatStarters.starters?.length ? chatStarters.starters : [...BOT_CHAT_STARTER_PROMPTS],
      );
      setTableChatPresets(
        chatPresets.presets?.length ? chatPresets.presets : [...DEFAULT_TABLE_CHAT_PRESETS],
      );
      setEconomy(eco);
      setRoomSettings({
        ...rooms,
        analysisCoachPrompt: rooms.analysisCoachPrompt ?? '',
      });
      setSounds({
        enabled: soundCfg.enabled !== false,
        urls: { ...DEFAULT_TABLE_SOUND_URLS, ...soundCfg.urls },
      });
      setHomeFeaturesByTheme(bagsFromHomeResponse(home));
      setAvatarPresets({
        urls: [...DEFAULT_AVATAR_PRESET_URLS].map(
          (fallback, i) => avatarCfg.urls[i]?.trim() || fallback,
        ),
      });
      setCardThemes(cloneThemesForAdmin(cardCfg.themes?.length ? cardCfg.themes : defaultCardFaceThemes()));
      configureCardThemes(cardCfg.themes);
      setTrophies(cloneTrophies(trophyCfg.trophies ?? defaultTrophies()));
      const groups = (bots.groups?.length ? bots.groups : defaultBotGroups()).map(
        normalizeAdminBotGroup,
      );
      setBotGroups(groups);
      setBotGroupLabels(
        Array.isArray(bots.labels) && bots.labels.length > 0
          ? bots.labels.map((l) => ({
              id: String(l.id ?? '').trim() || 'groups',
              name: String(l.name ?? '').trim() || 'Groups',
            }))
          : defaultBotGroupLabels(),
      );
      setBotNameDrafts(
        Object.fromEntries(
          groups.map((g) => [g.id, rosterToBulkText(g.names, g.namePersonalities)]),
        ),
      );
      setOpenBotGroup((cur) => cur ?? groups[0]?.id ?? null);
      setBotPersonas(Array.isArray(personas.personas) ? personas.personas : defaultBotPersonas());
      setBotPersonaAnalytics(personaAnalytics);
      setStats({
        userCount: overview.userCount,
        liveTables: overview.liveTables,
        liveContests: overview.liveContests,
      });
      setTables(games.tables);
      setContests(games.contests);
      setUsers(userList.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin');
      setIsAdmin(false);
    } finally {
      setChecking(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function withBusy(key: string, fn: () => Promise<void>) {
    setBusyKey(key);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed');
    } finally {
      setBusyKey(null);
    }
  }

  async function saveAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    await withBusy('announce', async () => {
      const next = await patchAdminAnnouncement(token, announcement);
      setAnnouncement(next);
      flash('Site banner saved');
    });
  }

  async function saveBotChatStarters(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    const cleaned = botChatStarters.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      setError('Add at least one non-empty starter');
      return;
    }
    await withBusy('chat-starters', async () => {
      const next = await patchAdminBotChatStarters(token, cleaned);
      setBotChatStarters(next.starters);
      flash('Bot chat starters saved');
    });
  }

  async function saveTableChatPresets(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    const cleaned = tableChatPresets.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      setError('Add at least one non-empty table chat preset');
      return;
    }
    await withBusy('table-chat-presets', async () => {
      const next = await patchAdminTableChatPresets(token, cleaned);
      setTableChatPresets(next.presets);
      flash('Table chat presets saved');
    });
  }

  function updateLegalDoc(key: LegalDocKey, patch: Partial<LegalDoc>) {
    setLegalDocs((docs) => ({ ...docs, [key]: { ...docs[key], ...patch } }));
  }

  async function resetLegalDoc(key: LegalDocKey) {
    const ok = await confirm({
      title: 'Reset to default text?',
      description:
        'This replaces the editor contents with the built-in text. Save afterward to persist.',
      confirmLabel: 'Reset',
      tone: 'danger',
    });
    if (!ok) return;
    setLegalDocs((docs) => ({ ...docs, [key]: { ...DEFAULT_LEGAL_DOCS[key] } }));
  }

  async function saveLegal(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    await withBusy('legal', async () => {
      const next = await patchAdminLegal(token, legalDocs);
      setLegalDocs(cloneLegalDocs(next));
      flash('Legal pages saved');
    });
  }

  function toggleUiLook(id: UiLooksConfig['defaultLook'], visible: boolean) {
    setUiLooks((cur) => {
      const nextVisible = visible
        ? [...cur.visible, id]
        : cur.visible.filter((v) => v !== id);
      if (nextVisible.length === 0) return cur;
      return normalizeUiLooks({ visible: nextVisible, defaultLook: cur.defaultLook });
    });
  }

  async function saveUiLooks(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    await withBusy('ui-looks', async () => {
      const next = await patchAdminUiLooks(token, uiLooks);
      setUiLooks(normalizeUiLooks(next));
      flash('App looks saved');
    });
  }

  async function saveEconomy(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    await withBusy('economy', async () => {
      const [nextEco, nextRooms] = await Promise.all([
        patchAdminEconomy(token, {
          startingChipGrant: Math.floor(Number(economy.startingChipGrant)),
          refillThreshold: Math.floor(Number(economy.refillThreshold)),
          refillGrant: Math.floor(Number(economy.refillGrant)),
          startingWhuffieGrant: Math.floor(Number(economy.startingWhuffieGrant)),
          tableGameWhuffies: Math.floor(Number(economy.tableGameWhuffies)),
          tableGameMinHands: Math.floor(Number(economy.tableGameMinHands)),
        }),
        patchAdminRoomSettings(token, {
          inactivityMinutes: Math.floor(Number(roomSettings.inactivityMinutes)),
          analysisDailyLimit: Math.floor(Number(roomSettings.analysisDailyLimit)),
          analysisCoachPrompt: roomSettings.analysisCoachPrompt,
          publicTable: {
            botFillSeconds: Math.floor(Number(roomSettings.publicTable.botFillSeconds)),
            nextHandSeconds: Math.floor(Number(roomSettings.publicTable.nextHandSeconds)),
            turnSeconds: Math.floor(Number(roomSettings.publicTable.turnSeconds)),
            idleCloseSeconds: Math.floor(Number(roomSettings.publicTable.idleCloseSeconds)),
          },
        }),
      ]);
      setEconomy(nextEco);
      setRoomSettings(nextRooms);
      flash('Economy & room settings saved');
    });
  }

  async function saveHomeFeatures(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    await withBusy('home', async () => {
      const res = await patchAdminHomeFeatures(
        token,
        homeFeaturesByTheme[homeCopyTheme],
        homeCopyTheme,
      );
      setHomeFeaturesByTheme((bags) =>
        res.featuresByTheme
          ? bagsFromHomeResponse(res)
          : { ...bags, [homeCopyTheme]: cloneHomeBag(res.features) },
      );
      flash('Home landing saved');
    });
  }

  async function saveAvatarPresets() {
    if (!token) return;
    await withBusy('avatar-presets', async () => {
      const next = await patchAdminAvatarPresets(token, avatarPresets);
      setAvatarPresets({ urls: [...next.urls] });
      flash('Profile presets saved');
    });
  }

  async function saveBotGroups(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    await withBusy('bots', async () => {
      const payload: BotGroup[] = [];
      for (const g of botGroups) {
        const text = groupBulkText(g, botNameDrafts);
        const parsed = parseBulkBotRoster(text);
        if (!parsed.ok) {
          setOpenBotGroup(g.id);
          setShowBulkEdit(true);
          throw new Error(
            `${g.name || g.id}: ${parsed.errors[0]}${
              parsed.errors.length > 1 ? ` (+${parsed.errors.length - 1} more)` : ''
            }`,
          );
        }
        payload.push({
          ...g,
          names: parsed.names,
          defaultPersonality: g.defaultPersonality ?? null,
          namePersonalities: parsed.namePersonalities,
        });
      }
      if (!payload.some((g) => g.isDefault) && payload[0]) {
        payload[0] = { ...payload[0], isDefault: true };
      }
      const res = await patchAdminBotGroups(token, capHotOfflineNav(payload), botGroupLabels);
      setBotGroups(res.groups.map(normalizeAdminBotGroup));
      if (res.labels) {
        setBotGroupLabels(
          Array.isArray(res.labels) && res.labels.length > 0
            ? res.labels.map((l) => ({ id: l.id, name: l.name }))
            : defaultBotGroupLabels(),
        );
      }
      setBotNameDrafts(
        Object.fromEntries(
          res.groups.map((g) => [
            g.id,
            rosterToBulkText(g.names, g.namePersonalities),
          ]),
        ),
      );
      flash('Bot groups saved');
    });
  }

  async function saveBotPersonas(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    await withBusy('bot-personas', async () => {
      const payload = botPersonas
        .map((p) => ({ ...p, name: p.name.trim() }))
        .filter((p) => p.name.length > 0);
      const res = await patchAdminBotPersonas(token, payload);
      setBotPersonas(res.personas);
      flash('Named table bots saved');
    });
  }

  async function refreshBotPersonaAnalytics() {
    if (!token) return;
    await withBusy('bot-persona-analytics', async () => {
      setBotPersonaAnalytics(await fetchAdminBotPersonaAnalytics(token));
    });
  }

  function applyImportedBotPersonas(imported: BotPersona[], mode: BotPersonasImportMode) {
    const applied = applyBotPersonasImport(botPersonas, imported, mode);
    if (!applied.ok) {
      setError(applied.errors[0] ?? 'Could not import named bots');
      return;
    }
    setBotPersonas(applied.personas);
    setShowPersonaJsonImport(false);
    setPersonaImportJsonText('');
    setError(null);
    const summary =
      mode === 'replace'
        ? `Replaced with ${applied.personas.length} named bot${applied.personas.length === 1 ? '' : 's'}`
        : `Imported ${applied.added} new, updated ${applied.replaced}`;
    flash(`${summary} — save to persist`);
  }

  async function importBotPersonasFromJson() {
    const parsed = parseBotPersonasJson(personaImportJsonText);
    if (!parsed.ok) {
      setError(parsed.errors[0] ?? 'Invalid JSON');
      return;
    }
    if (personaImportMode === 'replace') {
      const ok = await confirm({
        title: 'Replace all named bots?',
        description: `This replaces your ${botPersonas.length} named bot${botPersonas.length === 1 ? '' : 's'} with ${parsed.personas.length} from JSON. Save afterward to persist.`,
        confirmLabel: 'Replace',
        tone: 'danger',
      });
      if (!ok) return;
    }
    applyImportedBotPersonas(parsed.personas, personaImportMode);
  }

  async function exportBotPersonasJson() {
    const text = serializeBotPersonasJson(botPersonas);
    try {
      await navigator.clipboard.writeText(text);
      flash('Named bots JSON copied to clipboard');
    } catch {
      setShowPersonaJsonImport(true);
      setPersonaImportJsonText(text);
      flash('Could not copy — JSON shown in the import box');
    }
  }

  async function saveTrophies(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    await withBusy('trophies', async () => {
      const res = await patchAdminTrophies(
        token,
        trophies.map((trophy, index) => ({ ...trophy, sort: index })),
      );
      setTrophies(cloneTrophies(res.trophies));
      flash('Trophies saved');
    });
  }

  function applyImportedTrophies(
    imported: TrophyDefinition[],
    mode: TrophiesImportMode,
  ) {
    const applied = applyTrophiesImport(trophies, imported, mode);
    if (!applied.ok) {
      setError(applied.errors[0] ?? 'Could not import trophies');
      return;
    }
    setTrophies(applied.trophies);
    setShowTrophyJsonImport(false);
    setTrophyImportJsonText('');
    setError(null);
    const summary =
      mode === 'replace'
        ? `Replaced with ${applied.trophies.length} troph${applied.trophies.length === 1 ? 'y' : 'ies'}`
        : `Imported ${applied.added} new, updated ${applied.replaced}`;
    flash(`${summary} — save to persist`);
  }

  async function importTrophiesFromJson() {
    const parsed = parseTrophiesJson(trophyImportJsonText);
    if (!parsed.ok) {
      setError(parsed.errors[0] ?? 'Invalid JSON');
      return;
    }
    if (trophyImportMode === 'replace') {
      const ok = await confirm({
        title: 'Replace all trophies?',
        description: `This replaces your ${trophies.length} troph${trophies.length === 1 ? 'y' : 'ies'} with ${parsed.trophies.length} from JSON. Save afterward to persist.`,
        confirmLabel: 'Replace',
        tone: 'danger',
      });
      if (!ok) return;
    }
    applyImportedTrophies(parsed.trophies, trophyImportMode);
  }

  async function exportTrophiesJson() {
    const text = serializeTrophiesJson(trophies);
    try {
      await navigator.clipboard.writeText(text);
      flash('Trophies JSON copied to clipboard');
    } catch {
      setShowTrophyJsonImport(true);
      setTrophyImportJsonText(text);
      flash('Could not copy — JSON shown in the import box');
    }
  }

  async function saveCardThemes(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    await withBusy('cards', async () => {
      const res = await patchAdminCardThemes(token, cardThemes);
      setCardThemes(cloneThemesForAdmin(res.themes));
      configureCardThemes(res.themes);
      flash('Card themes saved');
    });
  }

  async function saveSounds(e: React.FormEvent) {
    e.preventDefault();
    if (!token) return;
    await withBusy('sounds', async () => {
      const next = await patchAdminSounds(token, {
        enabled: sounds.enabled,
        urls: Object.fromEntries(
          TABLE_SOUND_KINDS.map((k) => [k, sounds.urls[k] ?? '']),
        ) as Partial<Record<TableSoundKind, string>>,
      });
      setSounds({
        enabled: next.enabled !== false,
        urls: { ...DEFAULT_TABLE_SOUND_URLS, ...next.urls },
      });
      flash('Table sounds saved');
    });
  }

  function previewSound(kind: TableSoundKind) {
    const url = (sounds.urls[kind] ?? DEFAULT_TABLE_SOUND_URLS[kind]).trim();
    if (!url) {
      setError(`No URL for ${TABLE_SOUND_LABELS[kind]}`);
      return;
    }
    try {
      const audio = new Audio(url);
      void audio.play().catch(() => {
        setError(`Could not play ${TABLE_SOUND_LABELS[kind]}`);
      });
    } catch {
      setError(`Could not play ${TABLE_SOUND_LABELS[kind]}`);
    }
  }

  function triggerSoundUpload(kind: TableSoundKind) {
    soundUploadKindRef.current = kind;
    soundFileInputRef.current?.click();
  }

  async function uploadSound(kind: TableSoundKind, file: File) {
    if (!token || uploadingSound) return;
    if (file.size > 5 * 1024 * 1024) {
      setError('Sound file must be 5 MB or smaller');
      return;
    }
    const contentType = file.type === 'audio/mp3' ? 'audio/mp3' : 'audio/mpeg';
    if (file.type && file.type !== 'audio/mpeg' && file.type !== 'audio/mp3') {
      setError('Use MP3 audio files only');
      return;
    }
    setUploadingSound(kind);
    setError(null);
    try {
      const { uploadUrl, publicUrl } = await requestAdminSoundUploadUrl(token, {
        kind,
        contentType,
        contentLength: file.size,
      });
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': contentType },
      });
      if (!putRes.ok) throw new Error('Upload to storage failed');
      const nextUrls = {
        ...Object.fromEntries(TABLE_SOUND_KINDS.map((k) => [k, sounds.urls[k] ?? ''])),
        [kind]: publicUrl,
      } as Partial<Record<TableSoundKind, string>>;
      const next = await patchAdminSounds(token, {
        enabled: sounds.enabled,
        urls: nextUrls,
      });
      setSounds({
        enabled: next.enabled !== false,
        urls: { ...DEFAULT_TABLE_SOUND_URLS, ...next.urls },
      });
      flash(`${TABLE_SOUND_LABELS[kind]} uploaded and saved`);
      try {
        const audio = new Audio(publicUrl);
        void audio.play().catch(() => {
          setError(`Could not play ${TABLE_SOUND_LABELS[kind]}`);
        });
      } catch {
        setError(`Could not play ${TABLE_SOUND_LABELS[kind]}`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not upload sound';
      if (msg.includes('storage is not configured') || msg.includes('503')) {
        setSoundUploadDisabled(true);
      }
      setError(msg);
    } finally {
      setUploadingSound(null);
      soundUploadKindRef.current = null;
    }
  }

  async function onSoundFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const kind = soundUploadKindRef.current;
    e.target.value = '';
    if (!file || !kind) return;
    await uploadSound(kind, file);
  }

  function updateBotGroup(id: string, patch: Partial<BotGroup>) {
    setBotGroups((list) => {
      let next = list.map((g) => (g.id === id ? { ...g, ...patch } : g));
      if (patch.isDefault) {
        next = next.map((g) => ({ ...g, isDefault: g.id === id }));
      }
      return capHotOfflineNav(next);
    });
  }

  function addBotGroup() {
    setBotGroups((list) => {
      if (list.length >= MAX_BOT_GROUPS) return list;
      const g = emptyBotGroup(botGroupLabels[0]?.id ?? 'groups');
      if (list.length === 0) g.isDefault = true;
      setBotNameDrafts((m) => ({ ...m, [g.id]: rosterToBulkText(g.names, g.namePersonalities) }));
      setOpenBotGroup(g.id);
      return [...list, g];
    });
  }

  function addBotGroupLabel() {
    setBotGroupLabels((list) => {
      if (list.length >= 12) return list;
      return [...list, emptyBotGroupLabel(list)];
    });
  }

  function removeBotGroupLabel(id: string) {
    setBotGroupLabels((list) => {
      if (list.length <= 1) return list;
      const remaining = list.filter((l) => l.id !== id);
      setBotGroups((groups) => remapGroupsAfterLabelDelete(groups, id, remaining));
      return remaining;
    });
  }

  function renameBotGroupLabelId(fromId: string, rawNext: string) {
    const nextId = slugBotGroupLabelId(rawNext, fromId);
    if (nextId === fromId) return;
    setBotGroupLabels((list) => {
      if (list.some((l) => l.id === nextId && l.id !== fromId)) return list;
      return list.map((l) => (l.id === fromId ? { ...l, id: nextId } : l));
    });
    setBotGroups((groups) =>
      groups.map((g) => (g.labelId === fromId ? { ...g, labelId: nextId } : g)),
    );
  }

  function removeBotGroup(id: string) {
    setBotGroups((list) => {
      if (list.length <= 1) return list;
      const next = list.filter((g) => g.id !== id);
      if (!next.some((g) => g.isDefault) && next[0]) {
        next[0] = { ...next[0], isDefault: true };
      }
      setBotNameDrafts((m) => {
        const copy = { ...m };
        delete copy[id];
        return copy;
      });
      setOpenBotGroup((cur) => (cur === id ? next[0]?.id ?? null : cur));
      return next;
    });
  }

  function renameBotGroupId(fromId: string, rawNext: string) {
    const nextId = slugBotGroupId(rawNext, fromId);
    if (nextId === fromId) return;
    setBotGroups((list) => {
      if (list.some((g) => g.id === nextId && g.id !== fromId)) return list;
      return list.map((g) => (g.id === fromId ? { ...g, id: nextId } : g));
    });
    setBotNameDrafts((m) => {
      const text = m[fromId];
      if (text === undefined) return m;
      const copy = { ...m };
      delete copy[fromId];
      copy[nextId] = text;
      return copy;
    });
    setOpenBotGroup((cur) => (cur === fromId ? nextId : cur));
  }

  function setBotGroupNames(id: string, names: string[]) {
    setBotGroups((list) => {
      const next = list.map((g) => {
        if (g.id !== id) return g;
        const updated = {
          ...g,
          names,
          namePersonalities: pruneNamePersonalities(names, g.namePersonalities),
        };
        setBotNameDrafts((m) => ({
          ...m,
          [id]: rosterToBulkText(updated.names, updated.namePersonalities),
        }));
        return updated;
      });
      return next;
    });
  }

  function setBotGroupDefaultPersonality(id: string, value: string) {
    const defaultPersonality =
      value && (BOT_PERSONALITY_IDS as readonly string[]).includes(value)
        ? (value as BotPersonalityId)
        : null;
    updateBotGroup(id, { defaultPersonality });
  }

  function setBotNamePersonality(groupId: string, name: string, value: string) {
    setBotGroups((list) =>
      list.map((g) => {
        if (g.id !== groupId) return g;
        const namePersonalities = { ...g.namePersonalities };
        if (value && (BOT_PERSONALITY_IDS as readonly string[]).includes(value)) {
          namePersonalities[name] = value as BotPersonalityId;
        } else {
          delete namePersonalities[name];
        }
        const updated = { ...g, namePersonalities };
        setBotNameDrafts((m) => ({
          ...m,
          [groupId]: rosterToBulkText(updated.names, updated.namePersonalities),
        }));
        return updated;
      }),
    );
  }

  function addBotNameToGroup(id: string, raw: string) {
    const n = raw.trim().slice(0, 24);
    if (!n) return;
    const group = botGroups.find((g) => g.id === id);
    const current = group?.names ?? [];
    if (current.some((x) => x.toLowerCase() === n.toLowerCase())) return;
    if (current.length >= 40) return;
    setBotGroupNames(id, [...current, n]);
    setBotNameInput('');
  }

  function removeBotNameFromGroup(id: string, name: string) {
    const group = botGroups.find((g) => g.id === id);
    const current = group?.names ?? [];
    const next = current.filter((x) => x !== name);
    if (next.length === 0) return;
    setBotGroupNames(id, next);
  }

  function applyImportedBotGroups(
    imported: BotGroup[],
    mode: BotGroupsImportMode,
    labels?: BotGroupLabels,
  ) {
    const applied = applyBotGroupsImport(botGroups, imported, mode);
    if (!applied.ok) {
      setError(applied.errors[0] ?? 'Import failed');
      return;
    }
    setBotGroups(applied.groups);
    if (labels && labels.length > 0) {
      setBotGroupLabels(labels.map((l) => ({ id: l.id, name: l.name })));
    }
    setBotNameDrafts(
      Object.fromEntries(
        applied.groups.map((g) => [g.id, rosterToBulkText(g.names, g.namePersonalities)]),
      ),
    );
    setOpenBotGroup(imported[0]?.id ?? applied.groups[0]?.id ?? null);
    setShowBulkEdit(false);
    setBotNameInput('');
    setShowJsonImport(false);
    setImportJsonText('');
    setError(null);
    const summary =
      mode === 'replace'
        ? `Replaced with ${applied.groups.length} group${applied.groups.length === 1 ? '' : 's'}`
        : `Imported ${applied.added} new, updated ${applied.replaced}`;
    flash(`${summary} — save to persist`);
  }

  async function importBotGroupsFromJson() {
    const parsed = parseBotGroupsJson(importJsonText);
    if (!parsed.ok) {
      setError(parsed.errors[0] ?? 'Invalid JSON');
      return;
    }
    if (importMode === 'replace') {
      const ok = await confirm({
        title: 'Replace all bot groups?',
        description: `This replaces your ${botGroups.length} group${botGroups.length === 1 ? '' : 's'} with ${parsed.groups.length} from JSON. Save afterward to persist.`,
        confirmLabel: 'Replace',
        tone: 'danger',
      });
      if (!ok) return;
    }
    applyImportedBotGroups(parsed.groups, importMode, parsed.labels);
  }

  async function resetBotGroupsToDefaults() {
    const defaults = defaultBotGroups();
    const ok = await confirm({
      title: 'Reset bot groups to defaults?',
      description: `This replaces your ${botGroups.length} group${botGroups.length === 1 ? '' : 's'} with ${defaults.length} built-in packs (Easy/Medium/Hard + table styles) and resets row labels. Save afterward to persist.`,
      confirmLabel: 'Reset',
      tone: 'danger',
    });
    if (!ok) return;
    setBotGroupLabels(defaultBotGroupLabels());
    applyImportedBotGroups(defaults, 'replace');
  }

  async function exportBotGroupsJson() {
    const text = serializeBotGroupsJson(botGroups, botGroupLabels);
    try {
      await navigator.clipboard.writeText(text);
      flash('Bot groups JSON copied to clipboard');
    } catch {
      setShowJsonImport(true);
      setImportJsonText(text);
      flash('Could not copy — JSON shown in the import box');
    }
  }

  function updateHomeFeature(index: number, patch: Partial<HomeLandingFeature>) {
    setHomeFeaturesByTheme((bags) => ({
      ...bags,
      [homeCopyTheme]: bags[homeCopyTheme].map((f, i) =>
        i === index ? { ...f, ...patch } : f,
      ),
    }));
  }

  function addHomeFeature() {
    setHomeFeaturesByTheme((bags) => {
      const list = bags[homeCopyTheme];
      if (list.length >= MAX_HOME_BLOCKS) return bags;
      const next = [...list, { ...BLANK_HOME_BLOCK }];
      setOpenBlocks((m) => ({ ...m, [next.length - 1]: true }));
      return { ...bags, [homeCopyTheme]: next };
    });
  }

  function removeHomeFeature(index: number) {
    setHomeFeaturesByTheme((bags) => {
      const list = bags[homeCopyTheme];
      if (list.length <= 1) return bags;
      return { ...bags, [homeCopyTheme]: list.filter((_, i) => i !== index) };
    });
    setOpenBlocks({});
  }

  function moveHomeFeature(index: number, dir: -1 | 1) {
    setHomeFeaturesByTheme((bags) => {
      const list = bags[homeCopyTheme];
      const j = index + dir;
      if (j < 0 || j >= list.length) return bags;
      const next = list.slice();
      const tmp = next[index]!;
      next[index] = next[j]!;
      next[j] = tmp;
      return { ...bags, [homeCopyTheme]: next };
    });
  }

  function copyHomeFromOther() {
    const from = otherCopyTheme(homeCopyTheme);
    setHomeFeaturesByTheme((bags) => ({
      ...bags,
      [homeCopyTheme]: cloneHomeBag(bags[from]),
    }));
    flash(`Copied from ${from === 'v2' ? 'Arcade' : 'Classic'} — save to publish`);
  }

  function triggerImageUpload(target: { type: 'home'; index: number }) {
    if (imageUploadDisabled || uploadingImage) return;
    imageUploadTargetRef.current = target;
    imageFileInputRef.current?.click();
  }

  function triggerAvatarPresetUpload(index: number) {
    if (imageUploadDisabled || uploadingAvatarPresetIndex !== null) return;
    imageUploadTargetRef.current = { type: 'avatarPreset', index };
    imageFileInputRef.current?.click();
  }

  function triggerTrophyUpload(index: number) {
    if (imageUploadDisabled || uploadingImage) return;
    imageUploadTargetRef.current = { type: 'trophy', index };
    imageFileInputRef.current?.click();
  }

  async function uploadSiteImage(file: File, purpose: SiteImagePurpose): Promise<string> {
    if (!token) throw new Error('Sign in to upload');
    const profile = purpose === 'avatarPreset' ? 'avatarPreset' : 'site';
    const { blob, contentType, contentLength } = await optimizeImageFile(file, profile);
    const { uploadUrl, publicUrl } = await requestAdminImageUploadUrl(token, {
      purpose,
      contentType,
      contentLength,
    });
    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      body: blob,
      headers: { 'Content-Type': contentType },
    });
    if (!putRes.ok) throw new Error('Upload to storage failed');
    return publicUrl;
  }

  async function onImageFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    const target = imageUploadTargetRef.current;
    imageUploadTargetRef.current = null;
    if (!file || !target) return;
    if (target.type === 'avatarPreset') {
      setUploadingAvatarPresetIndex(target.index);
      setError(null);
      try {
        const publicUrl = await uploadSiteImage(file, 'avatarPreset');
        setAvatarPresets((prev) => {
          const urls = [...prev.urls];
          while (urls.length < DEFAULT_AVATAR_PRESET_URLS.length) {
            urls.push(DEFAULT_AVATAR_PRESET_URLS[urls.length]!);
          }
          urls[target.index] = publicUrl;
          return { urls };
        });
        flash('Avatar uploaded — save profile presets to publish');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not upload image';
        if (msg.includes('storage is not configured') || msg.includes('503')) {
          setImageUploadDisabled(true);
        }
        setError(msg);
      } finally {
        setUploadingAvatarPresetIndex(null);
        imageUploadTargetRef.current = null;
      }
      return;
    }
    if (target.type === 'trophy') {
      setUploadingImage(`trophy-${target.index}`);
      setError(null);
      try {
        const publicUrl = await uploadSiteImage(file, 'trophy');
        setTrophies((prev) =>
          prev.map((trophy, index) =>
            index === target.index ? { ...trophy, badgeImage: publicUrl } : trophy,
          ),
        );
        flash('Badge uploaded — save trophies to publish');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not upload image';
        if (msg.includes('storage is not configured') || msg.includes('503')) {
          setImageUploadDisabled(true);
        }
        setError(msg);
      } finally {
        setUploadingImage(null);
      }
      return;
    }
    if (target.type !== 'home') return;
    const uploadKey = `home-${target.index}`;
    setUploadingImage(uploadKey);
    setError(null);
    try {
      const publicUrl = await uploadSiteImage(file, 'home');
      updateHomeFeature(target.index, { image: publicUrl });
      flash('Image uploaded — save to publish');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not upload image';
      if (msg.includes('storage is not configured') || msg.includes('503')) {
        setImageUploadDisabled(true);
      }
      setError(msg);
    } finally {
      setUploadingImage(null);
    }
  }

  async function searchUsers(e?: React.FormEvent) {
    e?.preventDefault();
    if (!token) return;
    await withBusy('users-search', async () => {
      const res = await fetchAdminUsers(token, userQuery);
      setUsers(res.users);
    });
  }

  async function topUp(userId: string) {
    if (!token) return;
    const raw = creditAmounts[userId] ?? '';
    const amount = Math.floor(Number(raw));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a positive top-up amount');
      return;
    }
    await withBusy(`topup-${userId}`, async () => {
      const res = await creditAdminUser(token, userId, amount);
      flash(`Credited ${formatMoneyLabel(res.credited)} chips to ${res.username}`);
      setCreditAmounts((m) => ({ ...m, [userId]: '' }));
      const list = await fetchAdminUsers(token, userQuery);
      setUsers(list.users);
    });
  }

  async function topUpWhuffies(userId: string) {
    if (!token) return;
    const raw = whuffieCreditAmounts[userId] ?? '';
    const amount = Math.floor(Number(raw));
    if (!Number.isFinite(amount) || amount <= 0) {
      setError('Enter a positive Whuffies amount');
      return;
    }
    await withBusy(`topup-whuffie-${userId}`, async () => {
      const res = await creditAdminUserWhuffies(token, userId, amount);
      flash(`Credited ${formatMoneyLabel(res.credited)} Whuffies to ${res.username}`);
      setWhuffieCreditAmounts((m) => ({ ...m, [userId]: '' }));
      const list = await fetchAdminUsers(token, userQuery);
      setUsers(list.users);
    });
  }

  async function resetChips(user: AdminUserRow) {
    if (!token) return;
    const grant = formatMoneyLabel(economy.startingChipGrant);
    const ok = await confirm({
      title: `Reset ${user.username}?`,
      description: `Set their chip bankroll to the starting grant (${grant}). Current: ${formatMoneyLabel(user.chipBalance)}.`,
      confirmLabel: 'Reset chips',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    await withBusy(`reset-${user.id}`, async () => {
      const res = await resetAdminUserChips(token, user.id);
      flash(`Reset ${res.username} chips to ${formatMoneyLabel(res.balance)}`);
      const list = await fetchAdminUsers(token, userQuery);
      setUsers(list.users);
    });
  }

  async function resetWhuffies(user: AdminUserRow) {
    if (!token) return;
    const grant = formatMoneyLabel(economy.startingWhuffieGrant);
    const ok = await confirm({
      title: `Reset ${user.username} Whuffies?`,
      description: `Set their Whuffies rating to the starting grant (${grant}). Current: ${formatMoneyLabel(user.whuffieBalance)}.`,
      confirmLabel: 'Reset Whuffies',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    await withBusy(`reset-whuffie-${user.id}`, async () => {
      const res = await resetAdminUserWhuffies(token, user.id);
      flash(`Reset ${res.username} Whuffies to ${formatMoneyLabel(res.balance)}`);
      const list = await fetchAdminUsers(token, userQuery);
      setUsers(list.users);
    });
  }

  async function toggleAdminRole(user: AdminUserRow) {
    if (!token || !isSuperAdmin || user.role === 'superadmin') return;
    const nextRole = user.role === 'admin' ? 'player' : 'admin';
    const promoting = nextRole === 'admin';
    const ok = await confirm({
      title: promoting ? `Make ${user.username} an admin?` : `Remove admin from ${user.username}?`,
      description: promoting
        ? 'They will be able to access /admin and manage site settings, users, and games.'
        : 'They will lose access to /admin and return to a regular player role.',
      confirmLabel: promoting ? 'Make admin' : 'Remove admin',
      cancelLabel: 'Cancel',
      tone: promoting ? 'default' : 'danger',
    });
    if (!ok) return;
    await withBusy(`role-${user.id}`, async () => {
      const res = await setAdminUserRole(token, user.id, nextRole);
      flash(promoting ? `${res.username} is now an admin` : `Removed admin from ${res.username}`);
      const list = await fetchAdminUsers(token, userQuery);
      setUsers(list.users);
    });
  }

  async function deleteUser(user: AdminUserRow) {
    if (!token) return;
    if (selfUserId && user.id === selfUserId) {
      setError('You cannot delete your own account');
      return;
    }
    const ok = await confirm({
      title: `Delete ${user.username}?`,
      description:
        'This permanently deletes the account, signs them out everywhere, and removes friend connections. The username can be reused. This cannot be undone.',
      confirmLabel: 'Delete account',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    await withBusy(`delete-${user.id}`, async () => {
      const res = await deleteAdminUser(token, user.id);
      flash(`Deleted ${res.username}`);
      const [list, overview] = await Promise.all([
        fetchAdminUsers(token, userQuery),
        fetchAdminOverview(token),
      ]);
      setUsers(list.users);
      setStats((prev) =>
        prev
          ? { ...prev, userCount: overview.userCount }
          : {
              userCount: overview.userCount,
              liveTables: overview.liveTables,
              liveContests: overview.liveContests,
            },
      );
    });
  }

  async function refreshGames() {
    if (!token) return;
    await withBusy('games', async () => {
      const games = await fetchAdminGames(token);
      setTables(games.tables);
      setContests(games.contests);
      const overview = await fetchAdminOverview(token);
      setStats({
        userCount: overview.userCount,
        liveTables: overview.liveTables,
        liveContests: overview.liveContests,
      });
      flash('Live games refreshed');
    });
  }

  if (!authReady || checking) {
    return <PageSkeleton variant="default" label="Loading admin…" />;
  }

  if (!signedIn || !token) {
    return (
      <AdminShell tab={tab} onSelectTab={selectTab} stats={null} economy={null}>
        <Section title="Sign in required" description="Admin is limited to operators.">
          <p className="text-sm text-muted">
            <Button href={authHref('sign-in', adminBasePath())} variant="text">
              Sign in
            </Button>{' '}
            with an admin account.
          </p>
        </Section>
      </AdminShell>
    );
  }

  if (!isAdmin) {
    return (
      <AdminShell tab={tab} onSelectTab={selectTab} stats={null} economy={null}>
        <Section title="No access" description="This account is not an admin.">
          <p className="text-sm text-muted">
            Ask an operator to set{' '}
            <code className="rounded bg-raised px-1.5 py-0.5 text-xs">is_admin</code> on your account.
          </p>
        </Section>
      </AdminShell>
    );
  }

  return (
    <AdminShell
      tab={tab}
      onSelectTab={selectTab}
      stats={stats}
      economy={economy}
      error={error}
    >
      <input
        ref={imageFileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        className="sr-only"
        onChange={(e) => void onImageFileSelected(e)}
      />
        {tab === 'users' ? (
          <UsersSection
            userQuery={userQuery}
            users={users}
            creditAmounts={creditAmounts}
            whuffieCreditAmounts={whuffieCreditAmounts}
            busy={busy}
            busyKey={busyKey}
            economy={economy}
            onUserQuery={setUserQuery}
            onCreditAmount={(userId, value) =>
              setCreditAmounts((m) => ({ ...m, [userId]: value }))
            }
            onWhuffieCreditAmount={(userId, value) =>
              setWhuffieCreditAmounts((m) => ({ ...m, [userId]: value }))
            }
            onSearch={(e) => void searchUsers(e)}
            onTopUp={(userId) => void topUp(userId)}
            onTopUpWhuffies={(userId) => void topUpWhuffies(userId)}
            onResetChips={(user) => void resetChips(user)}
            onResetWhuffies={(user) => void resetWhuffies(user)}
            onDeleteUser={(user) => void deleteUser(user)}
            onToggleAdmin={(user) => void toggleAdminRole(user)}
            isSuperAdmin={isSuperAdmin}
            fetchUserTrail={(userId, currency, before, limit) => {
              if (!token) return Promise.reject(new Error('Sign in to view history'));
              return fetchAdminUserTrail(token, userId, { currency, before, limit });
            }}
            selfUserId={selfUserId}
          />
        ) : null}

        {tab === 'content' ? (
          <ContentSection
            announcement={announcement}
            busy={busy}
            busyKey={busyKey}
            onAnnouncement={(patch) => setAnnouncement((a) => ({ ...a, ...patch }))}
            onSave={(e) => void saveAnnouncement(e)}
          />
        ) : null}

        {tab === 'home' ? (
          <HomeSection
            homeFeatures={homeFeaturesByTheme[homeCopyTheme]}
            copyTheme={homeCopyTheme}
            openBlocks={openBlocks}
            busy={busy}
            busyKey={busyKey}
            onCopyTheme={setHomeCopyTheme}
            onCopyFromOther={copyHomeFromOther}
            onToggleBlock={(index) =>
              setOpenBlocks((m) => ({ ...m, [index]: !(m[index] ?? false) }))
            }
            onUpdate={updateHomeFeature}
            onMove={moveHomeFeature}
            onRemove={removeHomeFeature}
            onAdd={addHomeFeature}
            onUploadImage={(index) => triggerImageUpload({ type: 'home', index })}
            imageUploadDisabled={imageUploadDisabled}
            uploadingImageIndex={
              uploadingImage?.startsWith('home-')
                ? Number(uploadingImage.slice('home-'.length))
                : null
            }
            onSave={(e) => void saveHomeFeatures(e)}
          />
        ) : null}

        {tab === 'chat' ? (
          <div className="space-y-6">
            <Section
              title="Table quick-chat presets"
              description="Default one-tap phrases shown in the table chat panel. Players can override these locally."
            >
              <form onSubmit={(e) => void saveTableChatPresets(e)} className="space-y-4">
                <div className="space-y-2">
                  {tableChatPresets.map((preset, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <TextField
                        maxLength={MAX_TABLE_CHAT_PRESET_CHARS}
                        value={preset}
                        onChange={(e) =>
                          setTableChatPresets((list) =>
                            list.map((p, i) => (i === index ? e.target.value : p)),
                          )
                        }
                        placeholder="Quick phrase…"
                        className="min-w-0 flex-1"
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        disabled={tableChatPresets.length <= 1 || busyKey !== null}
                        onClick={() =>
                          setTableChatPresets((list) => list.filter((_, i) => i !== index))
                        }
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    type="button"
                    disabled={tableChatPresets.length >= MAX_TABLE_CHAT_PRESETS || busyKey !== null}
                    onClick={() => setTableChatPresets((list) => [...list, ''])}
                  >
                    Add preset
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    type="submit"
                    disabled={busyKey !== null}
                    className="ml-auto"
                  >
                    {busyKey === 'table-chat-presets' ? 'Saving…' : 'Save table presets'}
                  </Button>
                </div>
              </form>
            </Section>

            <ChatStartersSection
              starters={botChatStarters}
              busy={busyKey !== null}
              busyKey={busyKey}
              onChange={(index, value) =>
                setBotChatStarters((list) => list.map((s, i) => (i === index ? value : s)))
              }
              onAdd={() => setBotChatStarters((list) => [...list, ''])}
              onRemove={(index) =>
                setBotChatStarters((list) => list.filter((_, i) => i !== index))
              }
              onSave={(e) => void saveBotChatStarters(e)}
            />
          </div>
        ) : null}

        {tab === 'looks' ? (
          <div className="space-y-6">
            <AppLooksSection
              config={uiLooks}
              busy={busy}
              busyKey={busyKey}
              onToggle={toggleUiLook}
              onDefault={(id) => setUiLooks((cur) => ({ ...cur, defaultLook: id }))}
              onSave={(e) => void saveUiLooks(e)}
            />
            <AvatarPresetsSection
              avatarPresets={avatarPresets}
              busy={busy}
              busyKey={busyKey}
              imageUploadDisabled={imageUploadDisabled}
              uploadingAvatarPresetIndex={uploadingAvatarPresetIndex}
              onAvatarPresetUrl={(index, value) =>
                setAvatarPresets((prev) => {
                  const urls = [...prev.urls];
                  while (urls.length < DEFAULT_AVATAR_PRESET_URLS.length) {
                    urls.push(DEFAULT_AVATAR_PRESET_URLS[urls.length]!);
                  }
                  urls[index] = value;
                  return { urls };
                })
              }
              onAvatarPresetUpload={triggerAvatarPresetUpload}
              onSave={() => void saveAvatarPresets()}
            />
          </div>
        ) : null}

        {tab === 'legal' ? (
          <LegalSection
            docs={legalDocs}
            busy={busy}
            busyKey={busyKey}
            onChange={updateLegalDoc}
            onResetDoc={(key) => void resetLegalDoc(key)}
            onSave={(e) => void saveLegal(e)}
          />
        ) : null}

        {tab === 'bots' ? (
          <>
          <BotsSection
            botGroups={botGroups}
            labels={botGroupLabels}
            botNameDrafts={botNameDrafts}
            openBotGroup={openBotGroup}
            botNameInput={botNameInput}
            showBulkEdit={showBulkEdit}
            showJsonImport={showJsonImport}
            importJsonText={importJsonText}
            importMode={importMode}
            busy={busy}
            busyKey={busyKey}
            onLabels={setBotGroupLabels}
            onAddLabel={addBotGroupLabel}
            onRemoveLabel={removeBotGroupLabel}
            onRenameLabelId={renameBotGroupLabelId}
            onSelectGroup={(id) => {
              setOpenBotGroup(id);
              setBotNameInput('');
              setShowBulkEdit(false);
            }}
            onAddGroup={() => {
              addBotGroup();
              setShowBulkEdit(false);
              setBotNameInput('');
            }}
            onRemoveGroup={removeBotGroup}
            onRenameId={renameBotGroupId}
            onUpdateGroup={updateBotGroup}
            onDefaultPersonality={setBotGroupDefaultPersonality}
            onNamePersonality={setBotNamePersonality}
            onNameInput={setBotNameInput}
            onAddName={addBotNameToGroup}
            onRemoveName={removeBotNameFromGroup}
            onDraft={(id, text) => {
              setBotNameDrafts((m) => ({ ...m, [id]: text }));
              const next = parseBulkBotRoster(text);
              if (!next.ok) return;
              setBotGroups((list) =>
                list.map((g) =>
                  g.id === id
                    ? {
                        ...g,
                        names: next.names,
                        namePersonalities: next.namePersonalities,
                      }
                    : g,
                ),
              );
            }}
            onToggleBulk={(group) => {
              if (showBulkEdit) {
                const check = parseBulkBotRoster(groupBulkText(group, botNameDrafts));
                if (!check.ok) {
                  setError(
                    `${group.name || group.id}: fix bulk edit errors before using chip editor — ${check.errors[0]}`,
                  );
                  return;
                }
                setBotGroups((list) =>
                  list.map((g) =>
                    g.id === group.id
                      ? {
                          ...g,
                          names: check.names,
                          namePersonalities: check.namePersonalities,
                        }
                      : g,
                  ),
                );
                setBotNameDrafts((m) => ({
                  ...m,
                  [group.id]: rosterToBulkText(check.names, check.namePersonalities),
                }));
              } else {
                setBotNameDrafts((m) => ({
                  ...m,
                  [group.id]: rosterToBulkText(group.names, group.namePersonalities),
                }));
              }
              setError(null);
              setShowBulkEdit((v) => !v);
            }}
            onToggleJsonImport={() => {
              setShowJsonImport((v) => !v);
              setError(null);
            }}
            onImportJsonText={setImportJsonText}
            onImportMode={setImportMode}
            onImportJson={() => void importBotGroupsFromJson()}
            onExportJson={() => void exportBotGroupsJson()}
            onResetDefaults={() => void resetBotGroupsToDefaults()}
            onSave={(e) => void saveBotGroups(e)}
          />
          <div className="mt-6">
            <BotPersonasSection
              personas={botPersonas}
              analytics={botPersonaAnalytics}
              showJsonImport={showPersonaJsonImport}
              importJsonText={personaImportJsonText}
              importMode={personaImportMode}
              busy={busy}
              onChange={(id, patch) =>
                setBotPersonas((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)))
              }
              onAdd={() => setBotPersonas((list) => [...list, emptyBotPersona()])}
              onRemove={(id) => setBotPersonas((list) => list.filter((p) => p.id !== id))}
              onResetDefaults={() => setBotPersonas(defaultBotPersonas())}
              onToggleJsonImport={() => {
                setShowPersonaJsonImport((v) => !v);
                setError(null);
              }}
              onImportJsonText={setPersonaImportJsonText}
              onImportMode={setPersonaImportMode}
              onImportJson={() => void importBotPersonasFromJson()}
              onExportJson={() => void exportBotPersonasJson()}
              onRefreshAnalytics={() => void refreshBotPersonaAnalytics()}
              onSave={(e) => void saveBotPersonas(e)}
            />
          </div>
          </>
        ) : null}

        {tab === 'economy' ? (
          <EconomySection
            economy={economy}
            roomSettings={roomSettings}
            busy={busy}
            busyKey={busyKey}
            onEconomy={(patch) => setEconomy((eco) => ({ ...eco, ...patch }))}
            onRoomSettings={(patch) =>
              setRoomSettings((cur) => ({
                ...cur,
                ...patch,
                publicTable: { ...cur.publicTable, ...patch.publicTable },
              }))
            }
            onSave={(e) => void saveEconomy(e)}
          />
        ) : null}

        {tab === 'cards' ? (
          <CardPlaygroundSection
            themes={cardThemes}
            busy={busy}
            busyKey={busyKey}
            onThemes={setCardThemes}
            onSave={(e) => void saveCardThemes(e)}
          />
        ) : null}

        {tab === 'sounds' ? (
          <SoundsSection
            sounds={sounds}
            soundFileInputRef={soundFileInputRef}
            soundUploadDisabled={soundUploadDisabled}
            uploadingSound={uploadingSound}
            busy={busy}
            busyKey={busyKey}
            onSounds={(patch) => setSounds((s) => ({ ...s, ...patch }))}
            onUrl={(kind, value) =>
              setSounds((s) => ({
                ...s,
                urls: { ...s.urls, [kind]: value },
              }))
            }
            onSave={(e) => void saveSounds(e)}
            onResetDefaults={() => setSounds(defaultTableSoundsConfig())}
            onUpload={triggerSoundUpload}
            onFileSelected={(e) => void onSoundFileSelected(e)}
            onPreview={previewSound}
          />
        ) : null}

        {tab === 'games' ? (
          <GamesSection
            tables={tables}
            contests={contests}
            busy={busy}
            busyKey={busyKey}
            onRefresh={() => void refreshGames()}
          />
        ) : null}

        {tab === 'hands' && token ? <HandsSection token={token} /> : null}

        {tab === 'trophies' ? (
          <TrophiesSection
            trophies={trophies}
            busy={busy}
            busyKey={busyKey}
            imageUploadDisabled={imageUploadDisabled}
            uploadingIndex={
              uploadingImage?.startsWith('trophy-')
                ? Number(uploadingImage.slice('trophy-'.length))
                : null
            }
            showJsonImport={showTrophyJsonImport}
            importJsonText={trophyImportJsonText}
            importMode={trophyImportMode}
            onChange={(index, patch) =>
              setTrophies((prev) =>
                prev.map((trophy, i) => (i === index ? { ...trophy, ...patch } : trophy)),
              )
            }
            onAdd={() =>
              setTrophies((prev) => [...prev, blankTrophy(prev.length)])
            }
            onRemove={(index) => setTrophies((prev) => prev.filter((_, i) => i !== index))}
            onMove={(index, dir) =>
              setTrophies((prev) => {
                const next = [...prev];
                const swap = index + dir;
                if (swap < 0 || swap >= next.length) return prev;
                const current = next[index]!;
                next[index] = next[swap]!;
                next[swap] = current;
                return next.map((trophy, i) => ({ ...trophy, sort: i }));
              })
            }
            onUpload={triggerTrophyUpload}
            onToggleJsonImport={() => {
              setShowTrophyJsonImport((v) => !v);
            }}
            onImportJsonText={setTrophyImportJsonText}
            onImportMode={setTrophyImportMode}
            onImportJson={() => void importTrophiesFromJson()}
            onExportJson={() => void exportTrophiesJson()}
            onSave={(e) => void saveTrophies(e)}
          />
        ) : null}
    </AdminShell>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="default" label="Loading admin…" />}>
      <AdminPageInner />
    </Suspense>
  );
}
