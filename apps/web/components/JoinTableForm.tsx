'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShellIcon } from '@/components/ShellIcon';
import { RoomCodeInput } from '@/components/ui/RoomCodeInput';
import {
  listRecentTables,
  resolveContestInvite,
  resolveCourtpieceInvite,
  resolveInvite,
  resolveLudoInvite,
  resolveMemoryInvite,
  resolveSnakesInvite,
  type RecentTableSummary,
} from '@/lib/api';
import { readStoredSession } from '@/lib/session';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { formatMoneyLabel } from '@/lib/currency';
import { homeStats, plural } from '@/lib/homeData';
import { useHomeLiveData } from '@/lib/useHomeData';

export function JoinTableForm({
  ensureSession,
  disabled,
  onError,
}: {
  ensureSession: () => Promise<{ sessionToken: string }>;
  disabled?: boolean;
  onError: (message: string | null) => void;
}) {
  const router = useRouter();
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState(false);
  const [recentTables, setRecentTables] = useState<RecentTableSummary[]>([]);
  const { tables } = useHomeLiveData();
  const openSeats = useMemo(() => homeStats(tables, null).openSeats, [tables]);

  useEffect(() => {
    const stored = readStoredSession();
    if (!stored?.sessionToken) return;
    let cancelled = false;
    void listRecentTables({ sessionToken: stored.sessionToken })
      .then((res) => {
        if (!cancelled) setRecentTables(res.tables ?? []);
      })
      .catch(() => {
        /* non-critical */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const code = invite.replace(/\D/g, '').slice(0, 8);
  const ready = /^\d{4,8}$/.test(code);

  async function paste() {
    try {
      const text = await navigator.clipboard.readText();
      const digits = text.replace(/\D/g, '').slice(0, 8);
      if (!digits) {
        onError('Clipboard has no room code.');
        return;
      }
      onError(null);
      setInvite(digits);
    } catch {
      onError('Clipboard is unavailable. Type the code instead.');
    }
  }

  async function enterInvite() {
    enterMobileFullscreen();
    setBusy(true);
    onError(null);
    try {
      const session = await ensureSession();
      try {
        const t = await resolveInvite(code);
        router.push(`/table/${t.tableId}?invite=${t.inviteCode}`);
        return;
      } catch {
        /* not a poker table — try contest, then the other games */
      }
      try {
        const { contest } = await resolveContestInvite(code);
        const { registerContest } = await import('@/lib/api');
        await registerContest(contest.id, { sessionToken: session.sessionToken });
        router.push(`/contest/${contest.id}`);
        return;
      } catch {
        /* not a contest */
      }
      try {
        const board = await resolveLudoInvite(code);
        router.push(`/ludo/${board.ludoId}?invite=${board.inviteCode}`);
        return;
      } catch {
        /* not Ludo */
      }
      try {
        const board = await resolveSnakesInvite(code);
        router.push(`/snakes/${board.snakesId}?invite=${board.inviteCode}`);
        return;
      } catch {
        /* not Snakes */
      }
      try {
        const board = await resolveMemoryInvite(code);
        router.push(`/memory/${board.memoryId}?invite=${board.inviteCode}`);
        return;
      } catch {
        /* not Memory */
      }
      const board = await resolveCourtpieceInvite(code);
      router.push(`/court-piece/${board.courtpieceId}?invite=${board.inviteCode}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  const hint =
    code.length === 0
      ? 'Room codes are 6 digits. A custom code can be 4–8 digits.'
      : code.length < 6
        ? `${6 - code.length} more ${plural(6 - code.length, 'digit', 'digits')} for a standard code`
        : 'Ready to enter';

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(18rem,22rem)]">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) void enterInvite();
        }}
        className="flex w-full flex-col items-center gap-5 rounded-[20px] border border-line bg-panel p-5 text-center shadow-elev-sm sm:p-9"
      >
        <span className="flex h-14 w-14 items-center justify-center rounded-[16px] bg-brand-soft text-sidebar">
          <ShellIcon name="lock" size={26} />
        </span>
        <div>
          <h2 className="font-display text-2xl font-bold text-primary">Enter room code</h2>
          <p className="mt-1 text-sm text-muted">6-digit room code from your host.</p>
        </div>
        <RoomCodeInput
          value={code}
          onChange={setInvite}
          size="hero"
          align="center"
          disabled={disabled || busy}
          aria-label="Room code"
        />
        <button
          type="button"
          onClick={() => void paste()}
          disabled={disabled || busy}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-sidebar disabled:opacity-50"
        >
          <ShellIcon name="copy" size={16} />
          Paste from clipboard
        </button>
        <button
          disabled={disabled || busy || !ready}
          type="submit"
          className="inline-flex min-h-12 w-full items-center justify-center rounded-[14px] bg-sidebar px-4 text-sm font-semibold text-on-chrome transition hover:bg-sidebar/90 disabled:cursor-not-allowed disabled:bg-line disabled:text-muted"
        >
          {busy ? 'Entering…' : 'Enter table'}
        </button>
        <p className="text-xs text-muted">{hint}</p>
      </form>

      <div className="flex flex-col gap-4">
        {recentTables.length > 0 ? (
          <section className="surface-card flex flex-col gap-3 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-[0.07em] text-muted">
                Recent tables
              </h3>
              <span className="text-xs text-muted">{recentTables.length}</span>
            </div>
            <ul className="flex flex-col gap-2.5">
              {recentTables.map((t) => {
                const href = t.inviteCode
                  ? `/table/${t.tableId}?invite=${encodeURIComponent(t.inviteCode)}`
                  : `/table/${t.tableId}`;
                return (
                  <li
                    key={t.tableId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line bg-panel px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-primary">{t.name}</p>
                      <p className="text-xs text-muted">
                        {t.smallBlind != null && t.bigBlind != null
                          ? `${t.smallBlind}/${t.bigBlind}`
                          : 'Poker'}
                        {t.isLive
                          ? ` · ${t.seatedCount}/${t.maxSeats} seated`
                          : ` · ${t.handsPlayed} ${plural(t.handsPlayed, 'hand', 'hands')}`}
                      </p>
                    </div>
                    <Link
                      href={t.isLive ? href : `/analysis?tableId=${encodeURIComponent(t.tableId)}`}
                      className="shrink-0 rounded-[10px] border border-line bg-brand-soft/60 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-brand-soft"
                    >
                      {t.isLive ? 'Rejoin' : 'View'}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <aside className="surface-card flex items-center gap-3.5 p-4 sm:p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-sidebar">
            <ShellIcon name="public" size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-primary">No code?</p>
            <p className="text-xs text-muted">
              {openSeats != null && openSeats > 0
                ? `${formatMoneyLabel(openSeats)} ${plural(openSeats, 'open seat', 'open seats')} on public tables`
                : openSeats === 0
                  ? 'No open seats on public tables right now.'
                  : 'Browse open public tables right now.'}
            </p>
          </div>
          <Link href="/public" className="shrink-0 text-sm font-semibold text-sidebar underline-offset-4 hover:underline">
            Browse
          </Link>
        </aside>

        <ol className="surface-card flex flex-col gap-4 p-5">
          {[
            ['Get the code', 'Your host sees it on their table screen'],
            ['Enter it here', '6 digits, and the next box fills as you type'],
            ['Take a seat', 'Buy in and you are dealt into the next hand'],
          ].map(([title, body], i) => (
            <li key={title} className="flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sidebar font-display text-sm font-bold text-on-chrome">
                {i + 1}
              </span>
              <span>
                <span className="block text-sm font-bold text-primary">{title}</span>
                <span className="block text-xs text-muted">{body}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
