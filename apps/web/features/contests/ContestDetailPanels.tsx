'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import type { ContestView } from '@poker/protocol';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ChipsImage, CurrencyIcon } from '@/components/CurrencyIcon';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { Table } from '@/components/ui';
import type { LastWeekWinner } from '@/lib/api';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyAmount, formatMoneyLabel } from '@/lib/currency';
import { cn } from '@/lib/cn';

export const PAYOUT_LADDER_COPY =
  'Chips split 50% / 25% / 12.5% / remainder across 4th–10th. Whuffies 500 / 300 / 200 / 100 / 25. Dust goes to 1st.';

export function isKnockoutContest(contest: ContestView): boolean {
  return contest.mode === 'chips';
}

export function ordinalPlace(place: number): string {
  const mod100 = place % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${place}th`;
  switch (place % 10) {
    case 1:
      return `${place}st`;
    case 2:
      return `${place}nd`;
    case 3:
      return `${place}rd`;
    default:
      return `${place}th`;
  }
}

export function payoutPlaceLabel(placeFrom: number, placeTo: number): string {
  if (placeFrom === placeTo) return ordinalPlace(placeFrom);
  return `${ordinalPlace(placeFrom)}–${ordinalPlace(placeTo)}`;
}

export function contestStatusPill(contest: ContestView, now: number): string {
  if (contest.status === 'running') return 'Live now';
  if (contest.status === 'completed') return 'Completed';
  if (contest.status === 'cancelled') return 'Cancelled';
  if (contest.startsAt != null) {
    const when = formatStartsAt(contest.startsAt);
    const remain = formatCountdown(contest.startsAt, now);
    return remain ? `Registration open · ${when} · ${remain}` : `Registration open · ${when}`;
  }
  return 'Registration open · Host starts';
}

export function formatStartsAt(ts: number): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  const label = date.toLocaleString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  });
  return `${label} IST`;
}

export function formatCountdown(startsAt: number, now: number): string | null {
  const diff = startsAt - now;
  if (diff <= 0) return 'Starting now';
  const totalMin = Math.floor(diff / 60_000);
  const days = Math.floor(totalMin / (60 * 24));
  const hours = Math.floor((totalMin - days * 60 * 24) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m`;
  return `${Math.max(1, Math.ceil(diff / 1000))}s`;
}

export function useNow(enabled: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!enabled) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [enabled]);
  return now;
}

export function contestBlinds(contest: ContestView): string {
  return contest.blinds
    ? `${contest.blinds.smallBlind}/${contest.blinds.bigBlind}`
    : `${contest.smallBlind}/${contest.bigBlind}`;
}

export function contestLengthLabel(contest: ContestView): string {
  if (contest.mode === 'rounds') {
    return contest.handLimit ? `${contest.handLimit} hands` : 'Rounds';
  }
  return 'Until it ends';
}

