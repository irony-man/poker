'use client';

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import type { ContestView } from '@poker/protocol';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import type { LastWeekWinner } from '@/lib/api';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyLabel } from '@/lib/currency';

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
  const pill = contestStatusPill(contest, now);
  const paid = contest.entryFee > 0;

  return (
    <section className="ct-featured">
      <div className="ct-featured-inner">
        <div className="ct-featured-copy">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="flex flex-wrap items-center gap-2 text-xs">
                <Link href="/contests" className="font-semibold text-primary">
                  ← Back to contests
                </Link>
              </p>
              <span className="ct-featured-pill mt-3">{pill}</span>
              <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
                <h1 className="ct-featured-title !mt-0 text-[32px] md:text-[44px]">{contest.name}</h1>
                {isHost ? (
                  <Button href="/contests/manage" variant="ghost" className="h-11">
                    Manage
                  </Button>
                ) : null}
              </div>
              <p className="mt-3 text-sm text-muted">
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
                  <Button type="button" variant="ghost" disabled={busy} onClick={onInvite}>
                    Invite friends
                  </Button>
                ) : null}
                {contest.status === 'registering' && isRegistered && !isHost ? (
                  <Button type="button" variant="ghost" disabled={busy} onClick={onUnregister}>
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
                  {winner.prizeWhuffies > 0 ? `+${winner.prizeWhuffies} Whuffies` : winner.contestName}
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
