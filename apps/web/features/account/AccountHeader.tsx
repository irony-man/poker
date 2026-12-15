'use client';

import type { ReactNode } from 'react';
import { ChipsImage, CurrencyIcon } from '@/components/CurrencyIcon';
import { MilestoneBadge } from '@/components/MilestoneBadge';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { formatMoneyLabel } from '@/lib/currency';
import type { MeProfile } from '@/lib/api';

export function AccountHeader({
  profile,
  joined,
  friendCount,
  onEdit,
  onFriends,
  onWallet,
  tabs,
  editor,
}: {
  profile: MeProfile;
  joined: string | null;
  friendCount: number;
  onEdit: () => void;
  onFriends: () => void;
  onWallet: (currency: 'chips' | 'whuffies') => void;
  tabs?: ReactNode;
  editor?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-[28px] bg-chrome text-on-chrome [--on-chrome:255_255_255]">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4 p-5 sm:p-7">
          <div className="flex min-w-[18rem] flex-1 items-center gap-4">
          <Button variant="unstyled"
            type="button"
            onClick={onEdit}
            className="shrink-0 rounded-full outline-none ring-[3px] ring-brass focus-visible:ring-2 focus-visible:ring-brass focus-visible:ring-offset-2 focus-visible:ring-offset-chrome"
            aria-label="Edit profile picture"
          >
            <PlayerAvatar
              avatarId={profile.avatarId}
              avatarUrl={profile.avatarUrl}
              userId={profile.id}
              size="2xl"
              ring="gold"
              title={profile.username}
            />
          </Button>

          <div className="min-w-[8rem] flex-1">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="truncate font-display text-3xl font-bold tracking-tight">
                {profile.username}
              </h2>
              <MilestoneBadge badgeId={profile.equippedBadgeId} tone="chrome" />
              <span className="inline-flex items-center gap-1.5 text-sm text-on-chrome/80">
                <span className="h-2 w-2 rounded-full bg-positive" aria-hidden />
                Online
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-on-chrome/75">
              {joined ? (
                <span className="inline-flex items-center gap-1.5">
                  <CalendarIcon />
                  Joined {joined}
                </span>
              ) : null}
              <Button variant="unstyled"
                type="button"
                onClick={onFriends}
                className="inline-flex items-center gap-1.5 rounded-md outline-none hover:text-on-chrome focus-visible:ring-2 focus-visible:ring-on-chrome/50"
              >
                <PeopleIcon />
                {friendCount} {friendCount === 1 ? 'friend' : 'friends'}
              </Button>
            </div>
            <p className="mt-1 text-sm text-on-chrome/60">Play money only</p>
          </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <Button variant="unstyled"
              type="button"
              onClick={() => onWallet('chips')}
              className="flex items-center gap-3 rounded-2xl border border-on-chrome/15 bg-on-chrome/10 px-4 py-3 text-left outline-none hover:bg-on-chrome/15 focus-visible:ring-2 focus-visible:ring-on-chrome/50"
              aria-label="View chip history"
            >
              <ChipsImage className="!h-8 sm:!h-8" />
              <span>
                <span className="block text-xs text-on-chrome/70">Chips</span>
                <span className="font-display text-2xl font-bold tabular-nums">
                  {formatMoneyLabel(profile.chipBalance)}
                </span>
              </span>
            </Button>
            <Button variant="unstyled"
              type="button"
              onClick={() => onWallet('whuffies')}
              className="flex items-center gap-3 rounded-2xl border border-on-chrome/15 bg-on-chrome/10 px-4 py-3 text-left outline-none hover:bg-on-chrome/15 focus-visible:ring-2 focus-visible:ring-on-chrome/50"
              aria-label="View Whuffie history"
            >
              <CurrencyIcon size={28} className="text-on-chrome" title="Whuffies" />
              <span>
                <span className="block text-xs text-on-chrome/70">Whuffies</span>
                <span className="font-display text-2xl font-bold tabular-nums">
                  {formatMoneyLabel(profile.whuffieBalance)}
                </span>
              </span>
            </Button>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2">
            <Button type="button" variant="chrome" size="sm" onClick={onEdit}>
              Edit profile
            </Button>
          </div>
        </div>
        {tabs ? <div className="px-5 sm:px-7">{tabs}</div> : null}
      </section>
      {editor}
    </div>
  );
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" strokeLinecap="round" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" strokeLinecap="round" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" strokeLinecap="round" />
    </svg>
  );
}