export function ContestDetailHero({
  contest,
  hostName,
  isHost,
  isRegistered,
  busy,
  now,
  onRegister,
  onUnregister,
  onStart,
  onInvite,
}: {
  contest: ContestView;
  hostName: string;
  isHost: boolean;
  isRegistered: boolean;
  busy: boolean;
  now: number;
  onRegister: () => void;
  onUnregister: () => void;
  onStart: () => void;
  onInvite: () => void;
}) {
  const knockout = isKnockoutContest(contest);
  const pill = contestStatusPill(contest, now);
  const paid = contest.entryFee > 0;

  return (

    <section className="ct-featured">
      <div className="ct-featured-inner">
        <div className="ct-featured-copy">
        <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-xs">
                <Link
                  href="/contests"
                  className={cn('font-semibold', knockout ? 'text-brass' : 'text-primary')}
                >
                  ← Back to contests
                </Link>
              </p>
              <span
                className={cn(
                  'mt-3 inline-flex rounded-full px-3 py-1 text-xs font-semibold',
                  knockout ? 'bg-brass/25 text-brass-light' : 'bg-brass text-[#1E0536]',
                )}
              >
                {pill}
              </span>
              <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
                <h1
                  className={cn(
                    'font-heading text-[32px] font-bold leading-[0.95] tracking-tight md:text-[44px]',
                    knockout ? 'text-on-chrome' : 'text-[#1E0536]',
                  )}
                >
                  {contest.name}
                </h1>
                {isHost ? (
                  <Button
                    href="/contests/manage"
                    variant={knockout ? 'ghostOnChrome' : 'ghost'}
                    className="h-11"
                  >
                    Manage
                  </Button>
                ) : null}
              </div>
              <p
                className={cn(
                  'mt-3 font-display text-3xl font-bold text-brass',
                  knockout ? 'text-brass' : 'text-[#B8902F]',
                )}
              >
                {formatMoneyLabel(contest.prizePool)}{' '}
                <span
                  className={cn(
                    'text-base font-semibold',
                    knockout ? 'text-on-chrome/80' : 'text-muted',
                  )}
                >
                  chip prize pool
                </span>
              </p>
              <p className={cn('mt-2 text-sm', knockout ? 'text-on-chrome/75' : 'text-muted')}>
                Hosted by {hostName} · {contestModeLabel(contest.mode)} · {contest.fieldSize}-max ·{' '}
                {contestBlinds(contest)}
                {contest.isPrivate ? ' · Private' : ''}
              </p>
              <div className="mt-5 flex flex-wrap gap-2">
                {contest.status === 'registering' && isRegistered ? (
                  <span className="inline-flex min-h-11 items-center gap-1.5 rounded-[12px] bg-positive px-4 text-sm font-semibold text-white">
                    <ShellIcon name="check" size={16} />
                    Registered
                  </span>
                ) : null}
                {contest.status === 'registering' && !isRegistered ? (
                  <Button type="button" disabled={busy} onClick={onRegister}>
                    {paid ? `Register · ${formatMoneyLabel(contest.entryFee)}` : 'Register'}
                  </Button>
                ) : null}
                {contest.status === 'registering' ? (
                  <Button
                    type="button"
                    variant={knockout ? 'ghostOnChrome' : 'ghost'}
                    disabled={busy}
                    onClick={onInvite}
                  >
                    Invite friends
                  </Button>
                ) : null}
                {contest.status === 'registering' && isRegistered && !isHost ? (
                  <Button
                    type="button"
                    variant={knockout ? 'ghostOnChrome' : 'ghost'}
                    disabled={busy}
                    onClick={onUnregister}
                  >
                    Unregister · chips back
                  </Button>
                ) : null}
                {contest.status === 'registering' && isHost ? (
                  <Button type="button" disabled={busy} onClick={onStart}>
                    Start now
                  </Button>
                ) : null}
              </div>
            </div>
          </div>
        </div>
        <div className="ct-featured-art" aria-hidden>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/art/art-leaderboard.webp" alt="" className="max-h-[140px] object-contain" />
        </div>
      </div>
    </section>
  );
}

