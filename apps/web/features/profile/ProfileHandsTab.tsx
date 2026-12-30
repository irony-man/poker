'use client';

import { useEffect, useState } from 'react';
import { MILESTONE_BADGES } from '@poker/protocol';
import { PlayingCard } from '@/components/PlayingCard';
import { sortCards } from '@/lib/sortCards';
import { Button } from '@/components/ui/Button';
import { fetchMyHandStats, type MyHandStats } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatMoneyLabel } from '@/lib/currency';

const CARD_HINTS: Record<string, string[]> = {
  'four of a kind': ['Ks', 'Kh', 'Kd', 'Kc', '9d'],
  'full house': ['As', 'Ah', 'Ad', 'Ks', 'Kh'],
  flush: ['Ah', 'Kh', '9h', '6h', '2h'],
  'nut flush': ['Ah', 'Kh', 'Qh', 'Jh', '9h'],
  straight: ['9s', '8h', '7d', '6c', '5s'],
  'three of a kind': ['Qs', 'Qh', 'Qd', '8c', '3s'],
  'two pair': ['As', 'Ah', 'Ks', 'Kd', '9c'],
  pair: ['As', 'Ah', 'Kd', '9c', '4s'],
};

function cardsFor(handName: string): string[] {
  const key = handName.trim().toLowerCase();
  return CARD_HINTS[key] ?? ['As', 'Ks', 'Qs', 'Js', 'Ts'];
}

