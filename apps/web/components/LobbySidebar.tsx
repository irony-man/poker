'use client';
import { Button } from '@/components/ui/Button';
import { NotificationBell } from '@/components/NotificationBell';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { isGameVisible, type LobbyNavId } from '@poker/protocol';
import { adminHomeHref, taskTrackerHref } from '@/lib/adminHost';
import { imageAssetUrl } from '@/lib/assets';
import { authHref } from '@/lib/authRedirect';
import { loadSavedAvatarId } from '@/lib/avatars';
import { ChipsImage, CurrencyIcon } from '@/components/CurrencyIcon';
import { LegalLinks } from '@/components/LegalLinks';
import { NewBadge } from '@/components/NewBadge';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { useOnlineFriends } from '@/components/OnlineFriends';
import { ShellIcon, type ShellIconName } from '@/components/ShellIcon';
import { fetchPublicBotGroups } from '@/lib/api';
import { formatCompactAmount, formatMoneyLabel } from '@/lib/currency';
import {
  groupedLobbyNav,
  hotOfflineSoloHref,
  isCourtPieceNavActive,
  isHotOfflineNavActive,
  isLobbyNavActive,
} from '@/lib/lobbyNav';
import { GamepadIcon } from '@/components/games/GamepadIcon';
import { adminTestingLinks, canShowTestingPages, isAdminTestingLinkActive } from '@/lib/adminTestingNav';
import { useGameCatalog, useLobbyNav } from '@/lib/useLobbyNav';
import { useHydratedSearchParams } from '@/lib/useHydratedSearchParams';
import { sidebarLabel } from '@/lib/siteChrome';
import { useSession } from '@/lib/store';
import { cn } from '@/lib/cn';
import { useDms } from '@/lib/dmsStore';
import { useActiveCrewTables } from '@/lib/useActiveCrewTables';

/** Sidebar copy + icon per lobby item (labels are sentence case in the redesign). */
export const SIDEBAR_NAV_META: Record<LobbyNavId, { label: string; icon: ShellIconName }> = {
  host: { label: 'Private Tables', icon: 'host' },
  join: { label: 'Join with code', icon: 'join' },
  public: { label: 'Public tables', icon: 'public' },
  solo: { label: 'You vs bots', icon: 'offline' },
  contests: { label: 'Contests', icon: 'contests' },
  friends: { label: 'Friends', icon: 'friends' },
  crew: { label: 'Crew', icon: 'crew' },
  messages: { label: 'Messages', icon: 'chat' },
  chat: { label: 'Chat', icon: 'chat' },
  games: { label: 'Games', icon: 'cards' },
  analysis: { label: 'Analysis', icon: 'analysis' },
  learn: { label: 'Learn poker', icon: 'help' },
};

function navItemClass(active: boolean, extra?: string) {
  return cn('nav-sidebar-item', active && 'nav-sidebar-item-active', extra);
}

/** Placeholder rows while search params suspend. */
const SIDEBAR_SKELETON_GROUPS: { id: string; labels: string[] }[] = [
  { id: 'play', labels: ['w-2/3', 'w-3/5', 'w-1/2', 'w-3/5', 'w-2/5'] },
  { id: 'compete', labels: ['w-1/2'] },
  { id: 'social', labels: ['w-2/5', 'w-1/2'] },
  { id: 'improve', labels: ['w-1/2', 'w-2/5'] },
];

