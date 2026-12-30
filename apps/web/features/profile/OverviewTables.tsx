'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { fetchMyTables, type TableKind, type TableSession } from '@/lib/api';
import { cn } from '@/lib/cn';

const KIND_LABEL: Record<TableKind, string> = {
  public: 'Public',
  private: 'Private',
  challenge: 'Challenge',
  contest: 'Contest',
  unknown: 'Table',
};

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
  const day = sameDay
    ? 'Today'
    : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  return `${day} · ${session.sharedHands} hands`;
}

export function OverviewTables({
  sessionToken,
  onSeeAll,
}: {
  sessionToken: string;
  onSeeAll?: () => void;
}) {
  const [tables, setTables] = useState<TableSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    void fetchMyTables(sessionToken, { sort: 'newest', limit: 6 }, { silent: true })
      .then((payload) => {
        if (!cancelled) setTables(payload.tables);
      })
      .catch(() => {
        if (!cancelled) {
          setTables([]);
          setError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  return (
    <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-lg font-bold text-primary">Tables</h2>
        {onSeeAll ? (
          <Button type="button" variant="text" onClick={onSeeAll}>
            See all
          </Button>
        ) : null}
      </div>
      {loading ? (
        <p className="mt-4 text-sm text-muted">Loading tables…</p>
      ) : error ? (
        <p className="mt-4 text-sm text-muted">Could not load tables.</p>
      ) : tables.length === 0 ? (
        <p className="mt-4 text-sm text-muted">Tables you play show up here after the first hand.</p>
      ) : (
        <ul className="mt-3 divide-y divide-line">
          {tables.map((table) => {
            const who =
              table.winner === 'you'
                ? 'You won'
                : table.opponentName
                  ? `${table.opponentName} won`
                  : table.winner === 'tie'
                    ? 'Split'
                    : '—';
            return (
              <li key={table.tableId} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-primary">{table.name}</span>
                  <span className="block text-xs text-muted">
                    {whenLabel(table)} · {who}
                  </span>
                </span>
                <span className="w-fit rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-semibold text-primary">
                  {KIND_LABEL[table.kind] ?? 'Table'}
                </span>
                <span
                  className={cn(
                    'text-sm font-bold tabular-nums sm:w-16 sm:text-right',
                    table.viewerNet > 0 ? 'text-positive' : table.viewerNet < 0 ? 'text-danger' : 'text-muted',
                  )}
                >
                  {signed(table.viewerNet)}
                </span>
                <Button href={`/analysis/${table.tableId}`} variant="ghost" size="sm">
                  Analysis
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
