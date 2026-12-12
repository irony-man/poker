'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccountRecoveryCard } from '@/components/AccountRecoveryCard';
import { AvatarPicker } from '@/components/PlayerAvatar';
import { AccountHeader } from '@/features/account/AccountHeader';
import { AccountOverview } from '@/features/account/AccountOverview';
import { FriendsPanel } from '@/components/FriendsPanel';
import { LoadingScreen } from '@/components/LoadingScreen';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { PendingCountBadge, useOnlineFriends } from '@/components/OnlineFriends';
import { contestModeLabel } from '@/lib/contestLabels';
import {
  fetchMe,
  fetchWalletTrail,
  listMyContests,
  logout,
  requestAvatarUploadUrl,
  updateMe,
  type ContestView,
  type MeProfile,
} from '@/lib/api';
import { saveAvatarId } from '@/lib/avatars';
import { optimizeImageFile } from '@/lib/optimizeUploadImage';
import {
  TABLE_COLOR_PRESETS,
  clampTableColorId,
  saveTableColorId,
  tableColorPreset,
} from '@/lib/tableColors';
import {
  DEFAULT_TABLE_LAYOUT,
  clampTableLayout,
  saveTableLayout,
  type TableLayout,
} from '@/lib/tableLayoutPref';
import { KeyboardShortcutsEditor } from '@/components/KeyboardShortcutsEditor';
import {
  clampKeyboardShortcuts,
  loadSavedKeyboardShortcuts,
  saveKeyboardShortcuts,
  type KeyboardShortcuts,
} from '@/lib/keyboardShortcuts';
import { canUseStreamingMode } from '@poker/protocol';
import { isSfxMuted, setSfxMuted } from '@/lib/audio';
import { clampUiTheme, saveUiTheme, type UiTheme } from '@/lib/uiTheme';
import { useUiLooks } from '@/lib/useUiTheme';
import type { WalletCurrency } from '@poker/protocol';
import { MoneyAmount } from '@/components/CurrencyIcon';
import { WalletTrail } from '@/components/WalletTrail';
import {
  DEFAULT_WALLET_TRAIL_RANGE,
  DEFAULT_WALLET_TRAIL_VIEW,
  parseWalletCurrency,
  parseWalletTrailRange,
  parseWalletTrailView,
} from '@/lib/walletTrail';
import { HandsMap } from '@/features/progress/HandsMap';
import { ProfileSkeleton } from '@/features/profile/ProfileSkeleton';
import { TablesTogether } from '@/features/profile/TablesTogether';
import { PlayingCard } from '@/components/PlayingCard';
import { DEFAULT_CARD_THEME_ID } from '@/lib/cardFaceTheme';
import { loadSavedCardThemeId, saveCardThemeId } from '@/lib/cardThemePref';
import {
  getConfiguredCardThemes,
  subscribeCardThemes,
} from '@/lib/cardThemesRegistry';
import { Button } from '@/components/ui/Button';
import { SelectedCheck } from '@/components/ui/SelectedCheck';
import { NewBadge } from '@/components/NewBadge';
import { choiceCardClass } from '@/components/ui/choiceStyles';
import { StatusChip } from '@/components/ui/StatusChip';
import { Tabs } from '@/components/ui/Tabs';
import { NotificationSettings } from '@/components/NotificationBell';
import { useRadioGroupKeyboard } from '@/lib/useRadioGroupKeyboard';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { clearStoredSession, readStoredSession, writeStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';
import { markFeatureSeen } from '@/lib/newFeatures';
import { useNewFeature } from '@/lib/useNewFeature';

type ProfileTab =
  | 'overview'
  | 'tables'
  | 'wallet'
  | 'hands'
  | 'theme'
  | 'shortcuts'
  | 'contests'
  | 'friends'
  | 'notifications';

type ContestMatchRow = {
  contest: ContestView;
  place: number | null;
  prizeWhuffies: number;
  playedAt: number;
};

function SettingsSection({
  title,
  description,
  saving,
  children,
}: {
  title: string;
  description: ReactNode;
  saving?: boolean;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
        <div className="min-w-0">
          <h3 className="font-display text-base font-bold text-primary">{title}</h3>
          <p className="mt-1 max-w-xl text-sm leading-relaxed text-muted">{description}</p>
        </div>
        {saving ? (
          <p
            className="inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 text-xs font-medium text-muted"
            role="status"
          >
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sidebar/60" aria-hidden />
            Saving…
          </p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function ThemeRadioGroup<T extends string | number | boolean>({
  label,
  options,
  selected,
  onSelect,
  disabled,
  className,
  children,
}: {
  label: string;
  options: readonly T[];
  selected: T;
  onSelect: (value: T) => void;
  disabled?: boolean;
  className: string;
  children: (ctx: { tabIndexFor: (value: T) => number }) => ReactNode;
}) {
  const groupRef = useRef<HTMLDivElement>(null);
  const { onKeyDown, tabIndexFor } = useRadioGroupKeyboard({
    options,
    selected,
    onSelect,
    groupRef,
    disabled,
  });
  return (
    <div
      ref={groupRef}
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={className}
    >
      {children({ tabIndexFor })}
    </div>
  );
}

function parseProfileTab(raw: string | null): ProfileTab {
  if (
    raw === 'wallet' ||
    raw === 'friends' ||
    raw === 'contests' ||
    raw === 'theme' ||
    raw === 'shortcuts' ||
    raw === 'hands' ||
    raw === 'tables' ||
    raw === 'notifications'
  ) {
    return raw;
  }
  return 'overview';
}

function placeLabel(place: number | null): string {
  if (place == null) return '—';
  return `#${place}`;
}

function ProfilePageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { authReady, signedIn } = useLobbySession();
  const sessionToken = useSession((s) => s.sessionToken);
  const setChipBalance = useSession((s) => s.setChipBalance);
  const setWhuffieBalance = useSession((s) => s.setWhuffieBalance);
  const setCardThemeId = useSession((s) => s.setCardThemeId);
  const setAvatarUrl = useSession((s) => s.setAvatarUrl);
  const setStreamingMode = useSession((s) => s.setStreamingMode);
  const clearSession = useSession((s) => s.clearSession);
  const { pendingCount } = useOnlineFriends();
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [friendCount, setFriendCount] = useState(0);
  const [contests, setContests] = useState<ContestView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<ProfileTab>(() => parseProfileTab(searchParams.get('tab')));
  const [editingAvatar, setEditingAvatar] = useState(false);
  const [draftAvatarId, setDraftAvatarId] = useState(0);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [draftTableColorId, setDraftTableColorId] = useState(0);
  const [savingTableColor, setSavingTableColor] = useState(false);
  const [publishedCardThemes, setPublishedCardThemes] = useState(() => getConfiguredCardThemes());
  const [draftCardThemeId, setDraftCardThemeId] = useState(DEFAULT_CARD_THEME_ID);
  const [savingCardTheme, setSavingCardTheme] = useState(false);
  const [draftUiTheme, setDraftUiTheme] = useState<UiTheme>('v1');
  const [savingUiTheme, setSavingUiTheme] = useState(false);
  const uiLooks = useUiLooks();
  const [draftTableLayout, setDraftTableLayout] = useState<TableLayout>(DEFAULT_TABLE_LAYOUT);
  const [savingTableLayout, setSavingTableLayout] = useState(false);
  const [draftSfxMuted, setDraftSfxMuted] = useState(isSfxMuted);
  const [savingSfxMuted, setSavingSfxMuted] = useState(false);
  const [draftStreaming, setDraftStreaming] = useState(false);
  const [savingStreaming, setSavingStreaming] = useState(false);
  const [draftKeyboardShortcuts, setDraftKeyboardShortcuts] = useState<KeyboardShortcuts>(
    loadSavedKeyboardShortcuts,
  );
  const [savingKeyboardShortcuts, setSavingKeyboardShortcuts] = useState(false);
  const [savingBadge, setSavingBadge] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const token = sessionToken ?? readStoredSession()?.sessionToken ?? null;

  useEffect(() => {
    setTab(parseProfileTab(searchParams.get('tab')));
  }, [searchParams]);

  const walletCurrency = parseWalletCurrency(searchParams.get('currency'));

  const selectTab = useCallback(
    (next: ProfileTab, currency?: WalletCurrency) => {
      setTab(next);
      const params = new URLSearchParams(searchParams.toString());
      if (next === 'overview') params.delete('tab');
      else params.set('tab', next);
      if (next !== 'wallet') {
        params.delete('currency');
        params.delete('view');
        params.delete('range');
      } else if (currency) params.set('currency', currency);
      const q = params.toString();
      router.replace(q ? `/profile?${q}` : '/profile', { scroll: false });
    },
    [router, searchParams],
  );

  const walletView = parseWalletTrailView(searchParams.get('view'));
  const walletRange = parseWalletTrailRange(searchParams.get('range'));

  const setWalletParam = useCallback(
    (key: 'view' | 'range', value: string, defaultValue: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value === defaultValue) params.delete(key);
      else params.set(key, value);
      router.replace(`/profile?${params.toString()}`, { scroll: false });
    },
    [router, searchParams],
  );

  const fetchMyTrail = useCallback(
    (currency: WalletCurrency, before: string | null, limit?: number) => {
      if (!token) return Promise.resolve({ entries: [], nextCursor: null });
      return fetchWalletTrail(token, { currency, before, limit });
    },
    [token],
  );

  const load = useCallback(async () => {
    if (!token) {
      setProfile(null);
      setFriendCount(0);
      setContests([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [me, mine] = await Promise.all([
        fetchMe(token),
        listMyContests({ sessionToken: token }).catch(() => null),
      ]);
      setProfile(me);
      setDraftAvatarId(me.avatarId);
      setDraftTableColorId(clampTableColorId(me.tableColorId));
      saveTableColorId(me.tableColorId);
      setDraftCardThemeId(me.cardThemeId || DEFAULT_CARD_THEME_ID);
      setCardThemeId(me.cardThemeId);
      saveCardThemeId(me.cardThemeId);
      setDraftUiTheme(clampUiTheme(me.uiTheme));
      saveUiTheme(me.uiTheme);
      setDraftTableLayout(clampTableLayout(me.tableLayout));
      saveTableLayout(me.tableLayout);
      setDraftSfxMuted(me.sfxMuted);
      setSfxMuted(me.sfxMuted);
      setDraftStreaming(me.streamingMode === true);
      setStreamingMode(me.streamingMode === true);
      const shortcuts = clampKeyboardShortcuts(me.keyboardShortcuts ?? {});
      setDraftKeyboardShortcuts(shortcuts);
      saveKeyboardShortcuts(shortcuts);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      setContests(mine?.contests ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load profile');
    } finally {
      setLoading(false);
    }
  }, [token, setCardThemeId, setChipBalance, setStreamingMode, setWhuffieBalance]);

  useEffect(() => {
    if (!authReady || !signedIn) return;
    void load();
  }, [authReady, signedIn, load]);

  useEffect(() => subscribeCardThemes(setPublishedCardThemes), []);

  const themeNew = useNewFeature('profile-theme');
  useEffect(() => {
    if (tab === 'theme' && profile) markFeatureSeen('profile-theme');
  }, [tab, profile]);

  const contestHistory = useMemo((): ContestMatchRow[] => {
    if (!profile) return [];
    return contests
      .filter(
        (c) =>
          c.status === 'completed' && c.entrants.some((e) => e.userId === profile.id),
      )
      .map((contest) => {
        const placement = contest.placements.find((p) => p.userId === profile.id);
        const assignment = contest.assignments.find((a) => a.userId === profile.id);
        return {
          contest,
          place: placement?.place ?? assignment?.place ?? null,
          prizeWhuffies: placement?.prizeWhuffies ?? 0,
          playedAt: contest.completedAt ?? contest.startedAt ?? contest.createdAt,
        };
      })
      .sort((a, b) => b.playedAt - a.playedAt);
  }, [contests, profile]);

  const contestStats = useMemo(() => {
    const places = contestHistory
      .map((row) => row.place)
      .filter((place): place is number => place != null);
    return {
      played: contestHistory.length,
      best: places.length > 0 ? Math.min(...places) : null,
      whuffies: contestHistory.reduce((sum, row) => sum + row.prizeWhuffies, 0),
    };
  }, [contestHistory]);

  const openAvatarEditor = () => {
    if (!profile) return;
    setDraftAvatarId(profile.avatarId);
    setEditingAvatar(true);
  };

  const saveAvatar = async () => {
    if (!token || !profile || savingAvatar) return;
    setSavingAvatar(true);
    setError(null);
    try {
      const me = await updateMe(token, { avatarId: draftAvatarId, avatarUrl: null });
      setProfile(me);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      saveAvatarId(me.avatarId);
      setAvatarUrl(me.avatarUrl);
      saveTableColorId(me.tableColorId);
      saveUiTheme(me.uiTheme);
      saveTableLayout(me.tableLayout);
      setSfxMuted(me.sfxMuted);
      const stored = readStoredSession();
      if (stored) {
        writeStoredSession({ ...stored, avatarId: me.avatarId });
      }
      setEditingAvatar(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update avatar');
    } finally {
      setSavingAvatar(false);
    }
  };

  const uploadAvatar = async (file: File) => {
    if (!token || !profile || savingAvatar) return;
    setSavingAvatar(true);
    setError(null);
    try {
      const { blob, contentType, contentLength } = await optimizeImageFile(file, 'avatar');
      const { uploadUrl, publicUrl } = await requestAvatarUploadUrl(token, {
        contentType,
        contentLength,
      });
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        body: blob,
        headers: { 'Content-Type': contentType },
      });
      if (!putRes.ok) throw new Error('Upload failed');
      const me = await updateMe(token, { avatarUrl: publicUrl });
      setProfile(me);
      setAvatarUrl(me.avatarUrl);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      saveTableColorId(me.tableColorId);
      saveUiTheme(me.uiTheme);
      saveTableLayout(me.tableLayout);
      setSfxMuted(me.sfxMuted);
      setEditingAvatar(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload avatar');
    } finally {
      setSavingAvatar(false);
    }
  };

  const saveCardTheme = async (nextId: string) => {
    if (!token || !profile || savingCardTheme) return;
    const trimmed = nextId.trim().slice(0, 64) || DEFAULT_CARD_THEME_ID;
    if (trimmed === (profile.cardThemeId || DEFAULT_CARD_THEME_ID)) {
      setDraftCardThemeId(trimmed);
      return;
    }
    const previous = draftCardThemeId;
    setDraftCardThemeId(trimmed);
    setSavingCardTheme(true);
    setError(null);
    try {
      const me = await updateMe(token, { cardThemeId: trimmed });
      setProfile(me);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      setCardThemeId(me.cardThemeId);
      saveCardThemeId(me.cardThemeId);
      setDraftCardThemeId(me.cardThemeId);
    } catch (err) {
      setDraftCardThemeId(previous);
      setError(err instanceof Error ? err.message : 'Could not update card style');
    } finally {
      setSavingCardTheme(false);
    }
  };

  const saveTableColor = async (nextId: number) => {
    if (!token || !profile || savingTableColor) return;
    const clamped = clampTableColorId(nextId);
    if (clamped === clampTableColorId(profile.tableColorId)) {
      setDraftTableColorId(clamped);
      return;
    }
    const previous = draftTableColorId;
    setDraftTableColorId(clamped);
    setSavingTableColor(true);
    setError(null);
    try {
      const me = await updateMe(token, { tableColorId: clamped });
      setProfile(me);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      saveTableColorId(me.tableColorId);
      setDraftTableColorId(clampTableColorId(me.tableColorId));
    } catch (err) {
      setDraftTableColorId(previous);
      setError(err instanceof Error ? err.message : 'Could not update table color');
    } finally {
      setSavingTableColor(false);
    }
  };

  const saveLook = async (next: UiTheme) => {
    if (!token || !profile || savingUiTheme) return;
    const clamped = clampUiTheme(next);
    if (clamped === clampUiTheme(profile.uiTheme)) {
      setDraftUiTheme(clamped);
      saveUiTheme(clamped);
      return;
    }
    const previous = draftUiTheme;
    setDraftUiTheme(clamped);
    saveUiTheme(clamped);
    setSavingUiTheme(true);
    setError(null);
    try {
      const me = await updateMe(token, { uiTheme: clamped });
      setProfile(me);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      saveUiTheme(me.uiTheme);
      setDraftUiTheme(clampUiTheme(me.uiTheme));
    } catch (err) {
      setDraftUiTheme(previous);
      saveUiTheme(previous);
      setError(err instanceof Error ? err.message : 'Could not update look');
    } finally {
      setSavingUiTheme(false);
    }
  };

  const saveLayout = async (next: TableLayout) => {
    if (!token || !profile || savingTableLayout) return;
    const clamped = clampTableLayout(next);
    if (clamped === clampTableLayout(profile.tableLayout)) {
      setDraftTableLayout(clamped);
      saveTableLayout(clamped);
      return;
    }
    const previous = draftTableLayout;
    setDraftTableLayout(clamped);
    saveTableLayout(clamped);
    setSavingTableLayout(true);
    setError(null);
    try {
      const me = await updateMe(token, { tableLayout: clamped });
      setProfile(me);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      saveTableLayout(me.tableLayout);
      setDraftTableLayout(clampTableLayout(me.tableLayout));
    } catch (err) {
      setDraftTableLayout(previous);
      saveTableLayout(previous);
      setError(err instanceof Error ? err.message : 'Could not update table layout');
    } finally {
      setSavingTableLayout(false);
    }
  };

  const saveSounds = async (nextMuted: boolean) => {
    if (!token || !profile || savingSfxMuted) return;
    if (nextMuted === profile.sfxMuted) {
      setDraftSfxMuted(nextMuted);
      setSfxMuted(nextMuted);
      return;
    }
    const previous = draftSfxMuted;
    setDraftSfxMuted(nextMuted);
    setSfxMuted(nextMuted);
    setSavingSfxMuted(true);
    setError(null);
    try {
      const me = await updateMe(token, { sfxMuted: nextMuted });
      setProfile(me);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      setSfxMuted(me.sfxMuted);
      setDraftSfxMuted(me.sfxMuted);
    } catch (err) {
      setDraftSfxMuted(previous);
      setSfxMuted(previous);
      setError(err instanceof Error ? err.message : 'Could not update sounds');
    } finally {
      setSavingSfxMuted(false);
    }
  };

  const saveStreaming = async (next: boolean) => {
    if (!token || !profile || savingStreaming || !canUseStreamingMode(profile.username)) return;
    if (next === (profile.streamingMode === true)) {
      setDraftStreaming(next);
      setStreamingMode(next);
      return;
    }
    const previous = draftStreaming;
    setDraftStreaming(next);
    setStreamingMode(next);
    setSavingStreaming(true);
    setError(null);
    try {
      const me = await updateMe(token, { streamingMode: next });
      setProfile(me);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      const saved = me.streamingMode === true;
      setDraftStreaming(saved);
      setStreamingMode(saved);
    } catch (err) {
      setDraftStreaming(previous);
      setStreamingMode(previous);
      setError(err instanceof Error ? err.message : 'Could not update streaming mode');
    } finally {
      setSavingStreaming(false);
    }
  };

  const saveKeyboardShortcutsPref = async (next: KeyboardShortcuts) => {
    if (!token || !profile || savingKeyboardShortcuts) return;
    const clamped = clampKeyboardShortcuts(next);
    const previous = draftKeyboardShortcuts;
    setDraftKeyboardShortcuts(clamped);
    saveKeyboardShortcuts(clamped);
    setSavingKeyboardShortcuts(true);
    setError(null);
    try {
      const me = await updateMe(token, { keyboardShortcuts: clamped });
      setProfile(me);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      const saved = clampKeyboardShortcuts(me.keyboardShortcuts ?? {});
      setDraftKeyboardShortcuts(saved);
      saveKeyboardShortcuts(saved);
    } catch (err) {
      setDraftKeyboardShortcuts(previous);
      saveKeyboardShortcuts(previous);
      setError(err instanceof Error ? err.message : 'Could not update keyboard shortcuts');
    } finally {
      setSavingKeyboardShortcuts(false);
    }
  };

  const saveEquippedBadge = async (nextBadgeId: string | null) => {
    if (!token || !profile || savingBadge) return;
    setSavingBadge(true);
    setError(null);
    try {
      const me = await updateMe(token, { equippedBadgeId: nextBadgeId });
      setProfile(me);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update badge');
    } finally {
      setSavingBadge(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      if (token) {
        try {
          await logout(token);
        } catch {
          /* ignore */
        }
      }
      clearStoredSession();
      clearSession();
      router.push('/sign-in');
    } finally {
      setSigningOut(false);
    }
  };

  if (!authReady) {
    return <LoadingScreen label="Loading…" />;
  }

  const joined =
    profile?.createdAt != null
      ? new Date(profile.createdAt).toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : null;

  return (
    <LobbyPageShell
      signedIn={signedIn}
      requireAuth
    >
      {loading && !profile ? (
        <ProfileSkeleton />
      ) : null}

      {error ? (
        <StatusChip tone="danger" role="alert" className="mb-4 text-xs">
          {error}
        </StatusChip>
      ) : null}

      {profile ? (
        <div className="flex w-full flex-col gap-5 sm:gap-6">
          <AccountHeader
            profile={profile}
            joined={joined}
            friendCount={friendCount}
            onEdit={openAvatarEditor}
            onFriends={() => selectTab('friends')}
            onWallet={(currency) => selectTab('wallet', currency)}
            editor={
              editingAvatar ? (
                <div className="rounded-2xl border border-line bg-panel p-4">
                  <AvatarPicker
                    value={draftAvatarId}
                    onChange={setDraftAvatarId}
                    onUpload={(file) => void uploadAvatar(file)}
                    uploading={savingAvatar}
                  />
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Button
                      type="button"
                      onClick={() => void saveAvatar()}
                      disabled={savingAvatar}
                      className="text-xs"
                    >
                      {savingAvatar ? 'Saving…' : 'Save avatar'}
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setEditingAvatar(false);
                        setDraftAvatarId(profile.avatarId);
                      }}
                      className="text-xs"
                      disabled={savingAvatar}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              ) : null
            }
          />

          <div className="overflow-x-auto rounded-[16px] border border-line bg-panel px-2 py-1 shadow-elev-sm">
            <Tabs
              label="Profile sections"
              variant="underline"
              idPrefix="profile-tab"
              selected={tab}
              onSelect={selectTab}
              options={[
                { id: 'overview', label: 'Overview', panelId: 'profile-panel-overview' },
                { id: 'wallet', label: 'Wallet', panelId: 'profile-panel-wallet' },
                { id: 'hands', label: 'Hands', panelId: 'profile-panel-hands' },
                { id: 'tables', label: 'Tables', panelId: 'profile-panel-tables' },
                { id: 'theme', label: 'Theme', panelId: 'profile-panel-theme' },
                { id: 'shortcuts', label: 'Shortcuts', panelId: 'profile-panel-shortcuts' },
                {
                  id: 'notifications',
                  label: 'Notifications',
                  panelId: 'profile-panel-notifications',
                },
                { id: 'contests', label: 'Contests', panelId: 'profile-panel-contests' },
                {
                  id: 'friends',
                  label: 'Friends',
                  panelId: 'profile-panel-friends',
                  badge:
                    pendingCount > 0 ? (
                      <PendingCountBadge count={pendingCount} />
                    ) : null,
                },
              ]}
            />
          </div>

          {tab === 'overview' ? (
            <div
              role="tabpanel"
              id="profile-panel-overview"
              aria-labelledby="profile-tab-overview"
              className="flex flex-col gap-5"
            >
              {token ? (
                <AccountOverview
                  sessionToken={token}
                  chipBalance={profile.chipBalance}
                  handsPlayed={profile.handsPlayed ?? 0}
                  look={draftUiTheme}
                  tableColorId={draftTableColorId}
                  shortcuts={draftKeyboardShortcuts}
                  onOpen={(next) => selectTab(next)}
                />
              ) : null}
              {token ? (
                <AccountRecoveryCard
                  profile={profile}
                  sessionToken={token}
                  onProfile={setProfile}
                  onSignOut={() => void handleSignOut()}
                  signingOut={signingOut}
                />
              ) : null}
            </div>
          ) : tab === 'tables' ? (
            <section
              role="tabpanel"
              id="profile-panel-tables"
              aria-labelledby="profile-tab-tables"
              className="bg-transparent p-0"
            >
              {token ? (
                <TablesTogether mode="own" sessionToken={token} />
              ) : null}
            </section>
          ) : tab === 'wallet' ? (
            <section
              role="tabpanel"
              id="profile-panel-wallet"
              aria-labelledby="profile-tab-wallet"
              className="rounded-2xl border border-line bg-panel p-5 sm:p-6"
            >
              <h3 className="font-display text-lg font-bold text-primary">Wallet</h3>
              <p className="mt-1 max-w-xl text-sm text-muted">
                Every change to your chips and Whuffies, newest first.
              </p>
              <WalletTrail
                className="mt-5"
                idPrefix="profile-wallet"
                fetchPage={fetchMyTrail}
                initialCurrency={walletCurrency}
                onCurrencyChange={(currency) => selectTab('wallet', currency)}
                initialView={walletView}
                onViewChange={(view) => setWalletParam('view', view, DEFAULT_WALLET_TRAIL_VIEW)}
                initialRange={walletRange}
                onRangeChange={(range) =>
                  setWalletParam('range', range, DEFAULT_WALLET_TRAIL_RANGE)
                }
                balances={{ chips: profile.chipBalance, whuffies: profile.whuffieBalance }}
              />
            </section>
          ) : tab === 'hands' ? (
            <div
              role="tabpanel"
              id="profile-panel-hands"
              aria-labelledby="profile-tab-hands"
              className="flex flex-col gap-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted">
                  {(profile.handsPlayed ?? 0).toLocaleString()} hands played
                </p>
                <Button href="/analysis" variant="ghost" size="sm">
                  Open analysis
                </Button>
              </div>
              {token ? (
                <HandsMap
                  handsPlayed={profile.handsPlayed ?? 0}
                  sessionToken={token}
                  equippedBadgeId={profile.equippedBadgeId ?? null}
                  savingBadge={savingBadge}
                  onEquipBadge={(badgeId) => void saveEquippedBadge(badgeId)}
                />
              ) : null}
            </div>
          ) : tab === 'theme' ? (
            <div
              role="tabpanel"
              id="profile-panel-theme"
              aria-labelledby="profile-tab-theme"
              className="flex flex-col gap-5"
            >
              <p className="max-w-xl text-sm text-muted">
                Tune colors, cards, and sound to your taste. Changes save as soon as you pick them.
              </p>

              {uiLooks.visible.length > 1 ? (
              <SettingsSection
                title="App look"
                description="The color scheme for menus, panels, and buttons."
                saving={savingUiTheme}
              >
              <ThemeRadioGroup
                label="App look"
                className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3"
                options={uiLooks.visible}
                selected={draftUiTheme}
                onSelect={(id) => void saveLook(id)}
                disabled={savingUiTheme}
              >
                {({ tabIndexFor }) =>
                (
                  [
                    {
                      id: 'v1' as const,
                      label: 'Classic',
                      hint: 'Purple / mushroom',
                      swatchClass: 'bg-[#E6D9D7]',
                      accentClass: 'bg-[#1D0432]',
                    },
                    {
                      id: 'v2' as const,
                      label: 'Arcade',
                      hint: 'Go Old School',
                      swatchClass: 'bg-[#FDE93D]',
                      accentClass: 'bg-[#5B21B6]',
                    },
                    {
                      id: 'v3' as const,
                      label: 'Glass',
                      hint: 'Dusk aurora',
                      swatchClass: 'bg-[#2A1848]',
                      accentClass: 'bg-white/70',
                    },
                  ] as const
                )
                  .filter((look) => uiLooks.visible.includes(look.id))
                  .map((look) => {
                  const selected = draftUiTheme === look.id;
                  return (
                    <Button variant="unstyled"
                      key={look.id}
                      type="button"
                      role="radio"
                      data-radio-value={look.id}
                      tabIndex={tabIndexFor(look.id)}
                      aria-checked={selected}
                      aria-label={`${look.label}, ${look.hint}`}
                      disabled={savingUiTheme}
                      onClick={() => void saveLook(look.id)}
                      className={choiceCardClass(
                        selected,
                        'flex flex-col overflow-hidden rounded-2xl border-2 text-left transition disabled:opacity-60',
                      )}
                    >
                      <span
                        className={`relative block h-16 w-full ${look.swatchClass} ${look.id === 'v2' ? 'border-b-2 border-black' : ''}`}
                        aria-hidden
                      >
                        {look.id === 'v2' ? (
                          <span
                            className="absolute inset-0 opacity-40"
                            style={{
                              backgroundImage:
                                'linear-gradient(to right, rgb(0 0 0 / 0.12) 1px, transparent 1px), linear-gradient(to bottom, rgb(0 0 0 / 0.12) 1px, transparent 1px)',
                              backgroundSize: '10px 10px',
                            }}
                          />
                        ) : null}
                        {look.id === 'v3' ? (
                          <span
                            className="absolute inset-0"
                            style={{
                              backgroundImage:
                                'radial-gradient(ellipse at 16% -8%, rgb(168 100 255 / 0.55), transparent 52%), radial-gradient(ellipse at 92% 10%, rgb(80 200 220 / 0.32), transparent 46%), radial-gradient(ellipse at 50% 120%, rgb(200 80 180 / 0.28), transparent 52%)',
                            }}
                          />
                        ) : null}
                        <span
                          className={`absolute bottom-2 left-2 h-7 w-12 rounded-md ${look.accentClass} ${
                            look.id === 'v2' ? 'border-2 border-black shadow-[2px_2px_0_0_#000]' : ''
                          } ${look.id === 'v3' ? 'border border-white/50 shadow-[0_0_14px_rgb(80_200_220_/_0.45),0_1px_0_rgb(210_236_255_/_0.7)_inset] backdrop-blur-[2px]' : ''}`}
                        />
                      </span>
                      <span className="flex items-center justify-between gap-2 px-3 py-2.5">
                        <span>
                          <span className="block text-sm font-semibold text-sidebar">
                            {look.label}
                          </span>
                          <span className="block text-xs text-muted">
                            {look.hint}
                          </span>
                        </span>
                        {selected ? <SelectedCheck tone="inverse" /> : null}
                      </span>
                    </Button>
                  );
                })
                }
              </ThemeRadioGroup>
              </SettingsSection>
              ) : null}

              <SettingsSection
                title="Table layout"
                description="How seats and controls are arranged on portrait phones. Tablets and desktops always use the oval table."
                saving={savingTableLayout}
              >
              <ThemeRadioGroup
                label="Table layout"
                className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3"
                options={['v1', 'v2'] as const}
                selected={draftTableLayout}
                onSelect={(id) => void saveLayout(id)}
                disabled={savingTableLayout}
              >
                {({ tabIndexFor }) =>
                (
                  [
                    {
                      id: 'v1' as const,
                      label: 'Classic',
                      hint: 'Oval table',
                    },
                    {
                      id: 'v2' as const,
                      label: 'Stacked',
                      hint: 'Compact for phones',
                    },
                  ] as const
                ).map((layout) => {
                  const selected = draftTableLayout === layout.id;
                  return (
                    <Button variant="unstyled"
                      key={layout.id}
                      type="button"
                      role="radio"
                      data-radio-value={layout.id}
                      tabIndex={tabIndexFor(layout.id)}
                      aria-checked={selected}
                      aria-label={`${layout.label}, ${layout.hint}`}
                      disabled={savingTableLayout}
                      onClick={() => void saveLayout(layout.id)}
                      className={choiceCardClass(
                        selected,
                        'flex flex-col overflow-hidden rounded-2xl border-2 text-left transition disabled:opacity-60',
                      )}
                    >
                      <span
                        className="table-theme relative flex h-20 w-full items-center justify-center bg-page/60"
                        data-table-color={draftTableColorId}
                        aria-hidden
                      >
                        {layout.id === 'v1' ? (
                          <span className="felt-surface table-rim block h-12 w-28 rounded-[42%] border-[5px] shadow-[0_2px_8px_rgb(29_4_50/0.18)]" />
                        ) : (
                          <span className="felt-surface flex h-16 w-12 flex-col items-center justify-between rounded-lg px-1 py-1.5 shadow-[0_2px_8px_rgb(29_4_50/0.18)]">
                            <span className="flex gap-0.5">
                              <span className="h-2 w-2 rounded-full bg-white/80" />
                              <span className="h-2 w-2 rounded-full bg-white/80" />
                              <span className="h-2 w-2 rounded-full bg-white/80" />
                            </span>
                            <span className="h-1.5 w-8 rounded-sm bg-white/70" />
                            <span className="h-2 w-6 rounded-sm bg-white/85" />
                          </span>
                        )}
                      </span>
                      <span className="flex items-center justify-between gap-2 px-3 py-2.5">
                        <span>
                          <span className="block text-sm font-semibold text-sidebar">
                            {layout.label}
                          </span>
                          <span className="block text-xs text-muted">
                            {layout.hint}
                          </span>
                        </span>
                        {selected ? <SelectedCheck tone="inverse" /> : null}
                      </span>
                    </Button>
                  );
                })
                }
              </ThemeRadioGroup>
              </SettingsSection>

              <SettingsSection
                title="Card style"
                description="Face design and suit colors for every card dealt to you."
                saving={savingCardTheme}
              >
              <ThemeRadioGroup
                label="Card style"
                className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3"
                options={publishedCardThemes.map((t) => t.id)}
                selected={draftCardThemeId || loadSavedCardThemeId()}
                onSelect={(id) => void saveCardTheme(id)}
                disabled={savingCardTheme}
              >
                {({ tabIndexFor }) =>
                  publishedCardThemes.map((theme) => {
                    const selected = draftCardThemeId === theme.id;
                    return (
                      <Button variant="unstyled"
                        key={theme.id}
                        type="button"
                        role="radio"
                        data-radio-value={theme.id}
                        tabIndex={tabIndexFor(theme.id)}
                        aria-checked={selected}
                        aria-label={theme.name}
                        disabled={savingCardTheme}
                        onClick={() => void saveCardTheme(theme.id)}
                        className={choiceCardClass(
                          selected,
                          'flex flex-col overflow-hidden rounded-2xl border-2 text-left transition disabled:opacity-60',
                        )}
                      >
                        <span className="flex items-center justify-center bg-page/60 py-4" aria-hidden>
                          <span className="-rotate-6">
                            <PlayingCard
                              code="Ah"
                              size="sm"
                              dealDelay={0}
                              cardThemeOverride={theme}
                            />
                          </span>
                          <span className="-ml-3 rotate-6">
                            <PlayingCard
                              code="Ks"
                              size="sm"
                              dealDelay={0}
                              cardThemeOverride={theme}
                            />
                          </span>
                        </span>
                        <span className="flex items-center justify-between gap-2 px-3 py-2.5">
                          <span className="text-sm font-semibold text-sidebar">{theme.name}</span>
                          {selected ? <SelectedCheck tone="inverse" /> : null}
                        </span>
                      </Button>
                    );
                  })
                }
              </ThemeRadioGroup>
              </SettingsSection>

              <SettingsSection
                title="Felt color"
                description="The table surface behind the action. Stack and winner badges keep their colors on every felt."
                saving={savingTableColor}
              >
              <div
                className="table-theme relative mt-5 overflow-hidden rounded-2xl border border-sidebar/10 bg-page/50 px-5 py-6 sm:px-8 sm:py-8"
                data-table-color={draftTableColorId}
              >
                <div
                  className="pointer-events-none absolute inset-0 opacity-60"
                  style={{
                    background:
                      'radial-gradient(ellipse 70% 55% at 50% 45%, rgb(var(--felt-mid) / 0.14), transparent 70%)',
                  }}
                  aria-hidden
                />
                <div className="relative flex flex-col items-center gap-4">
                  {draftTableLayout === 'v2' ? (
                    <div
                      className="felt-surface relative flex h-[7.5rem] w-full max-w-md flex-col items-center justify-between px-4 py-3 sm:h-36"
                      aria-hidden
                    >
                      <div className="flex w-full justify-center gap-2">
                        <span className="h-6 w-6 rounded-full bg-white/85" />
                        <span className="h-6 w-6 rounded-full bg-white/85" />
                        <span className="h-6 w-6 rounded-full bg-white/85" />
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="h-7 w-5 rounded-sm bg-white" />
                        <span className="h-7 w-5 rounded-sm bg-white" />
                        <span className="h-7 w-5 rounded-sm bg-white" />
                        <span className="h-7 w-5 rounded-sm bg-page" />
                        <span className="h-7 w-5 rounded-sm bg-page" />
                      </div>
                      <span className="font-display text-lg font-extrabold tabular-nums text-white">
                        72
                      </span>
                    </div>
                  ) : (
                    <div
                      className="felt-surface table-rim shadow-felt relative h-[7.5rem] w-full max-w-md rounded-[42%] border-[10px] sm:h-36 sm:border-[12px]"
                      aria-hidden
                    >
                      <div className="absolute inset-0 flex items-center justify-center gap-2">
                        <span
                          className="table-chrome-disc flex h-7 w-7 items-center justify-center rounded-full text-[10px] font-extrabold"
                          aria-hidden
                        >
                          D
                        </span>
                        <span
                          className="inline-flex h-6 w-6 items-center justify-center rounded-full border-2 text-[9px] font-bold"
                          style={{
                            backgroundColor: 'rgb(var(--table-chip-face))',
                            borderColor: 'rgb(var(--table-chip-rim))',
                            color: 'rgb(var(--table-chip-ink))',
                          }}
                          aria-hidden
                        >
                          25
                        </span>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span
                      className="table-stack-fill rounded-md px-3 py-1 text-center text-xs font-extrabold tabular-nums"
                      aria-hidden
                    >
                      1,200
                    </span>
                    <span
                      className="table-stack-winner rounded-md px-3 py-1 text-center text-xs font-extrabold"
                      aria-hidden
                    >
                      Winner
                    </span>
                  </div>
                  <p className="font-display text-sm font-bold tracking-tight text-sidebar">
                    {tableColorPreset(draftTableColorId).label}
                    {draftTableLayout === 'v2' ? ' · Stacked' : ''}
                  </p>
                </div>
              </div>

              <ThemeRadioGroup
                label="Felt color"
                className="mt-5 grid grid-cols-3 gap-2.5 sm:grid-cols-3 sm:gap-3"
                options={TABLE_COLOR_PRESETS.map((p) => p.id)}
                selected={draftTableColorId}
                onSelect={(id) => void saveTableColor(id)}
                disabled={savingTableColor}
              >
                {({ tabIndexFor }) =>
                  TABLE_COLOR_PRESETS.map((preset) => {
                  const selected = draftTableColorId === preset.id;
                  return (
                    <Button variant="unstyled"
                      key={preset.id}
                      type="button"
                      role="radio"
                      data-radio-value={preset.id}
                      tabIndex={tabIndexFor(preset.id)}
                      aria-checked={selected}
                      aria-label={preset.label}
                      disabled={savingTableColor}
                      onClick={() => void saveTableColor(preset.id)}
                      className={choiceCardClass(
                        selected,
                        'group relative flex flex-col items-center gap-2 rounded-xl border px-2 py-3 transition disabled:opacity-60 sm:px-3 sm:py-3.5',
                      )}
                    >
                      <span
                        className={`table-theme relative block w-full max-w-[5.5rem] transition-transform duration-200 group-hover:scale-[1.03] ${
                          selected ? 'scale-[1.03]' : ''
                        }`}
                        data-table-color={preset.id}
                        aria-hidden
                      >
                        <span className="felt-surface table-rim block h-10 w-full rounded-[42%] border-[5px] shadow-[inset_0_0_0_1.5px_rgb(var(--felt-rim-edge)/0.55),0_2px_8px_rgb(29_4_50/0.18)] sm:h-11 sm:border-[6px]" />
                        {selected ? (
                          <SelectedCheck tone="inverse" className="absolute -right-1 -top-1" />
                        ) : null}
                      </span>
                      <span className="text-center text-xs font-semibold leading-tight text-sidebar">
                        {preset.label}
                      </span>
                    </Button>
                  );
                })
                }
              </ThemeRadioGroup>
              </SettingsSection>

              <SettingsSection
                title="Table sounds"
                description="Deal, action, and win effects while you play."
                saving={savingSfxMuted}
              >
              <ThemeRadioGroup
                label="Table sounds"
                className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3"
                options={[false, true]}
                selected={draftSfxMuted}
                onSelect={(muted) => void saveSounds(muted)}
                disabled={savingSfxMuted}
              >
                {({ tabIndexFor }) =>
                (
                  [
                    {
                      muted: false,
                      label: 'On',
                      hint: 'Play table audio',
                    },
                    {
                      muted: true,
                      label: 'Muted',
                      hint: 'Silence table audio',
                    },
                  ] as const
                ).map((option) => {
                  const selected = draftSfxMuted === option.muted;
                  return (
                    <Button variant="unstyled"
                      key={option.label}
                      type="button"
                      role="radio"
                      data-radio-value={String(option.muted)}
                      tabIndex={tabIndexFor(option.muted)}
                      aria-checked={selected}
                      aria-label={`${option.label}, ${option.hint}`}
                      disabled={savingSfxMuted}
                      onClick={() => void saveSounds(option.muted)}
                      className={choiceCardClass(
                        selected,
                        'flex items-center justify-between gap-2 rounded-2xl border-2 px-3 py-3 text-left transition disabled:opacity-60',
                      )}
                    >
                      <span>
                        <span className="block text-sm font-semibold text-sidebar">
                          {option.label}
                        </span>
                        <span className="block text-xs text-muted">
                          {option.hint}
                        </span>
                      </span>
                      {selected ? <SelectedCheck tone="inverse" /> : null}
                    </Button>
                  );
                })
                }
              </ThemeRadioGroup>
              </SettingsSection>

              {canUseStreamingMode(profile.username) ? (
                <SettingsSection
                  title="Streaming mode"
                  description="Deals more premium hands, flush draws, and coolers on your private tables and offline games. Public matches and contests keep a fair deck."
                  saving={savingStreaming}
                >
                  <ThemeRadioGroup
                    label="Streaming mode"
                    className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3"
                    options={[false, true]}
                    selected={draftStreaming}
                    onSelect={(next) => void saveStreaming(next)}
                    disabled={savingStreaming}
                  >
                    {({ tabIndexFor }) =>
                      (
                        [
                          { on: false, label: 'Off', hint: 'Fair shuffle' },
                          { on: true, label: 'On', hint: 'More exciting hands' },
                        ] as const
                      ).map((option) => {
                        const selected = draftStreaming === option.on;
                        return (
                          <Button variant="unstyled"
                            key={option.label}
                            type="button"
                            role="radio"
                            data-radio-value={String(option.on)}
                            tabIndex={tabIndexFor(option.on)}
                            aria-checked={selected}
                            aria-label={`${option.label}, ${option.hint}`}
                            disabled={savingStreaming}
                            onClick={() => void saveStreaming(option.on)}
                            className={choiceCardClass(
                              selected,
                              'flex items-center justify-between gap-2 rounded-2xl border-2 px-3 py-3 text-left transition disabled:opacity-60',
                            )}
                          >
                            <span>
                              <span className="block text-sm font-semibold text-sidebar">
                                {option.label}
                              </span>
                              <span className="block text-xs text-muted">{option.hint}</span>
                            </span>
                            {selected ? <SelectedCheck tone="inverse" /> : null}
                          </Button>
                        );
                      })
                    }
                  </ThemeRadioGroup>
                </SettingsSection>
              ) : null}
            </div>
          ) : tab === 'shortcuts' ? (
            <section
              role="tabpanel"
              id="profile-panel-shortcuts"
              aria-labelledby="profile-tab-shortcuts"
              className="rounded-2xl border border-line bg-panel p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
                <div className="min-w-0">
                  <h3 className="font-display text-lg font-bold text-primary">Keyboard shortcuts</h3>
                  <p className="mt-1 max-w-lg text-sm text-muted">
                    Remap table hotkeys for actions, voice, chat, and more.
                  </p>
                </div>
                {savingKeyboardShortcuts ? (
                  <p className="text-xs font-medium text-muted" role="status">
                    Saving…
                  </p>
                ) : null}
              </div>

              <KeyboardShortcutsEditor
                value={draftKeyboardShortcuts}
                disabled={savingKeyboardShortcuts}
                onChange={(next) => void saveKeyboardShortcutsPref(next)}
              />
            </section>
          ) : tab === 'notifications' ? (
            <section
              role="tabpanel"
              id="profile-panel-notifications"
              aria-labelledby="profile-tab-notifications"
              className="rounded-2xl border border-line bg-panel p-5 sm:p-6"
            >
              <h3 className="font-display text-lg font-bold text-primary">Notifications</h3>
              <p className="mt-1 max-w-xl text-sm text-muted">
                Choose what lands in your notification center and what arrives as a browser push on this device.
              </p>
              <div className="mt-3">
                <NotificationSettings />
              </div>
            </section>
          ) : tab === 'contests' ? (
            <section
              role="tabpanel"
              id="profile-panel-contests"
              aria-labelledby="profile-tab-contests"
              className="flex flex-col gap-5"
            >
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="rounded-2xl border border-line bg-panel p-4">
                  <p className="text-sm font-medium text-muted">Contests played</p>
                  <p className="mt-1 font-display text-3xl font-bold tabular-nums text-primary">
                    {contestStats.played}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    Since{' '}
                    {new Date(profile.createdAt).toLocaleDateString(undefined, {
                      month: 'short',
                      year: 'numeric',
                    })}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-panel p-4">
                  <p className="text-sm font-medium text-muted">Best finish</p>
                  <p className="mt-1 font-display text-3xl font-bold tabular-nums text-primary">
                    {contestStats.best == null ? '—' : `#${contestStats.best}`}
                  </p>
                  <p className="mt-1 text-sm text-muted">
                    {contestStats.best == null ? 'No placement yet' : 'Lowest place so far'}
                  </p>
                </div>
                <div className="rounded-2xl border border-line bg-panel p-4">
                  <p className="text-sm font-medium text-muted">Whuffies from contests</p>
                  <p className="mt-1 font-display text-3xl font-bold tabular-nums text-primary">
                    {contestStats.whuffies > 0 ? `+${contestStats.whuffies.toLocaleString()}` : '0'}
                  </p>
                  <p className="mt-1 text-sm text-muted">From completed contests</p>
                </div>
              </div>

              <h3 className="font-display text-base font-bold text-primary">
                History · {contestHistory.length}
              </h3>

              {contestHistory.length === 0 ? (
                <div className="flex flex-col items-start gap-3 rounded-2xl border border-dashed border-line bg-panel p-6 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-base font-bold text-primary">
                      No completed contests yet
                    </p>
                    <p className="mt-1 text-sm text-muted">Join or host one from Contests.</p>
                  </div>
                  <Button href="/contests" variant="primary" size="sm">
                    Browse contests
                  </Button>
                </div>
              ) : (
                <ul className="flex flex-col gap-3">
                  {contestHistory.map((row) => {
                    const when = new Date(row.playedAt).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    });
                    return (
                      <li
                        key={row.contest.id}
                        className="flex flex-wrap items-center gap-4 rounded-2xl border border-line bg-panel p-4"
                      >
                        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-soft font-display text-xl font-bold text-primary">
                          {placeLabel(row.place)}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-base font-bold text-primary">
                            {row.contest.name}
                          </span>
                          <span className="mt-0.5 block text-sm text-muted">
                            {when} · {contestModeLabel(row.contest.mode)} ·{' '}
                            {row.contest.entrants.length} players
                          </span>
                        </span>
                        {row.prizeWhuffies > 0 ? (
                          <MoneyAmount
                            amount={row.prizeWhuffies}
                            showWhuffies
                            prefix="+"
                            className="text-sm font-bold text-brass"
                          />
                        ) : (
                          <span className="text-sm text-muted">No prize</span>
                        )}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            enterMobileFullscreen();
                            router.push(`/contest/${row.contest.id}`);
                          }}
                        >
                          View results
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          ) : (
            <section
              role="tabpanel"
              id="profile-panel-friends"
              aria-labelledby="profile-tab-friends"
              className="flex flex-col gap-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="font-display text-lg font-bold text-primary">
                  Friends · {friendCount}
                </h3>
                <Button href="/friends" variant="ghost" size="sm">
                  Manage on Friends page
                </Button>
              </div>
              <FriendsPanel
                variant="embedded"
                disabled={!signedIn}
                onFriendCountChange={setFriendCount}
                onNavigateTable={(tableId, inviteCode) => {
                  enterMobileFullscreen();
                  router.push(`/table/${tableId}?invite=${inviteCode}`);
                }}
                onNavigateContest={(contestId) => {
                  enterMobileFullscreen();
                  router.push(`/contest/${contestId}`);
                }}
                onNavigateLudo={(ludoId, inviteCode) => {
                  enterMobileFullscreen();
                  router.push(`/ludo/${ludoId}?invite=${inviteCode}`);
                }}
                onNavigateSnakes={(snakesId, inviteCode) => {
                  enterMobileFullscreen();
                  router.push(`/snakes/${snakesId}?invite=${inviteCode}`);
                }}
                onNavigateMemory={(memoryId, inviteCode) => {
                  enterMobileFullscreen();
                  router.push(`/memory/${memoryId}?invite=${inviteCode}`);
                }}
                onNavigateCourtpiece={(courtpieceId, inviteCode) => {
                  enterMobileFullscreen();
                  router.push(`/court-piece/${courtpieceId}?invite=${inviteCode}`);
                }}
              />
            </section>
          )}
        </div>
      ) : null}
    </LobbyPageShell>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<LoadingScreen label="Loading…" />}>
      <ProfilePageInner />
    </Suspense>
  );
}
