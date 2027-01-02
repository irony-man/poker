'use client';

import { useEffect, useMemo, useState } from 'react';
import type { WalletCurrency, WalletTrailEntry } from '@poker/protocol';
import { WalletTrailChart } from '@/components/WalletTrailChart';
import { Button } from '@/components/ui/Button';
import { ChipsImage, CurrencyIcon } from '@/components/CurrencyIcon';
import { fetchWalletTrail } from '@/lib/api';
import { formatMoneyLabel } from '@/lib/currency';
import {
  walletBalanceSeries,
  walletRangeSince,
  walletRangeSummary,
} from '@/lib/walletTrail';

async function loadTrail(sessionToken: string, currency: WalletCurrency): Promise<WalletTrailEntry[]> {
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
  return acc;
}

export function OverviewWalletCharts({
  sessionToken,
  chipBalance,
  whuffieBalance,
  onOpenWallet,
}: {
  sessionToken: string;
  chipBalance: number;
  whuffieBalance: number;
  onOpenWallet?: (currency: WalletCurrency) => void;
}) {
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <WalletChartCard
        sessionToken={sessionToken}
        currency="chips"
        balance={chipBalance}
        onOpenWallet={onOpenWallet}
      />
      <WalletChartCard
        sessionToken={sessionToken}
        currency="whuffies"
        balance={whuffieBalance}
        onOpenWallet={onOpenWallet}
      />
    </div>
  );
}

function WalletChartCard({
  sessionToken,
  currency,
  balance,
  onOpenWallet,
}: {
  sessionToken: string;
  currency: WalletCurrency;
  balance: number;
  onOpenWallet?: (currency: WalletCurrency) => void;
}) {
  const [entries, setEntries] = useState<WalletTrailEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const title = currency === 'chips' ? 'Chips' : 'Whuffies';

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    void loadTrail(sessionToken, currency)
      .then((next) => {
        if (!cancelled) setEntries(next);
      })
      .catch(() => {
        if (!cancelled) {
          setEntries([]);
          setError(true);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [currency, sessionToken]);

  const summary = useMemo(() => {
    const now = Date.now();
    const series = walletBalanceSeries(entries, balance);
    return walletRangeSummary(series, {
      since: walletRangeSince('30d', now),
      now,
      currentBalance: balance,
    });
  }, [balance, entries]);

  return (
    <section className="min-w-0 rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <h2 className="inline-flex items-center gap-2 font-display text-lg font-bold text-primary">
            {currency === 'chips' ? <ChipsImage className="!h-5" /> : <CurrencyIcon size={18} />}
            {title}
          </h2>
          <p className="text-sm text-muted">
            {formatMoneyLabel(balance)} · last 30 days
          </p>
        </div>
        {onOpenWallet ? (
          <Button
            type="button"
            variant="text"
            onClick={() => onOpenWallet(currency)}
          >
            Open wallet
          </Button>
        ) : null}
      </div>
      {loading ? (
        <p className="mt-4 text-sm text-muted">Loading chart…</p>
      ) : error ? (
        <p className="mt-4 text-sm text-muted">Could not load {title.toLowerCase()} history.</p>
      ) : summary ? (
        <WalletTrailChart className="mt-3" summary={summary} currency={currency} rangeLabel="30 days" />
      ) : (
        <p className="mt-4 text-sm text-muted">No {title.toLowerCase()} activity in the last 30 days.</p>
      )}
    </section>
  );
}
