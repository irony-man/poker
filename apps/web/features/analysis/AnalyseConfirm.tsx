'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/StatusChip';
import { fetchCoachQuota, type AnalysisTableRow, type CoachQuota } from '@/lib/api';
import { useModalFocus } from '@/lib/useModalFocus';
import { playersHeading, ANALYSIS_PANEL } from './analysisHand';
import { requestTableCoachOnce } from './TableCoach';

export function AnalyseConfirm({
  open,
  sessionToken,
  table,
  onClose,
  onDone,
}: {
  open: boolean;
  sessionToken: string;
  table: Pick<AnalysisTableRow, 'tableId' | 'opponents' | 'hands' | 'players'> & {
    title: string;
    when: string;
  };
  onClose: () => void;
  onDone: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [quota, setQuota] = useState<CoachQuota | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useModalFocus({ open, containerRef: dialogRef, onClose });

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    setBusy(false);
    void fetchCoachQuota(sessionToken)
      .then((res) => {
        if (!cancelled) setQuota(res);
      })
      .catch(() => {
        if (!cancelled) setQuota(null);
      });
    return () => {
      cancelled = true;
    };
  }, [open, sessionToken, table.tableId]);

  if (!open) return null;

  const remaining = quota?.remaining ?? null;
  const limit = quota?.limit ?? null;
  const blocked = remaining === 0;
  const after = remaining != null ? Math.max(0, remaining - 1) : null;
  const keepPct = quota && quota.limit > 0 && after != null ? (after / quota.limit) * 100 : 0;
  const spendPct = quota && quota.limit > 0 && remaining ? (1 / quota.limit) * 100 : 0;
  const names = table.players?.map((p) => p.name) ?? [];
  const shown = table.players?.slice(0, 3) ?? [];

  const confirm = async () => {
    if (busy || blocked) return;
    setBusy(true);
    setError(null);
    try {
      await requestTableCoachOnce(sessionToken, table.tableId);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Coaching failed');
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-overlay/80 p-0 sm:items-center sm:p-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`${ANALYSIS_PANEL} w-full max-w-md rounded-t-[28px] p-5 sm:rounded-3xl sm:p-6`}
      >
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-brand-soft text-primary">
            <ShellIcon name="sparkles" size={20} />
          </span>
          <button type="button" className="btn-ghost h-10 w-10 px-0" aria-label="Close" onClick={onClose}>
            <ShellIcon name="close" size={18} />
          </button>
        </div>
        <h2 id={titleId} className="mt-3 font-display text-2xl font-bold text-primary">
          Analyse this table?
        </h2>
        <p className="mt-1 text-sm text-muted">The coach reviews every hand and flags strengths, leaks and key decisions.</p>
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-line bg-raised px-3 py-3">
          <div className="flex -space-x-2">
            {shown.map((p) => (
              <PlayerAvatar key={p.userId} userId={p.userId} size={32} className="ring-2 ring-panel" title={p.name} />
            ))}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-primary">{names.length ? playersHeading(names, 3) : table.title}</p>
            <p className="mt-0.5 text-xs text-muted">
              {table.hands} {table.hands === 1 ? 'hand' : 'hands'}
              {table.when ? ` · ${table.when}` : ''} · {table.opponents === 'bots' ? 'Vs bots' : 'Vs players'}
            </p>
          </div>
        </div>
        {quota && remaining != null && limit != null ? (
          <div className="mt-4">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <p className="font-semibold text-primary">
                {blocked
                  ? `No analyses left today (${limit} a day)`
                  : `Uses 1 of your ${remaining} remaining analyses today`}
              </p>
              {!blocked && after != null ? (
                <p className="shrink-0 font-bold tabular-nums text-primary">
                  {remaining} → {after}
                </p>
              ) : null}
            </div>
            <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full bg-sidebar" style={{ width: `${keepPct}%` }} />
              {!blocked ? <div className="h-full bg-brass" style={{ width: `${spendPct}%` }} /> : null}
            </div>
            <p className="mt-2 text-xs text-muted">Re-opening an analyzed table is always free. This does not spend chips.</p>
          </div>
        ) : (
          <p className="mt-4 text-sm text-muted">Checking how many analyses you have left today.</p>
        )}
        {error ? (
          <StatusChip tone="danger" role="alert" className="mt-3 text-xs normal-case tracking-normal">
            {error}
          </StatusChip>
        ) : null}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" onClick={() => void confirm()} disabled={busy || blocked || !quota}>
            <ShellIcon name="sparkles" size={16} />
            {busy ? 'Analysing…' : 'Analyse'}
          </Button>
        </div>
      </div>
    </div>
  );
}
