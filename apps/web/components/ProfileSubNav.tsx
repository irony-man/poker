'use client';

import { Tabs } from '@/components/ui';
import { NewBadge } from '@/components/NewBadge';
import { PendingCountBadge } from '@/components/OnlineFriends';

export type ProfileSubNavTab =
  | 'overview'
  | 'wallet'
  | 'hands'
  | 'tables'
  | 'contests'
  | 'theme'
  | 'shortcuts'
  | 'notifications'
  | 'friends'
  | 'account';

const PROFILE_SUBNAV: { id: ProfileSubNavTab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'wallet', label: 'Wallet' },
  { id: 'hands', label: 'Hands' },
  { id: 'tables', label: 'Tables' },
  { id: 'contests', label: 'Contests' },
  { id: 'theme', label: 'Theme' },
  { id: 'shortcuts', label: 'Shortcuts' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'friends', label: 'Friends' },
  { id: 'account', label: 'Account' },
];

/**
 * Shared underline tabs on the profile chrome header (`underlineChrome`).
 * Horizontal scroll on narrow viewports so every section stays reachable.
 */
export function ProfileSubNav({
  selected,
  onSelect,
  className,
  themeNew,
  pendingFriends = 0,
}: {
  selected: ProfileSubNavTab;
  onSelect: (tab: ProfileSubNavTab) => void;
  /** Kept so existing callers can pass `onDark`; chrome underline is the look. */
  onDark?: boolean;
  className?: string;
  themeNew?: boolean;
  pendingFriends?: number;
}) {
  return (
    <Tabs
      label="Profile sections"
      variant="underlineChrome"
      idPrefix="profile-tab"
      selected={selected}
      onSelect={onSelect}
      className={className}
      options={PROFILE_SUBNAV.map((tab) => ({
        id: tab.id,
        label: tab.label,
        panelId: `profile-panel-${tab.id}`,
        badge:
          tab.id === 'theme' && themeNew ? (
            <NewBadge />
          ) : tab.id === 'friends' && pendingFriends > 0 ? (
            <PendingCountBadge count={pendingFriends} />
          ) : null,
      }))}
    />
  );
}

export { PROFILE_SUBNAV };
