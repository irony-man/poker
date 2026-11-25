'use client';

import { useEffect, useState } from 'react';
import type { ContestView, WalletTrailEntry } from '@poker/protocol';
import {
  fetchPublicBotGroups,
  fetchWalletTrail,
  listPublicContests,
  listPublicTables,
  type PublicTableSummary,
} from '@/lib/api';
import { useSession } from '@/lib/store';

/**
 * Public tables + contests for Home. Prefers the live WS sync in the store and falls back to
 * one silent REST read (works for guests too). `null` means "not loaded" — callers hide stats.
 */
export function useHomeLiveData(): {
  tables: PublicTableSummary[] | null;
  contests: ContestView[] | null;
  botGroupCount: number | null;
} {
  const storeTables = useSession((s) => s.publicTables);
  const storeContests = useSession((s) => s.publicContests);
  const [restTables, setRestTables] = useState<PublicTableSummary[] | null>(null);
  const [restContests, setRestContests] = useState<ContestView[] | null>(null);
  const [botGroupCount, setBotGroupCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    listPublicTables({ silent: true })
      .then((r) => !cancelled && setRestTables(r.tables ?? []))
      .catch(() => {});
    listPublicContests({ silent: true })
      .then((r) => !cancelled && setRestContests(r.contests ?? []))
      .catch(() => {});
    fetchPublicBotGroups()
      .then((g) => !cancelled && setBotGroupCount(g.length))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  return {
    tables: storeTables.length > 0 ? storeTables : restTables,
    contests: storeContests.length > 0 ? storeContests : restContests,
    botGroupCount,
  };
}

const TRAIL_PAGE = 100;
const TRAIL_MAX_PAGES = 4;

/**
 * Chip wallet trail back to `sinceMs` (or until history ends / page budget runs out).
 * `complete` is true when the whole history was read, so a start balance can be derived.
 */
export function useChipTrail(
  sessionToken: string | null,
  sinceMs: number,
): { entries: WalletTrailEntry[] | null; complete: boolean } {
  const [state, setState] = useState<{ entries: WalletTrailEntry[] | null; complete: boolean }>({
    entries: null,
    complete: false,
  });

  useEffect(() => {
    if (!sessionToken) {
      setState({ entries: null, complete: false });
      return;
    }
    let cancelled = false;
    void (async () => {
      const all: WalletTrailEntry[] = [];
      let before: string | null = null;
      let complete = false;
      try {
        for (let page = 0; page < TRAIL_MAX_PAGES; page += 1) {
          const res = await fetchWalletTrail(
            sessionToken,
            { currency: 'chips', before, limit: TRAIL_PAGE },
            { silent: true },
          );
          all.push(...(res.entries ?? []));
          if (!res.nextCursor) {
            complete = true;
            break;
          }
          before = res.nextCursor;
          const oldest = all.reduce((m, e) => Math.min(m, e.createdAt), Infinity);
          if (oldest < sinceMs) break;
        }
        if (!cancelled) setState({ entries: all, complete });
      } catch {
        if (!cancelled) setState({ entries: null, complete: false });
      }
    })();
    return () => {
      cancelled = true;
    };
    // sinceMs is a coarse window start; refetch only when the session changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionToken]);

  return state;
}
