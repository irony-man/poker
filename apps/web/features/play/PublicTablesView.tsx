'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import { STAKE_PRESETS, type StakePreset } from '@poker/protocol';
import { ShellIcon } from '@/components/ShellIcon';
import { FindSeatBar, useQuickMatch } from '@/components/QuickMatchPanel';
import { AnchoredMenu } from '@/components/ui/AnchoredMenu';
import { buttonClass } from '@/components/ui/Button';
import { SeatRing, type SeatMark } from '@/features/play/SeatRing';
import type { ContestView, PublicTableSummary } from '@/lib/api';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyLabel } from '@/lib/currency';
import { plural } from '@/lib/homeData';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';

type SortId = 'players' | 'blinds';

function buyInOf(table: PublicTableSummary): number | null {
  if (Number.isFinite(table.config?.buyIn)) return table.config.buyIn;
  return STAKE_PRESETS.find((s) => s.id === table.stakeId)?.buyIn ?? null;
}

function blindsOf(table: PublicTableSummary): { sb: number; bb: number } | null {
  const preset = STAKE_PRESETS.find((s) => s.id === table.stakeId);
  const sb = table.config?.smallBlind ?? preset?.smallBlind;
  const bb = table.config?.bigBlind ?? preset?.bigBlind;
  if (sb == null || bb == null) return null;
  return { sb, bb };
}

/** Contests carry blinds + buy-in, not a stakeId; map back to a preset so the stake filter applies. */
function contestStakeId(contest: ContestView): string | null {
  return (
    STAKE_PRESETS.find(
      (s) =>
        s.buyIn === contest.entryFee &&
        s.smallBlind === contest.smallBlind &&
        s.bigBlind === contest.bigBlind,
    )?.id ?? null
  );
}

function stakeLabel(table: PublicTableSummary): string {
  const preset = STAKE_PRESETS.find((s) => s.id === table.stakeId);
  return preset ? `${preset.label} stakes` : table.name;
}

function marksFor(table: PublicTableSummary): SeatMark[] {
  const n = Math.max(1, Math.min(table.maxSeats, 9));
  const filled = Math.max(0, Math.min(table.seatedCount, n));
  return Array.from({ length: n }, (_, i) => (i < filled ? 'taken' : 'empty'));
}

function SeatBadge({ open, seated }: { open: number; seated: number }) {
  if (seated === 0) {
    return <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-muted">Empty</span>;
  }
  if (open === 1) {
    return (
      <span className="rounded-full bg-brass/20 px-2 py-0.5 text-xs font-semibold text-brass">1 seat left</span>
    );
  }
  if (open > 1) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-positive/15 px-2 py-0.5 text-xs font-semibold text-positive">
        <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden />
        {open} open
      </span>
    );
  }
  return <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-muted">Full</span>;
}

