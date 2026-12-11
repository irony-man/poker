'use client';

import { useEffect, useRef, useState } from 'react';
import { ShellIcon } from '@/components/ShellIcon';
import { fetchCoachQuota, requestTableCoach, type CoachQuota, type CoachStartResponse } from '@/lib/api';
import { useNotifications } from '@/lib/notifications';
import { toast } from '@/lib/toast';

const coachInflight = new Map<string, Promise<CoachStartResponse>>();

export function requestTableCoachOnce(
  sessionToken: string,
  tableId: string,
  opts?: { rerun?: boolean },
) {
  const key = `${sessionToken}:${tableId}:${opts?.rerun ? 'rerun' : 'run'}`;
  const existing = coachInflight.get(key);
  if (existing) return existing;
  const pending = requestTableCoach(sessionToken, tableId, opts).finally(() => {
    coachInflight.delete(key);
  });
  coachInflight.set(key, pending);
  return pending;
}

function tableCoachHref(tableId: string) {
  return `/analysis/${encodeURIComponent(tableId)}`;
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

/** Loads a saved review. Completions arrive over the session socket as notifications. */
export function useTableCoach(sessionToken: string, tableId: string) {
  const [quota, setQuota] = useState<CoachQuota | null>(null);
  const [summary, setSummary] = useState('');
  const [reviews, setReviews] = useState<Record<string, string>>({});
  const [coached, setCoached] = useState(false);
  const [pending, setPending] = useState(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const ignoreNoteIds = useRef(new Set<string>());
  const handledNoteId = useRef<string | null>(null);
  const href = tableCoachHref(tableId);
  // Socket pushes `notification_created` into this store when the coach finishes.
  const coachNoteKey = useNotifications((s) => {
    const note = s.items.find(
      (item) =>
        (item.type === 'analysis_ready' || item.type === 'analysis_failed') &&
        item.href === href &&
        !ignoreNoteIds.current.has(item.id),
    );
    return note ? `${note.type}:${note.id}` : '';
  });

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const quotaRes = await fetchCoachQuota(sessionToken, tableId);
        if (cancelled) return;
        setQuota(quotaRes);
        setSummary(quotaRes.summary);
        setReviews(quotaRes.reviews);
        const done = Object.keys(quotaRes.reviews).length > 0 || quotaRes.summary.length > 0;
        setCoached(done);
        if (done) {
          setError(null);
          setPending((was) => {
            if (was) toast.success('Your table coach review is ready.');
            return false;
          });
        } else {
          setError(null);
        }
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

  useEffect(() => {
    if (!pending || !coachNoteKey) return;
    const sep = coachNoteKey.indexOf(':');
    const type = coachNoteKey.slice(0, sep);
    const id = coachNoteKey.slice(sep + 1);
    if (!id || id === handledNoteId.current) return;
    handledNoteId.current = id;
    if (type === 'analysis_ready') {
      setTick((n) => n + 1);
      return;
    }
    setPending(false);
    setError('The coach hit a snag on this table. Try again.');
    toast.error('Analysis could not finish');
  }, [coachNoteKey, pending]);

  return {
    quota,
    summary,
    reviews,
    coached,
    pending,
    ready,
    error,
    markPending: () => {
      ignoreNoteIds.current = new Set(
        useNotifications
          .getState()
          .items.filter((n) => n.type === 'analysis_ready' || n.type === 'analysis_failed')
          .map((n) => n.id),
      );
      handledNoteId.current = null;
      setPending(true);
    },
    reload: () => setTick((n) => n + 1),
  };
}
