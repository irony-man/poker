'use client';

import { useRouter } from 'next/navigation';
import type { ContestView } from '@poker/protocol';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ChipsImage, CurrencyIcon } from '@/components/CurrencyIcon';
import { Button } from '@/components/ui/Button';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyLabel } from '@/lib/currency';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { cn } from '@/lib/cn';

export type ContestHistoryRow = {
  contest: ContestView;
  place: number | null;
  prizeWhuffies: number;
  prizeChips: number;
  playedAt: number;
};

function placeText(place: number | null): string {
  if (place == null) return '—';
  const suffix =
    place % 10 === 1 && place % 100 !== 11
      ? 'st'
      : place % 10 === 2 && place % 100 !== 12
        ? 'nd'
        : place % 10 === 3 && place % 100 !== 13
          ? 'rd'
          : 'th';
  return `${place}${suffix}`;
}

function signed(n: number): string {
  if (n > 0) return `+${n.toLocaleString()}`;
  if (n < 0) return `−${Math.abs(n).toLocaleString()}`;
  return '—';
}

export function ProfileContestsTab({
  userId,
  history,
  contests,
  stats,
}: {
  userId: string;
  history: ContestHistoryRow[];
  contests: ContestView[];
  stats: { played: number; best: number | null; whuffies: number; chips: number };
}) {
  const router = useRouter();
  const upcoming = contests.find(
    (c) =>
      (c.status === 'registering' || c.status === 'running') &&
      c.entrants.some((e) => e.userId === userId),
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(14rem,0.65fr)]">
      <section className="overflow-hidden rounded-[24px] border border-line bg-white shadow-elev-sm">
        <div className="hidden grid-cols-[minmax(0,1.5fr)_5rem_6rem_6rem_7rem] gap-2 border-b border-line px-4 py-3 text-xs font-semibold text-muted md:grid">
          <span>Contest</span>
          <span>Place</span>
          <span className="inline-flex items-center gap-1">
            <ChipsImage className="!h-3.5" />
            Chips
          </span>
          <span className="inline-flex items-center gap-1">
            <CurrencyIcon size={13} />
            Whuffies
          </span>
          <span />
        </div>
        {history.length === 0 ? (
          <div className="flex flex-col items-start gap-3 px-5 py-6">
            <p className="font-display text-base font-bold text-primary">No completed contests yet</p>
            <p className="text-sm text-muted">Join or host one from Contests.</p>
            <Button href="/contests" variant="gold" size="sm">
              Browse contests
            </Button>
          </div>
        ) : (
          <ul>
            {history.map((row) => {
              const when = new Date(row.playedAt).toLocaleDateString(undefined, {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              });
              return (
                <li
                  key={row.contest.id}
                  className="flex flex-col gap-2 border-b border-line px-4 py-3 last:border-b-0 md:grid md:grid-cols-[minmax(0,1.5fr)_5rem_6rem_6rem_7rem] md:items-center"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex -space-x-2">
                      {row.contest.entrants.slice(0, 3).map((entrant) => (
                        <PlayerAvatar key={entrant.userId} userId={entrant.userId} size={28} title={entrant.name} />
                      ))}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-primary">{row.contest.name}</span>
                      <span className="block text-xs text-muted">
                        {when} · {row.contest.entrants.length} players · {contestModeLabel(row.contest.mode)}
                      </span>
                    </span>
                  </span>
                  <span className="text-sm font-bold text-brass-dim">{placeText(row.place)}</span>
                  <span className={cn('text-sm font-bold tabular-nums', row.prizeChips > 0 ? 'text-positive' : 'text-muted')}>
                    {row.prizeChips > 0 ? signed(row.prizeChips) : '—'}
                  </span>
                  <span className="text-sm font-semibold tabular-nums text-primary">
                    {row.prizeWhuffies > 0 ? signed(row.prizeWhuffies) : '—'}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="md:justify-self-end"
                    onClick={() => {
                      enterMobileFullscreen();
                      router.push(`/contest/${row.contest.id}`);
                    }}
                  >
                    View results
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <aside className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <SideStat value={String(stats.played)} label="Contests played" />
          <SideStat value={stats.best == null ? '—' : placeText(stats.best)} label="Best finish" />
          <SideStat value={formatMoneyLabel(stats.whuffies)} label="Whuffies from contests" />
          <SideStat value={formatMoneyLabel(stats.chips)} label="Chips won" />
        </div>
        {upcoming ? (
          <div className="rounded-[24px] bg-chrome p-4 text-on-chrome [--on-chrome:255_255_255]">
            <span className="rounded-full bg-brass px-2.5 py-0.5 text-[11px] font-bold text-[rgb(var(--accent-ink))]">Registered</span>
            <p className="mt-2 font-display text-lg font-bold">{upcoming.name}</p>
            <p className="text-sm text-on-chrome/75">
              {upcoming.startsAt
                ? new Date(upcoming.startsAt).toLocaleString(undefined, {
                    weekday: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                  })
                : 'Starts when the host is ready'}
              {upcoming.entryFee ? ` · ${formatMoneyLabel(upcoming.entryFee)} buy-in` : ''}
              {upcoming.prizePool ? ` · ${formatMoneyLabel(upcoming.prizePool)} pool` : ''}
            </p>
            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="flex -space-x-2">
                {upcoming.entrants.slice(0, 4).map((entrant) => (
                  <PlayerAvatar key={entrant.userId} userId={entrant.userId} size={28} title={entrant.name} />
                ))}
              </span>
              <Button href={`/contest/${upcoming.id}`} variant="gold" size="sm">
                Open
              </Button>
            </div>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[24px] border border-line bg-[#F7EFE8] p-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/home-knockout.webp" alt="" className="mx-auto max-h-36 object-contain" />
          </div>
        )}
      </aside>
    </div>
  );
}

function SideStat({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[20px] border border-line bg-white px-3 py-3 shadow-elev-sm">
      <p className="font-display text-xl font-bold tabular-nums text-primary">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
