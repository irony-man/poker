'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import { PageSkeleton } from '@/components/skeleton';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { verifyEmail } from '@/lib/api';

type State =
  | { kind: 'pending' }
  | { kind: 'done'; email: string | null }
  | { kind: 'error'; message: string };

function VerifyEmailStatus() {
  const token = useSearchParams().get('token') ?? '';
  const [state, setState] = useState<State>({ kind: 'pending' });
  const submitted = useRef<string | null>(null);

  useEffect(() => {
    if (!token) {
      setState({ kind: 'error', message: 'This link is missing its token.' });
      return;
    }
    if (submitted.current === token) return;
    submitted.current = token;
    verifyEmail(token)
      .then(({ email }) => setState({ kind: 'done', email }))
      .catch((err: unknown) =>
        setState({
          kind: 'error',
          message: err instanceof Error ? err.message : 'Could not confirm email',
        }),
      );
  }, [token]);

  if (state.kind === 'pending') return <PageSkeleton variant="compact" label="Confirming…" />;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center text-center">
      {state.kind === 'done' ? (
        <>
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-positive text-2xl text-white">
            ✓
          </span>
          <h1 className="mt-4 font-display text-[40px] font-bold leading-none text-primary">Email confirmed</h1>
          <p className="mt-2 text-sm text-muted">
            {state.email ? `${state.email} is confirmed.` : 'Your email is confirmed.'} You can now use it
            to reset your password.
          </p>
        </>
      ) : (
        <>
          <h1 className="font-display text-[32px] font-bold text-primary">Couldn&apos;t confirm email</h1>
          <Notice tone="danger" role="alert" title={state.message} className="mt-4 text-left">
            Send a new confirmation link from your profile.
          </Notice>
        </>
      )}
      <div className="mt-6 flex w-full flex-col gap-2 sm:flex-row sm:justify-center">
        <Button href="/profile?tab=account" variant="gold" className="min-h-11 w-full sm:w-auto sm:px-6">
          Go to profile
        </Button>
        <Button href="/" variant="ghost" className="min-h-11 w-full sm:w-auto sm:px-6">
          Back to lobby
        </Button>
      </div>
      <div className="mt-8 w-full">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/home-host.webp" alt="" className="mx-auto max-h-[240px] object-contain" />
      </div>
      <p className="mt-8 w-full rounded-2xl bg-white px-4 py-3 text-left text-sm text-muted shadow-elev-sm">
        Link expired? Send a new confirmation link from your profile.{' '}
        <Button href="/profile?tab=account" variant="text">
          Account & security →
        </Button>
      </p>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="lobby-page-intro mx-auto w-full max-w-3xl py-6">
      <Suspense fallback={<PageSkeleton variant="compact" label="Loading…" />}>
        <VerifyEmailStatus />
      </Suspense>
    </div>
  );
}
