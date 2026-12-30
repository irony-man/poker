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
import { mobileBarLabel } from '@/lib/siteChrome';
import { useDms } from '@/lib/dmsStore';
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

/** Home + up to 3 admin shortcuts + Profile — matches the default bar slot count. */
const TABBAR_SKELETON_SLOTS = 5;

/** Placeholder while the mobile tab bar hydrates. */
export function LobbyBottomNavSkeleton() {
  return (
    <nav
      className="lobby-tabbar z-20 shrink-0 md:hidden"
      aria-busy="true"
      aria-label="Loading mobile lobby"
      style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
    >
      <ul className="flex items-stretch px-1.5 pt-1.5" aria-hidden>
        {Array.from({ length: TABBAR_SKELETON_SLOTS }, (_, i) => (
          <li key={i} className="flex flex-1">
            <span className="tabbar-item pointer-events-none">
              <span className="tabbar-icon">
                <span className="tabbar-skel h-[22px] w-[22px] rounded-md" />
              </span>
              <span className="tabbar-skel mt-0.5 h-2.5 w-10 rounded-full" />
            </span>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Mobile tab bar: Home · admin-picked shortcuts (Admin → Sidebar) · Profile. The rest lives in More. */
export function LobbyBottomNav() {
  const pathname = usePathname();
  const signedIn = !!useSession((s) => s.sessionToken);
  const userId = useSession((s) => s.userId);
  const sessionAvatarId = useSession((s) => s.avatarId);
  const avatarUrl = useSession((s) => s.avatarUrl);
  // Friends badge = incoming requests; Messages badge = conversation unread totals. Hidden at 0.
  const { incomingCount } = useOnlineFriends();
  const unreadMessages = useDms((s) =>
    s.conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
  );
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
          const isMessages = signedIn && item.id === 'messages';
          const badgeCount = isFriends ? incomingCount : isMessages ? unreadMessages : 0;
          const badgeLabel = isFriends
            ? `${incomingCount} pending friend request${incomingCount === 1 ? '' : 's'}`
            : `${unreadMessages} unread message${unreadMessages === 1 ? '' : 's'}`;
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
                  {badgeCount > 0 ? (
                    <span
                      className="badge-notify absolute right-1 -top-1 ring-2 ring-[rgb(var(--bg-chrome))]"
                      aria-label={badgeLabel}
                    >
                      {badgeCount > 9 ? '9+' : badgeCount}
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
              aria-label={mobileBarLabel('profile').label}
              aria-current={profileActive ? 'page' : undefined}
            >
              <span className="tabbar-icon">
                <PlayerAvatar
                  avatarId={avatarId}
                  avatarUrl={avatarUrl}
                  userId={userId}
                  size={26}
                  ring={profileActive ? 'gold' : 'white'}
                  title="Profile"
                />
              </span>
              <span>{mobileBarLabel('profile').shortLabel}</span>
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
