'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useState } from 'react';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { deleteAccount, exportAccount, fetchMe, type MeProfile } from '@/lib/api';
import { formatMoneyLabel } from '@/lib/currency';
import { clearStoredSession } from '@/lib/session';
import { useLobbySession } from '@/lib/useLobbySession';
import { useSession } from '@/lib/store';
import { useToastOnMessage } from '@/lib/useToastOnMessage';

export default function ProfileDeletePage() {
  const router = useRouter();
  const { authReady, signedIn, sessionToken } = useLobbySession();
  const clearSession = useSession((s) => s.clearSession);
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [confirm, setConfirm] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);

  useEffect(() => {
    if (!sessionToken) return;
    void fetchMe(sessionToken).then(setProfile).catch(() => undefined);
  }, [sessionToken]);

  async function download() {
    if (!sessionToken) return;
    try {
      const blob = await exportAccount(sessionToken);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pokr-account.zip';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not export account');
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!sessionToken || confirm !== 'DELETE') return;
    setBusy(true);
    setError(null);
    try {
      await deleteAccount(sessionToken, { confirm: 'DELETE', password: password || undefined });
      clearStoredSession();
      clearSession();
      router.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete account');
    } finally {
      setBusy(false);
    }
  }

  if (!authReady) return <PageSkeleton variant="form" label="Loading…" />;

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth>
      <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
        <div>
          <Button href="/profile?tab=account" variant="text">
            ← Account & security
          </Button>
          <p className="mt-4 text-xs font-bold uppercase tracking-wide text-danger">Danger zone</p>
          <h1 className="mt-2 font-display text-[40px] font-bold leading-[0.98] text-primary">
            Leaving the table for
            <br />
            good?
          </h1>
          <div className="relative mt-8 flex min-h-[240px] items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/art/art-404.webp" alt="" className="max-h-[280px] object-contain opacity-90" />
            <span className="absolute">
              <PlayerAvatar
                avatarId={profile?.avatarId ?? 0}
                avatarUrl={profile?.avatarUrl}
                userId={profile?.id}
                size="xl"
              />
            </span>
          </div>
        </div>
        <form onSubmit={(e) => void onSubmit(e)} className="rounded-[24px] border border-line bg-white p-6 shadow-elev-sm">
          <h2 className="font-display text-xl font-bold text-primary">Delete account</h2>
          <p className="mt-1 text-sm text-muted">This permanently removes</p>
          <ul className="mt-3 flex flex-col gap-1 text-sm text-primary">
            <li>× Your profile, character and @{profile?.username ?? 'username'}</li>
            <li>
              × {formatMoneyLabel(profile?.chipBalance ?? 0)} chips and {formatMoneyLabel(profile?.whuffieBalance ?? 0)} Whuffies
            </li>
            <li>× {formatMoneyLabel(profile?.handsPlayed ?? 0)} hands, analysis and trophies</li>
            <li>× {profile?.friendCount ?? 0} friends and your messages</li>
          </ul>
          <div className="mt-4 flex items-center justify-between rounded-xl bg-brand-soft px-3 py-2 text-sm">
            <span>Download my data first</span>
            <Button type="button" variant="textBrass" onClick={() => void download()}>
              Download .zip
            </Button>
          </div>
          <div className="mt-4">
            <TextField label="Type DELETE to confirm" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </div>
          {profile?.hasPassword ? (
            <div className="mt-4">
              <TextField label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
          ) : null}
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="ghost" href="/profile?tab=account">
              Keep my account
            </Button>
            <Button type="submit" variant="danger" disabled={busy || confirm !== 'DELETE'}>
              {busy ? 'Deleting…' : 'Delete forever'}
            </Button>
          </div>
        </form>
      </div>
    </LobbyPageShell>
  );
}
