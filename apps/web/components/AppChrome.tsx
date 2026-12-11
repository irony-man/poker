'use client';

import { usePathname, useRouter, useSelectedLayoutSegment } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState, type ReactNode } from 'react';
import { LobbySidebar, LobbySidebarSkeleton } from '@/components/LobbySidebar';
import { LobbyBottomNav, LobbyBottomNavSkeleton } from '@/components/LobbyBottomNav';
import { MobileAppBar } from '@/components/MobileShell';
import { OnlineFriendsProvider } from '@/components/OnlineFriends';
import {
  clearStoredSession,
  readStoredSession,
} from '@/lib/session';
import { useSession } from '@/lib/store';
import { fetchMe, fetchPublicSite, logout as apiLogout } from '@/lib/api';
import { saveAvatarId } from '@/lib/avatars';
import { saveTableColorId } from '@/lib/tableColors';
import { setSfxMuted } from '@/lib/audio';
import { saveKeyboardShortcuts } from '@/lib/keyboardShortcuts';
import { loadSavedTableLayout, saveTableLayout } from '@/lib/tableLayoutPref';
import { applyUiTheme, configureUiLooks, loadSavedUiTheme, saveUiTheme } from '@/lib/uiTheme';
import { attachPlayFullscreen, attachRecapFullscreen } from '@/lib/mobileFullscreen';
import { ConfirmProvider } from '@/components/ConfirmPopover';
import { AvatarPresetsLoader } from '@/components/AvatarPresetsLoader';
import { CardThemesLoader } from '@/components/CardThemesLoader';
import { saveCardThemeId } from '@/lib/cardThemePref';
import { SiteAnnouncementBanner } from '@/components/SiteAnnouncement';
import { SiteLegalFooter } from '@/components/SiteLegalFooter';
import { SkipLink } from '@/components/SkipLink';
import { BotChatFab } from '@/components/BotChatFab';
import { ToastViewport } from '@/components/ToastViewport';
import { useSessionSocket } from '@/lib/ws';
import { useNotifications } from '@/lib/notifications';
import { useDms } from '@/lib/dmsStore';
import { getPushState, registerServiceWorker, requestNotificationPermissionOnLoad } from '@/lib/push';
import { syncAdminPreviewCookie } from '@/lib/adminPreviewCookie';