function TableCard({
  table,
  signedIn,
  busy,
  onSit,
  onGuestSit,
}: {
  table: PublicTableSummary;
  signedIn: boolean;
  busy: boolean;
  onSit: (table: PublicTableSummary) => void;
  onGuestSit: (context: { label: string; blinds: string; returnTo: string }) => void;
}) {
  const open = Math.max(0, table.maxSeats - table.seatedCount);
  const blinds = blindsOf(table);
  const buyIn = buyInOf(table);
  const full = open === 0;
  const empty = table.seatedCount === 0;
  const action = empty ? 'Open table' : 'Sit down';
  const signInLabel = empty ? 'Sign in to open' : 'Sign in to sit';
  const returnTo = `/public?stake=${encodeURIComponent(table.stakeId)}`;

  return (
    <article className="surface-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-6">
      <div className="flex justify-center rounded-2xl bg-brand-soft px-3 py-3 sm:px-3">
        <SeatRing seats={marksFor(table)} className="hidden sm:block" />
        <SeatRing seats={marksFor(table)} size="sm" className="sm:hidden" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">{stakeLabel(table)}</p>
            <p className="font-display text-[28px] font-bold leading-none text-primary">
              {blinds ? `${blinds.sb}/${blinds.bb}` : table.name}
            </p>
            {table.name ? <p className="mt-1 truncate text-sm text-muted">{table.name}</p> : null}
          </div>
          <SeatBadge open={open} seated={table.seatedCount} />
        </div>
        <div className="flex flex-wrap gap-5 text-sm">
          <div>
            <p className="text-xs text-muted">Players</p>
            <p className="font-semibold tabular-nums text-primary">
              {table.seatedCount} / {table.maxSeats}
            </p>
          </div>
          {buyIn != null ? (
            <div>
              <p className="text-xs text-muted">Buy-in</p>
              <p className="font-semibold tabular-nums text-primary">{formatMoneyLabel(buyIn)}</p>
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {full ? (
            <span className="text-sm text-muted">Table full</span>
          ) : signedIn ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => onSit(table)}
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[12px] bg-sidebar px-4 text-sm font-semibold text-on-chrome transition hover:bg-sidebar/90 disabled:opacity-50 sm:flex-none sm:min-w-[132px]"
            >
              {action}
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                onGuestSit({
                  label: stakeLabel(table),
                  blinds: blinds ? `${blinds.sb}/${blinds.bb}` : table.name,
                  returnTo,
                })
              }
              className="inline-flex min-h-11 flex-1 items-center justify-center rounded-[12px] bg-sidebar px-4 text-sm font-semibold text-on-chrome transition hover:bg-sidebar/90 sm:flex-none sm:min-w-[132px]"
            >
              {signInLabel}
            </button>
          )}
          {signedIn ? (
            <Link
              href={`/table/${table.tableId}?invite=${encodeURIComponent(table.inviteCode)}&mode=spectate`}
              className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-line bg-panel px-4 text-sm font-semibold text-primary transition hover:bg-brand-soft"
            >
              Watch
            </Link>
          ) : (
            <button
              type="button"
              onClick={() =>
                onGuestSit({
                  label: stakeLabel(table),
                  blinds: blinds ? `${blinds.sb}/${blinds.bb}` : table.name,
                  returnTo: `/table/${table.tableId}?invite=${encodeURIComponent(table.inviteCode)}&mode=spectate`,
                })
              }
              className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-line bg-panel px-4 text-sm font-semibold text-primary transition hover:bg-brand-soft"
            >
              Watch
            </button>
          )}
        </div>
        {empty && !full ? <p className="text-xs text-muted">Be the first to sit</p> : null}
      </div>
    </article>
  );
}

