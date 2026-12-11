'use client';

import { useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/StatusChip';
import { formatHandWhen } from '@/features/progress/playedHand';
import { cn } from '@/lib/cn';
import { shareOrCopy } from '@/lib/share';
import { AnalyseButton } from './AnalyseButton';
import {
  ANALYSIS_PANEL,
  collectOpponents,
  formatTableWhen,
  hasAllIn,
  isShowdown,
  playersHeading,
  viewerMoney,
  type AnalysisHandRow,
} from './analysisHand';
import { HandAnalysisCard } from './HandAnalysisCard';
import { SignedChips } from './SignedChips';

type HandListFilter = 'all' | 'won' | 'lost' | 'showdown' | 'allin';

function passes(hand: AnalysisHandRow, userId: string, filter: HandListFilter): boolean {
  if (filter === 'won') return hand.played.won;
  if (filter === 'lost') return !hand.played.won;
  if (filter === 'showdown') return isShowdown(hand.result, userId);
  if (filter === 'allin') return hasAllIn(hand.result);
  return true;
}

function NetChart({ points }: { points: { n: number; net: number; running: number }[] }) {
  if (points.length === 0) return null;
  const w = 720;
  const h = 180;
  const padX = 28;
  const padY = 24;
  const values = points.flatMap((p) => [p.running, 0]);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (i: number) => (points.length === 1 ? w / 2 : padX + (i * (w - padX * 2)) / (points.length - 1));
  const y = (v: number) => padY + ((max - v) / span) * (h - padY * 2);
  const line = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i)} ${y(p.running)}`).join(' ');
  const peak = points.reduce((best, p) => (p.running > best.running ? p : best), points[0]!);
  const last = points[points.length - 1]!;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="Net chips over hands">
      <line x1={padX} x2={w - padX} y1={y(0)} y2={y(0)} stroke="rgb(var(--text-muted) / 0.35)" />
      {points.map((p, i) => (
        <line
          key={p.n}
          x1={x(i)}
          x2={x(i)}
          y1={y(0)}
          y2={y(p.net)}
          stroke={p.net >= 0 ? 'rgb(var(--positive))' : 'rgb(var(--danger))'}
          strokeWidth="6"
          strokeLinecap="round"
        />
      ))}
      <path d={line} fill="none" stroke="rgb(var(--sidebar))" strokeWidth="2.5" />
      <text x={x(points.indexOf(peak))} y={y(peak.running) - 8} fontSize="11" textAnchor="middle" fill="rgb(var(--text-muted))">
        Peak {peak.running >= 0 ? '+' : '−'}
        {Math.abs(peak.running).toLocaleString()}
      </text>
      <text x={x(points.length - 1)} y={Math.min(h - 6, y(last.running) + 16)} fontSize="11" textAnchor="end" fill="rgb(var(--text-primary))">
        {last.running >= 0 ? '+' : '−'}
        {Math.abs(last.running).toLocaleString()}
      </text>
    </svg>
  );
}

export function TableOverview({
  userId,
  hands,
  loadingMore,
  reviews,
  summary,
  coached,
  pending,
  coachReady,
  coachError,
  onAnalyse,
  onRerun,
  rerunning = false,
  onOpenHand,
  onRematch,
  rematchName,
  handNumbers,
}: {
  userId: string;
  hands: AnalysisHandRow[];
  /** Hand numbers in the full table, when `hands` is a filtered subset. */
  handNumbers?: number[];
  loadingMore: boolean;
  reviews: Record<string, string>;
  summary: string;
  coached: boolean;
  pending?: boolean;
  coachReady: boolean;
  coachError: string | null;
  onAnalyse: () => void;
  onRerun?: (() => void) | null;
  rerunning?: boolean;
  onOpenHand: (handId: string) => void;
  onRematch: (() => void) | null;
  rematchName: string | null;
}) {
  const [filter, setFilter] = useState<HandListFilter>('all');
  const [copied, setCopied] = useState(false);
  const opponents = collectOpponents(hands, userId);
  const names = opponents.map((p) => p.name);
  const title = names.length ? playersHeading(names, 4) : 'This table';
  const first = hands[0]?.played.startedAt ?? 0;
  const last = hands[hands.length - 1]?.played.startedAt ?? first;
  const when = formatTableWhen(first, last);
  const vsBots = hands.length > 0 && hands.every((h) => h.vsBots);
  const shape = opponents.length <= 1 ? 'Heads-up' : `${opponents.length + 1}-handed`;

  const money = hands.map((h) => viewerMoney(h.result, userId));
  const known = money.filter((m): m is NonNullable<typeof m> => m != null);
  const net = known.reduce((sum, m) => sum + m.net, 0);
  const won = hands.filter((h) => h.played.won).length;
  const wonPct = hands.length ? Math.round((won / hands.length) * 100) : 0;
  const showdowns = hands.filter((h) => isShowdown(h.result, userId)).length;
  let best: { pot: number; n: number; name: string | null } | null = null;
  for (let i = 0; i < hands.length; i += 1) {
    const pot = money[i]?.pot ?? 0;
    if (pot > 0 && (!best || pot > best.pot)) {
      const rawName = hands[i]?.played.handName;
      const name = rawName && rawName !== 'Uncontested' ? rawName : null;
      best = { pot, n: handNumbers?.[i] ?? i + 1, name };
    }
  }

  const points = known.length
    ? hands.flatMap((h, i) => {
        const row = money[i];
        if (!row) return [];
        const prior = money.slice(0, i).reduce((sum, m) => sum + (m?.net ?? 0), 0);
        return [{ n: i + 1, net: row.net, running: prior + row.net }];
      })
    : [];

  const counts: Record<HandListFilter, number> = {
    all: hands.length,
    won,
    lost: hands.filter((h) => !h.played.won).length,
    showdown: showdowns,
    allin: hands.filter((h) => hasAllIn(h.result)).length,
  };
  const shown = hands
    .map((hand, index) => ({ hand, number: handNumbers?.[index] ?? index + 1 }))
    .filter(({ hand }) => passes(hand, userId, filter));

  const share = async () => {
    const result = await shareOrCopy({ url: window.location.href, title: 'POKR hand analysis' });
    if (result === 'copied') setCopied(true);
    else if (result === 'failed') setCopied(false);
  };

  return (
    <div>
      <header className="my-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {opponents[0] ? <PlayerAvatar userId={opponents[0].userId} size={48} title={opponents[0].name} /> : null}
          <div className="min-w-0">
            <p className="text-xs text-muted">
              {shape} · {hands.length} {hands.length === 1 ? 'hand' : 'hands'}
              {when ? ` · ${when}` : ''}
              {loadingMore ? ' · loading earlier hands' : ''}
            </p>
            <h1 className="truncate font-display text-3xl font-bold text-primary">{title}</h1>
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={() => void share()}>
            <ShellIcon name="share" size={15} />
            {copied ? 'Link copied' : 'Share'}
          </Button>
          {onRematch && rematchName ? (
            <Button type="button" size="sm" onClick={onRematch}>
              <ShellIcon name="swords" size={15} />
              Rematch {rematchName}
            </Button>
          ) : null}
        </div>
      </header>

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Hands" value={String(hands.length)} hint={when || 'this table'} />
        <Stat label="Won" value={String(won)} hint={hands.length ? `${wonPct}% of hands` : 'no hands'} />
        <div className={`${ANALYSIS_PANEL} px-4 py-3`}>
          <p className="text-[11px] font-bold uppercase tracking-wide text-caption">Net chips</p>
          <p className="mt-1 text-3xl">
            {known.length ? <SignedChips amount={net} className="text-3xl" /> : <span className="font-display font-bold text-muted">—</span>}
          </p>
          <p className="mt-1 text-xs text-muted">
            {known.length === hands.length ? 'across these hands' : known.length ? `from ${known.length} of ${hands.length} hands` : 'not saved'}
          </p>
        </div>
        <Stat
          label="Best pot"
          value={best ? best.pot.toLocaleString() : '—'}
          hint={best ? `Hand #${best.n}${best.name ? ` · ${best.name}` : ''}` : 'no pot saved'}
        />
        <Stat label="Showdowns" value={String(showdowns)} hint={won ? `you won ${hands.filter((h) => h.played.won && isShowdown(h.result, userId)).length}` : 'cards shown'} />
      </div>

      <section className={`${ANALYSIS_PANEL} mb-4 p-4 sm:p-5`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-chrome text-on-chrome [--on-chrome:255_255_255]">
              <ShellIcon name="sparkles" size={16} />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-primary">Table coach</h2>
              <p className="text-xs text-muted">
                {coached ? 'Saved review. Opening it again is free.' : 'A written review of how you played.'}
              </p>
            </div>
          </div>
          {coached ? (
            <div className="flex items-center gap-2">
              {onRerun ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={pending || rerunning}
                  onClick={onRerun}
                >
                  <ShellIcon name="sparkles" size={14} />
                  {pending || rerunning ? 'Rerunning…' : 'Rerun analysis'}
                </Button>
              ) : null}
              <StatusChip tone="positive">
                <ShellIcon name="check" size={12} />
                Analyzed
              </StatusChip>
            </div>
          ) : null}
        </div>
        {!coachReady ? <p className="mt-3 text-sm text-muted">Checking the saved review…</p> : null}
        {coachError ? (
          <StatusChip tone="danger" role="alert" className="mt-3 text-xs normal-case tracking-normal">
            {coachError}
          </StatusChip>
        ) : null}
        {coachReady && pending && coached ? (
          <div className="mt-3 rounded-2xl border border-dashed border-line bg-raised p-4">
            <p className="font-semibold text-primary">Coach is re-reviewing this table</p>
            <p className="mt-1 text-sm text-muted">
              This page updates when the new notes are ready. You&apos;ll also get a notification if you leave.
            </p>
          </div>
        ) : null}
        {coachReady && summary ? <p className="mt-3 text-sm leading-relaxed text-primary">{summary}</p> : null}
        {coachReady && pending && !coached ? (
          <div className="mt-3 rounded-2xl border border-dashed border-line bg-raised p-4">
            <p className="font-semibold text-primary">Coach is reviewing this table</p>
            <p className="mt-1 text-sm text-muted">
              This page updates when the notes are ready. You&apos;ll also get a notification if you leave.
            </p>
          </div>
        ) : null}
        {coachReady && !coached && !pending ? (
          <div className="mt-3 rounded-2xl border border-dashed border-line bg-raised p-4">
            <p className="font-semibold text-primary">Coach hasn&apos;t reviewed this table</p>
            <p className="mt-1 text-sm text-muted">Win chance and the action log are free. The coach writes a note for the table.</p>
            <AnalyseButton className="mt-3" size="md" label="Run coach" onClick={onAnalyse} />
          </div>
        ) : null}
      </section>

      <section className={`${ANALYSIS_PANEL} mb-4 overflow-hidden`}>
        <div className="flex flex-col gap-3 border-b border-line px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div>
            <h2 className="font-display text-lg font-bold text-primary">Hands · {hands.length}</h2>
            {when ? <p className="text-xs text-muted">{when}</p> : null}
          </div>
          <div className="flex gap-1 overflow-x-auto overflow-y-hidden">
            {(
              [
                ['all', 'All'],
                ['won', 'Won'],
                ['lost', 'Lost'],
                ['showdown', 'Showdown'],
                ['allin', 'All-in'],
              ] as const
            ).map(([id, label]) => (
              <Button variant="unstyled"
                key={id}
                type="button"
                aria-pressed={filter === id}
                onClick={() => setFilter(id)}
                className={cn(
                  'inline-flex h-9 shrink-0 items-center gap-1 rounded-full px-3 text-xs font-semibold',
                  filter === id ? 'bg-sidebar text-on-chrome' : 'bg-raised text-primary',
                )}
              >
                {label}
                <span className={filter === id ? 'text-on-chrome/80' : 'text-muted'}>{counts[id]}</span>
              </Button>
            ))}
          </div>
        </div>
        {shown.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted">No hands in this filter.</p>
        ) : (
          <ul>
            {shown.map(({ hand, number }) => (
              <HandAnalysisCard
                key={hand.row.id}
                hand={hand}
                handNumber={number}
                userId={userId}
                review={reviews[hand.row.handId]}
                onOpen={() => onOpenHand(hand.row.handId)}
              />
            ))}
          </ul>
        )}
      </section>
      <p className="mb-4 text-xs text-caption">{formatHandWhen(last) ? `Latest hand ${formatHandWhen(last)}` : ''}</p>

      {points.length > 1 ? (
        <section className={`${ANALYSIS_PANEL} mb-4 p-4 sm:p-5`}>
          <div className="mb-2 flex items-baseline justify-between gap-3">
            <h2 className="font-display text-lg font-bold text-primary">Net chips over hands</h2>
            <p className="text-xs text-muted">Bars are each hand. The line is the running total.</p>
          </div>
          <NetChart points={points} />
          {known.length !== hands.length ? (
            <p className="text-xs text-muted">Hands without a chip total are left out.</p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className={`${ANALYSIS_PANEL} px-4 py-3`}>
      <p className="text-[11px] font-bold uppercase tracking-wide text-caption">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold tabular-nums text-primary">{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  );
}

