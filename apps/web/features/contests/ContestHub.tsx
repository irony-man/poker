'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { STAKE_PRESETS, type ContestMode, type ContestView } from '@poker/protocol';
import { FriendInvitePicker } from '@/components/FriendInvitePicker';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { RoomCodeInput } from '@/components/ui/RoomCodeInput';
import { Select, type SelectOption } from '@/components/ui/Select';
import { StatusChip } from '@/components/ui/StatusChip';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import {
  createContest,
  listContestBrowse,
  listFriends,
  listMyContests,
  listSocialContests,
  type FriendProfile,
} from '@/lib/api';
import { authHref } from '@/lib/authRedirect';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyLabel } from '@/lib/currency';
import { shareOrCopy } from '@/lib/share';
import { useSession } from '@/lib/store';

type TabId = 'upcoming' | 'live' | 'past' | 'mine';
type FormatFilter = 'all' | ContestMode | 'rebuy' | 'sng' | 'turbo';
type AccessFilter = 'all' | 'public' | 'private';
type BuyInFilter = 'any' | string;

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

function statusText(status: ContestView['status']): string {
  if (status === 'registering') return 'Upcoming';
  if (status === 'running') return 'Live';
  if (status === 'completed') return 'Finished';
  return 'Cancelled';
}

function hostName(contest: ContestView, userId: string | null, friends: FriendProfile[]): string {
  if (userId && contest.hostUserId === userId) return 'you';
  const friend = friends.find((item) => item.userId === contest.hostUserId);
  if (friend) return friend.name;
  return contest.entrants.find((entrant) => entrant.userId === contest.hostUserId)?.name ?? 'the host';
}

function inTab(contest: ContestView, tab: TabId, userId: string | null): boolean {
  if (tab === 'upcoming') return contest.status === 'registering';
  if (tab === 'live') return contest.status === 'running';
  if (tab === 'past') return contest.status === 'completed' || contest.status === 'cancelled';
  if (!userId) return false;
  return contest.hostUserId === userId || contest.entrants.some((entrant) => entrant.userId === userId);
}

