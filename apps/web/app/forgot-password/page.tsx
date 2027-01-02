'use client';

import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { forgotPassword } from '@/lib/api';
import { useToastOnMessage } from '@/lib/useToastOnMessage';

export default function ForgotPasswordPage() {
  const [identifier, setIdentifier] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await forgotPassword(identifier.trim());
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl items-center gap-8 py-4 lg:grid-cols-2">
      <div>
        <h1 className="font-display text-[40px] font-bold leading-none text-primary">Lost your key?</h1>
        <div className="mt-8 flex justify-center lg:justify-start">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/art/art-join-code.webp" alt="" className="max-h-[280px] object-contain" />
        </div>
      </div>
      <div className="rounded-[24px] border border-line bg-white p-6 shadow-elev-sm">
        <h2 className="font-display text-xl font-bold text-primary">Reset your password</h2>
        {sent ? (
          <div className="mt-4 flex flex-col gap-4">
            <Notice tone="positive" role="status" title="Check your inbox">
              If that account has a confirmed recovery email, a reset link is on its way. The
              link works for 1 hour.
            </Notice>
            <p className="rounded-xl bg-positive/10 px-3 py-2 text-sm text-positive">
              Check your inbox — the link works for 1 hour.
            </p>
            <p className="text-sm leading-relaxed text-muted">
              No email? Check spam, or sign in and add a recovery email from your profile.
            </p>
            <Button href="/sign-in" variant="text" className="justify-center">
              ← Back to sign in
            </Button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-4">
            <p className="text-sm text-muted">Enter the email on your account and we&apos;ll send a reset link.</p>
            <TextField
              variant="form"
              label="Username or email"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
              minLength={3}
              maxLength={254}
              autoComplete="username"
              autoFocus
            />
            <Button variant="gold" disabled={busy} type="submit" className="min-h-11 w-full">
              {busy ? 'Sending…' : 'Send reset link'}
            </Button>
            <p className="text-center text-sm text-muted">
              Remembered it?{' '}
              <Button href="/sign-in" variant="text">
                Sign in
              </Button>
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
