'use client';

import { useMemo, useState } from 'react';
import type { ContestHandSummary, ContestView } from '@poker/protocol';
import { MoneyAmount } from '@/components/CurrencyIcon';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { parsePlayedHand } from '@/features/progress/playedHand';
import { SharedHandRow } from '@/features/progress/SharedHandRow';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyLabel } from '@/lib/currency';
import { contestDuration, contestEliminations, contestStackSeries } from './contestDerived';

type ResultTab = 'overview' | 'standings' | 'hands';

function parseContestHand(
  hand: ContestHandSummary,
  contestId: string,
  userId: string | null,
) {
  const startedMs = hand.startedAt ?? hand.endedAt ?? 0;
  const parsed = parsePlayedHand(
    {
      id: hand.id,
      tableId: '',
      handId: hand.id,
      contestId,
      source: 'online',
      startedAt: new Date(startedMs).toISOString(),
      endedAt: hand.endedAt != null ? new Date(hand.endedAt).toISOString() : null,
      resultJson: hand.resultJson ?? {},
    },
    userId ?? '',
  );
  return parsed;
}

export function ContestResults({
  contest,
  hands,
  userId,
  signedIn,
}: {
  contest: ContestView;
  hands: ContestHandSummary[];
  userId: string | null;
  signedIn: boolean;
}) {
  const [tab, setTab] = useState<ResultTab>('overview');
  const [copied, setCopied] = useState(false);
  const series = useMemo(() => contestStackSeries(hands), [hands]);
  const eliminations = useMemo(() => contestEliminations(hands), [hands]);
  const played = signedIn && contest.entrants.some((entrant) => entrant.userId === userId);
  const podium = [...contest.placements].sort((a, b) => a.place - b.place).slice(0, 3);
  const duration = contestDuration(contest.startedAt, contest.completedAt);
  const names = useMemo(() => {
    const found = new Map<string, string>();
    for (const row of series) {
      for (const player of row.players) found.set(player.userId, player.name);
    }
    return [...found.entries()];
  }, [series]);

  if (contest.status === 'running') {
    return (
      <section className="surface-card p-5">
        <h2 className="font-display text-xl font-bold text-primary">This contest is still live</h2>
        <p className="mt-1 text-sm text-muted">Standings below are seats still in, not a final result.</p>
        <LiveBoard contest={contest} />
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {contest.status === 'cancelled' ? (
        <section className="surface-card p-5">
          <h2 className="font-display text-xl font-bold text-primary">Cancelled</h2>
          <p className="mt-1 text-sm text-muted">
            {contest.entryFee > 0
              ? 'This contest did not start. Paid entries were refunded.'
              : 'This contest did not start.'}
          </p>
        </section>
      ) : null}
      {signedIn && !played && contest.status === 'completed' ? (
        <p className="text-sm text-muted">You did not play this contest.</p>
      ) : null}

      <div className="flex h-10 w-fit items-center rounded-xl bg-raised p-1" role="tablist">
        {([
          ['overview', 'Overview'],
          ['standings', 'Standings'],
          ['hands', 'Hands'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`h-8 rounded-lg px-3 text-sm font-bold ${tab === id ? 'bg-sidebar text-on-chrome' : 'text-muted'}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' ? (
        <section className="surface-card flex flex-col gap-4 p-5">
          {contest.handsPlayed === 0 ? (
            <p className="text-sm text-muted">No hands were played.</p>
          ) : (
            <ol className="grid gap-3 sm:grid-cols-3">
              {podium.map((place) => (
                <li key={place.userId} className="rounded-2xl bg-raised p-4">
                  <p className="text-xs font-bold uppercase tracking-wide text-caption">#{place.place}</p>
                  <p className="font-display text-xl font-bold text-primary">{place.name}</p>
                  {(place.prizeChips ?? 0) > 0 ? (
                    <MoneyAmount amount={place.prizeChips} showChips prefix="+" className="text-sm font-bold text-positive" />
                  ) : null}
                </li>
              ))}
            </ol>
          )}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Hands" value={String(contest.handsPlayed)} />
            <Stat label="Pot" value={formatMoneyLabel(contest.prizePool)} />
            <Stat label="Duration" value={duration ?? '—'} />
            <Stat label="Blinds" value={`${contest.smallBlind}/${contest.bigBlind}`} />
          </div>
          <p className="text-sm text-muted">
            {contestModeLabel(contest.mode)}. Winner takes the pot. Rake-free. Every finisher earns 1 Whuffie. Blinds stay at {contest.smallBlind}/{contest.bigBlind} for the whole contest.
          </p>
          {eliminations.length > 0 ? (
            <div>
              <h3 className="text-sm font-bold text-primary">Elimination order</h3>
              <ol className="mt-2 flex flex-col gap-1 text-sm text-muted">
                {eliminations.map((bust, index) => (
                  <li key={bust.userId}>
                    {index + 1}. {bust.name} · hand #{bust.handNumber}
                    {bust.byName ? ` · ${bust.byName} won the hand` : ''}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          {series.length > 1 ? <ChipGraph series={series} names={names} /> : null}
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              const url = window.location.href;
              void navigator.clipboard.writeText(url).then(() => {
                setCopied(true);
                window.setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            <ShellIcon name="link" size={16} />
            {copied ? 'Link copied' : 'Copy result link'}
          </Button>
        </section>
      ) : null}

      {tab === 'standings' ? (
        <ol className="surface-card flex flex-col gap-2 p-4">
          {[...contest.placements].sort((a, b) => a.place - b.place).map((place) => (
            <li key={place.userId} className="flex items-center justify-between gap-3 rounded-xl bg-raised px-3 py-2">
              <span className="min-w-0 truncate text-sm font-semibold text-primary">
                #{place.place} {place.name}
                {place.userId === contest.hostUserId ? <span className="ml-2 text-xs text-muted">Host</span> : null}
              </span>
              <span className="flex shrink-0 items-center gap-3">
                {(place.prizeChips ?? 0) > 0 ? (
                  <MoneyAmount amount={place.prizeChips} showChips prefix="+" className="text-sm font-bold text-positive" />
                ) : (
                  <span className="text-xs text-muted">No chip prize</span>
                )}
                {(place.prizeWhuffies ?? 0) > 0 ? (
                  <MoneyAmount amount={place.prizeWhuffies} showWhuffies prefix="+" className="text-sm font-bold" />
                ) : null}
              </span>
            </li>
          ))}
          {contest.placements.length === 0 ? <p className="text-sm text-muted">No final places were recorded.</p> : null}
        </ol>
      ) : null}

      {tab === 'hands' ? (
        hands.length === 0 ? (
          <p className="surface-empty text-sm text-muted">No hands were played.</p>
        ) : (
          <ol className="flex flex-col gap-3">
            {hands.map((hand) => (
              <SharedHandRow
                key={hand.id}
                hand={parseContestHand(hand, contest.id, userId)}
                handNumber={hand.handNumber}
                chipsWon={hand.winners.reduce((sum, winner) => sum + winner.amount, 0)}
              />
            ))}
          </ol>
        )
      ) : null}
    </div>
  );
}

function LiveBoard({ contest }: { contest: ContestView }) {
  const rows = contest.assignments.length > 0 ? contest.assignments : contest.entrants.map((entrant) => ({
    userId: entrant.userId,
    tableId: contest.tableId,
    matchId: null,
    eliminated: false,
    place: null,
  }));
  return (
    <ul className="mt-3 flex flex-col gap-2">
      {rows.map((row) => {
        const name = contest.entrants.find((entrant) => entrant.userId === row.userId)?.name ?? 'Player';
        return (
          <li key={row.userId} className="flex items-center justify-between rounded-xl bg-raised px-3 py-2 text-sm">
            <span className="font-semibold text-primary">{name}</span>
            <span className="text-muted">{row.eliminated ? `Out${row.place ? ` · #${row.place}` : ''}` : 'Still in'}</span>
          </li>
        );
      })}
    </ul>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-wide text-caption">{label}</p>
      <p className="font-display text-xl font-bold text-primary">{value}</p>
    </div>
  );
}

function ChipGraph({
  series,
  names,
}: {
  series: { handNumber: number; players: { userId: string; stack: number }[] }[];
  names: [string, string][];
}) {
  const width = 640;
  const height = 180;
  const maxStack = Math.max(1, ...series.flatMap((row) => row.players.map((player) => player.stack)));
  const strokes = ['text-primary', 'text-brass', 'text-positive', 'text-danger', 'text-muted'];
  return (
    <div>
      <h3 className="text-sm font-bold text-primary">Chip counts</h3>
      <svg viewBox={`0 0 ${width} ${height}`} className="mt-2 h-44 w-full" role="img" aria-label="Chip counts by hand">
        {names.map(([userId], index) => {
          const points = series
            .map((row, step) => {
              const stack = row.players.find((player) => player.userId === userId)?.stack;
              if (stack == null) return null;
              const x = series.length === 1 ? width / 2 : (step / (series.length - 1)) * width;
              const y = height - (stack / maxStack) * (height - 8) - 4;
              return `${x},${y}`;
            })
            .filter((point): point is string => point != null);
          if (points.length < 2) return null;
          return <polyline key={userId} fill="none" stroke="currentColor" strokeWidth="2" points={points.join(' ')} className={strokes[index % strokes.length]} />;
        })}
      </svg>
      <p className="mt-1 text-xs text-muted">
        {names.map(([, name]) => name).join(' · ')}
      </p>
    </div>
  );
}