export function ContestHub({
  signedIn,
  sessionToken,
  displayName,
  onJoinCode,
}: {
  signedIn: boolean;
  sessionToken: string | null;
  displayName: string;
  onJoinCode: (code: string) => Promise<void>;
}) {
  const setChipBalance = useSession((s) => s.setChipBalance);
  const userId = useSession((s) => s.userId);
  const [tab, setTab] = useState<TabId>('upcoming');
  const [format, setFormat] = useState<FormatFilter>('all');
  const [access, setAccess] = useState<AccessFilter>('all');
  const [buyIn, setBuyIn] = useState<BuyInFilter>('any');
  const [query, setQuery] = useState('');
  const [browse, setBrowse] = useState<ContestView[]>([]);
  const [mine, setMine] = useState<ContestView[]>([]);
  const [friends, setFriends] = useState<FriendProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [hostOpen, setHostOpen] = useState(false);
  const [preset, setPreset] = useState<HostPreset | null>(null);
  const [gate, setGate] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const browseReq = listContestBrowse({ silent: true }).catch(() => ({ contests: [] as ContestView[] }));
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
        ? listFriends({ sessionToken, silent: true }).then((result) => result.friends).catch(() => [] as FriendProfile[])
        : Promise.resolve([] as FriendProfile[]);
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
        setFriends(people);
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
  }, [signedIn, sessionToken]);

  const merged = useMemo(() => {
    const byId = new Map<string, ContestView>();
    for (const contest of [...browse, ...mine]) byId.set(contest.id, contest);
    return [...byId.values()];
  }, [browse, mine]);

  const friendIds = useMemo(() => new Set(friends.map((friend) => friend.userId)), [friends]);
  const unsupported = format === 'rebuy' || format === 'sng' || format === 'turbo';

  const matches = (contest: ContestView) => {
    if (unsupported) return false;
    if (format !== 'all' && contest.mode !== format) return false;
    if (access === 'public' && contest.isPrivate) return false;
    if (access === 'private' && !contest.isPrivate) return false;
    if (buyIn !== 'any') {
      const stake = STAKE_PRESETS.find((preset) => preset.id === buyIn);
      if (stake && contest.entryFee !== stake.buyIn) return false;
    }
    const q = query.trim().toLowerCase();
    if (q && !contest.name.toLowerCase().includes(q) && !contest.inviteCode.includes(q)) return false;
    return true;
  };

  const counts = {
    live: merged.filter((contest) => contest.status === 'running').length,
    upcoming: merged.filter((contest) => contest.status === 'registering').length,
    past: merged.filter((contest) => contest.status === 'completed' || contest.status === 'cancelled').length,
    mine: merged.filter((contest) => inTab(contest, 'mine', userId)).length,
  };

  const visible = merged.filter((contest) => inTab(contest, tab, userId) && matches(contest));
  const filtersOn = format !== 'all' || access !== 'all' || buyIn !== 'any' || query.trim() !== '';
  const featured =
    !filtersOn && tab === 'upcoming'
      ? merged.find((contest) => contest.status === 'registering' && !contest.isPrivate) ??
        merged.find((contest) => contest.status === 'running' && !contest.isPrivate) ??
        null
      : null;

  const invited = visible.filter((contest) => userId && (contest.pendingInvites ?? []).some((invite) => invite.userId === userId));
  const friendsContests = visible.filter(
    (contest) => friendIds.has(contest.hostUserId) && contest.hostUserId !== userId && !contest.isPrivate,
  );
  const yours = visible.filter(
    (contest) => userId && (contest.hostUserId === userId || contest.entrants.some((entrant) => entrant.userId === userId)),
  );
  const showSections = signedIn && (tab === 'upcoming' || tab === 'mine');
  const record = useMemo(() => {
    const finished = mine.filter((contest) => contest.status === 'completed');
    let best: number | null = null;
    let whuffies = 0;
    for (const contest of finished) {
      const place = contest.placements.find((row) => row.userId === userId);
      if (!place) continue;
      whuffies += place.prizeWhuffies ?? 0;
      if (best == null || place.place < best) best = place.place;
    }
    return { played: finished.length, best, whuffies, latest: finished[0] ?? null };
  }, [mine, userId]);

  function openHost(next?: HostPreset) {
    if (!signedIn) {
      setGate('Sign in to host a contest');
      return;
    }
    setPreset(next ?? null);
    setHostOpen(true);
  }

  const tabs = signedIn ? TABS : TABS.filter((item) => item.id !== 'mine');

  return (
    <div className="flex w-full flex-col gap-5">
      {!signedIn ? (
        <div className="flex flex-col gap-3 rounded-2xl bg-brass/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-primary">
            <b>Browse contests freely.</b> Sign in to register or host.
            <span className="mt-0.5 block text-xs text-muted">Free. Play money only. 18+.</span>
          </p>
          <div className="flex gap-2">
            <Button href={authHref('sign-up', '/contests')} variant="chrome">Create free account</Button>
            <Button type="button" onClick={() => setGate('Sign in to play contests')}>Sign in</Button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-title-page">Contests</h1>
          <p className="mt-1 text-sm text-muted">Tournaments with friends. Finish top 3 to earn Whuffies.</p>
        </div>
        {signedIn ? (
          <div className="flex flex-wrap gap-2">
            <Link
              href="/contests/manage"
              className="inline-flex h-11 items-center justify-center rounded-[12px] border border-line bg-panel px-4 text-sm font-semibold text-primary transition hover:bg-brand-soft"
            >
              Manage contests
            </Link>
            <button
              type="button"
              className="inline-flex h-11 items-center justify-center rounded-[12px] bg-sidebar px-4 text-sm font-semibold text-on-chrome transition hover:bg-sidebar/90"
              onClick={() => openHost()}
            >
              + Create contest
            </button>
          </div>
        ) : null}
      </div>

      {tab === 'upcoming' && !filtersOn ? (
        featured ? (
          <FeaturedContest
            contest={featured}
            host={hostName(featured, userId, friends)}
            signedIn={signedIn}
            registered={Boolean(userId && featured.entrants.some((entrant) => entrant.userId === userId))}
            onShare={() => {
              const link = `${window.location.origin}/contest/${featured.id}`;
              void shareOrCopy({
                url: link,
                title: featured.name,
                text: `Join ${featured.name} on POKR`,
              }).then((result) => {
                if (result !== 'copied') return;
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1600);
              });
            }}
            copied={copied}
            onGate={() => setGate('Sign in to register')}
          />
        ) : (
          <section className="rounded-[28px] bg-chrome p-6 text-on-chrome [--on-chrome:255_255_255] sm:p-7">
            <p className="text-xs font-bold uppercase tracking-wide text-brass">Featured</p>
            <h2 className="mt-2 font-display text-3xl font-bold">No contest is open</h2>
            <p className="mt-2 max-w-xl text-sm text-on-chrome/80">
              Knockout and Rounds appear here when a host opens one. The host starts it. Winner takes the pot.
            </p>
          </section>
        )
      ) : null}

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(16rem,18rem)]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex gap-5 overflow-x-auto overflow-y-hidden border-b border-line" role="tablist" aria-label="Contest lists">
            {tabs.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                className={`-mb-px shrink-0 border-b-2 pb-2 text-sm font-bold ${tab === item.id ? 'border-sidebar text-primary' : 'border-transparent text-muted'}`}
                onClick={() => setTab(item.id)}
              >
                {item.label}
                <span className="ml-1.5 text-xs font-semibold text-muted">{counts[item.id]}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <FilterSelect
              label="Access"
              value={access}
              onChange={setAccess}
              options={[
                { value: 'all', label: 'Public and private' },
                { value: 'public', label: 'Public' },
                { value: 'private', label: 'Private' },
              ]}
            />
            <FilterSelect
              label="Format"
              value={format}
              onChange={setFormat}
              options={[
                { value: 'all', label: 'All formats' },
                { value: 'chips', label: 'Knockout' },
                { value: 'rounds', label: 'Rounds' },
                { value: 'rebuy', label: 'Rebuy' },
                { value: 'sng', label: 'Sit & Go' },
                { value: 'turbo', label: 'Turbo' },
              ]}
            />
            <FilterSelect
              label="Buy-in"
              value={buyIn}
              onChange={setBuyIn}
              options={[
                { value: 'any', label: 'Any buy-in' },
                ...STAKE_PRESETS.map((stake) => ({
                  value: stake.id,
                  label: formatMoneyLabel(stake.buyIn),
                })),
              ]}
            />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search"
              aria-label="Search"
              className="h-10 min-w-[10rem] flex-1 rounded-full border border-line-strong bg-panel px-3 text-sm text-primary"
            />
          </div>

          {error ? <StatusChip tone="danger">{error}</StatusChip> : null}

          {loading ? (
            <div className="grid gap-3 lg:grid-cols-2" aria-hidden>
              {[0, 1].map((key) => <div key={key} className="h-44 animate-pulse rounded-[24px] bg-raised" />)}
            </div>
          ) : unsupported ? (
            <EmptyBlock
              title={`${format === 'rebuy' ? 'Rebuy' : format === 'sng' ? 'Sit & Go' : 'Turbo'} is not available`}
              body="Knockout and Rounds are the formats you can host. Winner takes the pot."
              onClear={() => setFormat('all')}
            />
          ) : visible.length === 0 ? (
            <EmptyBlock
              title={filtersOn ? 'No contests match these filters' : `No ${tab} contests`}
              body={filtersOn ? 'Clear a filter to see the rest of the list.' : 'Public knockout and rounds contests show up here. Private ones appear under Mine after you host or join.'}
              onClear={filtersOn ? () => { setFormat('all'); setAccess('all'); setBuyIn('any'); setQuery(''); } : undefined}
            />
          ) : showSections ? (
            <div className="flex flex-col gap-4">
              {invited.length > 0 ? (
                <Section title={`Invited to · ${invited.length}`} hint="Private contests. Invite only.">
                  <ul className="flex flex-col">
                    {invited.map((contest) => (
                      <li key={contest.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3 first:border-t-0">
                        <PlayerAvatar userId={contest.hostUserId} size={40} />
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-primary">{contest.name}</p>
                          <p className="text-xs text-muted">{hostName(contest, userId, friends)} invited you · {formatMoneyLabel(contest.entryFee)} chips · {contest.entrants.length}/{contest.fieldSize}</p>
                        </div>
                        <Button href={`/contest/${contest.id}`}>View invite</Button>
                      </li>
                    ))}
                  </ul>
                </Section>
              ) : null}
              {friendsContests.length > 0 ? (
                <Section title="Friends' contests" hint="Public contests hosted by your friends">
                  <ul className="flex flex-col">
                    {friendsContests.map((contest) => (
                      <li key={contest.id} className="flex flex-wrap items-center gap-3 border-t border-line py-3 first:border-t-0">
                        <PlayerAvatar userId={contest.hostUserId} size={40} />
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-primary">{contest.name} <AccessPill private={contest.isPrivate} /></p>
                          <p className="text-xs text-muted">Hosted by {hostName(contest, userId, friends)} · {contest.entrants.length}/{contest.fieldSize} seats</p>
                        </div>
                        <Button href={`/contest/${contest.id}`} variant="chrome">
                          {contest.entryFee > 0 ? `Join · ${formatMoneyLabel(contest.entryFee)}` : 'Join'}
                        </Button>
                      </li>
                    ))}
                  </ul>
                </Section>
              ) : null}
              <Section title="Your contests">
                {yours.length === 0 ? (
                  <p className="text-sm text-muted">Contests you host or join will sit here.</p>
                ) : (
                  <div className="grid gap-3 lg:grid-cols-2">
                    {yours.map((contest) => (
                      <ContestCard key={contest.id} contest={contest} userId={userId} host={hostName(contest, userId, friends)} />
                    ))}
                  </div>
                )}
              </Section>
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {visible.map((contest) => (
                <ContestCard key={contest.id} contest={contest} userId={userId} host={hostName(contest, userId, friends)} />
              ))}
            </div>
          )}

          <form
            className="surface-card flex flex-col items-start gap-3 p-4 sm:flex-row sm:items-end sm:justify-between"
            onSubmit={(event) => {
              event.preventDefault();
              const roomCode = code.trim();
              if (!/^\d{4,8}$/.test(roomCode)) return;
              if (!signedIn) {
                setGate('Sign in to join with a code');
                return;
              }
              void onJoinCode(roomCode);
            }}
          >
            <RoomCodeInput label="Contest code" value={code} onChange={setCode} />
            <button
              type="submit"
              disabled={!/^\d{4,8}$/.test(code)}
              className="inline-flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-[12px] bg-sidebar px-4 text-sm font-semibold text-on-chrome transition hover:bg-sidebar/90 disabled:cursor-not-allowed disabled:border disabled:border-line-strong disabled:bg-raised disabled:text-primary/70 sm:mb-0.5"
            >
              Join with code
            </button>
          </form>
        </div>

        <aside className="grid gap-3 sm:grid-cols-2 xl:flex xl:flex-col">
          {signedIn ? (
            <section className="surface-card p-4">
              <h2 className="text-sm font-bold text-primary">Your record</h2>
              <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                <div>
                  <dt className="text-[11px] uppercase tracking-wide text-caption">Played</dt>
                  <dd className="font-display text-xl font-bold text-primary">{record.played}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wide text-caption">Best</dt>
                  <dd className="font-display text-xl font-bold text-primary">{record.best == null ? '—' : `#${record.best}`}</dd>
                </div>
                <div>
                  <dt className="text-[11px] uppercase tracking-wide text-caption">Whuffies</dt>
                  <dd className="font-display text-xl font-bold text-brass">+{record.whuffies}</dd>
                </div>
              </dl>
              <p className="mt-3 text-xs text-muted">
                {record.latest ? record.latest.name : 'No finished contests yet.'}
              </p>
            </section>
          ) : null}
          <section className="rounded-[24px] bg-chrome p-4 text-on-chrome [--on-chrome:255_255_255]">
            <h2 className="font-display text-lg font-bold">Run your own</h2>
            <p className="mt-1 text-sm text-on-chrome/75">Knockout or Rounds. You start it. Winner takes the pot.</p>
            <button type="button" className="mt-4 flex h-11 w-full items-center justify-center rounded-xl bg-brass text-sm font-bold text-sidebar" onClick={() => openHost()}>
              {signedIn ? '+ Create a contest' : 'Sign in to host'}
            </button>
            {signedIn ? (
              <Button href="/contests/manage" variant="chrome" className="mt-2 h-11 w-full px-4 text-sm">
                Manage my contests
              </Button>
            ) : null}
          </section>
        </aside>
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
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly SelectOption<T>[];
}) {
  return (
    <Select
      size="sm"
      aria-label={label}
      value={value}
      onChange={onChange}
      options={options}
      className="h-10 w-auto min-w-[8.5rem] rounded-full"
    />
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="surface-card p-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-primary">{title}</h2>
        {hint ? <p className="text-xs text-muted">{hint}</p> : null}
      </div>
      {children}
    </section>
  );
}

function EmptyBlock({ title, body, onClear }: { title: string; body: string; onClear?: () => void }) {
  return (
    <div className="surface-empty">
      <p className="text-sm font-semibold text-primary">{title}</p>
      <p className="mt-1 text-sm text-muted">{body}</p>
      {onClear ? <button type="button" className="btn-ghost mt-3" onClick={onClear}>Clear filters</button> : null}
    </div>
  );
}

function AccessPill({ private: isPrivate }: { private: boolean }) {
  return (
    <span className="ml-1 rounded-full bg-raised px-2 py-0.5 text-[11px] font-bold text-muted">
      {isPrivate ? 'Private' : 'Public'}
    </span>
  );
}

function ContestCard({ contest, userId, host }: { contest: ContestView; userId: string | null; host: string }) {
  const registered = Boolean(userId && contest.entrants.some((entrant) => entrant.userId === userId));
  const filled = Math.min(100, Math.round((contest.entrants.length / Math.max(1, contest.fieldSize)) * 100));
  return (
    <article className="surface-card flex flex-col gap-3 p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-chrome text-on-chrome [--on-chrome:255_255_255]">
          <ShellIcon name={contest.mode === 'rounds' ? 'cards' : 'trophy'} size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="break-words font-display text-lg font-bold leading-snug text-primary">{contest.name}</p>
          <p className="mt-0.5 text-xs leading-5 text-muted">
            {contestModeLabel(contest.mode)} · {contest.smallBlind}/{contest.bigBlind} · host {host}
          </p>
        </div>
        <AccessPill private={contest.isPrivate} />
      </div>
      <dl className="grid grid-cols-3 gap-2">
        <Stat label="Buy-in" value={formatMoneyLabel(contest.entryFee)} />
        <Stat label="Prize pool" value={formatMoneyLabel(contest.prizePool)} />
        <Stat label="Players" value={`${contest.entrants.length}/${contest.fieldSize}`} />
      </dl>
      <div className="h-1.5 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full bg-sidebar" style={{ width: `${filled}%` }} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted">
          {contest.status === 'registering' ? 'Starts when the host starts it' : statusText(contest.status)}
        </p>
        {registered && contest.status === 'registering' ? (
          <span className="inline-flex h-9 items-center gap-1 rounded-full border border-line-strong px-3 text-xs font-bold text-positive">Registered</span>
        ) : (
          <Button href={`/contest/${contest.id}`} className="h-9 px-3 text-xs">
            {contest.status === 'registering' ? 'Register' : 'View'}
          </Button>
        )}
      </div>
    </article>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-bold uppercase tracking-wide text-caption">{label}</dt>
      <dd className="font-display text-base font-bold text-primary">{value}</dd>
    </div>
  );
}

function FeaturedContest({
  contest,
  host,
  signedIn,
  registered,
  copied,
  onShare,
  onGate,
}: {
  contest: ContestView;
  host: string;
  signedIn: boolean;
  registered: boolean;
  copied: boolean;
  onShare: () => void;
  onGate: () => void;
}) {
  return (
    <section className="rounded-[28px] bg-chrome p-5 text-on-chrome [--on-chrome:255_255_255] sm:p-6">
      <div className="flex flex-wrap gap-2 text-[11px] font-bold">
        <span className="rounded-full bg-white/10 px-2 py-1">Featured</span>
        <span className="rounded-full bg-white/10 px-2 py-1">Host {host}</span>
        <span className="rounded-full bg-white/10 px-2 py-1">{contest.isPrivate ? 'Private' : 'Public'}</span>
      </div>
      <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="font-display text-3xl font-bold">{contest.name}</h2>
          <p className="mt-1 text-sm text-on-chrome/75">
            {contestModeLabel(contest.mode)} · {contest.fieldSize}-max · {contest.smallBlind}/{contest.bigBlind}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {registered ? (
            <Link href={`/contest/${contest.id}`} className="inline-flex h-11 items-center rounded-xl bg-brass px-4 text-sm font-bold text-sidebar">Registered · view</Link>
          ) : (
            <Link
              href={`/contest/${contest.id}`}
              onClick={(event) => {
                if (!signedIn) {
                  event.preventDefault();
                  onGate();
                }
              }}
              className="inline-flex h-11 items-center rounded-xl bg-brass px-4 text-sm font-bold text-sidebar"
            >
              {signedIn ? 'Register' : 'Sign in to register'}
            </Link>
          )}
          <button type="button" className="inline-flex h-11 items-center rounded-xl border border-white/25 px-4 text-sm font-bold" onClick={onShare}>
            {copied ? 'Link copied' : 'Share link'}
          </button>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <HeroStat label="Buy-in" value={formatMoneyLabel(contest.entryFee)} />
        <HeroStat label="Prize pool" value={formatMoneyLabel(contest.prizePool)} />
        <HeroStat label="Players" value={`${contest.entrants.length} / ${contest.fieldSize}`} />
        <HeroStat label="Start" value="When host starts" />
      </dl>
    </section>
  );
}

function HeroStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-bold uppercase tracking-wide text-on-chrome/60">{label}</dt>
      <dd className="font-display text-xl font-bold">{value}</dd>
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
          <button type="button" className="btn-ghost h-10 w-10 px-0" aria-label="Close" onClick={onClose}>
            <ShellIcon name="close" size={18} />
          </button>
        </div>
        <p className="mt-1 text-sm text-muted">Knockout or Rounds. Each player pays the buy-in. Winner takes the pot. A schedule, repeat, and split prizes are not available.</p>
        <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-caption">
          Name
          <input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} className="mt-1 h-11 w-full rounded-xl border border-line-strong bg-panel px-3 text-sm text-primary" />
        </label>
        <fieldset className="mt-4">
          <legend className="text-xs font-bold uppercase tracking-wide text-caption">Format</legend>
          <div className="mt-2 flex gap-2">
            {(['chips', 'rounds'] as const).map((id) => (
              <button key={id} type="button" className={`h-10 rounded-full px-4 text-sm font-bold ${mode === id ? 'bg-sidebar text-on-chrome' : 'border border-line-strong'}`} onClick={() => setMode(id)}>
                {id === 'chips' ? 'Knockout' : 'Rounds'}
              </button>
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
          <div className="mt-2 flex flex-wrap gap-2">
            {STAKE_PRESETS.map((item) => (
              <button key={item.id} type="button" className={`h-10 rounded-full px-3 text-sm font-bold ${stakeId === item.id ? 'bg-sidebar text-on-chrome' : 'border border-line-strong'}`} onClick={() => setStakeId(item.id)}>
                {item.smallBlind}/{item.bigBlind} · {formatMoneyLabel(item.buyIn)}
              </button>
            ))}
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
            <button type="button" className={`h-10 rounded-full px-4 text-sm font-bold ${access === 'public' ? 'bg-sidebar text-on-chrome' : 'border border-line-strong'}`} onClick={() => setAccess('public')}>
              Public
            </button>
            <button type="button" className={`h-10 rounded-full px-4 text-sm font-bold ${access === 'private' ? 'bg-sidebar text-on-chrome' : 'border border-line-strong'}`} onClick={() => setAccess('private')}>
              Private
            </button>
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
        {error ? <StatusChip tone="danger" className="mt-3">{error}</StatusChip> : null}
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create contest'}</Button>
        </div>
      </form>
    </Modal>
  );
}
