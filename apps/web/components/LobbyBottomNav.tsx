'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { useOnlineFriends } from '@/components/OnlineFriends';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon, type ShellIconName } from '@/components/ShellIcon';
import { authHref } from '@/lib/authRedirect';
import { loadSavedAvatarId } from '@/lib/avatars';
import { isMobileNavActive, mobileTabBar, type MobileBottomIcon } from '@/lib/lobbyNav';
import { useLobbyNav, useMobileTabBar } from '@/lib/useLobbyNav';
import { useSession } from '@/lib/store';
import { cn } from '@/lib/cn';
import { GamepadIcon } from '@/components/games/GamepadIcon';

const TAB_ICON: Partial<Record<MobileBottomIcon, ShellIconName>> = {
  home: 'home',
  play: 'play',
  public: 'public',
  contests: 'contests',
  friends: 'friends',
  messages: 'chat',
  chat: 'chat',
  offline: 'offline',
  analysis: 'analysis',
  learn: 'help',
};

/** Mobile tab bar: Home · admin-picked shortcuts (Admin → Sidebar) · Profile. The rest lives in More. */
export function LobbyBottomNav() {
  const pathname = usePathname();
  const signedIn = !!useSession((s) => s.sessionToken);
  const userId = useSession((s) => s.userId);
  const sessionAvatarId = useSession((s) => s.avatarId);
  const avatarUrl = useSession((s) => s.avatarUrl);
  // Only Friends carries a badge on the tab bar: the real incoming-request count, hidden at 0.
  const { incomingCount } = useOnlineFriends();
  const lobbyNav = useLobbyNav();
  const mobileTabs = useMobileTabBar();
  const [savedAvatarId, setSavedAvatarId] = useState(0);
  const avatarId = sessionAvatarId ?? savedAvatarId;
  const profileActive = pathname === '/profile' || pathname.startsWith('/profile/');

  useEffect(() => {
    if (!signedIn) return;
    setSavedAvatarId(loadSavedAvatarId());
  }, [signedIn, userId, pathname, sessionAvatarId]);

  return (
    <nav
      className="lobby-tabbar z-20 shrink-0 md:hidden"
      aria-label="Mobile lobby"
      style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
    >
      <ul className="flex items-stretch px-1.5 pt-1.5">
        {mobileTabBar(lobbyNav, mobileTabs).map((item) => {
          const active = isMobileNavActive(pathname, item);
          const isFriends = signedIn && item.id === 'friends';
          return (
            <li key={item.id} className="flex flex-1">
              <Link
                href={item.href}
                className={cn('tabbar-item', active && 'tabbar-item-active')}
                aria-label={item.label}
                aria-current={active ? 'page' : undefined}
              >
                <span className="tabbar-icon">
                  {item.icon === 'games' ? (
                    <GamepadIcon size={22} strokeWidth={active ? 2.2 : 2} />
                  ) : (
                    <ShellIcon name={TAB_ICON[item.icon] ?? 'home'} size={22} strokeWidth={active ? 2.2 : 2} />
                  )}
                  {isFriends && incomingCount > 0 ? (
                    <span
                      className="badge-notify absolute right-1 -top-1 ring-2 ring-white"
                      aria-label={`${incomingCount} pending friend request${incomingCount === 1 ? '' : 's'}`}
                    >
                      {incomingCount > 9 ? '9+' : incomingCount}
                    </span>
                  ) : null}
                </span>
                <span className="max-w-full truncate px-0.5">{item.shortLabel}</span>
              </Link>
            </li>
          );
        })}
        <li className="flex flex-1">
          {signedIn ? (
            <Link
              href="/profile"
              className={cn('tabbar-item', profileActive && 'tabbar-item-active')}
              aria-label="Profile"
              aria-current={profileActive ? 'page' : undefined}
            >
              <span className="tabbar-icon">
                <PlayerAvatar
                  avatarId={avatarId}
                  avatarUrl={avatarUrl}
                  userId={userId}
                  size={26}
                  title="Profile"
                />
              </span>
              <span>Profile</span>
            </Link>
          ) : (
            <Link href={authHref('sign-in', pathname)} className="tabbar-item" aria-label="Sign in">
              <span className="tabbar-icon">
                <ShellIcon name="user" size={22} />
              </span>
              <span>Sign in</span>
            </Link>
          )}
        </li>
      </ul>
    </nav>
  );
}
