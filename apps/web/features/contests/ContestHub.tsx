'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { STAKE_PRESETS, type ContestMode, type ContestView } from '@poker/protocol';
import { FriendInvitePicker } from '@/components/FriendInvitePicker';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/StatusChip';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import {
  createContest,
  listContestBrowse,
  listMyContests,
} from '@/lib/api';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyLabel } from '@/lib/currency';
import { useSession } from '@/lib/store';

type TabId = 'upcoming' | 'live' | 'past' | 'mine';
type FormatFilter = 'all' | ContestMode;
type AccessFilter = 'all' | 'public' | 'private';

const TABS: { id: TabId; label: string }[] = [
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'live', label: 'Live' },
  { id: 'past', label: 'Past' },
  { id: 'mine', label: 'Mine' },
];

function statusText(status: ContestView['status']): string {
  if (status === 'registering') return 'Upcoming';
  if (status === 'running') return 'Live';
  if (status === 'completed') return 'Completed';
  return 'Cancelled';
}

function whenLabel(contest: ContestView): string {
  const ms = contest.startedAt ?? contest.completedAt ?? contest.createdAt;
  return new Date(ms).toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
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
  const [query, setQuery] = useState('');
  const [browse, setBrowse] = useState<ContestView[]>([]);
  const [mine, setMine] = useState<ContestView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [hostOpen, setHostOpen] = useState(false);
  const [gate, setGate] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const browseReq = listContestBrowse({ silent: true }).catch(() => ({ contests: [] as ContestView[] }));
    const mineReq =
      signedIn && sessionToken
        ? listMyContests({ sessionToken, silent: true }).catch(() => ({ contests: [] as ContestView[] }))
        : Promise.resolve({ contests: [] as ContestView[] });
    void Promise.all([browseReq, mineReq])
      .then(([pub, own]) => {
        if (cancelled) return;
        setBrowse(pub.contests);
        setMine(own.contests);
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

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return merged.filter((contest) => {
      if (tab === 'upcoming' && contest.status !== 'registering') return false;
      if (tab === 'live' && contest.status !== 'running') return false;
      if (tab === 'past' && contest.status !== 'completed' && contest.status !== 'cancelled') return false;
      if (tab === 'mine') {
        if (!userId) return false;
        const hosted = contest.hostUserId === userId;
        const playing = contest.entrants.some((entrant) => entrant.userId === userId);
        if (!hosted && !playing) return false;
      }
      if (format !== 'all' && contest.mode !== format) return false;
      if (access === 'public' && contest.isPrivate) return false;
      if (access === 'private' && !contest.isPrivate) return false;
      if (q && !contest.name.toLowerCase().includes(q) && !contest.inviteCode.includes(q)) return false;
      return true;
    });
  }, [access, format, merged, query, tab, userId]);

  const featured = merged.find((contest) => contest.status === 'registering' && !contest.isPrivate)
    ?? merged.find((contest) => contest.status === 'running' && !contest.isPrivate)
    ?? null;

  const filtersOn = format !== 'all' || access !== 'all' || query.trim() !== '';

  return (
    <div className="flex w-full flex-col gap-4">
      {!signedIn ? (
        <div className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-primary">
            Public contests are open to look at. Sign in to register, host, or see contests you were invited to.
          </p>
          <Button type="button" onClick={() => setGate('Sign in to play contests')}>
            Sign in
          </Button>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex h-10 items-center rounded-xl bg-raised p-1" role="tablist" aria-label="Contest lists">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              className={`h-8 rounded-lg px-3 text-sm font-bold ${tab === item.id ? 'bg-sidebar text-on-chrome' : 'text-muted'}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="ghost" onClick={() => (signedIn ? setHostOpen(true) : setGate('Sign in to host a contest'))}>
            Host a contest
          </Button>
          {signedIn ? <Button href="/contests/manage" variant="ghost">Manage</Button> : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <select
          aria-label="Format"
          value={format}
          onChange={(event) => setFormat(event.target.value as FormatFilter)}
          className="h-10 rounded-full border border-line-strong bg-panel px-3 text-sm font-semibold text-primary"
        >
          <option value="all">All formats</option>
          <option value="chips">Knockout</option>
          <option value="rounds">Rounds</option>
        </select>
        <select
          aria-label="Who can join"
          value={access}
          onChange={(event) => setAccess(event.target.value as AccessFilter)}
          className="h-10 rounded-full border border-line-strong bg-panel px-3 text-sm font-semibold text-primary"
        >
          <option value="all">Public and private</option>
          <option value="public">Public</option>
          <option value="private">Private</option>
        </select>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search name or code"
          className="h-10 min-w-[12rem] flex-1 rounded-full border border-line-strong bg-panel px-3 text-sm text-primary"
        />
      </div>

      <p className="text-xs text-muted">
        Rebuy, sit & go, scheduled starts and split payouts are not available. Knockout and Rounds start when the host starts them. Winner takes the pot. Every finisher earns 1 Whuffie.
      </p>

      {error ? <StatusChip tone="danger">{error}</StatusChip> : null}

      {tab === 'upcoming' && featured && !filtersOn ? (
        <Link href={`/contest/${featured.id}`} className="surface-card flex flex-col gap-2 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-brass">Featured</p>
            <p className="font-display text-2xl font-bold text-primary">{featured.name}</p>
            <p className="text-sm text-muted">
              {contestModeLabel(featured.mode)} · {featured.entrants.length}/{featured.fieldSize} players · {formatMoneyLabel(featured.entryFee)} chip entry
            </p>
          </div>
          <span className="btn-primary inline-flex h-11 items-center px-5">View contest</span>
        </Link>
      ) : null}

      {loading ? (
        <div className="flex flex-col gap-3" aria-hidden>
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-24 animate-pulse rounded-2xl bg-raised" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="surface-empty">
          <p className="text-sm font-semibold text-primary">
            {filtersOn ? 'No contests match these filters' : tab === 'mine' ? 'No contests of yours yet' : `No ${tab} contests`}
          </p>
          <p className="mt-1 text-sm text-muted">
            {filtersOn
              ? 'Clear a filter to see the rest of the list.'
              : 'Public knockout and rounds contests show up here. Private ones appear under Mine after you host or join.'}
          </p>
          {filtersOn ? (
            <button
              type="button"
              className="btn-ghost mt-3"
              onClick={() => {
                setFormat('all');
                setAccess('all');
                setQuery('');
              }}
            >
              Clear filters
            </button>
          ) : null}
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {filtered.map((contest) => (
            <li key={contest.id}>
              <Link href={`/contest/${contest.id}`} className="surface-card flex flex-wrap items-center gap-3 p-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-chrome text-on-chrome [--on-chrome:255_255_255]">
                  <ShellIcon name="trophy" size={20} />
                </div>
                <div className="min-w-[12rem] flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <b className="text-[17px] text-primary">{contest.name}</b>
                    <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-bold text-muted">
                      {contestModeLabel(contest.mode)}
                    </span>
                    <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-bold text-muted">
                      {contest.isPrivate ? 'Private' : 'Public'}
                    </span>
                  </div>
                  <p className="text-xs text-muted">
                    {statusText(contest.status)} · {whenLabel(contest)} · {contest.entrants.length}/{contest.fieldSize} players · blinds {contest.smallBlind}/{contest.bigBlind}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted">Entry</p>
                  <p className="font-display text-lg font-bold text-primary">{formatMoneyLabel(contest.entryFee)}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted">Pot</p>
                  <p className="font-display text-lg font-bold text-primary">{formatMoneyLabel(contest.prizePool)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <form
        className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-end"
        onSubmit={(event) => {
          event.preventDefault();
          if (!signedIn) {
            setGate('Sign in to join with a code');
            return;
          }
          void onJoinCode(code.trim());
        }}
      >
        <label className="flex-1 text-xs font-bold uppercase tracking-wide text-caption">
          Contest code
          <input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            inputMode="numeric"
            className="mt-1 h-11 w-full rounded-xl border border-line-strong bg-panel px-3 text-sm font-semibold tracking-widest text-primary"
            placeholder="4–8 digits"
          />
        </label>
        <Button type="submit" disabled={!code.trim()}>Join with code</Button>
      </form>

      {hostOpen && sessionToken ? (
        <HostDialog
          sessionToken={sessionToken}
          displayName={displayName}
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

function HostDialog({
  sessionToken,
  displayName,
  onClose,
  onCreated,
}: {
  sessionToken: string;
  displayName: string;
  onClose: () => void;
  onCreated: (chipBalance?: number) => void;
}) {
  const [name, setName] = useState(`${displayName}'s Knockout`);
  const [mode, setMode] = useState<ContestMode>('chips');
  const [fieldSize, setFieldSize] = useState(6);
  const [stakeId, setStakeId] = useState(STAKE_PRESETS[1]?.id ?? 'low');
  const [handLimit, setHandLimit] = useState(20);
  const [access, setAccess] = useState<'public' | 'private' | ''>('');
  const [inviteFriendIds, setInviteFriendIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stake = STAKE_PRESETS.find((preset) => preset.id === stakeId) ?? STAKE_PRESETS[0]!;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-overlay/70 p-3 sm:items-center" role="presentation" onClick={onClose}>
      <form
        role="dialog"
        aria-labelledby="host-contest-title"
        className="surface-card max-h-[90vh] w-full max-w-lg overflow-y-auto p-5"
        onClick={(event) => event.stopPropagation()}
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
          <h2 id="host-contest-title" className="font-display text-xl font-bold text-primary">Host a contest</h2>
          <button type="button" className="btn-ghost h-10 w-10 px-0" aria-label="Close" onClick={onClose}>
            <ShellIcon name="close" size={18} />
          </button>
        </div>
        <p className="mt-1 text-sm text-muted">Knockout or Rounds. Each player pays the buy-in. Winner takes the pot. Play chips only.</p>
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
          <select value={fieldSize} onChange={(event) => setFieldSize(Number(event.target.value))} className="mt-1 h-11 w-full rounded-xl border border-line-strong bg-panel px-3 text-sm text-primary">
            {[2, 3, 4, 5, 6, 7, 8, 9].map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </label>
        <fieldset className="mt-4">
          <legend className="text-xs font-bold uppercase tracking-wide text-caption">Buy-in</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {STAKE_PRESETS.map((preset) => (
              <button key={preset.id} type="button" className={`h-10 rounded-full px-3 text-sm font-bold ${stakeId === preset.id ? 'bg-sidebar text-on-chrome' : 'border border-line-strong'}`} onClick={() => setStakeId(preset.id)}>
                {preset.smallBlind}/{preset.bigBlind} · {formatMoneyLabel(preset.buyIn)}
              </button>
            ))}
          </div>
        </fieldset>
        {mode === 'rounds' ? (
          <label className="mt-4 block text-xs font-bold uppercase tracking-wide text-caption">
            Hands
            <select value={handLimit} onChange={(event) => setHandLimit(Number(event.target.value))} className="mt-1 h-11 w-full rounded-xl border border-line-strong bg-panel px-3 text-sm text-primary">
              {[10, 15, 20, 30, 50].map((count) => (
                <option key={count} value={count}>{count}</option>
              ))}
            </select>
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
    </div>
  );
}