/** Desktop lobby sidebar chrome while search params hydrate. */
export function LobbySidebarSkeleton() {
  return (
    <aside className="lobby-sidebar sidebar-rail" aria-busy="true" aria-label="Loading sidebar">
      <div className="flex shrink-0 items-center justify-between px-6 pb-1 pt-6" aria-hidden>
        <Link href="/" className="sidebar-brand" aria-label="POKR home">
          <Image
            src={imageAssetUrl('pokr-logo.webp')}
            alt="POKR"
            width={160}
            height={48}
            className="h-8 w-auto object-contain object-left"
            loading="eager"
          />
        </Link>
        <span className="sidebar-skel h-8 w-8 rounded-lg" />
      </div>

      <nav className="flex min-h-0 flex-1 flex-col overflow-hidden px-4 pb-2" aria-hidden>
        {SIDEBAR_SKELETON_GROUPS.map((group) => (
          <div key={group.id} className="flex flex-col gap-0.5 pt-3">
            <span className="sidebar-skel mx-3 mb-1.5 h-3 w-14 rounded-full" />
            <ul className="flex flex-col gap-0.5">
              {group.labels.map((labelW, i) => (
                <li key={i} className="flex min-h-10 items-center gap-3 rounded-[10px] px-3">
                  <span className="sidebar-skel h-5 w-5 shrink-0 rounded-md" />
                  <span className={cn('sidebar-skel h-4 rounded-full', labelW)} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="sidebar-footer" aria-hidden>
        <div className="sidebar-card gap-3">
          <div className="flex items-center gap-2.5">
            <span className="sidebar-skel h-10 w-10 shrink-0 rounded-full" />
            <span className="min-w-0 flex-1 space-y-2">
              <span className="sidebar-skel block h-3.5 w-24 rounded-full" />
              <span className="sidebar-skel block h-3 w-16 rounded-full" />
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <span className="sidebar-skel h-8 rounded-[10px]" />
            <span className="sidebar-skel h-8 rounded-[10px]" />
          </div>
        </div>
      </div>
    </aside>
  );
}

/** Desktop lobby sidebar: brand, grouped nav, profile chip with balances, footer. */
export function LobbySidebar({
  signedIn,
  displayName,
  onLogout,
  isAdmin = false,
  isSuperAdmin = false,
}: {
  signedIn: boolean;
  displayName: string | null;
  onLogout: () => void;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
}) {
  const pathname = usePathname();
  const trackerHref = taskTrackerHref();
  const searchParams = useHydratedSearchParams();
  const search = searchParams.toString();
  const userId = useSession((s) => s.userId);
  const username = useSession((s) => s.username);
  const chipBalance = useSession((s) => s.chipBalance);
  const whuffieBalance = useSession((s) => s.whuffieBalance);
  const sessionAvatarId = useSession((s) => s.avatarId);
  const avatarUrl = useSession((s) => s.avatarUrl);
  // Friends badge = incoming friend requests only (real social data); hidden at 0.
  const { incomingCount } = useOnlineFriends();
  const { tables: activeCrewTables } = useActiveCrewTables();
  const crewLive = signedIn && activeCrewTables.length > 0;
  const unreadMessages = useDms((s) =>
    s.conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
  );
  const lobbyNav = useLobbyNav();
  const gameCatalog = useGameCatalog();
  const courtPieceVisible = isGameVisible(gameCatalog, 'court-piece');
  const teenPattiVisible = isGameVisible(gameCatalog, 'teen-patti');
  const [savedAvatarId, setSavedAvatarId] = useState(0);
  const avatarId = sessionAvatarId ?? savedAvatarId;
  const [hotOfflineGroups, setHotOfflineGroups] = useState<{ id: string; name: string }[]>([]);
  const onOfflineRoute =
    pathname === '/solo' ||
    pathname.startsWith('/solo/') ||
    pathname === '/offline' ||
    pathname.startsWith('/offline/');
  const [offlineOpen, setOfflineOpen] = useState(onOfflineRoute);

  useEffect(() => {
    if (onOfflineRoute) setOfflineOpen(true);
  }, [onOfflineRoute]);

  useEffect(() => {
    if (!signedIn) return;
    setSavedAvatarId(loadSavedAvatarId());
  }, [signedIn, userId, pathname, chipBalance, sessionAvatarId]);

  useEffect(() => {
    let cancelled = false;
    void fetchPublicBotGroups().then((groups) => {
      if (cancelled) return;
      setHotOfflineGroups(
        groups.filter((g) => g.hotOfflineNav).map((g) => ({ id: g.id, name: g.name })),
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handle = (username ?? displayName ?? '').trim();

  const profileActive = pathname === '/profile' || pathname.startsWith('/profile/');
  const adminActive = pathname === '/admin' || pathname.startsWith('/admin/');
  const homeActive = isLobbyNavActive(pathname, '/');
  const courtPieceActive = isCourtPieceNavActive(pathname);
  const teenPattiActive = pathname === '/teen-patti' || pathname.startsWith('/teen-patti/');
  const navGroups = groupedLobbyNav(lobbyNav);
  const testingLinks = canShowTestingPages(isSuperAdmin) ? adminTestingLinks(lobbyNav, gameCatalog) : [];

  return (
    <aside className="lobby-sidebar sidebar-rail" aria-label="Sidebar">
      <div className="flex shrink-0 items-center justify-between px-6 pb-1 pt-6">
        <Link href="/" className="sidebar-brand" aria-label="POKR home">
          <Image
            src={imageAssetUrl('pokr-logo.webp')}
            alt="POKR"
            width={160}
            height={48}
            className="h-8 w-auto object-contain object-left"
            loading="eager"
          />
        </Link>
        {signedIn ? <NotificationBell panelAlign="left" /> : null}
      </div>

      <nav
        className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 pb-2"
        aria-label="Lobby"
      >
        {navGroups.map((group) => (
          <div key={group.id} className="flex flex-col gap-0.5 pt-3">
            <p className="sidebar-nav-kicker" id={`sidebar-group-${group.id}`}>
              {group.label}
            </p>
            <ul className="flex flex-col gap-0.5" aria-labelledby={`sidebar-group-${group.id}`}>
              {group.id === 'play' ? (
                <li>
                  <Link
                    href="/"
                    aria-current={homeActive ? 'page' : undefined}
                    className={navItemClass(homeActive)}
                  >
                    <ShellIcon name="home" />
                    <span className="flex-1">{sidebarLabel('home')}</span>
                  </Link>
                </li>
              ) : null}
              {group.items.map((t) => {
                const meta = SIDEBAR_NAV_META[t.id];
                const active = isLobbyNavActive(pathname, t.href, search);
                const isFriends = signedIn && t.id === 'friends';
                const isCrew = signedIn && t.id === 'crew';
                const isMessages = signedIn && t.id === 'messages';

                if (t.id === 'solo' && hotOfflineGroups.length > 0) {
                  return (
                    <li key={t.id}>
                      <div className="flex items-stretch gap-0.5">
                        <Link
                          href={t.href}
                          aria-current={active ? 'page' : undefined}
                          className={navItemClass(active, 'flex-1')}
                        >
                          <ShellIcon name={meta.icon} />
                          <span className="flex-1">{t.label}</span>
                        </Link>
                        <Button variant="iconOnChrome"
                          type="button"
                          onClick={() => setOfflineOpen((open) => !open)}
                          aria-expanded={offlineOpen}
                          aria-controls="sidebar-offline-groups"
                          aria-label={offlineOpen ? 'Collapse offline modes' : 'Expand offline modes'}
                          className="px-2"
                        >
                          <ShellIcon
                            name="chevron-down"
                            size={16}
                            className={cn('transition-transform', offlineOpen && 'rotate-180')}
                          />
                        </Button>
                      </div>
                      {offlineOpen ? (
                        <ul
                          id="sidebar-offline-groups"
                          className="ml-6 mt-0.5 flex flex-col gap-0.5 border-l border-on-chrome/15 pl-4"
                        >
                          {hotOfflineGroups.map((g) => {
                            const groupActive = isHotOfflineNavActive(pathname, g.id, search);
                            return (
                              <li key={g.id}>
                                <Link
                                  href={hotOfflineSoloHref(g.id)}
                                  aria-current={groupActive ? 'page' : undefined}
                                  className={navItemClass(groupActive, 'nav-sidebar-sub')}
                                >
                                  {g.name}
                                </Link>
                              </li>
                            );
                          })}
                        </ul>
                      ) : null}
                    </li>
                  );
                }

                return (
                  <li key={t.id}>
                    <Link
                      href={t.href}
                      aria-current={active ? 'page' : undefined}
                      className={navItemClass(active)}
                    >
                      {t.id === 'games' ? <GamepadIcon /> : <ShellIcon name={meta.icon} />}
                      <span className="flex-1">{t.label}</span>
                      {isFriends && incomingCount > 0 ? (
                        <span
                          className="badge-notify"
                          aria-label={`${incomingCount} pending friend request${incomingCount === 1 ? '' : 's'}`}
                        >
                          {incomingCount > 99 ? '99+' : incomingCount}
                        </span>
                      ) : null}
                      {isCrew && crewLive ? (
                        <span
                          className="crew-live-dot"
                          aria-label="Crew table live"
                          title="Crew table live"
                        />
                      ) : null}
                      {isMessages && unreadMessages > 0 ? (
                        <span
                          className="badge-nav-unread"
                          aria-label={`${unreadMessages} unread message${unreadMessages === 1 ? '' : 's'}`}
                        >
                          {unreadMessages > 99 ? '99+' : unreadMessages}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
              {group.id === 'play' && courtPieceVisible ? (
                <li>
                  <Link
                    href="/court-piece"
                    prefetch={false}
                    aria-current={courtPieceActive ? 'page' : undefined}
                    className={navItemClass(courtPieceActive)}
                  >
                    <ShellIcon name="cards" />
                    <span className="flex-1">Court Piece</span>
                  </Link>
                </li>
              ) : null}
              {group.id === 'play' && teenPattiVisible ? (
                <li>
                  <Link
                    href="/teen-patti"
                    prefetch={false}
                    aria-current={teenPattiActive ? 'page' : undefined}
                    className={navItemClass(teenPattiActive)}
                  >
                    <ShellIcon name="cards" />
                    <span className="flex-1">Teen Patti</span>
                    <NewBadge />
                  </Link>
                </li>
              ) : null}
            </ul>
          </div>
        ))}

        {testingLinks.length > 0 ? (
          <div className="flex flex-col gap-0.5 pt-3">
            <p className="sidebar-nav-kicker" id="sidebar-group-testing">
              Testing
            </p>
            <ul className="flex flex-col gap-0.5" aria-labelledby="sidebar-group-testing">
              {testingLinks.map((link) => {
                const active = isAdminTestingLinkActive(link, pathname, search);
                return (
                  <li key={link.id}>
                    <Link
                      href={link.href}
                      aria-current={active ? 'page' : undefined}
                      className={navItemClass(active)}
                      title={`${link.label} is hidden from players`}
                    >
                      {link.navId === 'games' || link.gameId ? (
                        <GamepadIcon />
                      ) : (
                        <ShellIcon name={link.icon} />
                      )}
                      <span className="flex-1">{link.label}</span>
                      <span className="text-[10px] font-bold uppercase tracking-wide text-brass">Test</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        {signedIn && isAdmin ? (
          <div className="flex flex-col gap-0.5 pt-3">
            <p className="sidebar-nav-kicker">Admin</p>
            <Link
              href={adminHomeHref()}
              aria-current={adminActive ? 'page' : undefined}
              className={cn('nav-sidebar-item text-brass hover:text-brass-light', adminActive && 'nav-sidebar-item-active')}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ShellIcon name="admin" />
              <span className="flex-1">Admin</span>
            </Link>
            {trackerHref ? (
              <Link
                href={trackerHref}
                className="nav-sidebar-item text-brass hover:text-brass-light"
                target="_blank"
                rel="noopener noreferrer"
              >
                <ShellIcon name="check" />
                <span className="flex-1">GETitDONE</span>
              </Link>
            ) : null}
          </div>
        ) : null}
      </nav>

      <div className="sidebar-footer">
        {signedIn ? (
          <>
            <div className={cn('sidebar-card', profileActive && 'sidebar-card-active')}>
              <div className="flex items-center gap-2.5">
                <Link
                  href="/profile"
                  className="group flex min-w-0 flex-1 items-center gap-2.5 rounded-lg"
                  title={handle ? `${handle} — Profile` : 'Profile'}
                  aria-label={handle ? `Open profile for ${handle}` : 'Open profile'}
                  aria-current={profileActive ? 'page' : undefined}
                >
                  <span className="relative shrink-0">
                    <PlayerAvatar
                      avatarId={avatarId}
                      avatarUrl={avatarUrl}
                      userId={userId}
                      size={40}
                      title={handle || 'Player'}
                    />
                    <span className="presence-dot" title="Online" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block min-w-0 truncate text-sm font-semibold leading-tight text-on-chrome">
                      {handle || 'Player'}
                    </span>
                    <span className="mt-0.5 block text-xs text-on-chrome/65 group-hover:text-on-chrome/85">
                      View profile
                    </span>
                  </span>
                </Link>
                <ShellIcon name="chevron-right" size={16} className="shrink-0 text-on-chrome/60" />
              </div>
              {/* Two equal pills; compact numbers (12.3K / 1.2M), full value in the tooltip. */}
              <Link
                href="/profile?tab=wallet"
                className="grid grid-cols-2 gap-2 rounded-[10px]"
                aria-label={`Open wallet: ${
                  chipBalance != null ? formatMoneyLabel(chipBalance) : '…'
                } chips, ${whuffieBalance != null ? formatMoneyLabel(whuffieBalance) : '…'} Whuffies`}
              >
                <span
                  className="wallet-cell"
                  title={chipBalance != null ? `${formatMoneyLabel(chipBalance)} chips` : 'Chips'}
                >
                  <ChipsImage className="!h-4 !w-6 sm:!h-4" />
                  <span>{chipBalance != null ? formatCompactAmount(chipBalance) : '…'}</span>
                </span>
                <span
                  className="wallet-cell"
                  title={whuffieBalance != null ? `${formatMoneyLabel(whuffieBalance)} Whuffies` : 'Whuffies'}
                >
                  <CurrencyIcon size={16} className="text-on-chrome" />
                  <span>{whuffieBalance != null ? formatCompactAmount(whuffieBalance) : '…'}</span>
                </span>
              </Link>
            </div>
            <div className="flex items-center justify-between px-2 pt-1 text-xs text-on-chrome/60">
              <LegalLinks
                className="justify-start gap-1"
                linkClassName="transition hover:text-on-chrome hover:underline"
              />
              <Button variant="textOnChrome"
                type="button"
                onClick={onLogout}
                className="gap-1.5 px-1 py-0.5 text-xs"
              >
                <ShellIcon name="logout" size={14} />
                Sign out
              </Button>
            </div>
          </>
        ) : (
          <>
            <Button href={authHref('sign-up', pathname)} variant="gold" className="w-full">
              Join free
            </Button>
            <p className="px-1 pt-1 text-center text-[13px] text-on-chrome/65">
              Already playing?{' '}
              <Link
                href={authHref('sign-in', pathname)}
                className="font-semibold text-brass transition hover:text-brass-light"
              >
                Sign in
              </Link>
            </p>
            <div className="flex flex-col items-start gap-0.5 px-2 pt-2 text-xs text-on-chrome/60">
              <LegalLinks
                className="justify-start gap-1"
                linkClassName="transition hover:text-on-chrome hover:underline"
              />
              <span>Free · no real money · 18+</span>
            </div>
          </>
        )}
      </div>
    </aside>
  );
}