/** App shell: lobby sidebar + main, or immersive play with no chrome. */
export function AppChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const layoutSegment = useSelectedLayoutSegment();
  const router = useRouter();
  const tablePlay =
    pathname.startsWith('/table/') ||
    pathname === '/offline' ||
    (pathname.startsWith('/ludo/') && pathname !== '/ludo') ||
    (pathname.startsWith('/snakes/') && pathname !== '/snakes') ||
    (pathname.startsWith('/memory/') && pathname !== '/memory') ||
    (pathname.startsWith('/courtpiece/') && pathname !== '/courtpiece') ||
    (pathname.startsWith('/court-piece/') && pathname !== '/court-piece') ||
    (pathname.startsWith('/gadha-ladan/') && pathname !== '/gadha-ladan') ||
    pathname.startsWith('/teen-patti/play');
  const isRecap =
    pathname === '/recap' ||
    pathname.startsWith('/recap/') ||
    /\/u\/[^/]+\/recap(\/|$)/.test(pathname);
  /** Full-bleed play / story — contest lobby uses sidebar + scrollable main like other tools. */
  const immersive = tablePlay || isRecap;
  // On the admin subdomain the URL is `/` (rewritten to /admin), so check the rendered segment too.
  const isAdminRoute =
    layoutSegment === 'admin' || pathname === '/admin' || pathname.startsWith('/admin/');
  const isAuthRoute =
    pathname === '/sign-in' ||
    pathname.startsWith('/sign-in/') ||
    pathname === '/sign-up' ||
    pathname.startsWith('/sign-up/');
  const isHome = pathname === '/' && !isAdminRoute;
  const isBotChat = pathname === '/chat';

  useEffect(() => {
    if (!tablePlay) return;
    return attachPlayFullscreen();
  }, [tablePlay]);

  useEffect(() => {
    if (!isRecap) return;
    return attachRecapFullscreen();
  }, [isRecap]);

  const setSession = useSession((s) => s.setSession);
  const clearSession = useSession((s) => s.clearSession);
  const setChipBalance = useSession((s) => s.setChipBalance);
  const setWhuffieBalance = useSession((s) => s.setWhuffieBalance);
  const setCardThemeId = useSession((s) => s.setCardThemeId);
  const setAvatarId = useSession((s) => s.setAvatarId);
  const setAvatarUrl = useSession((s) => s.setAvatarUrl);
  const setIsAdminFlag = useSession((s) => s.setIsAdmin);
  const setIsSuperAdminFlag = useSession((s) => s.setIsSuperAdmin);
  const setStreamingMode = useSession((s) => s.setStreamingMode);
  const sessionName = useSession((s) => s.name);
  const sessionToken = useSession((s) => s.sessionToken);
  const [signedIn, setSignedIn] = useState(() => {
    if (typeof window === 'undefined') return false;
    return !!readStoredSession();
  });
  const [displayName, setDisplayName] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return readStoredSession()?.name ?? null;
  });
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);

  useSessionSocket();

  // Notifications: register SW (no permission prompt here), load history + push state.
  useEffect(() => {
    if (!sessionToken) {
      useNotifications.getState().reset();
      useDms.getState().reset();
      return;
    }
    void registerServiceWorker();
    void useNotifications.getState().fetchInitial(sessionToken);
    void useNotifications.getState().loadPreferences(sessionToken);
    void getPushState().then((s) => useNotifications.getState().setPushState(s));
  }, [sessionToken]);

  // Ask notification access on first site open in this tab session.
  useEffect(() => {
    void requestNotificationPermissionOnLoad();
  }, []);

  useEffect(() => {
    const stored = readStoredSession();
    if (!stored) {
      setSignedIn(false);
      setDisplayName(null);
      return;
    }
    setSession({
      userId: stored.userId,
      username: stored.username,
      name: stored.name,
      ticket: stored.ticket,
      sessionToken: stored.sessionToken,
      ...(stored.avatarId != null ? { avatarId: stored.avatarId } : {}),
    });
    setSignedIn(true);
    setDisplayName(stored.name);
  }, [setSession]);

  useEffect(() => {
    if (sessionName && sessionToken) {
      setDisplayName(sessionName);
      setSignedIn(true);
    } else if (!sessionToken) {
      setDisplayName(null);
      setSignedIn(false);
    }
  }, [sessionName, sessionToken]);

  useEffect(() => {
    applyUiTheme(loadSavedUiTheme());
    saveTableLayout(loadSavedTableLayout());
    void fetchPublicSite()
      .then((site) => configureUiLooks(site.uiLooks))
      .catch(() => {
        /* keep cached look visibility */
      });
  }, []);

  useEffect(() => {
    if (!sessionToken) {
      setChipBalance(null);
      setWhuffieBalance(null);
      setCardThemeId(null);
      setAvatarId(null);
      setAvatarUrl(null);
      setIsAdmin(false);
      setIsAdminFlag(false);
      setIsSuperAdmin(false);
      setIsSuperAdminFlag(false);
      setStreamingMode(false);
      syncAdminPreviewCookie(null, false);
      return;
    }
    let cancelled = false;
    void fetchMe(sessionToken, { silent: true })
      .then((me) => {
        if (cancelled) return;
        setChipBalance(me.chipBalance);
        setWhuffieBalance(me.whuffieBalance);
        const admin = Boolean(me.isAdmin);
        const superAdmin = Boolean(me.isSuperAdmin);
        setIsAdmin(admin);
        setIsAdminFlag(admin);
        setIsSuperAdmin(superAdmin);
        setIsSuperAdminFlag(superAdmin);
        syncAdminPreviewCookie(sessionToken, superAdmin);
        setAvatarId(me.avatarId);
        saveAvatarId(me.avatarId);
        setAvatarUrl(me.avatarUrl);
        saveTableColorId(me.tableColorId);
        setCardThemeId(me.cardThemeId);
        saveCardThemeId(me.cardThemeId);
        saveUiTheme(me.uiTheme);
        saveTableLayout(me.tableLayout);
        setSfxMuted(me.sfxMuted);
        setStreamingMode(me.streamingMode === true);
        saveKeyboardShortcuts(me.keyboardShortcuts);
      })
      .catch(() => {
        /* ignore — balance shown when available */
      });
    return () => {
      cancelled = true;
    };
  }, [
    sessionToken,
    setAvatarId,
    setAvatarUrl,
    setCardThemeId,
    setChipBalance,
    setIsAdminFlag,
    setStreamingMode,
    setWhuffieBalance,
  ]);

  const onLogout = useCallback(async () => {
    const token = sessionToken ?? readStoredSession()?.sessionToken;
    if (token) {
      try {
        await apiLogout(token);
      } catch {
        /* ignore */
      }
    }
    clearStoredSession();
    clearSession();
    setSignedIn(false);
    setDisplayName(null);
    setIsAdmin(false);
    setIsSuperAdmin(false);
    syncAdminPreviewCookie(null, false);
    router.push('/sign-in');
  }, [sessionToken, clearSession, router]);

  if (immersive) {
    return (
      <ConfirmProvider>
        <OnlineFriendsProvider signedIn={signedIn}>
          <div
            className={`h-full min-h-0 w-full flex-1 ${
              tablePlay ? 'overflow-hidden' : 'overflow-y-auto'
            }`}
          >
            <SkipLink />
            <main
              id="main-content"
              className={`play-shell relative flex w-full flex-col overflow-hidden px-0 py-0 ${
                tablePlay ? 'h-full min-h-0' : 'min-h-full'
              }`}
            >
              {children}
            </main>
            {tablePlay ? null : <SiteLegalFooter inset />}
          </div>
          <ToastViewport />
        </OnlineFriendsProvider>
      </ConfirmProvider>
    );
  }

  if (isAuthRoute) {
    return (
      <ConfirmProvider>
        <AvatarPresetsLoader />
        <CardThemesLoader />
        <OnlineFriendsProvider signedIn={signedIn}>
          <div className="h-full min-h-0 w-full flex-1 overflow-y-auto">
            <SkipLink />
            <main id="main-content" className="min-h-full w-full">
              {children}
            </main>
          </div>
          <ToastViewport />
        </OnlineFriendsProvider>
      </ConfirmProvider>
    );
  }

  if (isAdminRoute) {
    return (
      <ConfirmProvider>
        <CardThemesLoader />
        <OnlineFriendsProvider signedIn={signedIn}>
          <div className="lobby-shell">
            {children}
            <BotChatFab />
            <ToastViewport />
          </div>
        </OnlineFriendsProvider>
      </ConfirmProvider>
    );
  }

  return (
    <ConfirmProvider>
      <AvatarPresetsLoader />
      <CardThemesLoader />
      <OnlineFriendsProvider signedIn={signedIn}>
        <div className="lobby-shell">
          <SkipLink />
          <Suspense fallback={<LobbySidebarSkeleton />}>
            <LobbySidebar
              signedIn={signedIn}
              displayName={displayName}
              onLogout={() => void onLogout()}
              isAdmin={isAdmin}
              isSuperAdmin={isSuperAdmin}
            />
          </Suspense>

          <div className="lobby-main lobby-main-fill">
            <MobileAppBar
              signedIn={signedIn}
              displayName={displayName}
              onLogout={() => void onLogout()}
            />

            <main
              id="main-content"
              className={
                isBotChat
                  ? 'flex min-h-0 flex-1 flex-col overflow-hidden p-0'
                  : // Redesign main gutter: 16px on phones, 32px × 40px from tablet up.
                    `flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-contain px-4 pb-4 pt-4 md:px-10 md:pt-8 ${
                      isHome ? 'xl:px-12' : ''
                    }`
              }
            >
              {!isBotChat ? <SiteAnnouncementBanner /> : null}
              {/* Same max width as Home for every lobby page. */}
              <div className={isBotChat ? 'flex min-h-0 flex-1 flex-col' : 'lobby-content flex-1'}>
                {children}
                {isBotChat ? null : <SiteLegalFooter />}
              </div>
              {isBotChat ? <SiteLegalFooter /> : null}
            </main>

            <Suspense fallback={<LobbyBottomNavSkeleton />}>
              <LobbyBottomNav />
            </Suspense>
          </div>
          <BotChatFab />
          <ToastViewport />
        </div>
      </OnlineFriendsProvider>
    </ConfirmProvider>
  );
}
