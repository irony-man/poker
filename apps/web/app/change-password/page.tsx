'use client';

import { FormEvent, useEffect, useState } from 'react';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { TextField } from '@/components/ui/TextField';
import { changePassword, fetchMe, type MeProfile } from '@/lib/api';
import { cn } from '@/lib/cn';
import { readStoredSession, writeStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';
import { useToastOnMessage } from '@/lib/useToastOnMessage';

function strength(password: string): { score: number; label: string } {
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
  const labels = ['Too short', 'Weak', 'Okay', 'Strong', 'Strong'];
  return { score, label: labels[score] ?? 'Weak' };
}

export default function ChangePasswordPage() {
  const { authReady, signedIn } = useLobbySession();
  const sessionToken = useSession((s) => s.sessionToken);
  const setSession = useSession((s) => s.setSession);
  const token = sessionToken ?? readStoredSession()?.sessionToken ?? null;

  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [hasPassword, setHasPassword] = useState<boolean | null>(null);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);
  const meter = strength(next);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    void fetchMe(token)
      .then((me) => {
        if (!cancelled) {
          setProfile(me);
          setHasPassword(me.hasPassword);
        }
      })
      .catch(() => {
        if (!cancelled) setHasPassword(true);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    if (next !== confirm) {
      setError('New passwords do not match');
      return;
    }
    if (hasPassword && next === current) {
      setError('Choose a password different from your current one');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const session = await changePassword(token, next, hasPassword ? current : undefined);
      const stored = { ...session, avatarId: session.avatarId ?? readStoredSession()?.avatarId };
      setSession(stored);
      writeStoredSession(stored);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change password');
    } finally {
      setBusy(false);
    }
  }

  if (!authReady) return <PageSkeleton variant="form" label="Loading…" />;

  const setting = hasPassword === false;

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth>
      <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
        <div>
          <Button href="/profile?tab=account" variant="text">
            ← Back to profile
          </Button>
          <h1 className="mt-4 font-display text-[40px] font-bold leading-none text-primary">
            {setting ? 'Set a password' : 'Change password'}
          </h1>
          <div className="mt-8 flex justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/art/art-settings.webp" alt="" className="max-h-[260px] object-contain" />
          </div>
          {profile ? (
            <div className="mx-auto mt-4 flex w-fit items-center gap-3 rounded-2xl bg-white px-3 py-2 shadow-elev-sm">
              <PlayerAvatar avatarId={profile.avatarId} avatarUrl={profile.avatarUrl} userId={profile.id} size="md" />
              <span>
                <span className="block text-sm font-semibold text-primary">
                  {profile.name} · {profile.email || `@${profile.username}`}
                </span>
                <span className="block text-xs text-muted">Signed in on this device</span>
              </span>
            </div>
          ) : null}
        </div>

        {hasPassword === null ? (
          <PageSkeleton variant="compact" label="Loading…" />
        ) : done ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-[24px] bg-positive/10 p-5 text-sm text-positive">
              <p className="font-semibold">Password updated</p>
              <p className="mt-1">Other devices have been signed out. Use your new password next time you sign in.</p>
            </div>
            <Button href="/profile?tab=account" variant="gold" className="min-h-11 w-full">
              Back to profile
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="rounded-[24px] border border-line bg-white p-6 shadow-elev-sm">
            {!setting ? (
              <TextField
                variant="form"
                label="Current password"
                type="password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                required
                maxLength={128}
                autoComplete="current-password"
                autoFocus
              />
            ) : null}
            <div className={setting ? '' : 'mt-4'}>
              <TextField
                variant="form"
                label="New password"
                type="password"
                value={next}
                onChange={(e) => setNext(e.target.value)}
                required
                minLength={6}
                maxLength={128}
                autoComplete="new-password"
                autoFocus={setting}
              />
              <div className="mt-2 flex gap-1">
                {[0, 1, 2, 3].map((idx) => (
                  <span
                    key={idx}
                    className={cn('h-1.5 flex-1 rounded-full', idx < meter.score ? 'bg-positive' : 'bg-line')}
                  />
                ))}
              </div>
              {next ? (
                <p className="mt-1 text-xs text-muted">
                  {meter.label} · {next.length} characters
                </p>
              ) : null}
            </div>
            <div className="mt-4">
              <TextField
                variant="form"
                label="Confirm new password"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                required
                minLength={6}
                maxLength={128}
                autoComplete="new-password"
              />
            </div>
            <p className="mt-4 rounded-xl bg-brand-soft px-3 py-2 text-sm text-primary">
              Other devices will be signed out.
            </p>
            <Button disabled={busy} type="submit" variant="gold" className="mt-4 min-h-11 w-full">
              {busy ? 'Saving…' : setting ? 'Set password' : 'Update password'}
            </Button>
            {!setting ? (
              <p className="mt-3 text-center text-xs text-muted">
                Forgot it?{' '}
                <Button href="/forgot-password" variant="text" className="underline">
                  Reset by email
                </Button>
              </p>
            ) : null}
          </form>
        )}
      </div>
    </LobbyPageShell>
  );
}
