'use client';

import { ArtImage } from '@/components/ArtImage';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { formatMoneyLabel } from '@/lib/currency';
import type { MeProfile } from '@/lib/api';
import type { ProfileSubNavTab } from '@/components/ProfileSubNav';
import { ChipsImage, CurrencyIcon } from '@/components/CurrencyIcon';

const TAB_COPY: Record<ProfileSubNavTab, { title: string; art: string }> = {
  overview: {
    title: '',
    art: '/home-host.webp',
  },
  wallet: {
    title: 'Wallet',
    art: '/chips-stack.webp',
  },
  hands: {
    title: 'Hands map',
    art: '/art/art-history.webp',
  },
  tables: {
    title: 'Tables',
    art: '/public-tables.webp',
  },
  contests: {
    title: 'Contests',
    art: '/home-knockout.webp',
  },
  theme: {
    title: 'Theme',
    art: '/home-host.webp',
  },
  shortcuts: {
    title: 'Keyboard shortcuts',
    art: '/art/art-settings.webp',
  },
  notifications: {
    title: 'Notifications',
    art: '/art/art-welcome.webp',
  },
  friends: {
    title: 'Friends',
    art: '/art/art-friends.webp',
  },
  account: {
    title: 'Account & security',
    art: '/art/art-settings.webp',
  },
};

export function AccountHeader({
  profile,
  joined,
  friendCount,
  winRate,
  weeklyRank,
  onEdit,
  onFriends,
  onWallet,
  tabs,
  editor,
  tab = 'overview',
  title,
}: {
  profile: MeProfile;
  joined: string | null;
  friendCount: number;
  winRate?: string | null;
  weeklyRank?: number | null;
  onEdit: () => void;
  onFriends: () => void;
  onWallet: (currency: 'chips' | 'whuffies') => void;
  tabs?: ReactNode;
  editor?: ReactNode;
  tab?: ProfileSubNavTab;
  title?: string;
}) {
  const name = profile.name || profile.username;
  const copy = TAB_COPY[tab] ?? TAB_COPY.overview;
  const overview = tab === 'overview';

  return (
    <div className="flex flex-col gap-4">
      <section className="relative overflow-hidden rounded-[28px] bg-chrome text-on-chrome [--on-chrome:255_255_255]">
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-7">
          <div className="flex items-center gap-4">
            <Button
              variant="unstyled"
              type="button"
              onClick={onEdit}
              className="shrink-0 rounded-full"
              aria-label="Edit profile picture"
            >
              <PlayerAvatar
                avatarId={profile.avatarId}
                avatarUrl={profile.avatarUrl}
                userId={profile.id}
                size="2xl"
                title={name}
              />
            </Button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-3xl font-bold tracking-tight sm:text-[40px]">
                {title ?? (overview ? name : copy.title)}
              </h1>
              {overview ? (
                <p className="mt-1 text-sm text-on-chrome/75">
                  @{profile.username}
                  {joined ? ` · playing since ${joined}` : ''}
                  {profile.city ? ` · ${profile.city}` : ''}
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="choiceOnChrome"
                    onClick={() => onWallet('chips')}
                    className="gap-1.5 px-3 py-1 text-xs"
                  >
                    <ChipsImage className="!h-4" />
                    {formatMoneyLabel(profile.chipBalance)} chips
                  </Button>
                  <Button
                    type="button"
                    variant="choiceOnChrome"
                    onClick={() => onWallet('whuffies')}
                    className="gap-1.5 px-3 py-1 text-xs"
                  >
                    <CurrencyIcon size={14} className="text-on-chrome" />
                    {formatMoneyLabel(profile.whuffieBalance)} Whuffies
                  </Button>
                </div>
              )}
            </div>
          </div>
          <div className="flex items-end gap-4">
            <ArtImage
              src={copy.art}
              alt=""
              sizes="240px"
              className="hidden h-28 w-auto max-w-[180px] object-contain sm:block lg:h-36 lg:max-w-[240px]"
            />
            {overview ? (
              <div className="flex flex-wrap gap-2">
                <Button
                  href="/profile/edit"
                  variant="gold"
                  className="min-h-11 px-4"
                >
                  Edit profile
                </Button>
                <Button
                  variant="soft"
                  type="button"
                  className="min-h-11 px-4"
                  onClick={() => {
                    const url = `${window.location.origin}/u/${encodeURIComponent(profile.username)}`;
                    void navigator.clipboard?.writeText(url);
                  }}
                >
                  Share
                </Button>
              </div>
            ) : null}
          </div>
        </div>
        {tabs ? <div className="px-5 sm:px-7">{tabs}</div> : null}
      </section>

      {overview ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <StatCard
            label="Chips"
            value={formatMoneyLabel(profile.chipBalance)}
            icon={<ChipsImage className="!h-6" />}
            onClick={() => onWallet('chips')}
          />
          <StatCard
            label={profile.rating?.provisional ? 'Provisional rating' : 'Rating'}
            value={profile.rating ? profile.rating.value.toLocaleString('en-US') : '—'}
          />
          <StatCard label="Hands played" value={formatMoneyLabel(profile.handsPlayed ?? 0)} />
          <StatCard label="Win rate" value={winRate ?? '—'} />
          <StatCard label="Weekly rank" value={weeklyRank != null ? `#${weeklyRank}` : '—'} />
        </div>
      ) : null}
      {editor}
      <Button type="button" variant="text" className="sr-only" onClick={onFriends}>
        {friendCount} friends
      </Button>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon,
  onClick,
}: {
  label: string;
  value: string;
  icon?: ReactNode;
  onClick?: () => void;
}) {
  const inner = (
    <>
      <span className="inline-flex items-center gap-2 font-display text-2xl font-bold tabular-nums text-primary">
        {icon}
        {value}
      </span>
      <span className="text-sm text-muted">{label}</span>
    </>
  );
  const cardClass =
    'flex min-w-0 flex-col gap-1 rounded-2xl border border-line bg-[rgb(var(--lobby-card))] px-4 py-3 text-left shadow-elev-sm';
  if (onClick) {
    return (
      <Button type="button" variant="choiceCard" onClick={onClick} className="flex w-full min-w-0 flex-col items-start justify-start px-4 py-3">
        <span className="flex min-w-0 flex-col items-start gap-1 text-left">{inner}</span>
      </Button>
    );
  }
  return <div className={`${cardClass} text-left`}>{inner}</div>;
}
