'use client';

import { useEffect, useState } from 'react';
import { ShellIcon } from '@/components/ShellIcon';
import { fetchCoachQuota, requestTableCoach, type CoachQuota, type CoachStartResponse } from '@/lib/api';

const coachInflight = new Map<string, Promise<CoachStartResponse>>();

export function requestTableCoachOnce(sessionToken: string, tableId: string) {
  const key = `${sessionToken}:${tableId}`;
  const existing = coachInflight.get(key);
  if (existing) return existing;
  const pending = requestTableCoach(sessionToken, tableId).finally(() => {
    coachInflight.delete(key);
  });
  coachInflight.set(key, pending);
  return pending;
}

/** Daily coach slots for the list header. Hidden when the quota call fails. */
export function useCoachQuota(sessionToken: string | null) {
  const [quota, setQuota] = useState<CoachQuota | null>(null);
  useEffect(() => {
    if (!sessionToken) return;
    let cancelled = false;
    void fetchCoachQuota(sessionToken)
      .then((res) => {
        if (!cancelled) setQuota(res);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [sessionToken]);
  return quota;
}

export function AnalysisQuotaCard({ quota }: { quota: CoachQuota }) {
  const pct = quota.limit > 0 ? Math.max(0, Math.min(100, (quota.remaining / quota.limit) * 100)) : 0;
  return (
    <aside className="w-full rounded-2xl border border-line bg-panel p-3 shadow-elev-sm sm:max-w-xs">
      <div className="flex items-start gap-2">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
          <ShellIcon name="sparkles" size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-primary">
            {quota.remaining} of {quota.limit} analyses left
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-raised">
            <div className="h-full rounded-full bg-sidebar" style={{ width: `${pct}%` }} />
          </div>
          <p className="mt-2 text-[11px] leading-snug text-muted">
            Resets at midnight UTC. Re-opening an analyzed table is free.
          </p>
        </div>
      </div>
    </aside>
  );
}

/** Loads a saved review. The confirm dialog is what spends a daily analysis. */
export function useTableCoach(sessionToken: string, tableId: string) {
  const [quota, setQuota] = useState<CoachQuota | null>(null);
  const [summary, setSummary] = useState('');
  const [reviews, setReviews] = useState<Record<string, string>>({});
  const [coached, setCoached] = useState(false);
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    void (async () => {
      try {
        const quotaRes = await fetchCoachQuota(sessionToken, tableId);
        if (cancelled) return;
        setQuota(quotaRes);
        setSummary(quotaRes.summary);
        setReviews(quotaRes.reviews);
        const done = Object.keys(quotaRes.reviews).length > 0 || quotaRes.summary.length > 0;
        setCoached(done);
        if (done) setPending(false);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load the coach');
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionToken, tableId, tick]);

  return {
    quota,
    summary,
    reviews,
    coached,
    pending,
    ready,
    error,
    markPending: () => setPending(true),
    reload: () => setTick((n) => n + 1),
  };
}
