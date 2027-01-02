'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useOnlineFriends } from '@/components/OnlineFriends';
import { ShellIcon, type ShellIconName } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import {
  isMobileMoreActive,
  isMobileNavActive,
  mobileTabBar,
  type MobileBottomIcon,
} from '@/lib/lobbyNav';
import { useLobbyNav, useMobileTabBar } from '@/lib/useLobbyNav';
import { mobileBarLabel } from '@/lib/siteChrome';
import { useDms } from '@/lib/dmsStore';
import { useMobileMore } from '@/lib/mobileMore';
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

/** Home + up to 3 admin shortcuts + More — matches the default bar slot count. */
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

/** Mobile tab bar: Home · admin-picked shortcuts (Admin → Sidebar) · More. The rest lives in the More sheet. */
export function LobbyBottomNav() {
  const pathname = usePathname();
  const signedIn = !!useSession((s) => s.sessionToken);
  // Friends badge = incoming requests; Messages badge = conversation unread totals. Hidden at 0.
  const { incomingCount } = useOnlineFriends();
  const unreadMessages = useDms((s) =>
    s.conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
  );
  const lobbyNav = useLobbyNav();
  const mobileTabs = useMobileTabBar();
  const moreOpen = useMobileMore((s) => s.open);
  const setMoreOpen = useMobileMore((s) => s.setOpen);
  const moreCopy = mobileBarLabel('profile');
  const tabItems = mobileTabBar(lobbyNav, mobileTabs);
  const tabActive = tabItems.some((item) => isMobileNavActive(pathname, item));
  const moreActive = moreOpen || (!tabActive && isMobileMoreActive(pathname, lobbyNav, mobileTabs));

  return (
    <nav
      className="lobby-tabbar z-20 shrink-0 md:hidden"
      aria-label="Mobile lobby"
      style={{ paddingBottom: 'max(0.375rem, env(safe-area-inset-bottom))' }}
    >
      <ul className="flex items-stretch px-1.5 pt-1.5">
        {tabItems.map((item) => {
          const active = !moreOpen && isMobileNavActive(pathname, item);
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
          <Button
            variant="unstyled"
            type="button"
            className={cn('tabbar-item w-full', moreActive && 'tabbar-item-active')}
            aria-label={moreCopy.label}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            aria-current={moreActive && !moreOpen ? 'page' : undefined}
            onClick={() => setMoreOpen(true)}
          >
            <span className="tabbar-icon">
              <ShellIcon name="more" size={22} strokeWidth={moreActive ? 2.4 : 2} />
            </span>
            <span>{moreCopy.shortLabel}</span>
          </Button>
        </li>
      </ul>
    </nav>
  );
}
