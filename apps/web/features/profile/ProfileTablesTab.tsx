'use client';

import { ArtImage } from '@/components/ArtImage';
import { useCallback, useEffect, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import {
  fetchMyTables,
  type TableKind,
  type TableSession,
  type TablesTogetherPayload,
  type TablesTogetherQuery,
} from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatMoneyLabel } from '@/lib/currency';
import { useToastOnMessage } from '@/lib/useToastOnMessage';

type RangeId = 'all' | '7d' | '30d' | 'year';
type TypeId = NonNullable<TablesTogetherQuery['type']>;

const RANGES: { id: RangeId; label: string }[] = [
  { id: 'all', label: 'All time' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'year', label: 'This year' },
];

const TYPES: { id: TypeId; label: string }[] = [
  { id: 'all', label: 'All table types' },
  { id: 'public', label: 'Public' },
  { id: 'private', label: 'Private' },
  { id: 'challenge', label: 'Challenge' },
  { id: 'contest', label: 'Contest' },
];

const KIND_LABEL: Record<TableKind, string> = {
  public: 'Public',
  private: 'Private',
  challenge: 'Challenge',
  contest: 'Contest',
  unknown: 'Table',
};

function rangeWindow(range: RangeId): { since?: number } {
  const now = Date.now();
  if (range === '7d') return { since: now - 7 * 86_400_000 };
  if (range === '30d') return { since: now - 30 * 86_400_000 };
  if (range === 'year') return { since: new Date(new Date().getFullYear(), 0, 1).getTime() };
  return {};
}

function signed(n: number): string {
  const abs = Math.abs(Math.round(n)).toLocaleString();
  if (n > 0) return `+${abs}`;
  if (n < 0) return `−${abs}`;
  return abs;
}

function whenLabel(session: TableSession): string {
  const d = new Date(session.startedAt);
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  const day = sameDay ? 'Today' : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day} · ${session.sharedHands} hands`;
}

export function ProfileTablesTab({ sessionToken }: { sessionToken: string }) {
  const [range, setRange] = useState<RangeId>('all');
  const [type, setType] = useState<TypeId>('all');
  const [payload, setPayload] = useState<TablesTogetherPayload | null>(null);
  const [tables, setTables] = useState<TableSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);

  const load = useCallback(
    async (cursor?: { before: number; beforeId: string }) => {
      const window = rangeWindow(range);
      return fetchMyTables(sessionToken, {
        ...window,
        type,
        sort: 'newest',
        limit: 12,
        ...cursor,
      }, { silent: true });
    },
    [range, sessionToken, type],
  );

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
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

  const stats = payload?.stats;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {RANGES.map((item) => (
          <FilterPill key={item.id} selected={range === item.id} onClick={() => setRange(item.id)}>
            {item.label}
          </FilterPill>
        ))}
        {TYPES.map((item) => (
          <FilterPill key={String(item.id)} selected={type === item.id} onClick={() => setType(item.id)}>
            {item.label}
          </FilterPill>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(14rem,0.6fr)]">
        <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-elev-sm">
          <div className="hidden grid-cols-[minmax(0,1.4fr)_6rem_6rem_7rem_6rem_7rem] gap-2 border-b border-line px-4 py-3 text-xs font-semibold text-muted md:grid">
            <span>Table</span>
            <span>Type</span>
            <span>Players</span>
            <span>Who won</span>
            <span>Net</span>
            <span />
          </div>
          {loading ? (
            <p className="px-4 py-6 text-sm text-muted">Loading tables…</p>
          ) : error ? (
            <p className="px-4 py-6 text-sm text-muted">Could not load tables.</p>
          ) : tables.length === 0 ? (
            <p className="px-4 py-6 text-sm text-muted">Tables you play show up here after the first hand.</p>
          ) : (
            <ul>
              {tables.map((table) => {
                const players = table.hands.flatMap((hand) => [hand.otherName].filter(Boolean));
                const unique = [...new Set(players)].slice(0, 3);
                const who =
                  table.winner === 'you'
                    ? `You · ${signed(table.viewerNet)}`
                    : table.opponentName
                      ? table.opponentName
                      : table.winner === 'tie'
                        ? 'Split'
                        : '—';
                return (
                  <li
                    key={table.tableId}
                    className="flex flex-col gap-2 border-b border-line px-4 py-3 last:border-b-0 md:grid md:grid-cols-[minmax(0,1.4fr)_6rem_6rem_7rem_6rem_7rem] md:items-center"
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-primary">{table.name}</span>
                      <span className="block text-xs text-muted">{whenLabel(table)}</span>
                    </span>
                    <span className="w-fit rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-primary">
                      {KIND_LABEL[table.kind] ?? 'Table'}
                    </span>
                    <span className="flex items-center -space-x-2">
                      {(unique.length > 0 ? unique : [table.opponentName ?? 'You']).map((name, idx) => (
                        <PlayerAvatar key={`${name}-${idx}`} avatarId={idx} size={28} title={String(name)} />
                      ))}
                    </span>
                    <span className="truncate text-sm text-primary">{who}</span>
                    <span
                      className={cn(
                        'text-sm font-bold tabular-nums',
                        table.viewerNet > 0 ? 'text-positive' : table.viewerNet < 0 ? 'text-danger' : 'text-muted',
                      )}
                    >
                      {signed(table.viewerNet)}
                    </span>
                    <Button href={`/analysis/${table.tableId}`} variant="ghost" size="sm" className="md:justify-self-end">
                      Open analysis
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          {payload?.nextBefore ? (
            <div className="border-t border-line px-4 py-3">
              <Button type="button" variant="ghost" size="sm" disabled={loadingMore} onClick={() => void loadMore()}>
                {loadingMore ? 'Loading…' : 'Load more tables'}
              </Button>
            </div>
          ) : null}
        </section>

        <aside className="flex flex-col gap-3">
          <SideStat value={formatMoneyLabel(stats?.tables ?? 0)} label="Tables played" />
          <SideStat
            value={formatMoneyLabel(payload?.summary.tablesWonViewer ?? 0)}
            label="Tables won"
          />
          <SideStat
            value={formatMoneyLabel(stats?.biggestPot ?? 0)}
            label={stats?.biggestPotTableName ? `Biggest pot · ${stats.biggestPotTableName}` : 'Biggest pot'}
          />
          <div className="overflow-hidden rounded-[24px] border border-line bg-[#F7EFE8] p-4">
                        <ArtImage src="/public-tables.webp" alt="" sizes="200px" className="mx-auto h-auto max-h-36 w-auto object-contain" />
          </div>
        </aside>
      </div>
    </div>
  );
}

function FilterPill({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      variant={selected ? 'filterSelected' : 'filter'}
      type="button"
      onClick={onClick}
      className="h-auto px-3 py-1.5 text-xs"
    >
      {children}
    </Button>
  );
}

function SideStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[20px] border border-line bg-white px-4 py-4 shadow-elev-sm">
      <p className="font-display text-2xl font-bold tabular-nums text-primary">{value}</p>
      <p className="text-sm text-muted">{label}</p>
    </div>
  );
}
