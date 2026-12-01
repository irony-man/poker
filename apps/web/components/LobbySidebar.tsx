'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import type { LobbyNavId } from '@poker/protocol';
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
  isGamesNavActive,
  isHotOfflineNavActive,
  isLearnNavActive,
  isLobbyNavActive,
} from '@/lib/lobbyNav';
import { GamepadIcon } from '@/components/games/GamepadIcon';
import { useLobbyNav } from '@/lib/useLobbyNav';
import { useNewFeature } from '@/lib/useNewFeature';
import { useSession } from '@/lib/store';
import { cn } from '@/lib/cn';

/** Sidebar copy + icon per lobby item (labels are sentence case in the redesign). */
export const SIDEBAR_NAV_META: Record<LobbyNavId, { label: string; icon: ShellIconName }> = {
  host: { label: 'Host a table', icon: 'host' },
  join: { label: 'Join with code', icon: 'join' },
  public: { label: 'Public tables', icon: 'public' },
  solo: { label: 'Offline arena', icon: 'offline' },
  contests: { label: 'Contests', icon: 'contests' },
  friends: { label: 'Friends', icon: 'friends' },
  chat: { label: 'Chat', icon: 'chat' },
  analysis: { label: 'Analysis', icon: 'analysis' },
};

function navItemClass(active: boolean, extra?: string) {
  return cn('nav-sidebar-item', active && 'nav-sidebar-item-active', extra);
}

/** Desktop lobby sidebar: brand, grouped nav, profile chip with balances, footer. */
export function LobbySidebar({
  signedIn,
  displayName,
  onLogout,
  isAdmin = false,
}: {
  signedIn: boolean;
  displayName: string | null;
  onLogout: () => void;
  isAdmin?: boolean;
}) {
  const pathname = usePathname();
  const trackerHref = taskTrackerHref();
  const searchParams = useSearchParams();
  const search = searchParams.toString();
  const userId = useSession((s) => s.userId);
  const username = useSession((s) => s.username);
  const chipBalance = useSession((s) => s.chipBalance);
  const whuffieBalance = useSession((s) => s.whuffieBalance);
  const sessionAvatarId = useSession((s) => s.avatarId);
  const avatarUrl = useSession((s) => s.avatarUrl);
  // Friends badge = incoming friend requests only (real social data); hidden at 0.
  const { incomingCount } = useOnlineFriends();
  const lobbyNav = useLobbyNav();
  // Only "Host a table" carries a NEW pill in the shell (designer review, v2).
  const hostBotGroupsNew = useNewFeature('host-bot-groups');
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
  const gamesActive = isGamesNavActive(pathname);
  const learnActive = isLearnNavActive(pathname);
  const learnNew = useNewFeature('learn');
  const navGroups = groupedLobbyNav(lobbyNav);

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
            priority
          />
        </Link>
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
                    <span className="flex-1">Home</span>
                  </Link>
                </li>
              ) : null}
              {group.items.map((t) => {
                const meta = SIDEBAR_NAV_META[t.id];
                const active = isLobbyNavActive(pathname, t.href, search);
                const isFriends = signedIn && t.id === 'friends';
                const isNew = t.id === 'host' && hostBotGroupsNew;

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
                          <span className="flex-1">{meta.label}</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => setOfflineOpen((open) => !open)}
                          aria-expanded={offlineOpen}
                          aria-controls="sidebar-offline-groups"
                          aria-label={offlineOpen ? 'Collapse offline modes' : 'Expand offline modes'}
                          className="nav-sidebar-item px-2"
                        >
                          <ShellIcon
                            name="chevron-down"
                            size={16}
                            className={cn('transition-transform', offlineOpen && 'rotate-180')}
                          />
                        </button>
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
                      <ShellIcon name={meta.icon} />
                      <span className="flex-1">{meta.label}</span>
                      {isNew ? <NewBadge /> : null}
                      {isFriends && incomingCount > 0 ? (
                        <span
                          className="badge-notify"
                          aria-label={`${incomingCount} pending friend request${incomingCount === 1 ? '' : 's'}`}
                        >
                          {incomingCount > 99 ? '99+' : incomingCount}
                        </span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
              {group.id === 'play' ? (
                <li>
                  {/* Games (formerly Arcade) is a fixed section entry (not part of Admin → Sidebar config). */}
                  <Link
                    href="/games"
                    aria-current={gamesActive ? 'page' : undefined}
                    className={navItemClass(gamesActive)}
                  >
                    <GamepadIcon />
                    <span className="flex-1">Games</span>
                  </Link>
                </li>
              ) : null}
              {group.id === 'play' ? (
                <li>
                  {/* Court Piece is a fixed game entry (not part of Admin → Sidebar config). */}
                  <Link
                    href="/court-piece"
                    aria-current={courtPieceActive ? 'page' : undefined}
                    className={navItemClass(courtPieceActive)}
                  >
                    <ShellIcon name="cards" />
                    <span className="flex-1">Court Piece</span>
                  </Link>
                </li>
              ) : null}
              {group.id === 'improve' ? (
                <li>
                  <Link
                    href="/learn"
                    aria-current={learnActive ? 'page' : undefined}
                    className={navItemClass(learnActive)}
                  >
                    <ShellIcon name="help" />
                    <span className="flex-1">Learn</span>
                    {learnNew ? <NewBadge /> : null}
                  </Link>
                </li>
              ) : null}
            </ul>
          </div>
        ))}

        {navGroups.some((group) => group.id === 'improve') ? null : (
          <div className="flex flex-col gap-0.5 pt-3">
            <p className="sidebar-nav-kicker">Improve</p>
            <Link
              href="/learn"
              aria-current={learnActive ? 'page' : undefined}
              className={navItemClass(learnActive)}
            >
              <ShellIcon name="help" />
              <span className="flex-1">Learn</span>
              {learnNew ? <NewBadge /> : null}
            </Link>
          </div>
        )}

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
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 rounded-md px-1 py-0.5 transition hover:text-on-chrome"
              >
                <ShellIcon name="logout" size={14} />
                Sign out
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="sidebar-card sidebar-card-guest">
              <p className="text-[15px] font-bold text-on-chrome">Play free with friends</p>
              <p className="text-[13px] leading-[18px] text-on-chrome/70">
                Save chips, add friends and earn Whuffies with a free account.
              </p>
              <Link href={authHref('sign-up', pathname)} className="btn-accent w-full">
                <ShellIcon name="user-plus" size={18} />
                Create free account
              </Link>
              <Link
                href={authHref('sign-in', pathname)}
                className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-on-chrome/20 bg-on-chrome/[0.08] text-[15px] font-semibold text-on-chrome transition hover:bg-on-chrome/15"
              >
                <ShellIcon name="login" size={16} />
                Sign in
              </Link>
            </div>
            <div className="flex flex-col items-start gap-0.5 px-2 pt-1 text-xs text-on-chrome/60">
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
