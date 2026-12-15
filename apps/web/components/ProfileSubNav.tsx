'use client';

import { useMemo, useState } from 'react';
import { Button, Tabs } from '@/components/ui';
import { cn } from '@/lib/cn';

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
 * Pill sub-nav for /profile?tab=… — gold active on dark band, purple on light.
 * Mobile: 3-pill window around the active tab + “All” menu.
 */
export function ProfileSubNav({
  selected,
  onSelect,
  onDark = true,
  className,
}: {
  selected: ProfileSubNavTab;
  onSelect: (tab: ProfileSubNavTab) => void;
  onDark?: boolean;
  className?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const selectedIndex = Math.max(
    0,
    PROFILE_SUBNAV.findIndex((t) => t.id === selected),
  );

  const mobileWindow = useMemo(() => {
    const start = Math.max(0, Math.min(selectedIndex - 1, PROFILE_SUBNAV.length - 3));
    return PROFILE_SUBNAV.slice(start, start + 3);
  }, [selectedIndex]);

  return (
    <div className={cn('profile-subnav', className)}>
      {/* Desktop: full pill row */}
      <div className="hidden md:block">
        <Tabs
          label="Profile sections"
          variant="pill"
          idPrefix="profile-subnav"
          selected={selected}
          options={PROFILE_SUBNAV}
          onSelect={onSelect}
          className={cn(
            onDark &&
              '[&_button]:border-on-chrome/20 [&_button]:bg-on-chrome/10 [&_button]:text-on-chrome/80 [&_button[aria-selected=true]]:border-brass [&_button[aria-selected=true]]:bg-brass [&_button[aria-selected=true]]:text-sidebar',
          )}
        />
      </div>

      {/* Mobile: 3-pill window + All */}
      <div className="flex items-center gap-2 md:hidden">
        <Tabs
          label="Profile sections"
          variant="pill"
          idPrefix="profile-subnav-m"
          selected={selected}
          options={mobileWindow}
          onSelect={onSelect}
          className="min-w-0 flex-1"
        />
        <div className="relative">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="shrink-0 rounded-full"
            aria-expanded={menuOpen}
            aria-haspopup="listbox"
            onClick={() => setMenuOpen((v) => !v)}
          >
            All ▾
          </Button>
          {menuOpen ? (
            <ul
              role="listbox"
              className="absolute right-0 z-30 mt-2 max-h-72 w-44 overflow-auto rounded-2xl border border-line bg-panel py-1 shadow-elev-lg"
            >
              {PROFILE_SUBNAV.map((tab) => (
                <li key={tab.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={tab.id === selected}
                    className={cn(
                      'flex w-full px-3 py-2.5 text-left text-sm font-semibold',
                      tab.id === selected ? 'bg-brand-soft text-primary' : 'text-muted hover:bg-raised',
                    )}
                    onClick={() => {
                      onSelect(tab.id);
                      setMenuOpen(false);
                    }}
                  >
                    {tab.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export { PROFILE_SUBNAV };
