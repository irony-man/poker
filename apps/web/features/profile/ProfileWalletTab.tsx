'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { WalletCurrency, WalletTrailEntry } from '@poker/protocol';
import { WalletTrailChart } from '@/components/WalletTrailChart';
import { ChipsImage, CurrencyIcon } from '@/components/CurrencyIcon';
import { Button } from '@/components/ui/Button';
import { claimDailyBonus, fetchDailyBonus, fetchWalletTrail, type DailyBonusStatus } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatMoneyLabel } from '@/lib/currency';
import { useSession } from '@/lib/store';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import {
  walletActivityStats,
  walletBalanceSeries,
  walletEntryHref,
  walletRangeSince,
  walletRangeSummary,
  walletReasonLabel,
} from '@/lib/walletTrail';

function signed(n: number): string {
  return `${n >= 0 ? '+' : '−'}${Math.abs(n).toLocaleString()}`;
}

function activityLabel(entry: WalletTrailEntry): string {
  if (entry.reason === 'daily_bonus') return 'Daily bonus';
  if (entry.reason === 'player_reset') return 'Chip reset';
  if (entry.reason === 'gift_sent' && entry.refId) return `Gift to ${entry.refId}`;
  if (entry.reason === 'gift_received' && entry.refId) return `Gift from ${entry.refId}`;
  return walletReasonLabel(entry.reason, entry.currency);
}

