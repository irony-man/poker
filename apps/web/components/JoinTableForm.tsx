'use client';
import { Button } from '@/components/ui';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { InvitedTables } from '@/components/InvitedTables';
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
import { formatMoneyLabel } from '@/lib/currency';
import { homeStats, plural } from '@/lib/homeData';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { readStoredSession } from '@/lib/session';
import { useHomeLiveData } from '@/lib/useHomeData';
import { useSession } from '@/lib/store';

type ResolvedRoom = {
  kind: 'poker' | 'contest' | 'ludo' | 'snakes' | 'memory' | 'court-piece';
  href: string;
  name: string;
  badge: string;
  meta: string;
  contestId?: string;
};

async function resolveRoomPreview(code: string): Promise<ResolvedRoom | null> {
  try {
    const t = await resolveInvite(code);
    return {
      kind: 'poker',
      href: `/table/${t.tableId}?invite=${t.inviteCode}`,
      name: t.name,
      badge: 'Poker',
      meta: `${t.config.smallBlind}/${t.config.bigBlind} blinds · ${formatMoneyLabel(t.config.buyIn)} buy-in · ${t.config.maxSeats} seats`,
    };
  } catch {
    /* not a poker table */
  }
  try {
    const { contest } = await resolveContestInvite(code);
    return {
      kind: 'contest',
      contestId: contest.id,
      href: `/contest/${contest.id}`,
      name: contest.name,
      badge: 'Contest',
      meta: `${contest.entrants.length}/${contest.fieldSize} players${contest.entryFee > 0 ? ` · ${formatMoneyLabel(contest.entryFee)} entry` : ' · Free'}`,
    };
  } catch {
    /* not a contest */
  }
  try {
    const board = await resolveLudoInvite(code);
    return {
      kind: 'ludo',
      href: `/ludo/${board.ludoId}?invite=${board.inviteCode}`,
      name: board.name,
      badge: 'Ludo',
      meta: `Up to ${board.maxSeats} players`,
    };
  } catch {
    /* not Ludo */
  }
  try {
    const board = await resolveSnakesInvite(code);
    return {
      kind: 'snakes',
      href: `/snakes/${board.snakesId}?invite=${board.inviteCode}`,
      name: board.name,
      badge: 'Snakes & Ladders',
      meta: `Up to ${board.maxSeats} players`,
    };
  } catch {
    /* not Snakes */
  }
  try {
    const board = await resolveMemoryInvite(code);
    return {
      kind: 'memory',
      href: `/memory/${board.memoryId}?invite=${board.inviteCode}`,
      name: board.name,
      badge: 'Memory Match',
      meta: `${board.gridSize} · Up to ${board.maxSeats} players`,
    };
  } catch {
    /* not Memory */
  }
  try {
    const board = await resolveCourtpieceInvite(code);
    return {
      kind: 'court-piece',
      href: `/court-piece/${board.courtpieceId}?invite=${board.inviteCode}`,
      name: board.name,
      badge: 'Court Piece',
      meta: `4 players · ${board.rulesVariant}`,
    };
  } catch {
    return null;
  }
}

