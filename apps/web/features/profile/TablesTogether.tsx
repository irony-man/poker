'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { PlayingCard } from '@/components/PlayingCard';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/StatusChip';
import {
  fetchMyTables,
  fetchTablesTogether,
  type TableKind,
  type TableSession,
  type TablesTogetherPayload,
  type TablesTogetherQuery,
  type TogetherHand,
} from '@/lib/api';
import { cn } from '@/lib/cn';

type RangeId = 'all' | '7d' | '30d' | 'year' | 'custom';

const RANGES: { id: RangeId; label: string }[] = [
  { id: 'all', label: 'All time' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'year', label: 'This year' },
  { id: 'custom', label: 'Custom range' },
];

const TYPES: { id: TablesTogetherQuery['type']; label: string }[] = [
  { id: 'all', label: 'All table types' },
  { id: 'public', label: 'Public' },
  { id: 'private', label: 'Private' },
  { id: 'challenge', label: 'Challenge' },
  { id: 'contest', label: 'Contest' },
];

const KIND_LABEL: Record<TableKind, string | null> = {
  public: 'Public table',
  private: 'Private table',
  challenge: 'Challenge',
  contest: 'Contest',
  unknown: null,
};

function rangeWindow(range: RangeId, from: string, to: string): { since?: number; until?: number } {
  const now = Date.now();
  if (range === '7d') return { since: now - 7 * 86_400_000 };
  if (range === '30d') return { since: now - 30 * 86_400_000 };
  if (range === 'year') return { since: new Date(new Date().getFullYear(), 0, 1).getTime() };
  if (range === 'custom') {
    const since = from ? new Date(`${from}T00:00:00`).getTime() : undefined;
    const until = to ? new Date(`${to}T23:59:59`).getTime() : undefined;
    return {
      since: Number.isFinite(since) ? since : undefined,
      until: Number.isFinite(until) ? until : undefined,
    };
  }
  return {};
}

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', hour12: false });
}

