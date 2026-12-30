'use client';

import { useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { PageSkeleton } from '@/components/skeleton';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { checkResetToken, resetPassword } from '@/lib/api';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { clearStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';
import { cn } from '@/lib/cn';

type LinkState = 'checking' | 'valid' | 'invalid';

function strength(password: string): { score: number; label: string } {
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
  const labels = ['Too short', 'Weak', 'Okay', 'Strong', 'Strong'];
  return { score, label: labels[score] ?? 'Weak' };
}

function InvalidLink({ message }: { message: string }) {
  return (
    <div className="rounded-[24px] border border-line bg-white p-6 shadow-elev-sm">
      <Notice tone="danger" role="alert" title={message}>
        Reset links work once and expire after an hour. Request a new one and use the latest
        email.
      </Notice>
      <Button href="/forgot-password" variant="gold" className="mt-4 min-h-11 w-full">
        Request a new link
      </Button>
    </div>
  );
}

function ResetPasswordForm() {
  const search = useSearchParams();
  const token = search.get('token') ?? '';
  const clearSession = useSession((s) => s.clearSession);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [doneFor, setDoneFor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [linkState, setLinkState] = useState<LinkState>(token ? 'checking' : 'invalid');
  useToastOnMessage(error);
  const meter = strength(password);

  useEffect(() => {
    if (!token) {
      setLinkState('invalid');
      return;
    }
    let cancelled = false;
    setLinkState('checking');
    void checkResetToken(token)
      .then((valid) => {
        if (!cancelled) setLinkState(valid ? 'valid' : 'invalid');
      })
      .catch(() => {
        if (!cancelled) setLinkState('valid');
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      setError('Passwords do not match');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const { username } = await resetPassword(token, password);
      clearStoredSession();
      clearSession();
      setDoneFor(username);
    } catch (err) {
      const stillValid = await checkResetToken(token).catch(() => true);
      if (!stillValid) {
        setLinkState('invalid');
      } else {
        setError(err instanceof Error ? err.message : 'Could not reset password');
      }
    } finally {
      setBusy(false);
    }
  }

  if (!token) {
    return (
      <InvalidLink message="This reset link is missing its token. Open the link from the email again." />
    );
  }

  if (doneFor) {
    return (
      <div className="rounded-[24px] border border-line bg-white p-6 shadow-elev-sm">
        <Notice tone="positive" role="status" title={`Password updated for ${doneFor}`}>
          You&apos;ve been signed out everywhere. Sign in with your new password.
        </Notice>
        <Button href="/sign-in" variant="gold" className="mt-4 min-h-11 w-full">
          Sign in
        </Button>
      </div>
    );
  }

  if (linkState === 'checking') {
    return <PageSkeleton variant="compact" label="Checking your link…" />;
  }

  if (linkState === 'invalid') {
    return <InvalidLink message="This reset link is invalid or has expired." />;
  }

  return (
    <form onSubmit={onSubmit} className="rounded-[24px] border border-line bg-white p-6 shadow-elev-sm">
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-brass-dim">Then</p>
      <h2 className="mt-1 font-display text-xl font-bold text-primary">Choose a new password</h2>
      <div className="mt-4">
        <TextField
          variant="form"
          label="New password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={6}
          maxLength={128}
          autoComplete="new-password"
          autoFocus
        />
        <div className="mt-2 flex gap-1">
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              className={cn('h-1.5 flex-1 rounded-full', idx < meter.score ? 'bg-positive' : 'bg-line')}
            />
          ))}
        </div>
        {password ? <p className="mt-1 text-xs text-muted">{meter.label}</p> : null}
      </div>
      <div className="mt-4">
        <TextField
          variant="form"
          label="Confirm password"
          type="password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          minLength={6}
          maxLength={128}
          autoComplete="new-password"
        />
      </div>
      <Button disabled={busy} type="submit" variant="gold" className="mt-4 min-h-11 w-full">
        {busy ? 'Saving…' : 'Set new password'}
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="mx-auto grid w-full max-w-5xl items-center gap-8 py-4 lg:grid-cols-2">
      <div>
        <h1 className="font-display text-[40px] font-bold leading-none text-primary">Lost your key?</h1>
        <div className="mt-8 flex justify-center lg:justify-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/art/art-join-code.webp" alt="" className="max-h-[280px] object-contain" />
        </div>
      </div>
      <Suspense fallback={<PageSkeleton variant="compact" label="Loading…" />}>
        <ResetPasswordForm />
      </Suspense>
    </div>
  );
}
