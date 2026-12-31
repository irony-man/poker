'use client';

import { useEffect, useState } from 'react';
import type { ContestView } from '@poker/protocol';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { HostDialog, type HostPreset } from '@/features/contests/ContestHub';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import { cancelContest, listMyContests } from '@/lib/api';
import { contestModeLabel } from '@/lib/contestLabels';
import { readStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';

const TEMPLATES: { title: string; body: string; icon: 'trophy' | 'cards' | 'zap'; preset: HostPreset }[] = [
  { title: '9-seat knockout', body: 'Freezeout · 1,000 buy-in · 5/10', icon: 'trophy', preset: { mode: 'chips', fieldSize: 9, stakeId: 'low', name: 'Knockout' } },
  { title: '6-seat knockout', body: 'Freezeout · 500 buy-in · 2/5', icon: 'zap', preset: { mode: 'chips', fieldSize: 6, stakeId: 'micro', name: 'Knockout' } },
  { title: '6-seat rounds', body: '20 hands · 1,000 buy-in · 5/10', icon: 'cards', preset: { mode: 'rounds', fieldSize: 6, stakeId: 'low', name: 'Rounds' } },
];

export default function ManageContestsPage() {
  const { authReady, signedIn, name } = useLobbySession();
  const sessionToken = useSession((s) => s.sessionToken);
  const userId = useSession((s) => s.userId);
  const token = sessionToken ?? readStoredSession()?.sessionToken ?? null;
  const [rows, setRows] = useState<ContestView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<ContestView | null>(null);
  const [busy, setBusy] = useState(false);
  const [gate, setGate] = useState(false);
  const [preset, setPreset] = useState<HostPreset | null>(null);

  useEffect(() => {
    if (!authReady) return;
    if (!signedIn || !token) {
      setLoading(false);
      setRows([]);
      return;
    }
    let cancelled = false;
    void listMyContests({ sessionToken: token, silent: true })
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

  function openCreate(next?: HostPreset) {
    if (!signedIn || !token) {
      setGate(true);
      return;
    }
    setPreset(next ?? { mode: 'chips', fieldSize: 6, stakeId: 'low' });
  }

  if (!authReady || (signedIn && loading)) return <PageSkeleton variant="list" label="Loading contests…" />;

  return (
    <LobbyPageShell
      breadcrumb={<p className="text-xs text-muted">Contests <span aria-hidden>›</span> Manage</p>}
      signedIn={signedIn}
      requireAuth={false}
      error={error}
    >
      <div className="mb-5">
        <LobbyFeatured
          heading="Manage contests"
          subtitle="Contests you host. Cancel is only available before the first hand."
          artSrc="/chips-stack.webp"
          artAlt="Contest prize chips"
        >
          {signedIn && rows.length === 0 ? null : (
            <Button type="button" className="h-11" onClick={() => openCreate()}>
              + Create contest
            </Button>
          )}
        </LobbyFeatured>
      </div>

      {!signedIn ? (
        <div className="surface-empty">
          <p className="text-sm font-semibold text-primary">Sign in to manage contests</p>
          <Button className="mt-3" type="button" onClick={() => setGate(true)}>Sign in</Button>
        </div>
      ) : rows.length === 0 ? (
        <div className="surface-card flex flex-col items-center px-6 py-14 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-soft text-sidebar">
            <ShellIcon name="calendar" size={26} />
          </div>
          <p className="mt-4 font-display text-xl font-bold text-primary">You haven&apos;t created any contests yet</p>
          <p className="mt-2 max-w-md text-sm text-muted">
            Set a format and a chip buy-in. The host starts the contest. Finish awards podium Whuffies only. A calendar and repeating contests are not available.
          </p>
          <Button type="button" className="mt-5 h-11" onClick={() => openCreate()}>
            + Create contest
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col gap-3">
          {rows.map((contest) => (
            <li key={contest.id} className="surface-card flex flex-wrap items-center gap-3 p-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-chrome text-on-chrome [--on-chrome:255_255_255]">
                <ShellIcon name="trophy" size={18} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-bold text-primary">{contest.name}</p>
                <p className="text-xs text-muted">
                  {contestModeLabel(contest.mode)} · {contest.status} · {contest.entrants.length}/{contest.fieldSize} · {contest.isPrivate ? 'Private' : 'Public'}
                </p>
              </div>
              <Button href={`/contest/${contest.id}`} variant="ghost" className="h-11">
                Open
              </Button>
              {contest.status === 'registering' ? (
                <Button
                  type="button"
                  variant="dangerQuiet"
                  className="h-11"
                  onClick={() => setPending(contest)}
                >
                  Cancel
                </Button>
              ) : contest.status === 'running' ? (
                <span className="text-xs text-muted">A live contest cannot be cancelled</span>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {signedIn ? (
        <section className="mt-6">
          <h2 className="font-display text-lg font-bold text-primary">Start from a real format</h2>
          <div className="mt-3 grid gap-3 sm:grid-cols-3">
            {TEMPLATES.map((template) => (
              <Button variant="choiceCard" key={template.title} type="button" className="items-start gap-3 p-4 text-left" onClick={() => openCreate(template.preset)}>
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-chrome text-on-chrome [--on-chrome:255_255_255]">
                  <ShellIcon name={template.icon} size={18} />
                </span>
                <span>
                  <span className="block font-bold text-primary">{template.title}</span>
                  <span className="mt-1 block text-xs text-muted">{template.body}</span>
                </span>
              </Button>
            ))}
          </div>
        </section>
      ) : null}

      {pending && token ? (
        <Modal
          open={Boolean(pending)}
          onClose={() => setPending(null)}
          labelledBy="cancel-contest-title"
          size="md"
          overlayClassName="lobby-paper"
          panelClassName="surface-card"
          contentClassName="p-5"
        >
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
                  void cancelContest(pending.id, { sessionToken: token, silent: true })
                    .then((result) => {
                      // /api/contests/mine omits cancelled contests — drop it here too.
                      setRows((current) => current.filter((row) => row.id !== result.contest.id));
                      setPending(null);
                    })
                    .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not cancel'))
                    .finally(() => setBusy(false));
                }}
              >
                {busy ? 'Cancelling…' : 'Cancel Contest'}
              </Button>
            </div>
        </Modal>
      ) : null}
      {preset && token ? (
        <HostDialog
          sessionToken={token}
          displayName={name || 'You'}
          initial={preset}
          onClose={() => setPreset(null)}
          onCreated={() => setPreset(null)}
        />
      ) : null}
      <ProfileSignInGate open={gate} title="Sign in to manage contests" returnTo="/contests/manage" onClose={() => setGate(false)} />
      <p className="mt-4 text-xs text-muted">
        <Button href="/contests" variant="text">Back to contests</Button>
        . Reschedule, bulk edit and removing a player are not available.
      </p>
    </LobbyPageShell>
  );
}