function sessionWhen(session: TableSession): string {
  const day = new Date(session.startedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  const span = `${clock(session.startedAt)} – ${clock(session.endedAt)}`;
  if (session.durationMs < 60_000) return `${day} · ${span}`;
  const mins = Math.round(session.durationMs / 60_000);
  const dur = mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`;
  return `${day} · ${span} · ${dur}`;
}

function titleFor(session: TableSession): string {
  if (session.smallBlind == null || session.bigBlind == null) return session.name;
  const blinds = `${session.smallBlind}/${session.bigBlind}`;
  if (session.name.includes(blinds) || session.name.includes(`${session.smallBlind} / ${session.bigBlind}`)) {
    return session.name;
  }
  return `${session.name} · ${blinds}`;
}

function chipText(amount: number): string {
  const abs = Math.abs(Math.round(amount)).toLocaleString('en-US');
  if (amount > 0) return `+${abs}`;
  if (amount < 0) return `−${abs}`;
  return abs;
}

function Net({ amount }: { amount: number }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 text-[15px] font-bold tabular-nums',
        amount > 0 ? 'text-positive' : amount < 0 ? 'text-danger' : 'text-muted',
      )}
    >
      <img src="/chips-stack.webp" alt="" className="h-3.5 w-auto" />
      {chipText(amount)}
    </span>
  );
}

function bestOwner(owner: string | null, opponentName: string | null): string {
  if (owner === 'you') return 'you';
  return owner || opponentName || 'opponent';
}

export function TablesTogether({
  mode,
  username,
  sessionToken,
  onChallenge,
}: {
  mode: 'together' | 'own';
  username?: string;
  sessionToken: string;
  onChallenge?: () => void;
}) {
  const [range, setRange] = useState<RangeId>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [winner, setWinner] = useState<'any' | 'you' | 'them'>('any');
  const [type, setType] = useState<NonNullable<TablesTogetherQuery['type']>>('all');
  const [sort, setSort] = useState<'newest' | 'oldest'>('newest');
  const [dateOpen, setDateOpen] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [moreFilters, setMoreFilters] = useState(false);
  const [payload, setPayload] = useState<TablesTogetherPayload | null>(null);
  const [tables, setTables] = useState<TableSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const queryBase = useMemo<TablesTogetherQuery>(() => {
    const window = rangeWindow(range, from, to);
    return { ...window, winner, type, sort, limit: 4 };
  }, [range, from, to, winner, type, sort]);

  const load = useCallback(
    async (cursor?: { before: number; beforeId: string }) => {
      const query = cursor ? { ...queryBase, ...cursor } : queryBase;
      if (mode === 'own') return fetchMyTables(sessionToken, query);
      if (!username) throw new Error('Missing player');
      return fetchTablesTogether(username, sessionToken, query);
    },
    [mode, queryBase, sessionToken, username],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setOpenId(null);
    void load()
      .then((next) => {
        if (cancelled) return;
        setPayload(next);
        setTables(next.tables);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setPayload(null);
        setTables([]);
        setError(err instanceof Error ? err.message : 'Could not load tables');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [load]);

  const loadMore = async () => {
    if (!payload?.nextBefore || !payload.nextBeforeId || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const next = await load({ before: payload.nextBefore, beforeId: payload.nextBeforeId });
      setPayload(next);
      setTables((prev) => {
        const seen = new Set(prev.map((table) => table.tableId));
        return [...prev, ...next.tables.filter((table) => !seen.has(table.tableId))];
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load more tables');
    } finally {
      setLoadingMore(false);
    }
  };

  const opponentLabel = tables.find((table) => table.opponentName)?.opponentName ?? username ?? 'them';
  const summary = payload?.summary;
  const handsPct =
    summary && summary.sharedHands > 0
      ? Math.round((summary.handsWonViewer / summary.sharedHands) * 100)
      : 0;
  const filtered = payload ? payload.matchCount !== payload.summary.tables : false;
  const rangeLabel = RANGES.find((item) => item.id === range)?.label ?? 'All time';
  const typeLabel = TYPES.find((item) => item.id === type)?.label ?? 'All table types';

  return (
    <section className="surface-card flex flex-col gap-3.5 p-4 sm:p-5">
      {mode === 'together' && summary ? (
        <div className="rounded-[20px] bg-chrome px-4 py-4 text-on-chrome [--on-chrome:255_255_255] sm:px-5">
          <div className="flex items-center justify-between gap-3 text-xs font-extrabold tracking-widest text-brass">
            <span>HEAD TO HEAD · YOU VS {(username ?? opponentLabel).toUpperCase()}</span>
            <span className="font-semibold tracking-normal text-on-chrome/80">All time</span>
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-[auto_auto_auto_1fr] sm:items-end sm:gap-7">
            <Stat label="Tables won" value={`${summary.tablesWonViewer}`} rest={`– ${summary.tablesWonOther}`} />
            <Stat
              label="Hands won"
              value={`${summary.handsWonViewer}`}
              rest={`/ ${summary.sharedHands}`}
            />
            <div>
              <p className="text-xs text-on-chrome/80">Your net vs {username ?? opponentLabel}</p>
              <p className={cn('font-display text-2xl font-bold', summary.viewerNet < 0 ? 'text-danger' : 'text-on-chrome')}>
                {chipText(summary.viewerNet)}
              </p>
            </div>
            <div className="min-w-0">
              <div className="mb-1 flex justify-between text-xs">
                <span>You {handsPct}%</span>
                <span className="text-on-chrome/80">{username ?? opponentLabel} {100 - handsPct}%</span>
              </div>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-on-chrome/30">
                <i className="block h-full bg-positive" style={{ width: `${handsPct}%` }} />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {mode === 'own' && payload ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Kpi label="Tables played" value={payload.stats.tables.toLocaleString('en-US')} note={`Last 90 days · ${payload.stats.tablesLast90Days}`} />
          <Kpi
            label="Hands won"
            value={`${payload.stats.handsWon.toLocaleString('en-US')} / ${payload.stats.hands.toLocaleString('en-US')}`}
            note={payload.stats.hands > 0 ? `${Math.round((payload.stats.handsWon / payload.stats.hands) * 100)}%` : '—'}
          />
          <Kpi
            label="Biggest pot"
            value={payload.stats.biggestPot.toLocaleString('en-US')}
            note={payload.stats.biggestPotTableName ?? '—'}
          />
          <Kpi
            label="Best hand"
            value={payload.stats.bestHandName ?? '—'}
            note={payload.stats.bestHandOwner === 'you' ? 'you' : payload.stats.bestHandOwner ?? ''}
          />
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display text-xl font-bold text-primary">
          {mode === 'own' ? 'Your recent tables' : 'Tables together'}
        </h3>
        <Link href={mode === 'own' ? '/analysis' : `/analysis?vs=${encodeURIComponent(username ?? '')}`} className="inline-flex items-center gap-1.5 text-sm font-bold text-primary">
          <ShellIcon name="analysis" size={14} />
          Open in Analysis
        </Link>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <button type="button" className={filterChipClass(false)} onClick={() => { setDateOpen((v) => !v); setTypeOpen(false); }}>
            <ShellIcon name="calendar" size={16} />
            {rangeLabel}
            <ShellIcon name="chevron-down" size={14} />
          </button>
          {dateOpen ? (
            <div className="absolute left-0 z-20 mt-1 min-w-44 rounded-2xl border border-line-strong bg-panel p-2 shadow-elev-md">
              {RANGES.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={cn('flex h-10 w-full items-center rounded-lg px-3 text-sm font-semibold', item.id === range ? 'bg-raised' : '')}
                  onClick={() => { setRange(item.id); setDateOpen(false); }}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
        <div className="hidden h-10 items-center rounded-xl bg-raised p-1 sm:flex" role="group" aria-label="Who won">
          {([
            ['any', 'Anyone'],
            ['you', 'You won'],
            ['them', mode === 'own' ? 'Others won' : `${username ?? 'They'} won`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={cn('h-8 rounded-lg px-3 text-sm font-bold', winner === id ? 'bg-sidebar text-on-chrome' : 'text-muted')}
              onClick={() => setWinner(id)}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" className="inline-flex h-10 items-center rounded-full border border-line-strong px-3 text-sm font-semibold sm:hidden" onClick={() => setMoreFilters((v) => !v)}>
          More filters
        </button>
        <div className={cn('contents', moreFilters ? '' : 'max-sm:hidden')}>
          <div className="relative">
            <button type="button" className={filterChipClass(false)} onClick={() => { setTypeOpen((v) => !v); setDateOpen(false); }}>
              <ShellIcon name="filter" size={16} />
              {typeLabel}
              <ShellIcon name="chevron-down" size={14} />
            </button>
            {typeOpen ? (
              <div className="absolute left-0 z-20 mt-1 min-w-44 rounded-2xl border border-line-strong bg-panel p-2 shadow-elev-md">
                {TYPES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={cn('flex h-10 w-full items-center rounded-lg px-3 text-sm font-semibold', item.id === type ? 'bg-raised' : '')}
                    onClick={() => { setType(item.id ?? 'all'); setTypeOpen(false); }}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          <button
            type="button"
            className={filterChipClass(false)}
            onClick={() => setSort((value) => (value === 'newest' ? 'oldest' : 'newest'))}
          >
            {sort === 'newest' ? 'Newest first' : 'Oldest first'}
          </button>
          <div className="flex h-10 items-center rounded-xl bg-raised p-1 sm:hidden" role="group" aria-label="Who won">
            {([
              ['any', 'Anyone'],
              ['you', 'You'],
              ['them', 'Them'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={cn('h-8 rounded-lg px-2 text-xs font-bold', winner === id ? 'bg-sidebar text-on-chrome' : 'text-muted')}
                onClick={() => setWinner(id)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {payload ? (
          <span className="ml-auto text-xs text-muted">
            {payload.matchCount} {payload.matchCount === 1 ? 'table' : 'tables'} · {payload.matchHands}{' '}
            {mode === 'own' ? 'hands' : 'shared hands'}
            {filtered ? ' · filtered' : ''}
          </span>
        ) : null}
      </div>

      {range === 'custom' ? (
        <div className="flex flex-wrap gap-2">
          <label className="text-xs text-muted">
            From
            <input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className="ml-2 h-10 rounded-xl border border-line-strong bg-panel px-2 text-sm text-primary" />
          </label>
          <label className="text-xs text-muted">
            To
            <input type="date" value={to} onChange={(event) => setTo(event.target.value)} className="ml-2 h-10 rounded-xl border border-line-strong bg-panel px-2 text-sm text-primary" />
          </label>
        </div>
      ) : null}

      {payload?.truncated ? (
        <p className="text-xs text-muted">Showing the newest 2,000 hands. Older tables are not in this list.</p>
      ) : null}
      {error ? <StatusChip tone="danger" role="alert" className="text-xs">{error}</StatusChip> : null}

      {loading ? <TableSkeleton /> : tables.length === 0 ? (
        <div className="surface-empty">
          <p className="text-sm font-semibold text-primary">
            {filtered ? 'No tables match these filters' : mode === 'own' ? 'No tables yet' : 'No tables together yet'}
          </p>
          <p className="mt-1 text-sm text-muted">
            {filtered
              ? 'Clear a filter to see the rest of the list.'
              : mode === 'own'
                ? 'Tables you play show up here after the first hand, with Analyze on each one.'
                : `You and ${username ?? 'this player'} have not been dealt into the same table. Shared tables show up here after the first hand.`}
          </p>
          {filtered ? (
            <button type="button" className="btn-ghost mt-3" onClick={() => { setRange('all'); setWinner('any'); setType('all'); }}>
              Clear filters
            </button>
          ) : mode === 'together' && onChallenge ? (
            <div className="mt-3 flex flex-wrap gap-2">
              <Button type="button" onClick={onChallenge}>Challenge to heads-up</Button>
              <Button variant="ghost" href="/play">Invite to a table</Button>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {tables.map((table) => (
            <TableCard
              key={table.tableId}
              table={table}
              open={openId === table.tableId}
              onToggle={() => setOpenId((id) => (id === table.tableId ? null : table.tableId))}
              sharedLabel={mode === 'together'}
            />
          ))}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted">
              Showing {tables.length} of {payload?.matchCount ?? tables.length}
            </span>
            {payload?.nextBefore ? (
              <Button type="button" variant="ghost" disabled={loadingMore} onClick={() => void loadMore()}>
                {loadingMore ? 'Loading…' : 'Load more tables'}
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </section>
  );
}

function Stat({ label, value, rest }: { label: string; value: string; rest: string }) {
  return (
    <div>
      <p className="text-xs text-on-chrome/80">{label}</p>
      <p className="font-display text-2xl font-bold">
        {value} <span className="text-base font-semibold text-on-chrome/80">{rest}</span>
      </p>
    </div>
  );
}

function Kpi({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="min-w-0">
      <p className="text-xs font-bold uppercase tracking-wide text-caption">{label}</p>
      <p className="truncate font-display text-xl font-bold text-primary">{value}</p>
      {note ? <p className="truncate text-xs text-muted">{note}</p> : null}
    </div>
  );
}

function filterChipClass(_on: boolean): string {
  return 'inline-flex h-10 items-center gap-1.5 rounded-full border border-line-strong bg-panel px-3 text-sm font-semibold text-primary';
}

function TableSkeleton() {
  return (
    <div className="flex flex-col gap-3" aria-hidden>
      {[0, 1, 2].map((key) => (
        <div key={key} className="animate-pulse rounded-2xl border border-line bg-raised p-4">
          <div className="h-4 w-40 rounded bg-panel" />
          <div className="mt-3 h-3 w-64 rounded bg-panel" />
        </div>
      ))}
    </div>
  );
}

function TableCard({
  table,
  open,
  onToggle,
  sharedLabel,
}: {
  table: TableSession;
  open: boolean;
  onToggle: () => void;
  sharedLabel: boolean;
}) {
  const kind = KIND_LABEL[table.kind];
  const wonLabel = table.winner === 'you' ? 'You won' : table.winner === 'them' ? `${table.opponentName ?? 'They'} won` : 'Tie';
  return (
    <article className={cn('rounded-[18px] border border-line bg-panel p-4', open && 'border-2 border-line-strong shadow-elev-sm')}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-chrome text-on-chrome [--on-chrome:255_255_255]">
          <ShellIcon name="cards" size={22} />
        </div>
        <div className="min-w-[12rem] flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <b className="text-[17px] text-primary">{titleFor(table)}</b>
            {kind ? <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-bold text-muted">{kind}</span> : null}
          </div>
          <p className="text-xs text-muted">
            {sessionWhen(table)} · <b>{table.sharedHands} {sharedLabel ? 'shared ' : ''}{table.sharedHands === 1 ? 'hand' : 'hands'}</b>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
        <NetBlock label="You" amount={table.viewerNet} />
        {table.opponentName ? <NetBlock label={table.opponentName} amount={table.opponentNet ?? 0} /> : null}
        <span
          className={cn(
            'inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-xs font-extrabold',
            table.winner === 'you' ? 'bg-positive/15 text-positive' : table.winner === 'them' ? 'bg-brand-soft text-primary' : 'bg-raised text-muted',
          )}
        >
          <ShellIcon name="trophy" size={13} />
          {wonLabel}
        </span>
        <Link href={`/analysis/${encodeURIComponent(table.tableId)}`} className="btn-ghost inline-flex h-10 items-center gap-1.5 px-3 text-sm">
          <ShellIcon name="analysis" size={16} />
          Analyze
        </Link>
        <button type="button" className="btn-ghost h-10 w-10 px-0" aria-expanded={open} aria-label={open ? 'Hide hands' : 'Show hands'} onClick={onToggle}>
          <ShellIcon name="chevron-down" size={18} className={open ? 'rotate-180' : ''} />
        </button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 pl-0 text-[13px] text-muted sm:pl-16">
        <span className="inline-flex items-center gap-1.5">
          <ShellIcon name="trophy" size={14} />
          Hands won · you {table.viewerHandsWon}
          {table.opponentName ? ` · ${table.opponentName} ${table.opponentHandsWon}` : ''}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <img src="/chips-stack.webp" alt="" className="h-3.5 w-auto" />
          Biggest pot {table.biggestPot.toLocaleString('en-US')}
        </span>
        {table.bestHandName ? (
          <span className="inline-flex items-center gap-1.5">
            <ShellIcon name="sparkles" size={14} />
            Best hand · {table.bestHandName} ({bestOwner(table.bestHandOwner, table.opponentName)})
          </span>
        ) : null}
      </div>
      {open ? (
        <ul className="mt-3 flex flex-col gap-2">
          {table.hands.map((hand) => (
            <HandRow key={hand.id} hand={hand} tableId={table.tableId} />
          ))}
        </ul>
      ) : null}
    </article>
  );
}

function NetBlock({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="min-w-[92px]">
      <p className="text-xs text-muted">{label}</p>
      <Net amount={amount} />
    </div>
  );
}

function HandRow({ hand, tableId }: { hand: TogetherHand; tableId: string }) {
  const headline = hand.foldedName
    ? `${hand.foldedName} folded`
    : hand.winner === 'you'
      ? 'You won'
      : hand.winner === 'split'
        ? 'Split pot'
        : `${hand.winnerName ?? 'They'} won`;
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-[14px] border border-line bg-raised px-3 py-2.5">
      <div className="w-14 shrink-0">
        <p className="text-[11px] font-extrabold tracking-wider text-caption">#{hand.number}</p>
        <p className="text-xs text-muted">{clock(hand.startedAt)}</p>
      </div>
      <div className="min-w-[120px]">
        <p className="text-sm font-bold text-primary">{headline}</p>
        {hand.handName ? <p className="text-xs text-muted">{hand.handName}</p> : null}
      </div>
      <CardRun label="You" cards={hand.viewerCards} />
      {hand.otherName ? <CardRun label={hand.otherName} cards={hand.otherCards} /> : null}
      {hand.board.length > 0 ? <CardRun label="Board" cards={hand.board} /> : null}
      <Net amount={hand.viewerNet} />
      <Link
        href={`/analysis/${encodeURIComponent(tableId)}?hand=${encodeURIComponent(hand.handId)}`}
        className="btn-ghost ml-auto inline-flex h-9 items-center px-3 text-xs"
      >
        Analyze
      </Link>
    </li>
  );
}

function CardRun({ label, cards }: { label: string; cards: string[] | null }) {
  return (
    <div>
      <p className="text-[11px] font-extrabold uppercase tracking-wide text-caption">{label}</p>
      {cards && cards.length > 0 ? (
        <div className="mt-1 flex gap-1">
          {cards.map((code, index) => (
            <PlayingCard key={`${label}-${index}-${code}`} code={code} size="handSm" />
          ))}
        </div>
      ) : (
        <p className="mt-1 text-xs text-muted">Hidden</p>
      )}
    </div>
  );
}