function clipboardAvailable(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.clipboard?.readText === 'function';
}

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
  const sessionToken = useSession((s) => s.sessionToken);
  const [invite, setInvite] = useState('');
  const [busy, setBusy] = useState(false);
  const [recentTables, setRecentTables] = useState<RecentTableSummary[]>([]);
  const [canPaste, setCanPaste] = useState(false);
  const [preview, setPreview] = useState<{ code: string; room: ResolvedRoom | null; loading: boolean }>({
    code: '',
    room: null,
    loading: false,
  });
  const { tables } = useHomeLiveData();
  const openSeats = useMemo(() => homeStats(tables, null).openSeats, [tables]);

  useEffect(() => {
    setCanPaste(clipboardAvailable());
  }, []);

  useEffect(() => {
    const stored = readStoredSession();
    if (!stored?.sessionToken) return;
    let cancelled = false;
    void listRecentTables({ sessionToken: stored.sessionToken, silent: true })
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

  useEffect(() => {
    if (!ready) {
      setPreview({ code: '', room: null, loading: false });
      return;
    }
    let cancelled = false;
    setPreview((prev) => ({
      code,
      room: prev.code === code ? prev.room : null,
      loading: true,
    }));
    const delay = code.length >= 6 ? 120 : 350;
    const timer = window.setTimeout(() => {
      void resolveRoomPreview(code).then((room) => {
        if (!cancelled) setPreview({ code, room, loading: false });
      });
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [code, ready]);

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
      const resolved =
        preview.code === code && preview.room ? preview.room : await resolveRoomPreview(code);
      if (!resolved) {
        throw new Error('Invite not found');
      }
      if (resolved.kind === 'contest' && resolved.contestId) {
        const { registerContest } = await import('@/lib/api');
        await registerContest(resolved.contestId, { sessionToken: session.sessionToken, silent: true });
      }
      router.push(resolved.href);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  const matchedRoom = preview.code === code ? preview.room : null;
  const lookingUp = preview.code === code && preview.loading;
  const notFound = preview.code === code && !preview.loading && !preview.room && code.length >= 6;

  return (
    <div className="grid w-full items-start gap-4 lg:grid-cols-2">
      <form
        id="join-by-code"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) void enterInvite();
        }}
        className="host-card overflow-hidden rounded-[24px]"
      >
        <div className="flex flex-col gap-4 p-4 sm:p-5">
          <div>
            <h2 className="font-display text-xl font-bold text-primary">Join by code</h2>
            <p className="mt-1 text-sm text-muted">Your host sent you a code? Type it in.</p>
          </div>
          <div className="flex flex-col items-center gap-2">
            <RoomCodeInput
              value={code}
              onChange={setInvite}
              size="hero"
              disabled={disabled || busy}
              aria-label="Room code"
            />
            {canPaste ? (
              <Button
                variant="text"
                type="button"
                onClick={() => void paste()}
                disabled={disabled || busy}
                className="min-h-12 shrink-0 px-2"
              >
                Paste
              </Button>
            ) : null}
          </div>
          {matchedRoom ? (
            <div className="flex w-full items-center justify-between gap-3 rounded-2xl border border-line bg-brand-soft/40 px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-bold text-primary">{matchedRoom.name}</p>
                  <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-sidebar">
                    {matchedRoom.badge}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-muted">{matchedRoom.meta}</p>
              </div>
            </div>
          ) : lookingUp ? (
            <p className="text-xs text-muted">Looking up room…</p>
          ) : notFound ? (
            <p className="text-xs text-muted">No active room found for this code.</p>
          ) : null}
          <Button
            variant="gold"
            disabled={disabled || busy || !ready}
            type="submit"
            className="min-h-12 min-w-0 flex-1"
          >
            {busy ? 'Joining…' : 'Join table'}
          </Button>
        </div>
      </form>

      <div className="flex min-w-0 flex-col gap-4">
        <InvitedTables
          sessionToken={sessionToken}
          ensureSession={ensureSession}
          onError={onError}
          disabled={disabled}
          title="Invites for you"
          tablesOnly={false}
        />

        {recentTables.length > 0 ? (
          <section className="host-card rounded-[24px] p-4 sm:p-5">
            <h3 className="text-xs font-semibold uppercase tracking-[0.07em] text-muted">Recent tables</h3>
            <ul className="mt-3 flex flex-col gap-2.5">
              {recentTables.map((t) => {
                const href = t.inviteCode
                  ? `/table/${t.tableId}?invite=${encodeURIComponent(t.inviteCode)}`
                  : `/table/${t.tableId}`;
                return (
                  <li
                    key={t.tableId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-line bg-[rgb(var(--lobby-card))] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-primary">{t.name}</p>
                      <p className="text-xs text-muted">
                        {t.smallBlind != null && t.bigBlind != null ? `${t.smallBlind}/${t.bigBlind}` : 'Poker'}
                        {t.isLive
                          ? ` · ${t.seatedCount}/${t.maxSeats} seated`
                          : ` · ${t.handsPlayed} ${plural(t.handsPlayed, 'hand', 'hands')}`}
                      </p>
                    </div>
                    <Button
                      href={t.isLive ? href : `/analysis?tableId=${encodeURIComponent(t.tableId)}`}
                      variant="ghost"
                      size="sm"
                      className="shrink-0"
                    >
                      {t.isLive ? 'Rejoin' : 'View'}
                    </Button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <aside className="host-card flex items-center gap-3.5 rounded-[24px] p-4 sm:p-5">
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
          <Button href="/public" variant="text" className="shrink-0">
            Browse
          </Button>
        </aside>
      </div>
    </div>
  );
}