function relativeDay(ts: number): string {
  const day = new Date(ts);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startThat = new Date(day.getFullYear(), day.getMonth(), day.getDate()).getTime();
  const diff = Math.round((startToday - startThat) / 86_400_000);
  if (diff === 0) return `Today ${day.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  if (diff === 1) return `Yesterday ${day.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
  return day.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

export function ProfileWalletTab({
  sessionToken,
  chipBalance,
  whuffieBalance,
  initialCurrency = 'chips',
  onCurrencyChange,
  onChipBalance,
}: {
  sessionToken: string;
  chipBalance: number;
  whuffieBalance: number;
  initialCurrency?: WalletCurrency;
  onCurrencyChange?: (currency: WalletCurrency) => void;
  onChipBalance?: (balance: number) => void;
}) {
  const setChipBalance = useSession((s) => s.setChipBalance);
  const [currency, setCurrency] = useState<WalletCurrency>(initialCurrency);
  const [view, setView] = useState<'chart' | 'list'>('chart');
  const [entries, setEntries] = useState<WalletTrailEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);
  const [bonus, setBonus] = useState<DailyBonusStatus | null>(null);
  const [claiming, setClaiming] = useState(false);

  useEffect(() => setCurrency(initialCurrency), [initialCurrency]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const since = walletRangeSince('30d', Date.now());
      const acc: WalletTrailEntry[] = [];
      let cursor: string | null = null;
      for (let i = 0; i < 8; i++) {
        const page = await fetchWalletTrail(sessionToken, { currency, before: cursor, limit: 100 }, { silent: true });
        acc.push(...page.entries);
        cursor = page.nextCursor;
        if (!cursor) break;
        const oldest = acc[acc.length - 1];
        if (since != null && oldest && oldest.createdAt < since) break;
      }
      setEntries(acc);
    } catch (err) {
      setEntries([]);
      setError(err instanceof Error ? err.message : 'Could not load wallet');
    } finally {
      setLoading(false);
    }
  }, [currency, sessionToken]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void fetchDailyBonus(sessionToken)
      .then(setBonus)
      .catch(() => setBonus(null));
  }, [sessionToken]);

  const now = Date.now();
  const since = walletRangeSince('30d', now);
  const currentBalance = currency === 'chips' ? chipBalance : whuffieBalance;
  const derived = useMemo(() => {
    const series = walletBalanceSeries(entries, currentBalance);
    const inRange = since == null ? entries : entries.filter((e) => e.createdAt >= since);
    return {
      summary: walletRangeSummary(series, { since, now, currentBalance }),
      stats: walletActivityStats(inRange),
      activity: inRange.slice(0, 12),
    };
  }, [entries, since, now, currentBalance]);

  const selectCurrency = (next: WalletCurrency) => {
    setCurrency(next);
    onCurrencyChange?.(next);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(16rem,0.75fr)]">
      <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold text-primary">
            {currency === 'chips' ? <ChipsImage className="!h-5" /> : <CurrencyIcon size={18} />}
            {currency === 'chips' ? 'Chips' : 'Whuffies'} · last 30 days
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(['chips', 'whuffies'] as const).map((id) => (
              <Button
                variant={currency === id ? 'filterSelected' : 'filter'}
                key={id}
                type="button"
                onClick={() => selectCurrency(id)}
                className="h-auto px-3 py-1 text-xs"
              >
                <span className="inline-flex items-center gap-1">
                  {id === 'chips' ? (
                    <ChipsImage className="!h-3.5" />
                  ) : (
                    <CurrencyIcon size={13} className={currency === id ? 'text-on-chrome' : ''} />
                  )}
                  {id === 'chips' ? 'Chips' : 'Whuffies'}
                </span>
              </Button>
            ))}
            {(['chart', 'list'] as const).map((id) => (
              <Button
                variant={view === id ? 'filterSelected' : 'filter'}
                key={id}
                type="button"
                onClick={() => setView(id)}
                className="h-auto px-3 py-1 text-xs capitalize"
              >
                {id}
              </Button>
            ))}
          </div>
        </div>

        {loading ? (
          <p className="mt-6 text-sm text-muted">Loading wallet…</p>
        ) : error ? (
          <p className="mt-6 text-sm text-muted">Could not load wallet.</p>
        ) : view === 'chart' ? (
          <>
            {derived.summary ? (
              <WalletTrailChart
                className="mt-4"
                summary={derived.summary}
                currency={currency}
                rangeLabel="30 days"
              />
            ) : (
              <p className="mt-6 text-sm text-muted">No activity in the last 30 days.</p>
            )}
            {derived.summary ? (
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <MiniStat value={formatMoneyLabel(derived.summary.high.balance)} label="Highest balance" />
                <MiniStat
                  value={derived.stats.biggestGain ? signed(derived.stats.biggestGain.delta) : '—'}
                  label="Biggest gain"
                  tone="positive"
                />
                <MiniStat
                  value={derived.stats.biggestLoss ? signed(derived.stats.biggestLoss.delta) : '—'}
                  label="Biggest loss"
                  tone="danger"
                />
                <MiniStat value={`${derived.stats.bestStreak} days`} label="Best gain streak" tone="gold" />
              </div>
            ) : null}
          </>
        ) : derived.activity.length === 0 ? (
          <p className="mt-6 text-sm text-muted">No activity yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line">
            {derived.activity.map((entry) => (
              <ActivityRow key={entry.id} entry={entry} />
            ))}
          </ul>
        )}

        {bonus?.ready ? (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-raised px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-primary">Daily bonus ready</p>
              <p className="text-xs text-muted">{formatMoneyLabel(bonus.amount)} chips waiting</p>
            </div>
            <Button
              type="button"
              variant="gold"
              disabled={claiming}
              onClick={() => {
                setClaiming(true);
                void claimDailyBonus(sessionToken)
                  .then((result) => {
                    setChipBalance(result.balance);
                    onChipBalance?.(result.balance);
                    setBonus((prev) => (prev ? { ...prev, ready: false, claimedOn: result.claimedOn } : prev));
                    return load();
                  })
                  .finally(() => setClaiming(false));
              }}
            >
              {claiming ? 'Claiming…' : 'Claim daily bonus'}
            </Button>
          </div>
        ) : null}
      </section>

      <aside className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
        <h2 className="font-display text-lg font-bold text-primary">Activity</h2>
        {loading ? (
          <p className="mt-4 text-sm text-muted">Loading…</p>
        ) : derived.activity.length === 0 ? (
          <p className="mt-4 text-sm text-muted">No recent wallet changes.</p>
        ) : (
          <ul className="mt-3 flex flex-col">
            {derived.activity.map((entry) => (
              <li key={`side-${entry.id}`} className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-b-0">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-primary">
                    {activityLabel(entry)}
                  </span>
                  <span className="block text-xs text-muted">{relativeDay(entry.createdAt)}</span>
                </span>
                <span
                  className={cn(
                    'shrink-0 text-sm font-bold tabular-nums',
                    entry.delta >= 0 ? 'text-positive' : 'text-danger',
                  )}
                >
                  {signed(entry.delta)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}

function MiniStat({
  value,
  label,
  tone,
}: {
  value: string;
  label: string;
  tone?: 'positive' | 'danger' | 'gold';
}) {
  return (
    <div className="rounded-2xl border border-line bg-[#FBF7F4] px-3 py-3">
      <p
        className={cn(
          'font-display text-lg font-bold tabular-nums',
          tone === 'positive' ? 'text-positive' : tone === 'danger' ? 'text-danger' : tone === 'gold' ? 'text-brass-dim' : 'text-primary',
        )}
      >
        {value}
      </p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  );
}

function ActivityRow({ entry }: { entry: WalletTrailEntry }) {
  const href = walletEntryHref(entry);
  const label = activityLabel(entry);
  return (
    <li className="flex items-center justify-between gap-3 py-3">
      <span className="min-w-0">
        {href ? (
          <Link href={href} className="block truncate text-sm font-semibold text-primary hover:underline">
            {label}
          </Link>
        ) : (
          <span className="block truncate text-sm font-semibold text-primary">{label}</span>
        )}
        <span className="block text-xs text-muted">{relativeDay(entry.createdAt)}</span>
      </span>
      <span className={cn('text-sm font-bold tabular-nums', entry.delta >= 0 ? 'text-positive' : 'text-danger')}>
        {signed(entry.delta)}
      </span>
    </li>
  );
}
