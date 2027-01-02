'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { RatingHistoryEntry, RatingOverview } from '@poker/protocol';
import { fetchMyRating } from '@/lib/api';

export function RatingDelta({ before, after }: { before: number; after: number }) {
  const delta = after - before;
  const tone = delta > 0 ? 'text-positive' : delta < 0 ? 'text-danger' : 'text-muted';
  return (
    <span className={`text-sm font-bold tabular-nums ${tone}`}>
      {delta > 0 ? '+' : delta < 0 ? '−' : ''}
      {Math.abs(delta).toLocaleString('en-US')}
    </span>
  );
}

function plural(n: number, word: string): string {
  return `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;
}

function HistoryRow({ entry }: { entry: RatingHistoryEntry }) {
  const when = new Date(entry.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return (
    <li className="flex items-center justify-between gap-3 border-t border-line py-2.5 first:border-t-0">
      <div className="min-w-0">
        {entry.source === 'contest' ? (
          <Link
            href={`/contest/${encodeURIComponent(entry.refId)}`}
            className="block truncate text-sm font-semibold text-primary hover:underline"
          >
            {entry.label}
          </Link>
        ) : (
          <p className="truncate text-sm font-semibold text-primary">{entry.label}</p>
        )}
        <p className="text-xs text-muted">
          {entry.source === 'contest' ? 'Contest' : plural(entry.count, 'hand')} · {when}
        </p>
      </div>
      <div className="flex shrink-0 items-baseline gap-3">
        <RatingDelta before={entry.ratingBefore} after={entry.ratingAfter} />
        <span className="w-12 text-right text-sm tabular-nums text-muted">
          {entry.ratingAfter.toLocaleString('en-US')}
        </span>
      </div>
    </li>
  );
}

export function RatingPanel({ sessionToken }: { sessionToken: string }) {
  const [data, setData] = useState<RatingOverview | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetchMyRating(sessionToken)
      .then((next) => {
        if (!cancelled) setData(next);
      })
      .catch(() => {
        if (!cancelled) setData(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  return (
    <section className="min-w-0 rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="font-display text-lg font-bold text-primary">Skill rating</h2>
        {data?.rating.provisional ? (
          <span
            className="rounded-full border border-line bg-page px-2 py-0.5 text-[11px] font-bold text-muted"
            title="Your rating settles as you play more rated games"
          >
            Provisional
          </span>
        ) : null}
      </div>
      {loading ? (
        <p className="mt-4 text-sm text-muted">Loading rating…</p>
      ) : !data ? (
        <p className="mt-4 text-sm text-muted">Could not load your rating.</p>
      ) : (
        <div className="mt-3 grid gap-5 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
          <div>
            <p className="font-display text-4xl font-bold tabular-nums text-primary">
              {data.rating.value.toLocaleString('en-US')}
            </p>
            <p className="mt-1 text-sm text-muted">
              {plural(data.rating.ratedContests, 'contest')} · {plural(data.rating.ratedHands, 'hand')} rated
            </p>
            <p className="mt-3 text-sm text-muted">
              Contest finishes and chips won or lost against other players at cash tables move your rating.
            </p>
          </div>
          {data.history.length > 0 ? (
            <ol className="min-w-0">
              {data.history.map((entry) => (
                <HistoryRow key={entry.id} entry={entry} />
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted">No rated games yet. Finish a contest or play a hand against another player.</p>
          )}
        </div>
      )}
    </section>
  );
}
