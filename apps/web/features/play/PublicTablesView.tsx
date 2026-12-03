'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { STAKE_PRESETS, type StakePreset } from '@poker/protocol';
import { ShellIcon } from '@/components/ShellIcon';
import { FindSeatBar, useQuickMatch } from '@/components/QuickMatchPanel';
import { buttonClass } from '@/components/ui/Button';
import { SeatRing, type SeatMark } from '@/features/play/SeatRing';
import type { PublicTableSummary } from '@/lib/api';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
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
}: {
  table: PublicTableSummary;
  signedIn: boolean;
  busy: boolean;
  onSit: (table: PublicTableSummary) => void;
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
        {full ? (
          <p className="text-sm text-muted">No open seat at this table.</p>
        ) : signedIn ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => onSit(table)}
            className={buttonClass('primary', 'md', 'min-h-11 w-full sm:w-auto sm:min-w-[140px]')}
          >
            {action}
          </button>
        ) : (
          <Link
            href={authHref('sign-in', returnTo)}
            className={buttonClass('primary', 'md', 'min-h-11 w-full sm:w-auto sm:min-w-[140px]')}
          >
            {signInLabel}
          </Link>
        )}
        {empty && !full ? <p className="text-xs text-muted">Be the first to sit</p> : null}
      </div>
    </article>
  );
}

export function PublicTablesView({
  tables,
  loaded,
  error,
  signedIn,
  balance,
  onSit,
  onStartMatch,
  onFound,
}: {
  tables: PublicTableSummary[] | null;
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
  const initial = searchParams.get('stake');
  const [stake, setStake] = useState(initial && initial.length > 0 ? initial : 'all');
  useEffect(() => {
    const next = searchParams.get('stake');
    setStake(next && next.length > 0 ? next : 'all');
  }, [searchParams]);
  const [openOnly, setOpenOnly] = useState(true);
  const [sort, setSort] = useState<SortId>('players');
  const [sortOpen, setSortOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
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
        <p className="text-sm text-muted">
          A free account is required to take a seat.{' '}
          <Link href={authHref('sign-up', '/public')} className="link-sidebar font-semibold">
            Create free account
          </Link>{' '}
          or{' '}
          <Link href={authHref('sign-in', '/public')} className="link-sidebar font-semibold">
            sign in
          </Link>
          .
        </p>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex max-w-full gap-2 overflow-x-auto" role="group" aria-label="Stake">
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
                openOnly ? 'bg-sidebar' : 'bg-line-strong/40',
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
              type="button"
              className={buttonClass('ghost', 'sm', 'min-h-10')}
              aria-expanded={sortOpen}
              onClick={() => setSortOpen((v) => !v)}
            >
              <ShellIcon name="filter" size={16} />
              {sort === 'players' ? 'Most players' : 'Blinds'}
              <ShellIcon name="chevron-down" size={14} />
            </button>
            {sortOpen ? (
              <div className="absolute right-0 z-10 mt-1 min-w-[160px] rounded-xl border border-line bg-panel p-1 shadow-elev-md">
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
              </div>
            ) : null}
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
      />

      {!loaded && !error ? (
        <p className="text-sm text-muted">Loading public tables…</p>
      ) : visible.length === 0 ? (
        <div className="surface-empty-lg text-sm text-muted">
          {list.length === 0 ? 'No public tables are open right now.' : 'No tables match these filters.'}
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
    </div>
  );
}

function StakePresets({
  presets,
  signedIn,
  balance,
  searchingStake,
  onSit,
}: {
  presets: StakePreset[];
  signedIn: boolean;
  balance: number | null;
  searchingStake: string | null;
  onSit: (stakeId: string) => void;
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
                  className={buttonClass('primary', 'md', 'min-h-11 w-full')}
                >
                  {label}
                </button>
              ) : (
                <Link
                  href={authHref('sign-in', `/public?stake=${encodeURIComponent(preset.id)}`)}
                  className={buttonClass('primary', 'md', 'min-h-11 w-full')}
                >
                  Sign in to sit
                </Link>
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
        'shrink-0 rounded-full px-3.5 py-2 text-sm font-semibold',
        on ? 'bg-sidebar text-on-chrome' : 'bg-brand-soft text-primary',
      )}
    >
      {children}
    </button>
  );
}
