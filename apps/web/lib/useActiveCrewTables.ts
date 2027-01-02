'use client';

import { useCallback, useEffect, useState } from 'react';
import { listActiveCrewTables, type ActiveCrewTable } from '@/lib/api';
import { useSession } from '@/lib/store';

const POLL_MS = 4000;

/** Live crew tables for the signed-in player. Polls so late joiners see a table that is already running. */
export function useActiveCrewTables(): {
  tables: ActiveCrewTable[];
  loaded: boolean;
  refresh: () => Promise<void>;
} {
  const sessionToken = useSession((s) => s.sessionToken);
  const [tables, setTables] = useState<ActiveCrewTable[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    if (!sessionToken) {
      setTables([]);
      setLoaded(true);
      return;
    }
    try {
      const result = await listActiveCrewTables({ sessionToken, silent: true });
      setTables(result.tables ?? []);
    } catch {
      /* keep the last snapshot */
    } finally {
      setLoaded(true);
    }
  }, [sessionToken]);

  useEffect(() => {
    void refresh();
    if (!sessionToken) return;
    const timer = window.setInterval(() => {
      void refresh();
    }, POLL_MS);
    const onFocus = () => {
      void refresh();
    };
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh, sessionToken]);

  return { tables, loaded, refresh };
}
