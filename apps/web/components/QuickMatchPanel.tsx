'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_STAKE_ID, STAKE_PRESETS, stakeById } from '@poker/protocol';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import type { PublicTableSummary } from '@/lib/api';
import { subscribeSocketMessages } from '@/lib/socketMessages';
import { useSession } from '@/lib/store';
import { sessionSocketSend } from '@/lib/ws';
import { authHref } from '@/lib/authRedirect';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import Link from 'next/link';

type SearchStatus = { botFillAt: number; humansWaiting: number };

function buyInOf(table: PublicTableSummary): number {
  if (Number.isFinite(table.config?.buyIn)) return table.config.buyIn;
  return STAKE_PRESETS.find((s) => s.id === table.stakeId)?.buyIn ?? Number.POSITIVE_INFINITY;
}

function labelOf(table: PublicTableSummary): string {
  const preset = STAKE_PRESETS.find((s) => s.id === table.stakeId);
  const sb = table.config?.smallBlind ?? preset?.smallBlind;
  const bb = table.config?.bigBlind ?? preset?.bigBlind;
  const name = preset ? `${preset.label} stakes` : table.name;
  return sb != null && bb != null ? `${name} · ${sb}/${bb}` : name;
}

/** Busiest open table the player can afford, from the loaded list only. */
export function pickBusiestSeat(
  tables: readonly PublicTableSummary[] | null,
  balance: number | null,
): { stakeId: string; line: string } | null {
  if (!tables) return null;
  const open = tables.filter((t) => t.seatedCount < t.maxSeats);
  if (open.length === 0) return null;
  const pool = balance == null ? open : open.filter((t) => buyInOf(t) <= balance);
  if (pool.length === 0) return null;
  const best = [...pool].sort(
    (a, b) => b.seatedCount - a.seatedCount || buyInOf(a) - buyInOf(b),
  )[0]!;
  return { stakeId: best.stakeId, line: labelOf(best) };
}

export function useQuickMatch(onFound: (tableId: string) => void) {
  const connection = useSession((s) => s.connection);
  const [searchingStake, setSearchingStake] = useState<string | null>(null);
  const [status, setStatus] = useState<SearchStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const searchingRef = useRef<string | null>(null);
  const onFoundRef = useRef(onFound);
  onFoundRef.current = onFound;

  useEffect(() => {
    searchingRef.current = searchingStake;
  }, [searchingStake]);

  useEffect(() => {
    return subscribeSocketMessages((raw) => {
      const msg = raw as { type?: string; [key: string]: unknown };
      if (!searchingRef.current) return;
      if (msg.type === 'matchmaking_status') {
        setStatus({
          botFillAt: Number(msg.botFillAt) || Date.now(),
          humansWaiting: Number(msg.humansWaiting) || 1,
        });
      } else if (msg.type === 'matchmaking_found') {
        searchingRef.current = null;
        setSearchingStake(null);
        setStatus(null);
        onFoundRef.current(String(msg.tableId));
      } else if (msg.type === 'matchmaking_cancelled') {
        searchingRef.current = null;
        setSearchingStake(null);
        setStatus(null);
      }
    });
  }, []);

  useEffect(() => {
    if (!searchingStake || connection !== 'open') return;
    if (!sessionSocketSend({ type: 'matchmaking_join', stakeId: searchingStake })) {
      setError("Can't reach the server");
    }
  }, [searchingStake, connection]);

  useEffect(() => {
    if (!searchingStake) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [searchingStake]);

  useEffect(() => {
    return () => {
      if (searchingRef.current) sessionSocketSend({ type: 'matchmaking_cancel' });
    };
  }, []);

  const secondsLeft = status ? Math.max(0, Math.ceil((status.botFillAt - now) / 1000)) : null;

  async function sitDown(stakeId: string, onStart: () => Promise<unknown>) {
    if (searchingStake) return;
    setError(null);
    try {
      await onStart();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
      return;
    }
    setStatus(null);
    setSearchingStake(stakeId);
  }

  function cancel() {
    sessionSocketSend({ type: 'matchmaking_cancel' });
    searchingRef.current = null;
    setSearchingStake(null);
    setStatus(null);
  }

  return {
    connection,
    searchingStake,
    secondsLeft,
    error,
    sitDown,
    cancel,
  };
}

/**
 * Quick seat bar. Queues the existing matchmaking socket for the busiest open
 * table the player can afford. Does nothing until they press the button.
 */
export function FindSeatBar({
  tables,
  loaded,
  balance,
  signedIn,
  onStart,
  match,
  fallbackStakeId,
}: {
  tables: readonly PublicTableSummary[] | null;
  /** Preset to queue when no live table has an open seat. */
  fallbackStakeId?: string;
  loaded: boolean;
  balance: number | null;
  signedIn: boolean;
  onStart: () => Promise<unknown>;
  match: ReturnType<typeof useQuickMatch>;
}) {
  const { connection, searchingStake, secondsLeft, error, sitDown, cancel } = match;
  const pick = useMemo(() => {
    const live = pickBusiestSeat(tables, balance);
    if (live || !tables) return live;
    const filtered = fallbackStakeId ? stakeById(fallbackStakeId) : undefined;
    const candidates = filtered ? [filtered] : [stakeById(DEFAULT_STAKE_ID), ...STAKE_PRESETS];
    const preset = candidates.find((s) => s && (balance == null || s.buyIn <= balance));
    return preset
      ? { stakeId: preset.id, line: `${preset.label} stakes · ${preset.smallBlind}/${preset.bigBlind}` }
      : null;
  }, [tables, balance, fallbackStakeId]);
  const fetchError = connection === 'closed' ? "Can't reach the server" : null;
  useToastOnMessage(error || fetchError);

  let line = 'Checking the tables loaded here…';
  if (loaded && tables) {
    const open = tables.some((t) => t.seatedCount < t.maxSeats);
    if (!pick) line = 'No open seat fits your chip balance.';
    else if (!open || !pickBusiestSeat(tables, balance)) line = `Preset table: ${pick.line}.`;
    else line = `Busiest open table you can afford: ${pick.line}.`;
  }
  if (searchingStake) {
    line = secondsLeft != null ? `Finding a seat… ${secondsLeft}s` : 'Finding a seat…';
  }

  return (
    <div className="flex flex-col gap-2 rounded-[20px] bg-chrome px-5 py-4 text-on-chrome [--on-chrome:255_255_255] sm:px-6 sm:py-5">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
      <ShellIcon name="zap" size={26} className="shrink-0 text-brass" />
      <div className="min-w-0 flex-1">
        <p className="text-base font-bold">Quick seat</p>
        <p className="text-sm text-on-chrome/75">{line}</p>
      </div>
      {searchingStake ? (
        <Button
          type="button"
          variant="ghostOnChrome"
          onClick={cancel}
          className="min-h-11 shrink-0"
        >
          Cancel
        </Button>
      ) : signedIn ? (
        <Button
          type="button"
          disabled={!pick || !!fetchError}
          onClick={() => pick && void sitDown(pick.stakeId, onStart)}
          className="min-h-11 shrink-0"
        >
          Find me a seat
        </Button>
      ) : (
        <Button href={authHref('sign-in', '/public')} className="min-h-11 shrink-0">
          Sign in to sit
        </Button>
      )}
    </div>
    </div>
  );
}
