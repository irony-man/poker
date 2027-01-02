'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { AccountRecoveryCard } from '@/components/AccountRecoveryCard';
import { AvatarPicker } from '@/components/PlayerAvatar';
import { AccountHeader } from '@/features/account/AccountHeader';
import { AccountOverview } from '@/features/account/AccountOverview';
import { FriendsPanel } from '@/components/FriendsPanel';
import { useOnlineFriends } from '@/components/OnlineFriends';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import {
  fetchMe,
  fetchMyHandStats,
  fetchWeeklyRank,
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
  clampTableColorId,
  saveTableColorId,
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
import { parseWalletCurrency } from '@/lib/walletTrail';
import { ProfileWalletTab } from '@/features/profile/ProfileWalletTab';
import { ProfileHandsTab } from '@/features/profile/ProfileHandsTab';
import { ProfileTablesTab } from '@/features/profile/ProfileTablesTab';
import { ProfileContestsTab } from '@/features/profile/ProfileContestsTab';
import { ProfileThemeTab } from '@/features/profile/ProfileThemeTab';
import { loadSavedShowWinModal, saveShowWinModal } from '@/lib/winModalPref';
import { DEFAULT_CARD_THEME_ID } from '@/lib/cardFaceTheme';
import { loadSavedCardThemeId, saveCardThemeId } from '@/lib/cardThemePref';
import {
  getConfiguredCardThemes,
  subscribeCardThemes,
} from '@/lib/cardThemesRegistry';
import { Button } from '@/components/ui/Button';
import { ProfileSubNav, type ProfileSubNavTab } from '@/components/ProfileSubNav';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { NotificationSettings } from '@/components/NotificationBell';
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
  | 'notifications'
  | 'account';

type ContestMatchRow = {
  contest: ContestView;
  place: number | null;
  prizeWhuffies: number;
  prizeChips: number;
  playedAt: number;
};

function parseProfileTab(raw: string | null): ProfileTab {
  if (
    raw === 'wallet' ||
    raw === 'friends' ||
    raw === 'contests' ||
    raw === 'theme' ||
    raw === 'shortcuts' ||
    raw === 'hands' ||
    raw === 'tables' ||
    raw === 'notifications' ||
    raw === 'account'
  ) {
    return raw;
  }
  return 'overview';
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
  const [winRate, setWinRate] = useState<string | null>(null);
  const [weeklyRank, setWeeklyRank] = useState<number | null>(null);
  const [contests, setContests] = useState<ContestView[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  useToastOnMessage(error);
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
  const [draftShowWinModal, setDraftShowWinModal] = useState(loadSavedShowWinModal);
  const [savingShowWinModal, setSavingShowWinModal] = useState(false);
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
      const [me, mine, stats, rank] = await Promise.all([
        fetchMe(token, { silent: true }),
        listMyContests({ sessionToken: token, silent: true }).catch(() => null),
        fetchMyHandStats(token).catch(() => null),
        fetchWeeklyRank(token).catch(() => null),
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
      setDraftShowWinModal(me.showWinModal !== false);
      saveShowWinModal(me.showWinModal !== false);
      setDraftStreaming(me.streamingMode === true);
      setStreamingMode(me.streamingMode === true);
      const shortcuts = clampKeyboardShortcuts(me.keyboardShortcuts ?? {});
      setDraftKeyboardShortcuts(shortcuts);
      saveKeyboardShortcuts(shortcuts);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      setContests(mine?.contests ?? []);
      if (stats && stats.handsPlayed > 0) {
        setWinRate(`${Math.round((stats.handsWon / stats.handsPlayed) * 100)}%`);
      } else {
        setWinRate('—');
      }
      setWeeklyRank(rank?.rank ?? null);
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
          prizeChips: placement?.prizeChips ?? 0,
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
      chips: contestHistory.reduce((sum, row) => sum + row.prizeChips, 0),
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
      const me = await updateMe(token, { avatarId: draftAvatarId, avatarUrl: null }, { silent: true });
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
      }, { silent: true });
      const putRes = await fetch(uploadUrl, {
        method: 'PUT',
        body: blob,
        headers: { 'Content-Type': contentType },
      });
      if (!putRes.ok) throw new Error('Upload failed');
      const me = await updateMe(token, { avatarUrl: publicUrl }, { silent: true });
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
      const me = await updateMe(token, { cardThemeId: trimmed }, { silent: true });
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
      const me = await updateMe(token, { tableColorId: clamped }, { silent: true });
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
      const me = await updateMe(token, { uiTheme: clamped }, { silent: true });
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
      const me = await updateMe(token, { tableLayout: clamped }, { silent: true });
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
      const me = await updateMe(token, { sfxMuted: nextMuted }, { silent: true });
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

  const saveWinModal = async (next: boolean) => {
    if (!token || !profile || savingShowWinModal) return;
    const previous = draftShowWinModal;
    setDraftShowWinModal(next);
    saveShowWinModal(next);
    if (next === (profile.showWinModal !== false)) return;
    setSavingShowWinModal(true);
    setError(null);
    try {
      const me = await updateMe(token, { showWinModal: next }, { silent: true });
      setProfile(me);
      setChipBalance(me.chipBalance);
      setWhuffieBalance(me.whuffieBalance);
      setFriendCount(me.friendCount ?? 0);
      const saved = me.showWinModal !== false;
      setDraftShowWinModal(saved);
      saveShowWinModal(saved);
    } catch (err) {
      setDraftShowWinModal(previous);
      saveShowWinModal(previous);
      setError(err instanceof Error ? err.message : 'Could not update hand result popup');
    } finally {
      setSavingShowWinModal(false);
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
      const me = await updateMe(token, { streamingMode: next }, { silent: true });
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
      const me = await updateMe(token, { keyboardShortcuts: clamped }, { silent: true });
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
      const me = await updateMe(token, { equippedBadgeId: nextBadgeId }, { silent: true });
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
    return <PageSkeleton variant="profile" label="Loading…" />;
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
      {loading && !profile ? <PageSkeleton variant="profile" /> : null}

      {error && !profile && !loading ? (
        <p className="mb-4 text-sm text-muted">Could not load your profile.</p>
      ) : null}

      {profile ? (
        <div className="flex w-full flex-col gap-5 sm:gap-6">
          <AccountHeader
            profile={profile}
            joined={joined}
            friendCount={friendCount}
            winRate={winRate}
            weeklyRank={weeklyRank}
            tab={tab as ProfileSubNavTab}
            onEdit={openAvatarEditor}
            onFriends={() => selectTab('friends')}
            onWallet={(currency) => selectTab('wallet', currency)}
            tabs={
              <ProfileSubNav
                selected={tab as ProfileSubNavTab}
                onSelect={(next) => selectTab(next as ProfileTab)}
                themeNew={themeNew}
                pendingFriends={pendingCount}
              />
            }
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
                  whuffieBalance={profile.whuffieBalance}
                  featuredTrophyIds={profile.featuredTrophyIds ?? null}
                  onFeaturedTrophies={(ids) =>
                    setProfile((prev) => (prev ? { ...prev, featuredTrophyIds: ids } : prev))
                  }
                  onOpen={(next, currency) => selectTab(next, currency)}
                />
              ) : null}
            </div>
          ) : tab === 'account' ? (
            <section
              role="tabpanel"
              id="profile-panel-account"
              className="flex flex-col gap-5"
            >
              {token ? (
                <AccountRecoveryCard
                  profile={profile}
                  sessionToken={token}
                  onProfile={setProfile}
                  onSignOut={() => void handleSignOut()}
                  signingOut={signingOut}
                />
              ) : null}
            </section>
          ) : tab === 'tables' ? (
            <section
              role="tabpanel"
              id="profile-panel-tables"
              aria-labelledby="profile-tab-tables"
              className="bg-transparent p-0"
            >
              {token ? <ProfileTablesTab sessionToken={token} /> : null}
            </section>
          ) : tab === 'wallet' ? (
            <section
              role="tabpanel"
              id="profile-panel-wallet"
              aria-labelledby="profile-tab-wallet"
              className="min-w-0"
            >
              {token ? (
                <ProfileWalletTab
                  sessionToken={token}
                  chipBalance={profile.chipBalance}
                  whuffieBalance={profile.whuffieBalance}
                  initialCurrency={walletCurrency}
                  onCurrencyChange={(currency) => selectTab('wallet', currency)}
                  onChipBalance={(balance) =>
                    setProfile((prev) => (prev ? { ...prev, chipBalance: balance } : prev))
                  }
                />
              ) : null}
            </section>
          ) : tab === 'hands' ? (
            <div
              role="tabpanel"
              id="profile-panel-hands"
              aria-labelledby="profile-tab-hands"
            >
              {token ? (
                <ProfileHandsTab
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
            >
              <ProfileThemeTab
                uiLooks={uiLooks}
                draftUiTheme={draftUiTheme}
                savingUiTheme={savingUiTheme}
                onLook={(id) => void saveLook(id)}
                draftTableLayout={draftTableLayout}
                savingTableLayout={savingTableLayout}
                onLayout={(id) => void saveLayout(id)}
                draftTableColorId={draftTableColorId}
                savingTableColor={savingTableColor}
                onColor={(id) => void saveTableColor(id)}
                publishedCardThemes={publishedCardThemes}
                draftCardThemeId={draftCardThemeId || loadSavedCardThemeId()}
                savingCardTheme={savingCardTheme}
                onCardTheme={(id) => void saveCardTheme(id)}
                draftShowWinModal={draftShowWinModal}
                savingShowWinModal={savingShowWinModal}
                onShowWinModal={(on) => void saveWinModal(on)}
                draftSfxMuted={draftSfxMuted}
                savingSfxMuted={savingSfxMuted}
                onSounds={(muted) => void saveSounds(muted)}
                draftStreaming={draftStreaming}
                savingStreaming={savingStreaming}
                onStreaming={(on) => void saveStreaming(on)}
                username={profile.username}
                avatarId={profile.avatarId}
                avatarUrl={profile.avatarUrl}
                userId={profile.id}
              />
            </div>
          ) : tab === 'shortcuts' ? (
            <section
              role="tabpanel"
              id="profile-panel-shortcuts"
              aria-labelledby="profile-tab-shortcuts"
            >
              {savingKeyboardShortcuts ? (
                <p className="mb-3 text-xs font-medium text-muted" role="status">
                  Saving…
                </p>
              ) : null}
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
              className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm sm:p-6"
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
            >
              <ProfileContestsTab
                userId={profile.id}
                history={contestHistory}
                contests={contests}
                stats={contestStats}
              />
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
    <Suspense fallback={<PageSkeleton variant="profile" label="Loading…" />}>
      <ProfilePageInner />
    </Suspense>
  );
}
