'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { ContestView } from '@poker/protocol';
import { LoadingScreen } from '@/components/LoadingScreen';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { Button } from '@/components/ui/Button';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import { cancelContest, listMyContests } from '@/lib/api';
import { contestModeLabel } from '@/lib/contestLabels';
import { readStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';

export default function ManageContestsPage() {
  const { authReady, signedIn } = useLobbySession();
  const sessionToken = useSession((s) => s.sessionToken);
  const userId = useSession((s) => s.userId);
  const token = sessionToken ?? readStoredSession()?.sessionToken ?? null;
  const [rows, setRows] = useState<ContestView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<ContestView | null>(null);
  const [busy, setBusy] = useState(false);
  const [gate, setGate] = useState(false);

  useEffect(() => {
    if (!authReady) return;
    if (!signedIn || !token) {
      setLoading(false);
      setRows([]);
      return;
    }
    let cancelled = false;
    void listMyContests({ sessionToken: token })
      .then((result) => {
        if (!cancelled) setRows(result.contests.filter((contest) => contest.hostUserId === userId));
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load contests');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, signedIn, token, userId]);

  if (!authReady || (signedIn && loading)) return <LoadingScreen label="Loading contests…" />;

  return (
    <LobbyPageShell title="Manage contests" subtitle="Contests you host. Cancel is only available before the first hand." signedIn={signedIn} requireAuth={false} error={error}>
      {!signedIn ? (
        <div className="surface-empty">
          <p className="text-sm font-semibold text-primary">Sign in to manage contests</p>
          <Button className="mt-3" type="button" onClick={() => setGate(true)}>Sign in</Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="surface-empty">
          <p className="text-sm font-semibold text-primary">No contests yet</p>
          <p className="mt-1 text-sm text-muted">Host a knockout or rounds contest and it will show up here.</p>
          <Button className="mt-3" href="/contests">Host a contest</Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((contest) => (
            <li key={contest.id} className="surface-card flex flex-wrap items-center gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-bold text-primary">{contest.name}</p>
                <p className="text-xs text-muted">
                  {contestModeLabel(contest.mode)} · {contest.status} · {contest.entrants.length}/{contest.fieldSize} · {contest.isPrivate ? 'Private' : 'Public'}
                </p>
              </div>
              <Button href={`/contest/${contest.id}`} variant="ghost">Open</Button>
              {contest.status === 'registering' ? (
                <Button type="button" variant="dangerQuiet" onClick={() => setPending(contest)}>Cancel</Button>
              ) : contest.status === 'running' ? (
                <span className="text-xs text-muted">A live contest cannot be cancelled</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {pending && token ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-overlay/70 p-4" role="presentation" onClick={() => setPending(null)}>
          <div role="dialog" aria-labelledby="cancel-contest-title" className="surface-card w-full max-w-md p-5" onClick={(event) => event.stopPropagation()}>
            <h2 id="cancel-contest-title" className="font-display text-xl font-bold text-primary">Cancel {pending.name}?</h2>
            <p className="mt-2 text-sm text-muted">
              Registration closes. {pending.entryFee > 0 ? 'Paid entries are refunded.' : 'No entry was charged.'} This cannot be undone.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setPending(null)}>Keep contest</Button>
              <Button
                type="button"
                variant="danger"
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void cancelContest(pending.id, { sessionToken: token })
                    .then((result) => {
                      setRows((current) => current.map((row) => (row.id === result.contest.id ? result.contest : row)));
                      setPending(null);
                    })
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not cancel'))
                    .finally(() => setBusy(false));
                }}
              >
                {busy ? 'Cancelling…' : 'Cancel contest'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
      <ProfileSignInGate open={gate} title="Sign in to manage contests" returnTo="/contests/manage" onClose={() => setGate(false)} />
      <p className="mt-4 text-xs text-muted">
        <Link href="/contests" className="font-semibold text-primary">Back to contests</Link>
        . Reschedule, bulk edit and removing a player are not available.
      </p>
    </LobbyPageShell>
  );
}
