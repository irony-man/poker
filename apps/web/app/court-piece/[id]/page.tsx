'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { CourtPieceTable } from '@/components/courtpiece/CourtPieceTable';
import { SignInGate } from '@/components/courtpiece/CpDialogs';
import { PageSkeleton } from '@/components/skeleton';
import { resolveCourtpieceInvite } from '@/lib/api';
import { looksLikeInviteCode } from '@/lib/courtpieceUi';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { ensurePlaySession, wipePlaySession } from '@/lib/ensurePlaySession';
import { readStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';

/**
 * /court-piece/<id> — the table. Also accepts a room code (/court-piece/482913),
 * which is resolved to the board id and replaced in the URL.
 */
function CourtPieceTableInner() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const invite = search.get('invite');
  const spectate = search.get('mode') === 'spectate';
  const autostart = search.get('autostart') === '1';
  const clearCourtpiece = useSession((s) => s.clearCourtpiece);
  const rawId = decodeURIComponent(params.id);
  const [courtpieceId, setCourtpieceId] = useState<string | null>(looksLikeInviteCode(rawId) ? null : rawId);
  const [ready, setReady] = useState(false);
  const [needsAuth, setNeedsAuth] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const bootedFor = useRef<string | null>(null);
  useToastOnMessage(error);

  // A room code in the path → resolve to the board id.
  useEffect(() => {
    if (!looksLikeInviteCode(rawId)) {
      setCourtpieceId(rawId);
      return;
    }
    let cancelled = false;
    void resolveCourtpieceInvite(rawId)
      .then((board) => {
        if (cancelled) return;
        router.replace(`/court-piece/${encodeURIComponent(board.courtpieceId)}?invite=${encodeURIComponent(board.inviteCode)}`);
        setCourtpieceId(board.courtpieceId);
      })
      .catch(() => {
        if (cancelled) return;
        // Not a code after all — treat it as a board id.
        setCourtpieceId(rawId);
      });
    return () => {
      cancelled = true;
    };
  }, [rawId, router]);

  useEffect(() => {
    if (!courtpieceId) return;
    clearCourtpiece();
    bootedFor.current = null;
  }, [courtpieceId, clearCourtpiece]);

  useEffect(() => {
    setNeedsAuth(!readStoredSession());
  }, []);

  useEffect(() => {
    if (needsAuth !== false || !courtpieceId) return;
    const stored = readStoredSession();
    if (!stored) {
      setNeedsAuth(true);
      return;
    }
    const key = `${courtpieceId}:${stored.userId}`;
    if (bootedFor.current === key) return;
    let cancelled = false;
    setReady(false);
    setError(null);
    void ensurePlaySession()
      .then(() => {
        if (cancelled) return;
        bootedFor.current = key;
        setReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        bootedFor.current = null;
        wipePlaySession();
        setNeedsAuth(true);
        setError(err instanceof Error ? err.message : 'Session expired');
      });
    return () => {
      cancelled = true;
    };
  }, [courtpieceId, needsAuth]);

  if (needsAuth === null || !courtpieceId) {
    return <PageSkeleton variant="compact" label="Loading table…" />;
  }

  if (needsAuth) {
    const q = new URLSearchParams();
    if (invite) q.set('invite', invite);
    if (spectate) q.set('mode', 'spectate');
    const returnTo = `/court-piece/${encodeURIComponent(courtpieceId)}${q.toString() ? `?${q}` : ''}`;
    return (
      <div style={{ minHeight: '60dvh' }}>
        <SignInGate
          open
          onClose={() => router.push('/court-piece')}
          title={error ? 'Sign in again to join' : 'Sign in to join this table'}
          next={returnTo}
          summary={invite ? `Court Piece · room ${invite}` : 'Court Piece table'}
        />
      </div>
    );
  }

  if (!ready) return <PageSkeleton variant="compact" label="Connecting…" />;

  return (
    <CourtPieceTable
      courtpieceId={courtpieceId}
      inviteCode={invite}
      initialSpectate={spectate}
      autostart={autostart}
    />
  );
}

export default function CourtPieceTablePage() {
  return (
    <Suspense fallback={<PageSkeleton variant="compact" label="Loading…" />}>
      <CourtPieceTableInner />
    </Suspense>
  );
}