function ContestCard({
  contest,
  signedIn,
  userId,
}: {
  contest: ContestView;
  signedIn: boolean;
  userId: string | null;
}) {
  const registered = Boolean(userId && contest.entrants.some((e) => e.userId === userId));
  const full = contest.entrants.length >= contest.fieldSize;
  const filled = Math.min(
    100,
    Math.round((contest.entrants.length / Math.max(1, contest.fieldSize)) * 100),
  );
  const host =
    contest.entrants.find((e) => e.userId === contest.hostUserId)?.name ??
    (userId && contest.hostUserId === userId ? 'you' : 'the host');
  const href = `/contest/${contest.id}`;

  return (
    <article className="surface-card flex flex-col gap-3 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-chrome text-on-chrome [--on-chrome:255_255_255]">
          <ShellIcon name={contest.mode === 'rounds' ? 'cards' : 'trophy'} size={18} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-lg font-bold text-primary">{contest.name}</p>
          <p className="text-xs text-muted">
            {contestModeLabel(contest.mode)} · {contest.smallBlind}/{contest.bigBlind} · host {host}
          </p>
        </div>
        <span className="rounded-full bg-brand-soft px-2 py-0.5 text-xs font-semibold text-muted">
          Public contest
        </span>
      </div>
      <div className="flex flex-wrap gap-5 text-sm">
        <div>
          <p className="text-xs text-muted">Buy-in</p>
          <p className="font-semibold tabular-nums text-primary">
            {contest.entryFee > 0 ? formatMoneyLabel(contest.entryFee) : 'Free'}
          </p>
        </div>
        <div>
          <p className="text-xs text-muted">Prize pool</p>
          <p className="font-semibold tabular-nums text-primary">{formatMoneyLabel(contest.prizePool)}</p>
        </div>
        <div>
          <p className="text-xs text-muted">Players</p>
          <p className="font-semibold tabular-nums text-primary">
            {contest.entrants.length} / {contest.fieldSize}
          </p>
        </div>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-raised">
        <div className="h-full rounded-full bg-sidebar" style={{ width: `${filled}%` }} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted">
          {full ? 'Full — waiting for the host to start' : 'Starts when the host starts it'}
        </p>
        {registered ? (
          <Link href={href} className={buttonClass('primary', 'md', 'min-h-11 sm:min-w-[140px]')}>
            Registered · View
          </Link>
        ) : signedIn ? (
          <Link href={href} className={buttonClass('primary', 'md', 'min-h-11 sm:min-w-[140px]')}>
            {full ? 'View' : 'Register'}
          </Link>
        ) : (
          <Link
            href={authHref('sign-in', href)}
            className={buttonClass('primary', 'md', 'min-h-11 sm:min-w-[140px]')}
          >
            Sign in to register
          </Link>
        )}
      </div>
    </article>
  );
}

