'use client';

import { Suspense, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { LoadingScreen } from '@/components/LoadingScreen';
import { PublicTablesView } from '@/features/play/PublicTablesView';
import { listPublicTables, type PublicTableSummary } from '@/lib/api';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { useLobbySession } from '@/lib/useLobbySession';
import { useSession } from '@/lib/store';

function usePublicTableList(): {
  tables: PublicTableSummary[] | null;
  loaded: boolean;
  error: string | null;
} {
  const storeTables = useSession((s) => s.publicTables);
  const [rest, setRest] = useState<PublicTableSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listPublicTables({ silent: true })
      .then((r) => {
        if (!cancelled) setRest(r.tables ?? []);
      })
      .catch(() => {
        if (!cancelled) setError('Could not load public tables.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const tables = storeTables.length > 0 ? storeTables : rest;
  return { tables, loaded: tables != null, error: tables ? null : error };
}

function PublicTablesInner() {
  const router = useRouter();
  const { authReady, signedIn, ensureSession } = useLobbySession();
  const balance = useSession((s) => s.chipBalance);
  const { tables, loaded, error } = usePublicTableList();

  async function sit(table: PublicTableSummary) {
    await ensureSession();
    router.push(`/table/${table.tableId}?invite=${encodeURIComponent(table.inviteCode)}`);
  }

  async function startMatch() {
    enterMobileFullscreen();
    await ensureSession();
  }

  if (!authReady) return <LoadingScreen label="Loading…" />;

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth={false}>
      <PublicTablesView
        tables={tables}
        loaded={loaded}
        error={error}
        signedIn={signedIn}
        balance={balance}
        onSit={sit}
        onStartMatch={startMatch}
        onFound={(tableId) => router.push(`/table/${tableId}`)}
      />
    </LobbyPageShell>
  );
}

export default function PublicTablesPage() {
  return (
    <Suspense fallback={<LoadingScreen label="Loading…" />}>
      <PublicTablesInner />
    </Suspense>
  );
}