export function ContestAboutCard({
  contest,
  hostName,
}: {
  contest: ContestView;
  hostName: string;
}) {
  const paid = contest.entryFee > 0;
  const rows: [string, ReactNode][] = [
    ['Host', hostName],
    ['Buy-in', paid ? formatMoneyLabel(contest.entryFee) : 'Free'],
    ['Starting stack', formatMoneyLabel(contest.startingStack)],
    ['Players', `${contest.entrants.length} / ${contest.fieldSize}`],
    ['Blind level', `${contestBlinds(contest)} · fixed`],
    ['Length', contestLengthLabel(contest)],
  ];
  return (
    <section className="surface-card p-5">
      <h2 className="font-display text-lg font-bold text-[#1E0536]">About</h2>
      <dl className="mt-3">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-baseline justify-between gap-3 border-t border-line py-2.5 text-sm first:border-t-0"
          >
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-bold text-[#1E0536]">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function ContestPrizeTable({ contest }: { contest: ContestView }) {
  const rows = contest.payouts ?? [];
  return (
    <section className="surface-card p-5">
      <h2 className="font-display text-lg font-bold text-[#1E0536]">Prize structure</h2>
      <p className="mt-1 text-xs text-muted">{PAYOUT_LADDER_COPY}</p>
      <div className="mt-3 hidden overflow-x-auto md:block">
        <Table framed={false}>
          <thead className="text-left text-[11px] uppercase tracking-wide text-caption">
            <tr>
              <th className="py-2">Place</th>
              <th>
                <span className="inline-flex items-center gap-1">
                  <ChipsImage className="!h-3.5" />
                  Chips
                </span>
              </th>
              <th>
                <span className="inline-flex items-center gap-1">
                  <CurrencyIcon size={13} />
                  Whuffies
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr className="border-t border-line">
                <td className="py-2 text-muted" colSpan={3}>
                  Payouts will show once this contest is listed.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={`${row.placeFrom}-${row.placeTo}`} className="border-t border-line">
                  <td className="py-2 font-bold text-[#1E0536]">
                    {payoutPlaceLabel(row.placeFrom, row.placeTo)}
                  </td>
                  <td className="font-semibold text-brass">
                    {row.chipsEach > 0 ? formatMoneyLabel(row.chipsEach) : '—'}
                  </td>
                  <td className="text-[#1E0536]">{row.whuffiesEach}</td>
                </tr>
              ))
            )}
          </tbody>
        </Table>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2 md:hidden">
        {rows.slice(0, 4).map((row) => (
          <div
            key={`${row.placeFrom}-${row.placeTo}`}
            className="rounded-2xl border border-line bg-white px-3 py-3 text-center"
          >
            <p className="text-[11px] font-bold uppercase tracking-wide text-caption">
              {payoutPlaceLabel(row.placeFrom, row.placeTo)}
            </p>
            <p className="mt-1 font-display text-lg font-bold text-[#B8902F]">
              {row.chipsEach > 0 ? formatMoneyAmount(row.chipsEach) : '—'}
            </p>
            <p className="text-xs text-muted">{row.whuffiesEach} Whuffies</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function ContestWhoIsIn({
  contest,
  userId,
}: {
  contest: ContestView;
  userId: string | null;
}) {
  const shown = contest.entrants.slice(0, 8);
  const extra = Math.max(0, contest.entrants.length - shown.length);
  const spotsLeft = Math.max(0, contest.fieldSize - contest.entrants.length);
  const names = shown
    .map((entrant) => (entrant.userId === userId ? 'You' : entrant.name))
    .slice(0, 3);
  const moreNames = Math.max(0, contest.entrants.length - names.length);

  return (
    <section className="surface-card p-5">
      <h2 className="font-display text-lg font-bold text-[#1E0536]">Who&apos;s in</h2>
      {contest.entrants.length === 0 ? (
        <p className="mt-3 text-sm text-muted">No one registered yet.</p>
      ) : (
        <>
          <div className="mt-4 hidden grid-cols-4 gap-3 md:grid">
            {shown.map((entrant) => (
              <div key={entrant.userId} className="flex flex-col items-center gap-1.5 text-center">
                <PlayerAvatar userId={entrant.userId} size={48} title={entrant.name} />
                <p className="w-full truncate text-xs font-semibold text-[#1E0536]">
                  {entrant.userId === userId ? 'You' : entrant.name}
                </p>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 md:hidden">
            <div className="flex -space-x-2">
              {shown.slice(0, 6).map((entrant) => (
                <span key={entrant.userId} className="rounded-full ring-2 ring-white">
                  <PlayerAvatar userId={entrant.userId} size="sm" title={entrant.name} />
                </span>
              ))}
            </div>
            <p className="min-w-0 truncate text-xs text-muted">
              {names.join(', ')}
              {moreNames > 0 ? ` +${moreNames}` : ''}
            </p>
          </div>
          <p className="mt-3 text-xs text-muted">
            {extra > 0 ? `+${extra} more · ` : ''}
            {spotsLeft} {spotsLeft === 1 ? 'spot' : 'spots'} left
          </p>
        </>
      )}
    </section>
  );
}

export function ContestLastWeekWinners({ winners }: { winners: LastWeekWinner[] }) {
  if (winners.length === 0) return null;
  return (
    <section className="surface-card p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="sm:w-40 sm:shrink-0">
          <p className="text-[11px] font-bold uppercase tracking-wide text-brass">Last week&apos;s winners</p>
          <p className="mt-1 text-xs text-muted">
            {winners[0]?.contestName
              ? `${winners[0].contestName} · ${winners.length} ${winners.length === 1 ? 'winner' : 'winners'}`
              : `${winners.length} ${winners.length === 1 ? 'winner' : 'winners'}`}
          </p>
        </div>
        <ol className="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-4">
          {winners.slice(0, 4).map((winner, index) => (
            <li key={`${winner.contestId}-${winner.userId}`} className="flex min-w-0 items-center gap-2">
              <span className="font-display text-lg font-bold text-[#1E0536]">{index + 1}</span>
              <PlayerAvatar userId={winner.userId} size={36} title={winner.name} />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-[#1E0536]">{winner.name}</span>
                <span className="block truncate text-xs text-muted">
                  {winner.prizeChips > 0 ? formatMoneyLabel(winner.prizeChips) : winner.contestName}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function ContestMobileAbout({ contest }: { contest: ContestView }) {
  const paid = contest.entryFee > 0;
  const rows: [string, string][] = [
    ['Buy-in', paid ? formatMoneyLabel(contest.entryFee) : 'Free'],
    ['Starting stack', formatMoneyLabel(contest.startingStack)],
    ['Players', `${contest.entrants.length} / ${contest.fieldSize}`],
    ['Blinds', `${contestBlinds(contest)} · fixed`],
  ];
  return (
    <section className="surface-card p-4 md:hidden">
      <dl>
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="flex items-baseline justify-between gap-3 border-t border-line py-2.5 text-sm first:border-t-0"
          >
            <dt className="text-muted">{label}</dt>
            <dd className="font-bold text-[#1E0536]">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function useContestTabFromSearch(): 'overview' | 'players' | 'rules' | 'results' | null {
  const [tab, setTab] = useState<'overview' | 'players' | 'rules' | 'results' | null>(null);
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('tab');
    if (raw === 'overview' || raw === 'players' || raw === 'rules' || raw === 'results') {
      setTab(raw);
    }
  }, []);
  return tab;
}

export function contestDefaultTab(contest: ContestView): 'overview' | 'results' {
  return contest.status === 'registering' ? 'overview' : 'results';
}