function formatWhen(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  if (sameDay) return 'today';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function ProfileHandsTab({
  handsPlayed,
  sessionToken,
  equippedBadgeId = null,
  savingBadge = false,
  onEquipBadge,
}: {
  handsPlayed: number;
  sessionToken: string;
  equippedBadgeId?: string | null;
  savingBadge?: boolean;
  onEquipBadge?: (badgeId: string | null) => void;
}) {
  const [stats, setStats] = useState<MyHandStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void fetchMyHandStats(sessionToken)
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch(() => {
        if (!cancelled) setStats(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);

  const unlockedCount = MILESTONE_BADGES.filter((badge) => handsPlayed >= badge.hands).length;
  const railFill =
    MILESTONE_BADGES.length <= 1
      ? 100
      : Math.min(100, (Math.max(0, unlockedCount - 1) / (MILESTONE_BADGES.length - 1)) * 100);
  const winPct =
    stats && stats.handsPlayed > 0 ? Math.round((stats.handsWon / stats.handsPlayed) * 100) : null;
  const bestHands =
    stats?.bestHands && stats.bestHands.length > 0
      ? stats.bestHands
      : stats?.bestHand
        ? [{ handName: stats.bestHand.handName, net: 0, at: stats.bestHand.at, tableName: null }]
        : [];
  const positions = stats?.byPosition ?? [];
  const maxPos = Math.max(1, ...positions.map((p) => p.winRate));

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-primary">Milestones</h2>
          <p className="max-w-sm text-right text-xs text-muted">
            Select an unlocked milestone to show its badge on your profile
          </p>
        </div>
        <div className="mt-6 overflow-x-auto pb-1">
          <div className="relative mx-auto flex min-w-[640px] items-start justify-between px-2">
            <div className="absolute left-8 right-8 top-5 h-1.5 rounded-full bg-line" aria-hidden />
            <div
              className="absolute left-8 top-5 h-1.5 rounded-full bg-sidebar"
              style={{ width: `calc(${railFill}% - 4rem)` }}
              aria-hidden
            />
            {MILESTONE_BADGES.map((badge) => {
              const unlocked = handsPlayed >= badge.hands;
              const equipped = equippedBadgeId === badge.id;
              const remaining = Math.max(0, badge.hands - handsPlayed);
              return (
                <div key={badge.id} className="relative z-[1] flex w-[88px] flex-col items-center text-center">
                  <Button
                    type="button"
                    variant={equipped ? 'choiceSelected' : unlocked ? 'ink' : 'ghost'}
                    disabled={!unlocked || !onEquipBadge || savingBadge}
                    onClick={() => onEquipBadge?.(equipped ? null : badge.id)}
                    className="h-11 w-11 rounded-full px-0 text-[11px]"
                    aria-pressed={equipped}
                    aria-label={`${badge.label} at ${badge.hands.toLocaleString()} hands`}
                  >
                    {badge.hands >= 1000 ? `${Math.round(badge.hands / 100) / 10}k`.replace('.0k', 'k') : badge.hands}
                  </Button>
                  <p className="mt-2 text-[11px] font-semibold leading-tight text-primary">{badge.label}</p>
                  <p className={cn('mt-0.5 text-[10px] font-semibold', unlocked ? 'text-positive' : 'text-muted')}>
                    {equipped ? 'Equipped' : unlocked ? 'Unlocked' : `${remaining.toLocaleString()} to go`}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Kpi value={formatMoneyLabel(handsPlayed)} label="Hands played" />
        <Kpi
          value={stats ? formatMoneyLabel(stats.handsWon) : loading ? '…' : '—'}
          label={winPct != null ? `Hands won · ${winPct}%` : 'Hands won'}
        />
        <Kpi
          value={stats ? formatMoneyLabel(stats.showdownsWon) : loading ? '…' : '—'}
          label="Showdowns won"
        />
        <Kpi value={stats?.favouriteTable?.name ?? (loading ? '…' : '—')} label="Favourite table" />
        <Kpi value={stats?.bestHand?.handName ?? (loading ? '…' : '—')} label="Best hand" />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
          <h2 className="font-display text-lg font-bold text-primary">Best hands</h2>
          {loading ? (
            <p className="mt-4 text-sm text-muted">Loading…</p>
          ) : bestHands.length === 0 ? (
            <p className="mt-4 text-sm text-muted">Play a few hands to fill this list.</p>
          ) : (
            <ul className="mt-4 flex flex-col gap-4">
              {bestHands.slice(0, 4).map((hand) => (
                <li key={`${hand.handName}-${hand.at}`} className="flex flex-wrap items-center gap-3">
                  <span className="flex items-end">
                    {sortCards(cardsFor(hand.handName)).map((code, idx) => (
                      <span key={code + idx} className={idx > 0 ? '-ml-3' : undefined}>
                        <PlayingCard code={code} size="handSm" dealDelay={0} />
                      </span>
                    ))}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-primary">{hand.handName}</span>
                    <span className="block text-xs text-muted">
                      {hand.tableName ? `${hand.tableName} · ` : ''}
                      {formatWhen(hand.at)}
                    </span>
                  </span>
                  {hand.net !== 0 ? (
                    <span className={cn('text-sm font-bold tabular-nums', hand.net > 0 ? 'text-positive' : 'text-danger')}>
                      {hand.net > 0 ? '+' : '−'}
                      {Math.abs(hand.net).toLocaleString()}
                    </span>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
          <h2 className="font-display text-lg font-bold text-primary">By position</h2>
          {positions.length === 0 ? (
            <p className="mt-4 text-sm text-muted">
              {loading ? 'Loading…' : 'Position win rates show up after you play more hands.'}
            </p>
          ) : (
            <div className="mt-6 flex h-44 items-end justify-between gap-2">
              {positions.map((row, idx) => {
                const pct = Math.max(8, Math.round((row.winRate / Math.max(maxPos, 1)) * 100));
                const last = idx === positions.length - 1;
                return (
                  <div key={row.position} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                    <div
                      className={cn('w-full rounded-t-lg', last ? 'bg-brass' : 'bg-sidebar')}
                      style={{ height: `${pct}%` }}
                      title={`${row.position} ${Math.round(row.winRate)}%`}
                    />
                    <p className="text-[11px] font-bold uppercase text-primary">{row.position}</p>
                    <p className="text-[11px] tabular-nums text-muted">{Math.round(row.winRate)}%</p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Kpi({ value, label }: { value: string; label: string }) {
  return (
    <div className="rounded-[20px] border border-line bg-white px-4 py-3 shadow-elev-sm">
      <p className="truncate font-display text-xl font-bold text-primary">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}
