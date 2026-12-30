'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { usePageHeading } from '@/lib/usePageHeading';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { STAKE_PRESETS, type ContestMode, type ContestView } from '@poker/protocol';
import { ArtImage } from '@/components/ArtImage';
import { ChipsImage, CurrencyIcon } from '@/components/CurrencyIcon';
import { FriendInvitePicker } from '@/components/FriendInvitePicker';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button, Modal, Select, Tabs, TextField, Typography, type SelectOption } from '@/components/ui';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import {
  createContest,
  declineFriendChallenge,
  listContestBrowse,
  listFriends,
  listMyContests,
  listSocialContests,
  registerContest,
  type FriendProfile,
  type PendingChallenge,
} from '@/lib/api';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyLabel } from '@/lib/currency';
import { useSession } from '@/lib/store';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { Skeleton } from '@/components/skeleton';
import { StakeCards } from '@/features/play/StakeCards';

type TabId = 'upcoming' | 'live' | 'past' | 'mine';
type FormatFilter = 'all' | ContestMode | 'rebuy' | 'sng' | 'turbo';
type AccessFilter = 'all' | 'public' | 'private';
type BuyInFilter = 'any' | string;
type DateFilter = 'any' | 'today' | 'week' | 'month';

export type HostPreset = {
  mode: ContestMode;
  fieldSize: number;
  stakeId: string;
  name?: string;
};

const TABS: { id: TabId; label: string }[] = [
  { id: 'live', label: 'Live' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'past', label: 'Past' },
  { id: 'mine', label: 'Mine' },
];

const ACCESS_OPTIONS: SelectOption<AccessFilter>[] = [
  { value: 'all', label: 'Public & private' },
  { value: 'public', label: 'Public' },
  { value: 'private', label: 'Private' },
];

const FORMAT_OPTIONS: SelectOption<FormatFilter>[] = [
  { value: 'all', label: 'All formats' },
  { value: 'chips', label: 'Knockout' },
  { value: 'rounds', label: 'Rounds' },
  { value: 'rebuy', label: 'Rebuy' },
  { value: 'sng', label: 'Sit & Go' },
  { value: 'turbo', label: 'Turbo' },
];

const BUY_IN_OPTIONS: SelectOption<BuyInFilter>[] = [
  { value: 'any', label: 'Any buy-in' },
  ...STAKE_PRESETS.map((stake) => ({ value: stake.id, label: `${stake.label} · ${formatMoneyLabel(stake.buyIn)}` })),
];