export function PublicTablesView({
  tables,
  contests,
  userId,
  loaded,
  error,
  signedIn,
  balance,
  onSit,
  onStartMatch,
  onFound,
}: {
  tables: PublicTableSummary[] | null;
  /** Public contests open for registration; null while not yet loaded. */
  contests?: ContestView[] | null;
  userId?: string | null;
  loaded: boolean;
  error: string | null;
  signedIn: boolean;
  balance: number | null;
  onSit: (table: PublicTableSummary) => void;
  onStartMatch: () => Promise<unknown>;
  onFound: (tableId: string) => void;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initial = searchParams.get('stake') ?? searchParams.get('table');
  const [stake, setStake] = useState(initial && initial.length > 0 ? initial : 'all');
  useEffect(() => {
    const next = searchParams.get('stake') ?? searchParams.get('table');
    setStake(next && next.length > 0 ? next : 'all');
  }, [searchParams]);
  const [openOnly, setOpenOnly] = useState(true);
  const [sort, setSort] = useState<SortId>('players');
  const [sortOpen, setSortOpen] = useState(false);
  const sortTriggerRef = useRef<HTMLButtonElement>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [guestGate, setGuestGate] = useState<{ label: string; blinds: string; returnTo: string } | null>(null);
  const match = useQuickMatch(onFound);

  const list = tables ?? [];
  const seatedSum = list.reduce((n, t) => n + Math.max(0, t.seatedCount), 0);
  const openSum = list.reduce((n, t) => n + Math.max(0, t.maxSeats - t.seatedCount), 0);

  const stakeIds = useMemo(() => {
    const ids = new Set<string>(STAKE_PRESETS.map((s) => s.id));
    for (const t of list) if (t.stakeId) ids.add(t.stakeId);
    const extras = [...ids].filter((id) => !STAKE_PRESETS.some((s) => s.id === id));
    return [...STAKE_PRESETS.map((s) => s.id), ...extras];
  }, [list]);

  const visible = useMemo(() => {
    let rows = list.filter((t) => (stake === 'all' ? true : t.stakeId === stake));
    if (openOnly) rows = rows.filter((t) => t.seatedCount < t.maxSeats);
    const blinds = (t: PublicTableSummary) => blindsOf(t)?.sb ?? 0;
    rows = [...rows].sort((a, b) =>
      sort === 'players' ? b.seatedCount - a.seatedCount || blinds(a) - blinds(b) : blinds(a) - blinds(b),
    );
    return rows;
  }, [list, stake, openOnly, sort]);

  const visibleContests = useMemo(() => {
    let rows = (contests ?? []).filter((c) => !c.isPrivate && c.status === 'registering');
    if (stake !== 'all') rows = rows.filter((c) => contestStakeId(c) === stake);
    if (openOnly) rows = rows.filter((c) => c.entrants.length < c.fieldSize);
    return [...rows].sort((a, b) => b.entrants.length - a.entrants.length);
  }, [contests, stake, openOnly]);

  function selectStake(next: string) {
    setStake(next);
    const params = new URLSearchParams(searchParams.toString());
    if (next === 'all') params.delete('stake');
    else params.set('stake', next);
    const qs = params.toString();
    router.replace(qs ? `/public?${qs}` : '/public', { scroll: false });
  }

  async function sit(table: PublicTableSummary) {
    if (busyId) return;
    setBusyId(table.tableId);
    try {
      enterMobileFullscreen();
      await onSit(table);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-title-page">Public tables</h1>
          <p className="font-prose-muted mt-2 max-w-2xl">
            Open tables for everyone. Sit down, play a few orbits, leave anytime.
          </p>
        </div>
        {loaded && list.length > 0 ? (
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-panel px-3 py-1.5 text-sm font-semibold text-primary">
            <span className="h-1.5 w-1.5 rounded-full bg-positive" aria-hidden />
            On this list · {formatMoneyLabel(seatedSum)} seated · {formatMoneyLabel(openSum)}{' '}
            {plural(openSum, 'seat open', 'seats open')}
          </p>
        ) : null}
      </header>

      {!signedIn ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8C15A]/50 bg-[#FDF6E3] px-4 py-3 text-sm">
          <p className="font-medium text-primary">
            <span className="font-semibold">Watching is free.</span> Sign in or create a free account to take a seat.
          </p>
          <Link
            href={authHref('sign-up', '/public')}
            className="inline-flex h-9 items-center justify-center rounded-[10px] bg-[#E8C15A] px-3.5 text-xs font-semibold text-[#1E0536] shadow-[0_2px_0_#B8902F] transition hover:brightness-105"
          >
            Join free
          </Link>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex max-w-full gap-1 overflow-x-auto overflow-y-hidden rounded-xl border border-line bg-brand-soft/60 p-1"
          role="group"
          aria-label="Stake"
        >
          <FilterChip on={stake === 'all'} onClick={() => selectStake('all')}>
            All stakes
          </FilterChip>
          {stakeIds.map((id) => {
            const preset = STAKE_PRESETS.find((s) => s.id === id);
            return (
              <FilterChip key={id} on={stake === id} onClick={() => selectStake(id)}>
                {preset ? preset.label : id}
              </FilterChip>
            );
          })}
        </div>
        <div className="flex items-center gap-4">
          <button
            type="button"
            role="switch"
            aria-checked={openOnly}
            onClick={() => setOpenOnly((v) => !v)}
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary"
          >
            <span
              className={cn(
                'relative h-6 w-11 rounded-full transition',
                openOnly ? 'bg-positive' : 'bg-line-strong/40',
              )}
            >
              <span
                className={cn(
                  'absolute top-0.5 h-5 w-5 rounded-full bg-panel shadow-elev-sm transition',
                  openOnly ? 'left-5' : 'left-0.5',
                )}
              />
            </span>
            Open seats only
          </button>
          <div className="relative">
            <button
              ref={sortTriggerRef}
              type="button"
              className={buttonClass('ghost', 'sm', 'min-h-10')}
              aria-expanded={sortOpen}
              onClick={() => setSortOpen((v) => !v)}
            >
              <ShellIcon name="filter" size={16} />
              {sort === 'players' ? 'Most players' : 'Blinds'}
              <ShellIcon name="chevron-down" size={14} />
            </button>
            <AnchoredMenu
              open={sortOpen}
              onClose={() => setSortOpen(false)}
              anchorRef={sortTriggerRef}
              align="end"
              className="min-w-[160px] rounded-xl border border-line bg-panel p-1 shadow-elev-md"
            >
              {(
                [
                  ['players', 'Most players'],
                  ['blinds', 'Blinds'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={cn(
                    'block w-full rounded-lg px-3 py-2 text-left text-sm font-semibold',
                    sort === id ? 'bg-sidebar text-on-chrome' : 'text-primary hover:bg-brand-soft',
                  )}
                  onClick={() => {
                    setSort(id);
                    setSortOpen(false);
                  }}
                >
                  {label}
                </button>
              ))}
            </AnchoredMenu>
          </div>
        </div>
      </div>

      {error ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : null}

      <StakePresets
        presets={
          stake === 'all'
            ? [...STAKE_PRESETS]
            : STAKE_PRESETS.some((s) => s.id === stake)
              ? STAKE_PRESETS.filter((s) => s.id === stake)
              : [...STAKE_PRESETS]
        }
        signedIn={signedIn}
        balance={balance}
        searchingStake={match.searchingStake}
        onSit={(stakeId) => void match.sitDown(stakeId, onStartMatch)}
        onGuestSit={setGuestGate}
      />

      {visibleContests.length > 0 ? (
        <section aria-label="Public contests" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-bold text-primary">Public contests</h2>
              <p className="mt-1 text-sm text-muted">
                Not instant seats — register now, the host starts it, winner takes the pot.
              </p>
            </div>
            <Link href="/contests" className="link-sidebar text-sm font-semibold">
              All contests
            </Link>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            {visibleContests.map((contest) => (
              <ContestCard
                key={contest.id}
                contest={contest}
                signedIn={signedIn}
                userId={userId ?? null}
              />
            ))}
          </div>
        </section>
      ) : null}

      {!loaded && !error ? (
        <p className="text-sm text-muted">Loading public tables…</p>
      ) : visible.length === 0 ? (
        <div className="surface-empty-lg text-sm text-muted">
          {visibleContests.length > 0
            ? list.length === 0
              ? 'No public cash tables are open right now — the contests above are open for registration.'
              : 'No cash tables match these filters.'
            : list.length === 0
              ? 'No public tables are open right now.'
              : 'No tables match these filters.'}
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {visible.map((table) => (
            <TableCard
              key={table.tableId}
              table={table}
              signedIn={signedIn}
              busy={busyId === table.tableId}
              onSit={(t) => void sit(t)}
              onGuestSit={setGuestGate}
            />
          ))}
        </div>
      )}

      <FindSeatBar
        tables={tables}
        loaded={loaded}
        balance={balance}
        signedIn={signedIn}
        onStart={onStartMatch}
        match={match}
      />

      {guestGate && typeof document !== 'undefined'
        ? createPortal(
            <div className="fixed inset-0 z-[90] flex items-end justify-center sm:items-center sm:p-4">
              <button
                type="button"
                aria-label="Close sign in sheet"
                className="absolute inset-0 bg-[#1E0536]/60"
                onClick={() => setGuestGate(null)}
              />
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="public-gate-title"
                className="relative z-10 max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-t-[28px] border border-[#D9CDD5] bg-[#FBF7F4] p-5 text-[#1E0536] shadow-[0_20px_50px_rgba(30,5,54,0.28)] sm:rounded-[24px] sm:p-6"
                style={{ paddingBottom: 'max(1.5rem, env(safe-area-inset-bottom))' }}
              >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-[#1E0536]/20 sm:hidden" aria-hidden />
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 id="public-gate-title" className="font-display text-xl font-bold text-[#1E0536]">
                      Sign in to sit down
                    </h2>
                    <p className="mt-1 text-sm text-[#5E4E6E]">
                      Free account · 1,000 starter chips · no real money.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setGuestGate(null)}
                    aria-label="Close"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EFE8EC] text-[#1E0536] transition hover:bg-[#E5DCE2]"
                  >
                    <ShellIcon name="close" size={18} />
                  </button>
                </div>
                <div className="mt-4 rounded-xl border border-[#E4D9E1] bg-[#F3ECF0] px-3.5 py-2.5 text-xs font-semibold text-[#1E0536]">
                  After you sign in: {guestGate.label} · {guestGate.blinds} · take a seat
                </div>
                <div className="mt-4 flex flex-col gap-2.5">
                  <Link
                    href={authHref('sign-up', guestGate.returnTo)}
                    className="inline-flex min-h-12 w-full items-center justify-center rounded-[14px] bg-[#E8C15A] px-4 text-sm font-semibold text-[#1E0536] shadow-[0_3px_0_#B8902F] transition hover:brightness-105"
                  >
                    Create free account
                  </Link>
                  <div className="grid grid-cols-2 gap-2.5">
                    <Link
                      href={authHref('sign-in', guestGate.returnTo)}
                      className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-[#D9CDD5] bg-white px-3 text-sm font-semibold text-[#1E0536] transition hover:bg-[#F3ECF0]"
                    >
                      Sign in
                    </Link>
                    <Link
                      href={authHref('sign-in', guestGate.returnTo)}
                      className="inline-flex min-h-11 items-center justify-center rounded-[12px] border border-[#D9CDD5] bg-white px-3 text-sm font-semibold text-[#1E0536] transition hover:bg-[#F3ECF0]"
                    >
                      Google
                    </Link>
                  </div>
                  <Link
                    href="/solo"
                    className="mt-1 text-center text-xs font-semibold text-[#5E4E6E] underline-offset-4 hover:text-[#1E0536] hover:underline"
                  >
                    Not now — play offline as a guest
                  </Link>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function StakePresets({
  presets,
  signedIn,
  balance,
  searchingStake,
  onSit,
  onGuestSit,
}: {
  presets: StakePreset[];
  signedIn: boolean;
  balance: number | null;
  searchingStake: string | null;
  onSit: (stakeId: string) => void;
  onGuestSit: (context: { label: string; blinds: string; returnTo: string }) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {presets.map((preset) => {
          const short = balance != null && balance < preset.buyIn;
          const finding = searchingStake === preset.id;
          const label = finding ? 'Finding a seat…' : short ? 'Not enough chips' : 'Sit down';
          return (
            <article key={preset.id} className="surface-card flex flex-col gap-3 p-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">{preset.label} stakes</p>
                <p className="font-display text-[28px] font-bold leading-none text-primary">
                  {preset.smallBlind}/{preset.bigBlind}
                </p>
                <p className="mt-2 text-sm text-muted">Buy-in {formatMoneyLabel(preset.buyIn)}</p>
              </div>
              {signedIn ? (
                <button
                  type="button"
                  disabled={short || searchingStake != null}
                  onClick={() => onSit(preset.id)}
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-[12px] bg-sidebar px-3 text-sm font-semibold text-on-chrome transition hover:bg-sidebar/90 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
                >
                  {label}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    onGuestSit({
                      label: `${preset.label} Stakes`,
                      blinds: `${preset.smallBlind}/${preset.bigBlind}`,
                      returnTo: `/public?stake=${encodeURIComponent(preset.id)}`,
                    })
                  }
                  className="inline-flex min-h-11 w-full items-center justify-center rounded-[12px] bg-sidebar px-3 text-sm font-semibold text-on-chrome transition hover:bg-sidebar/90"
                >
                  Sign in to sit
                </button>
              )}
            </article>
          );
        })}
    </div>
  );
}

function FilterChip({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        'shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition',
        on ? 'bg-panel text-primary shadow-sm' : 'text-muted hover:text-primary',
      )}
    >
      {children}
    </button>
  );
}