const DATE_OPTIONS: SelectOption<DateFilter>[] = [
  { value: 'any', label: 'Any date' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
];

const DAY_MS = 86_400_000;

function optionLabel<T extends string>(options: readonly SelectOption<T>[], value: T): string {
  const label = options.find((option) => option.value === value)?.label;
  return typeof label === 'string' ? label : value;
}

function hostName(contest: ContestView, userId: string | null, friends: FriendProfile[]): string {
  if (userId && contest.hostUserId === userId) return 'you';
  const friend = friends.find((item) => item.userId === contest.hostUserId);
  if (friend) return friend.name;
  return contest.entrants.find((entrant) => entrant.userId === contest.hostUserId)?.name ?? 'the host';
}

function isEntrant(contest: ContestView, userId: string | null): boolean {
  return Boolean(userId && contest.entrants.some((entrant) => entrant.userId === userId));
}

function inTab(contest: ContestView, tab: TabId, userId: string | null): boolean {
  if (tab === 'upcoming') return contest.status === 'registering';
  if (tab === 'live') return contest.status === 'running';
  if (tab === 'past') return contest.status === 'completed' || contest.status === 'cancelled';
  if (!userId) return false;
  return contest.hostUserId === userId || isEntrant(contest, userId);
}

function formatDetail(contest: ContestView): string {
  const shape =
    contest.mode === 'rounds'
      ? contest.handLimit
        ? `${contest.handLimit} hands`
        : 'Rounds'
      : 'Knockout freezeout';
  return `${shape} · ${contest.fieldSize}-max · ${contest.smallBlind}/${contest.bigBlind}`;
}

const noopSubscribe = () => () => {};

/** False during SSR and hydration, so locale- and clock-dependent labels only render on the client. */
function useHydrated(): boolean {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}

function whenLabel(ts: number, local = true): string {
  const date = new Date(ts);
  if (!local) {
    return `${date.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })} UTC`;
  }
  const time = date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  if (date.toDateString() === new Date().toDateString()) return `Today · ${time}`;
  const day = date.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day} · ${time}`;
}

function contestTime(contest: ContestView): number {
  return contest.completedAt ?? contest.startedAt ?? contest.createdAt;
}

function inDateRange(ts: number, range: DateFilter): boolean {
  if (range === 'any') return true;
  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (range === 'today') return ts >= startOfDay && ts < startOfDay + DAY_MS;
  const span = range === 'week' ? 7 * DAY_MS : 31 * DAY_MS;
  return Math.abs(ts - now.getTime()) <= span;
}

function playersLeft(contest: ContestView): number {
  const left = contest.assignments.filter((row) => !row.eliminated).length;
  return left > 0 ? left : contest.entrants.length;
}

function timing(contest: ContestView, local: boolean): { title: string; detail: string } {
  if (contest.status === 'registering') {
    return { title: 'Host starts it', detail: `Opened ${whenLabel(contest.createdAt, local)}` };
  }
  if (contest.status === 'running') {
    const level = contest.blinds ? `${contest.blinds.smallBlind}/${contest.blinds.bigBlind}` : `${contest.smallBlind}/${contest.bigBlind}`;
    const hands =
      contest.mode === 'rounds' && contest.handLimit
        ? `hand ${contest.handsPlayed}/${contest.handLimit}`
        : `hand ${contest.handsPlayed}`;
    return { title: `${playersLeft(contest)} left`, detail: `Live · ${level} · ${hands}` };
  }
  const when = whenLabel(contest.completedAt ?? contest.createdAt, local);
  if (contest.status === 'cancelled') return { title: 'Cancelled', detail: when };
  const winner = contest.placements.find((row) => row.place === 1);
  return { title: winner ? `Won by ${winner.name}` : 'Finished', detail: when };
}

export function ContestHub({
  signedIn,
  sessionToken,
  displayName,
  initialContests,
  guide,
}: {
  signedIn: boolean;
  sessionToken: string | null;
  displayName: string;
  /** Server-rendered public contests; refreshed on the client after hydration. */
  initialContests?: ContestView[];
  guide?: ReactNode;
}) {
  const router = useRouter();
  const pageHeading = usePageHeading('contests');
  const setChipBalance = useSession((s) => s.setChipBalance);
  const chipBalance = useSession((s) => s.chipBalance);
  const userId = useSession((s) => s.userId);
  const avatarId = useSession((s) => s.avatarId);
  const avatarUrl = useSession((s) => s.avatarUrl);
  const [tab, setTab] = useState<TabId>(() =>
    initialContests &&
    !initialContests.some((c) => c.status === 'registering') &&
    initialContests.some((c) => c.status === 'running')
      ? 'live'
      : 'upcoming',
  );
  const [format, setFormat] = useState<FormatFilter>('all');
  const [access, setAccess] = useState<AccessFilter>('all');
  const [buyIn, setBuyIn] = useState<BuyInFilter>('any');
  const [dateRange, setDateRange] = useState<DateFilter>('any');
  const [query, setQuery] = useState('');
  const [browse, setBrowse] = useState<ContestView[]>(initialContests ?? []);
  const [mine, setMine] = useState<ContestView[]>([]);
  const [friends, setFriends] = useState<FriendProfile[]>([]);
  const [challenges, setChallenges] = useState<PendingChallenge[] | null>(null);
  const [declined, setDeclined] = useState<Set<string>>(() => new Set());
  const [declining, setDeclining] = useState<string | null>(null);
  const [loading, setLoading] = useState(initialContests == null);
  const [error, setError] = useState<string | null>(null);
  const [hostOpen, setHostOpen] = useState(false);
  useToastOnMessage(error);
  const [preset, setPreset] = useState<HostPreset | null>(null);
  const [registering, setRegistering] = useState<ContestView | null>(null);
  const [gate, setGate] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (initialContests == null) setLoading(true);
    const browseReq = listContestBrowse({ silent: true }).catch(() => ({ contests: initialContests ?? [] }));
    const mineReq =
      signedIn && sessionToken
        ? listMyContests({ sessionToken, silent: true }).catch(() => ({ contests: [] as ContestView[] }))
        : Promise.resolve({ contests: [] as ContestView[] });
    const socialReq =
      signedIn && sessionToken
        ? listSocialContests({ sessionToken, silent: true }).catch(() => ({
            invited: [] as ContestView[],
            friends: [] as ContestView[],
          }))
        : Promise.resolve({ invited: [] as ContestView[], friends: [] as ContestView[] });
    const friendReq =
      signedIn && sessionToken
        ? listFriends({ sessionToken, silent: true }).catch(() => null)
        : Promise.resolve(null);
    void Promise.all([browseReq, mineReq, socialReq, friendReq])
      .then(([pub, own, social, people]) => {
        if (cancelled) return;
        const mergedBrowse = new Map<string, ContestView>();
        for (const c of pub.contests) mergedBrowse.set(c.id, c);
        for (const c of social.friends) mergedBrowse.set(c.id, c);
        const mergedMine = new Map<string, ContestView>();
        for (const c of own.contests) mergedMine.set(c.id, c);
        for (const c of social.invited) mergedMine.set(c.id, c);
        setBrowse([...mergedBrowse.values()]);
        setMine([...mergedMine.values()]);
        setFriends(people?.friends ?? []);
        setChallenges(people ? (people.pendingChallenges ?? []) : null);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load contests');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [signedIn, sessionToken, initialContests]);

  const merged = useMemo(() => {
    const byId = new Map<string, ContestView>();
    for (const contest of [...browse, ...mine]) byId.set(contest.id, contest);
    return [...byId.values()];
  }, [browse, mine]);

  const friendIds = useMemo(() => new Set(friends.map((friend) => friend.userId)), [friends]);
  const challengeByContest = useMemo(() => {
    const byContest = new Map<string, PendingChallenge>();
    for (const challenge of challenges ?? []) {
      if (challenge.contestId) byContest.set(challenge.contestId, challenge);
    }
    return byContest;
  }, [challenges]);
  const unsupported = format === 'rebuy' || format === 'sng' || format === 'turbo';

  const matches = (contest: ContestView) => {
    if (unsupported) return false;
    if (format !== 'all' && contest.mode !== format) return false;
    if (access === 'public' && contest.isPrivate) return false;
    if (access === 'private' && !contest.isPrivate) return false;
    if (buyIn !== 'any') {
      const stake = STAKE_PRESETS.find((item) => item.id === buyIn);
      if (stake && contest.entryFee !== stake.buyIn) return false;
    }
    if (!inDateRange(contestTime(contest), dateRange)) return false;
    const q = query.trim().toLowerCase();
    if (q && !contest.name.toLowerCase().includes(q) && !contest.inviteCode.includes(q)) return false;
    return true;
  };

  // An invite without a pending friend challenge was declined or has expired.
  const isInvited = (contest: ContestView) =>
    Boolean(userId) &&
    (contest.pendingInvites ?? []).some((invite) => invite.userId === userId) &&
    !isEntrant(contest, userId) &&
    !declined.has(contest.id) &&
    (challenges == null || challengeByContest.has(contest.id));

  const counts: Record<TabId, number> = {
    live: merged.filter((contest) => contest.status === 'running').length,
    upcoming: merged.filter((contest) => contest.status === 'registering' && !declined.has(contest.id)).length,
    past: merged.filter((contest) => contest.status === 'completed' || contest.status === 'cancelled').length,
    mine: merged.filter((contest) => inTab(contest, 'mine', userId)).length,
  };

  const visible = merged.filter(
    (contest) =>
      inTab(contest, tab, userId) &&
      matches(contest) &&
      !(declined.has(contest.id) && !isEntrant(contest, userId) && contest.hostUserId !== userId),
  );
  const filtersOn =
    format !== 'all' || access !== 'all' || buyIn !== 'any' || dateRange !== 'any' || query.trim() !== '';

  const featured =
    merged.find((contest) => contest.status === 'registering' && (isEntrant(contest, userId) || contest.hostUserId === userId)) ??
    merged.find((contest) => contest.status === 'registering' && !contest.isPrivate) ??
    merged.find((contest) => contest.status === 'running' && !contest.isPrivate) ??
    null;

  const showSections = signedIn && (tab === 'upcoming' || tab === 'mine');
  const invited = showSections ? visible.filter(isInvited) : [];
  const invitedIds = new Set(invited.map((contest) => contest.id));
  const yours = showSections
    ? visible.filter((contest) => contest.hostUserId === userId || isEntrant(contest, userId))
    : [];
  const yourIds = new Set(yours.map((contest) => contest.id));
  const friendsContests = showSections
    ? visible.filter(
        (contest) =>
          friendIds.has(contest.hostUserId) &&
          !contest.isPrivate &&
          !invitedIds.has(contest.id) &&
          !yourIds.has(contest.id),
      )
    : [];
  const friendsIds = new Set(friendsContests.map((contest) => contest.id));
  const others = showSections
    ? visible.filter(
        (contest) =>
          !invitedIds.has(contest.id) &&
          !yourIds.has(contest.id) &&
          !friendsIds.has(contest.id) &&
          !(contest.pendingInvites ?? []).some((invite) => invite.userId === userId),
      )
    : visible;

  const record = useMemo(() => {
    const finished = mine
      .filter((contest) => contest.status === 'completed')
      .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
    let best: number | null = null;
    let whuffies = 0;
    for (const contest of finished) {
      const place = contest.placements.find((row) => row.userId === userId);
      if (!place) continue;
      whuffies += place.prizeWhuffies ?? 0;
      if (best == null || place.place < best) best = place.place;
    }
    const latest = finished[0] ?? null;
    const latestPlace = latest?.placements.find((row) => row.userId === userId)?.place ?? null;
    return { played: finished.length, best, whuffies, latest, latestPlace };
  }, [mine, userId]);

  function openHost(next?: HostPreset) {
    if (!signedIn) {
      setGate('Sign in to host a contest');
      return;
    }
    setPreset(next ?? null);
    setHostOpen(true);
  }

  function openRegister(contest: ContestView) {
    if (!signedIn || !sessionToken) {
      setGate('Sign in to register');
      return;
    }
    setRegistering(contest);
  }

  async function decline(contest: ContestView) {
    const challenge = challengeByContest.get(contest.id);
    if (!challenge || !sessionToken) return;
    setDeclining(contest.id);
    try {
      await declineFriendChallenge(challenge.id, { sessionToken, silent: true });
      setDeclined((prev) => new Set(prev).add(contest.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not decline the invite');
    } finally {
      setDeclining(null);
    }
  }

  function clearFilters() {
    setFormat('all');
    setAccess('all');
    setBuyIn('any');
    setDateRange('any');
    setQuery('');
  }

  const tabs = signedIn ? TABS : TABS.filter((item) => item.id !== 'mine');
  const tabLabel = TABS.find((item) => item.id === tab)?.label ?? 'this tab';
  const filterSummary = [
    access !== 'all' ? optionLabel(ACCESS_OPTIONS, access) : null,
    format !== 'all' ? optionLabel(FORMAT_OPTIONS, format) : null,
    buyIn !== 'any' ? `${optionLabel(BUY_IN_OPTIONS, buyIn)} buy-in` : null,
    dateRange !== 'any' ? optionLabel(DATE_OPTIONS, dateRange).toLowerCase() : null,
    query.trim() ? `“${query.trim()}”` : null,
  ].filter(Boolean);

  const cardProps = {
    userId,
    signedIn,
    onRegister: openRegister,
    onGate: () => setGate('Sign in to register'),
  };

  return (
    <div className="ct-page">
      {featured ? (
        <header className="mb-4">
          <Typography as="h1" variant="page" color="primary">
            {pageHeading.heading}
          </Typography>
          <Typography variant="lead" color="muted" className="mt-1.5 max-w-2xl">
            {pageHeading.subtitle}
          </Typography>
        </header>
      ) : null}
      {!signedIn ? (
        <div className="ct-guest-banner">
          <div className="flex items-start gap-3">
            <ShellIcon name="sparkles" size={18} className="mt-0.5 shrink-0" />
            <p className="text-sm font-bold">
              Browse contests freely — sign in to register or host.
              <span className="mt-0.5 block text-xs font-medium opacity-75">Free · play money only · 18+</span>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            <Button href={authHref('sign-up', '/contests')} variant="ink" size="sm" className="h-9 px-3">
              Join free
            </Button>
            <Button
              type="button"
              variant="text"
              onClick={() => setGate('Sign in to play contests')}
            >
              Sign in
            </Button>
          </div>
        </div>
      ) : null}

      {featured ? (
        <FeaturedContest
          contest={featured}
          signedIn={signedIn}
          registered={isEntrant(featured, userId)}
          friends={friends}
          viewerUserId={userId}
          viewerAvatarId={avatarId}
          viewerAvatarUrl={avatarUrl}
          onRegister={() => openRegister(featured)}
          onGate={() => setGate('Sign in to register')}
        />
      ) : loading ? (
        <LobbyFeatured
          heading={pageHeading.heading}
          subtitle={pageHeading.subtitle}
          artSrc="/chips-stack.webp"
          artAlt="Stack of play-money poker chips for contest prizes"
        />
      ) : (
        <LobbyFeatured
          heading={pageHeading.heading}
          subtitle={pageHeading.subtitle}
          artSrc="/chips-stack.webp"
          artAlt="Stack of play-money poker chips for contest prizes"
        >
          <div className="flex flex-wrap gap-2.5">
            {signedIn ? (
              <>
                <Button type="button" variant="gold" className="h-11 px-5" onClick={() => openHost()}>
                  <ShellIcon name="plus" size={15} />
                  Create contest
                </Button>
                <Button href="/contests/manage" variant="outline" className="h-11">
                  <ShellIcon name="sliders" size={15} />
                  Manage contests
                </Button>
              </>
            ) : (
              <Button type="button" variant="gold" className="h-11 px-5" onClick={() => setGate('Sign in to host')}>
                <ShellIcon name="lock" size={15} />
                Sign in to host
              </Button>
            )}
          </div>
        </LobbyFeatured>
      )}

      <div className="ct-body">
      <div className={cn('grid items-start gap-5', signedIn && 'xl:grid-cols-[minmax(0,1fr)_minmax(15rem,17.5rem)]')}>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <Tabs
              label="Contest lists"
              variant="underline"
              idPrefix="contest-hub-tab"
              selected={tab}
              onSelect={setTab}
              options={tabs.map((item) => ({
                id: item.id,
                label: item.label,
                badge:
                  item.id !== 'past' && counts[item.id] > 0 ? (
                    <span className="ml-2 text-xs font-semibold text-caption">{counts[item.id]}</span>
                  ) : null,
              }))}
            />
            {signedIn ? (
              <div className="flex flex-wrap gap-2">
                <Button href="/contests/manage" variant="outline" size="sm" className="h-9 px-3 text-xs">
                  Manage
                </Button>
                <Button type="button" variant="gold" size="sm" className="h-9 px-3 text-xs" onClick={() => openHost()}>
                  <ShellIcon name="plus" size={14} />
                  Create
                </Button>
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect label="Access" value={access} onChange={setAccess} options={ACCESS_OPTIONS} active={access !== 'all'} />
            <FilterSelect label="Format" value={format} onChange={setFormat} options={FORMAT_OPTIONS} active={format !== 'all'} />
            <FilterSelect label="Buy-in" value={buyIn} onChange={setBuyIn} options={BUY_IN_OPTIONS} active={buyIn !== 'any'} />
            <FilterSelect label="Date" value={dateRange} onChange={setDateRange} options={DATE_OPTIONS} active={dateRange !== 'any'} />
            <label className="relative min-w-[7.5rem] flex-1 sm:max-w-[13rem]">
              <ShellIcon
                name="search"
                size={14}
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-[rgb(58_40_82)]"
              />
              <TextField
                variant="unstyled"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search"
                aria-label="Search contests"
                className={cn('ct-filter-search', query.trim() && 'border-[rgb(30_5_54)]')}
              />
            </label>
          </div>


          {loading ? (
            <div className="grid gap-4 lg:grid-cols-2" aria-hidden>
              {[0, 1].map((key) => (
                <Skeleton key={key} className="h-48 w-full bg-white/50" rounded="2xl" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <EmptyState
              title={
                filtersOn
                  ? 'No contests match these filters'
                  : tab === 'mine'
                    ? "You haven't joined a contest yet"
                    : `No ${tabLabel.toLowerCase()} contests`
              }
              body={
                unsupported
                  ? `${optionLabel(FORMAT_OPTIONS, format)} isn't available yet. Knockout and Rounds are the formats you can host.`
                  : filtersOn
                    ? `Nothing in ${tabLabel} matches ${filterSummary.join(' · ')}. Try a wider filter${tab !== 'upcoming' ? ' or check Upcoming' : ''}.`
                    : 'Public Knockout and Rounds contests show up here. Private ones appear under Mine after you host or join.'
              }
              onClear={filtersOn ? clearFilters : undefined}
              onCreate={() => openHost()}
            />
          ) : (
            <div className="flex flex-col gap-5">
              {invited.length > 0 ? (
                <ListCard title="Invited to" count={invited.length} hint="Private contests · invite only" accent>
                  {invited.map((contest) => {
                    const host = hostName(contest, userId, friends);
                    const friend = friends.find((item) => item.userId === contest.hostUserId);
                    return (
                      <ContestRow
                        key={contest.id}
                        contest={contest}
                        avatar={friend}
                        sub={
                          <>
                            <b className="font-semibold text-primary">{host}</b> invited you ·{' '}
                            {contest.entryFee > 0 ? `${formatMoneyLabel(contest.entryFee)} chips` : 'Free'} ·{' '}
                            {contest.entrants.length} / {contest.fieldSize}
                          </>
                        }
                      >
                        {challengeByContest.has(contest.id) ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            className="h-9 px-3 text-xs"
                            disabled={declining === contest.id}
                            onClick={() => void decline(contest)}
                          >
                            {declining === contest.id ? 'Declining…' : 'Decline'}
                          </Button>
                        ) : null}
                        <Button type="button" variant="gold" size="sm" className="h-9 px-3 py-0 text-xs" onClick={() => openRegister(contest)}>
                          Accept invite
                        </Button>
                      </ContestRow>
                    );
                  })}
                </ListCard>
              ) : null}

              {friendsContests.length > 0 ? (
                <ListCard title="Friends' contests" hint="Public contests hosted by your friends">
                  {friendsContests.map((contest) => {
                    const friend = friends.find((item) => item.userId === contest.hostUserId);
                    const full = contest.entrants.length >= contest.fieldSize;
                    return (
                      <ContestRow
                        key={contest.id}
                        contest={contest}
                        avatar={friend}
                        sub={
                          <>
                            Hosted by <b className="font-semibold text-primary">{hostName(contest, userId, friends)}</b> ·{' '}
                            {contest.entrants.length}/{contest.fieldSize} seats
                          </>
                        }
                      >
                        {full ? (
                          <Button href={`/contest/${contest.id}`} variant="outline" size="sm" className="h-9 px-3 text-xs">
                            View
                          </Button>
                        ) : (
                          <Button type="button" variant="gold" size="sm" className="h-9 px-3 py-0 text-xs" onClick={() => openRegister(contest)}>
                            Join
                          </Button>
                        )}
                      </ContestRow>
                    );
                  })}
                </ListCard>
              ) : null}

              {showSections && yours.length > 0 ? (
                <CardGrid title="Your contests">
                  {yours.map((contest) => (
                    <ContestCard key={contest.id} contest={contest} {...cardProps} />
                  ))}
                </CardGrid>
              ) : null}

              {others.length > 0 ? (
                <CardGrid title={showSections ? 'More contests' : undefined}>
                  {others.map((contest) => (
                    <ContestCard key={contest.id} contest={contest} {...cardProps} />
                  ))}
                </CardGrid>
              ) : null}
            </div>
          )}
        </div>

        {signedIn ? (
          <aside className="grid gap-4 sm:grid-cols-2 xl:flex xl:flex-col">
            <section className="surface-card !p-5">
              <h2 className="font-display text-base font-bold text-primary">Your record</h2>
              <dl className="mt-3 grid grid-cols-3 gap-2">
                <div>
                  <dt className="text-xs text-muted">Played</dt>
                  <dd className="font-display text-2xl font-bold text-primary">{record.played}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted">Best</dt>
                  <dd className="font-display text-2xl font-bold text-primary">{record.best == null ? '—' : `#${record.best}`}</dd>
                </div>
                <div>
                  <dt className="inline-flex items-center gap-1 text-xs text-muted">
                    <CurrencyIcon size={12} />
                    Whuffies
                  </dt>
                  <dd className="inline-flex items-center gap-1.5 font-display text-2xl font-bold text-primary">
                    <CurrencyIcon size={18} />
                    +{record.whuffies}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 border-t border-sidebar/10 pt-3">
                {record.latest ? (
                  <Button href={`/contest/${record.latest.id}`} variant="row" className="items-start gap-2 px-0">
                    <ShellIcon name="trophy" size={15} className="mt-0.5 shrink-0 text-brass-dim" />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-primary">{record.latest.name}</span>
                      <span className="block text-xs text-muted">
                        {new Date(record.latest.completedAt ?? record.latest.createdAt).toLocaleDateString(undefined, {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                        {record.latestPlace ? ` · Finished #${record.latestPlace}` : ''}
                      </span>
                    </span>
                  </Button>
                ) : (
                  <p className="text-xs text-muted">No finished contests yet.</p>
                )}
              </div>
            </section>
          </aside>
        ) : null}
      </div>
      {guide}
      </div>

      {hostOpen && sessionToken ? (
        <HostDialog
          sessionToken={sessionToken}
          displayName={displayName}
          initial={preset}
          onClose={() => setHostOpen(false)}
          onCreated={(balance) => {
            if (typeof balance === 'number') setChipBalance(balance);
          }}
        />
      ) : null}
      {registering && sessionToken ? (
        <RegisterDialog
          contest={registering}
          balance={chipBalance}
          sessionToken={sessionToken}
          onClose={() => setRegistering(null)}
          onRegistered={(contest, balance) => {
            if (typeof balance === 'number') setChipBalance(balance);
            router.push(`/contest/${contest.id}`);
          }}
        />
      ) : null}
      <ProfileSignInGate
        open={gate != null}
        title={gate ?? 'Sign in'}
        summary="Free. Play money only. 18+."
        returnTo="/contests"
        onClose={() => setGate(null)}
      />
    </div>
  );
}

function FilterSelect<T extends string>({
  label,
  value,
  onChange,
  options,
  active,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[];
  active: boolean;
}) {
  return (
    <Select
      size="sm"
      aria-label={label}
      value={value}
      onChange={onChange}
      options={options}
      icon={<span className="text-[11px] font-medium text-[rgb(78_61_90)]">{label}</span>}
      className={cn('h-9 w-auto min-w-0 gap-1.5', active && 'border-[rgb(30_5_54)] hover:border-[rgb(30_5_54)]')}
    />
  );
}

function ChipAmount({ amount, large = false }: { amount: number; large?: boolean }) {
  if (amount <= 0) return <span>Free</span>;
  return (
    <span className="inline-flex items-center gap-1 tabular-nums">
      <ChipsImage className={large ? '!h-[18px]' : '!h-3.5'} />
      {formatMoneyLabel(amount)}
    </span>
  );
}

function AccessPill({ isPrivate }: { isPrivate: boolean }) {
  return isPrivate ? (
    <span className="ct-pill ct-pill-private">
      <ShellIcon name="lock" size={10} strokeWidth={2.5} />
      Private
    </span>
  ) : (
    <span className="ct-pill ct-pill-public">
      <ShellIcon name="friends" size={10} strokeWidth={2.5} />
      Public
    </span>
  );
}

function ListCard({
  title,
  count,
  hint,
  accent = false,
  children,
}: {
  title: string;
  count?: number;
  hint?: string;
  accent?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={cn('surface-card !px-4 !py-3 sm:!px-5 sm:!py-4', accent && 'ct-invite')}>
      <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-base font-bold text-primary">
          {title}
          {count != null ? <span className="ml-2 text-xs font-semibold text-caption">{count}</span> : null}
        </h2>
        {hint ? <p className="text-xs text-muted">{hint}</p> : null}
      </div>
      <ul>{children}</ul>
    </section>
  );
}

function ContestRow({
  contest,
  avatar,
  sub,
  children,
}: {
  contest: ContestView;
  avatar?: FriendProfile;
  sub: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className="ct-row flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
      <PlayerAvatar
        userId={contest.hostUserId}
        avatarId={avatar?.avatarId}
        avatarUrl={avatar?.avatarUrl}
        size={36}
        className="shrink-0"
      />
      <div className="min-w-0 flex-1 basis-40">
        <p className="flex min-w-0 items-center gap-2">
          <Button href={`/contest/${contest.id}`} variant="text" className="truncate font-bold">
            {contest.name}
          </Button>
          <AccessPill isPrivate={contest.isPrivate} />
        </p>
        <p className="mt-0.5 text-xs text-muted">{sub}</p>
      </div>
      <div className="flex shrink-0 gap-2 max-sm:w-full max-sm:justify-end">{children}</div>
    </li>
  );
}

function CardGrid({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section>
      {title ? <h2 className="mb-3 font-display text-base font-bold text-primary">{title}</h2> : null}
      <div className="grid gap-4 lg:grid-cols-2">{children}</div>
    </section>
  );
}

function EmptyState({
  title,
  body,
  onClear,
  onCreate,
}: {
  title: string;
  body: string;
  onClear?: () => void;
  onCreate: () => void;
}) {
  return (
    <div className="surface-empty-lg flex flex-col items-center gap-2 !px-6 !py-10">
      <span className="ct-empty-icon" aria-hidden>
        <ShellIcon name="filter" size={22} />
      </span>
      <p className="mt-2 font-display text-lg font-bold text-primary">{title}</p>
      <p className="max-w-sm text-sm text-muted">{body}</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {onClear ? (
          <Button type="button" variant="outline" className="h-10" onClick={onClear}>
            Clear filters
          </Button>
        ) : null}
        <Button type="button" variant="gold" className="h-10 px-4" onClick={onCreate}>
          <ShellIcon name="plus" size={15} />
          Create one
        </Button>
      </div>
    </div>
  );
}

function ContestCard({
  contest,
  userId,
  signedIn,
  onRegister,
  onGate,
}: {
  contest: ContestView;
  userId: string | null;
  signedIn: boolean;
  onRegister: (contest: ContestView) => void;
  onGate: () => void;
}) {
  const registered = isEntrant(contest, userId);
  const running = contest.status === 'running';
  const full = contest.entrants.length >= contest.fieldSize;
  const filled = running
    ? Math.round((playersLeft(contest) / Math.max(1, contest.entrants.length)) * 100)
    : Math.round((contest.entrants.length / Math.max(1, contest.fieldSize)) * 100);
  const when = timing(contest, useHydrated());
  const href = `/contest/${contest.id}`;

  let action: ReactNode;
  if (contest.status === 'registering') {
    if (!signedIn) {
      action = (
        <Button type="button" variant="gold" className="h-10 px-4" onClick={onGate}>
          Join
        </Button>
      );
    } else if (registered) {
      action = (
        <Button href={href} variant="outline" className="h-10">
          <ShellIcon name="check" size={14} />
          Registered
        </Button>
      );
    } else if (full) {
      action = (
        <Button href={href} variant="outline" className="h-10">
          Full · view
        </Button>
      );
    } else {
      action = (
        <Button type="button" variant="gold" className="h-10 px-4" onClick={() => onRegister(contest)}>
          Join
        </Button>
      );
    }
  } else if (running && registered) {
    action = (
      <Button href={href} variant="gold" className="h-10 px-4">
        Play
      </Button>
    );
  } else {
    action = (
      <Button href={href} variant="outline" className="h-10">
        {running ? 'Watch' : contest.status === 'completed' ? 'Results' : 'View'}
      </Button>
    );
  }

  return (
    <article className="surface-card flex min-w-0 flex-col gap-3 !p-4">
      <div className="flex items-start gap-3">
        <span className={cn('ct-tile', contest.mode === 'rounds' && 'ct-tile-rounds')} aria-hidden>
          <ShellIcon name={contest.mode === 'rounds' ? 'refresh' : 'trophy'} size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5">
            <Button href={href} variant="text" className="truncate font-display text-[15px] font-bold">
              {contest.name}
            </Button>
            {running ? (
              <span className="ct-pill ct-pill-live">Live</span>
            ) : (
              <span className="ct-pill ct-pill-format">{contestModeLabel(contest.mode)}</span>
            )}
            <AccessPill isPrivate={contest.isPrivate} />
          </div>
          <p className="mt-0.5 truncate text-xs text-muted">{formatDetail(contest)}</p>
        </div>
      </div>
      <dl className="grid grid-cols-3 gap-2">
        <Stat label="Buy-in" value={<ChipAmount amount={contest.entryFee} />} />
        <Stat label="Prize pool" value={<ChipAmount amount={contest.prizePool} />} />
        <Stat
          label={running ? 'Left' : 'Players'}
          value={running ? `${playersLeft(contest)}/${contest.entrants.length}` : `${contest.entrants.length}/${contest.fieldSize}`}
        />
      </dl>
      <div className="ct-progress" aria-hidden>
        <span style={{ width: `${Math.min(100, filled)}%` }} />
      </div>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-start gap-1.5">
          <ShellIcon name="clock" size={13} className="mt-0.5 shrink-0 text-muted" />
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-primary">{when.title}</p>
            <p className="truncate text-xs text-muted">{when.detail}</p>
          </div>
        </div>
        <div className="shrink-0">{action}</div>
      </div>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="ct-label">{label}</dt>
      <dd className="mt-0.5 text-sm font-bold text-primary">{value}</dd>
    </div>
  );
}

function countdownParts(startsAt: number | null | undefined): { days: number; hours: number; mins: number } | null {
  if (!startsAt || startsAt <= Date.now()) return null;
  const rem = startsAt - Date.now();
  const days = Math.floor(rem / DAY_MS);
  const hours = Math.floor((rem % DAY_MS) / 3_600_000);
  const mins = Math.floor((rem % 3_600_000) / 60_000);
  return { days, hours, mins };
}

function entrantAvatar(
  entrant: ContestView['entrants'][number],
  friends: FriendProfile[],
  viewerUserId: string | null,
  viewerAvatarId: number | null,
  viewerAvatarUrl: string | null,
): { avatarId?: number | null; avatarUrl?: string | null } {
  if (entrant.avatarId != null || entrant.avatarUrl) {
    return { avatarId: entrant.avatarId, avatarUrl: entrant.avatarUrl };
  }
  if (viewerUserId && entrant.userId === viewerUserId) {
    return { avatarId: viewerAvatarId, avatarUrl: viewerAvatarUrl };
  }
  const friend = friends.find((item) => item.userId === entrant.userId);
  if (friend) return { avatarId: friend.avatarId, avatarUrl: friend.avatarUrl };
  return {};
}

function FeaturedContest({
  contest,
  signedIn,
  registered,
  friends,
  viewerUserId,
  viewerAvatarId,
  viewerAvatarUrl,
  onRegister,
  onGate,
}: {
  contest: ContestView;
  signedIn: boolean;
  registered: boolean;
  friends: FriendProfile[];
  viewerUserId: string | null;
  viewerAvatarId: number | null;
  viewerAvatarUrl: string | null;
  onRegister: () => void;
  onGate: () => void;
}) {
  const href = `/contest/${contest.id}`;
  const running = contest.status === 'running';
  const full = contest.entrants.length >= contest.fieldSize;
  const hydrated = useHydrated();
  const countdown = hydrated ? countdownParts(contest.startsAt) : null;

  let cta: ReactNode;
  if (!signedIn) {
    cta = (
      <Button type="button" variant="gold" className="h-11 px-5" onClick={onGate}>
        Register free
      </Button>
    );
  } else if (registered) {
    cta = (
      <Button href={href} variant="gold" className="h-11 px-5">
        <ShellIcon name="check" size={15} />
        {running ? 'Playing · open' : 'Registered · view'}
      </Button>
    );
  } else if (running || full) {
    cta = (
      <Button href={href} variant="gold" className="h-11 px-5">
        <ShellIcon name="eye" size={15} />
        {running ? 'Watch live' : 'Full · view'}
      </Button>
    );
  } else {
    cta = (
      <Button type="button" variant="gold" className="h-11 px-5" onClick={onRegister}>
        {contest.entryFee > 0 ? (
          <>
            Register · <ChipAmount amount={contest.entryFee} />
          </>
        ) : (
          'Register free'
        )}
      </Button>
    );
  }

  const spotsLeft = Math.max(0, contest.fieldSize - contest.entrants.length);
  const startLabel = contest.startsAt
    ? `Registration open · starts ${new Date(contest.startsAt).toLocaleString('en-IN', {
        weekday: 'short',
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Asia/Kolkata',
      })} IST`
    : running
      ? 'Live now'
      : 'Registration open · host starts';

  return (
    <section className="ct-featured">
      <div className="ct-featured-inner">
        <div className="ct-featured-copy">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <span className="ct-featured-pill">{startLabel}</span>
            {countdown ? (
              <div className="ct-countdown" aria-label="Time until start">
                <span>
                  <b>{String(countdown.days).padStart(2, '0')}</b>
                  days
                </span>
                <span>
                  <b>{String(countdown.hours).padStart(2, '0')}</b>
                  hrs
                </span>
                <span>
                  <b>{String(countdown.mins).padStart(2, '0')}</b>
                  min
                </span>
              </div>
            ) : null}
          </div>
          <h2 className="ct-featured-title">
            <Link href={href}>{contest.name}</Link>
          </h2>
          <p className="ct-featured-prize">
            <span className="text-brass-dim">{formatMoneyLabel(contest.prizePool || contest.entryFee * contest.fieldSize)}</span>{' '}
            chip prize pool
          </p>
          <div className="mt-6 flex flex-wrap gap-2.5">
            {cta}
            <Button href={`${href}?tab=rules`} variant="outline" className="h-11">
              Rules & payouts
            </Button>
          </div>
          <div className="mt-6 flex items-center gap-3">
            <div className="flex -space-x-2">
              {contest.entrants.slice(0, 6).map((entrant) => {
                const avatar = entrantAvatar(entrant, friends, viewerUserId, viewerAvatarId, viewerAvatarUrl);
                return (
                  <span key={entrant.userId} className="rounded-full ring-2 ring-white">
                    <PlayerAvatar
                      userId={entrant.userId}
                      avatarId={avatar.avatarId}
                      avatarUrl={avatar.avatarUrl}
                      size="sm"
                      title={entrant.name}
                    />
                  </span>
                );
              })}
            </div>
            <p className="text-sm text-muted">
              {contest.entrants.length} registered · {spotsLeft} spots left
            </p>
          </div>
        </div>
        <div className="ct-featured-art">
          <ArtImage
            src="/chips-stack.webp"
            alt="Stack of play-money poker chips for contest prizes"
            sizes="(min-width: 768px) 560px, 1px"
            hero
          />
        </div>
      </div>
    </section>
  );
}

function RegisterDialog({
  contest,
  balance,
  sessionToken,
  onClose,
  onRegistered,
}: {
  contest: ContestView;
  balance: number | null;
  sessionToken: string;
  onClose: () => void;
  onRegistered: (contest: ContestView, chipBalance?: number) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);
  const after = balance == null ? null : balance - contest.entryFee;
  const short = after != null && after < 0;

  return (
    <Modal open onClose={onClose} labelledBy="ct-register-title" size="md" overlayClassName="lobby-paper" panelClassName="surface-card !p-0" bare>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="ct-empty-icon h-11 w-11 shrink-0" aria-hidden>
            <ShellIcon name="trophy" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="ct-register-title" className="font-display text-lg font-bold leading-snug text-primary">
              Register for {contest.name}
            </h2>
            <p className="text-xs text-muted">{formatDetail(contest)}</p>
          </div>
          <Button type="button" variant="close" aria-label="Close" onClick={onClose} className="-mr-1 -mt-1">
            <ShellIcon name="close" size={18} />
          </Button>
        </div>

        <dl className="ct-summary mt-4 flex flex-col gap-2.5 text-sm">
          <SummaryRow label="Access" value={<AccessPill isPrivate={contest.isPrivate} />} />
          <SummaryRow label="Buy-in" value={<ChipAmount amount={contest.entryFee} />} />
          {balance != null ? (
            <>
              <SummaryRow label="Your balance" value={<ChipAmount amount={balance} />} />
              <SummaryRow
                label="After registering"
                value={short ? <span className="text-danger">Not enough chips</span> : <ChipAmount amount={after ?? 0} />}
              />
            </>
          ) : null}
          <SummaryRow label="Starting stack" value={`${formatMoneyLabel(contest.startingStack)} contest chips`} />
        </dl>

        <p className="mt-3 text-xs leading-5 text-muted">
          Chips are held until the contest starts. Unregister before it starts to get them back. Play money only.
        </p>

        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" className="h-11" onClick={onClose}>
            Not now
          </Button>
          <Button
            type="button"
            variant="ink"
            className="h-11"
            disabled={busy || short}
            onClick={() => {
              setBusy(true);
              setError(null);
              registerContest(contest.id, { sessionToken, silent: true })
                .then((result) => onRegistered(result.contest, result.chipBalance))
                .catch((err: unknown) => {
                  setError(err instanceof Error ? err.message : 'Could not register');
                  setBusy(false);
                });
            }}
          >
            {busy ? 'Registering…' : <>Register · <ChipAmount amount={contest.entryFee} /></>}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function SummaryRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-muted">{label}</dt>
      <dd className="font-bold text-primary">{value}</dd>
    </div>
  );
}

export function HostDialog({
  sessionToken,
  displayName,
  initial,
  onClose,
  onCreated,
}: {
  sessionToken: string;
  displayName: string;
  initial?: HostPreset | null;
  onClose: () => void;
  onCreated: (chipBalance?: number) => void;
}) {
  const [name, setName] = useState(initial?.name ?? `${displayName}'s Knockout`);
  const [mode, setMode] = useState<ContestMode>(initial?.mode ?? 'chips');
  const [fieldSize, setFieldSize] = useState(initial?.fieldSize ?? 6);
  const [stakeId, setStakeId] = useState(initial?.stakeId ?? STAKE_PRESETS[1]?.id ?? 'low');
  const [handLimit, setHandLimit] = useState(20);
  const [access, setAccess] = useState<'public' | 'private' | ''>('');
  const [inviteFriendIds, setInviteFriendIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);
  const stake = STAKE_PRESETS.find((item) => item.id === stakeId) ?? STAKE_PRESETS[0]!;

  return (
    <Modal
      open
      onClose={onClose}
      labelledBy="host-contest-title"
      size="lg"
      overlayClassName="lobby-paper"
      panelClassName="surface-card"
      bare
    >
      <form
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!access) {
            setError('Choose who can join.');
            return;
          }
          setBusy(true);
          setError(null);
          void createContest(
            {
              name: name.trim() || 'Contest',
              mode,
              fieldSize,
              startingStack: stake.buyIn,
              smallBlind: stake.smallBlind,
              bigBlind: stake.bigBlind,
              entryFee: stake.buyIn,
              isPrivate: access === 'private',
              autoStart: false,
              handLimit: mode === 'rounds' ? handLimit : undefined,
              inviteFriendIds,
            },
            sessionToken,
          )
            .then((result) => {
              onCreated(result.chipBalance);
              window.location.assign(`/contest/${result.contest.id}`);
            })
            .catch((err: unknown) => {
              setError(err instanceof Error ? err.message : 'Could not create contest');
              setBusy(false);
            });
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-caption">Create contest</p>
            <h2 id="host-contest-title" className="font-display text-xl font-bold text-primary">Basics and format</h2>
          </div>
          <Button variant="close" type="button" aria-label="Close" onClick={onClose}>
            <ShellIcon name="close" size={18} />
          </Button>
        </div>
        <p className="mt-1 text-sm text-muted">Knockout or Rounds. Each player pays the buy-in. Winner takes the pot. A schedule, repeat, and split prizes are not available.</p>
        <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-caption">
          Name
          <TextField variant="unstyled" value={name} onChange={(event) => setName(event.target.value)} maxLength={64} className="mt-1 h-11 w-full rounded-xl border border-line-strong bg-panel px-3 text-sm text-primary" />
        </label>
        <fieldset className="mt-4">
          <legend className="text-xs font-bold uppercase tracking-wide text-caption">Format</legend>
          <div className="mt-2 flex gap-2">
            {(['chips', 'rounds'] as const).map((id) => (
              <Button variant={mode === id ? 'filterSelected' : 'filter'} key={id} type="button" className="px-4" onClick={() => setMode(id)}>
                {id === 'chips' ? 'Knockout' : 'Rounds'}
              </Button>
            ))}
          </div>
        </fieldset>
        <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-caption">
          Seats
          <Select
            size="sm"
            aria-label="Seats"
            value={String(fieldSize)}
            onChange={(value) => setFieldSize(Number(value))}
            options={[2, 3, 4, 5, 6, 7, 8, 9].map((size) => ({
              value: String(size),
              label: String(size),
            }))}
            className="mt-1 h-11"
          />
        </label>
        <fieldset className="mt-4">
          <legend className="text-xs font-bold uppercase tracking-wide text-caption">Buy-in</legend>
          <div className="mt-2">
            <StakeCards selected={stakeId} onSelect={setStakeId} />
          </div>
        </fieldset>
        {mode === 'rounds' ? (
          <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-caption">
            Hands
            <Select
              size="sm"
              aria-label="Hands"
              value={String(handLimit)}
              onChange={(value) => setHandLimit(Number(value))}
              options={[10, 15, 20, 30, 50].map((count) => ({
                value: String(count),
                label: String(count),
              }))}
              className="mt-1 h-11"
            />
          </label>
        ) : null}
        <fieldset className="mt-4">
          <legend className="text-xs font-bold uppercase tracking-wide text-caption">Who can join?</legend>
          <div className="mt-2 flex gap-2">
            <Button variant={access === 'public' ? 'filterSelected' : 'filter'} type="button" className="px-4" onClick={() => setAccess('public')}>
              Public
            </Button>
            <Button variant={access === 'private' ? 'filterSelected' : 'filter'} type="button" className="px-4" onClick={() => setAccess('private')}>
              Private
            </Button>
          </div>
          {!access ? <p className="mt-2 text-xs text-danger">Required. Public contests appear on the hub. Private ones need a code or invite.</p> : null}
        </fieldset>
        <div className="mt-4">
          <FriendInvitePicker
            sessionToken={sessionToken}
            selectedIds={inviteFriendIds}
            onChange={setInviteFriendIds}
            maxSelect={Math.max(0, fieldSize - 1)}
            title="Invite friends"
            help="Optional. They get a contest invite."
          />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create contest'}</Button>
        </div>
      </form>
    </Modal>
  );
}
