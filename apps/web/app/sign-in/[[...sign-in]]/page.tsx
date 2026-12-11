'use client';
import { Button } from '@/components/ui';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import type { AuthSession } from '@poker/protocol';
import { AuthSplitShell } from '@/components/AuthSplitShell';
import { GoogleAuthPanel } from '@/components/GoogleAuthPanel';
import { LoadingScreen } from '@/components/LoadingScreen';
import { CheckboxField, StatusChip, TextField } from '@/components/ui';
import { login } from '@/lib/api';
import { authHref, safeReturnPath } from '@/lib/authRedirect';
import { loadSavedAvatarId, saveAvatarId } from '@/lib/avatars';
import { writeStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';

function SignInForm() {
  const router = useRouter();
  const search = useSearchParams();
  const setSession = useSession((s) => s.setSession);
  const { authReady, signedIn } = useLobbySession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choosingUsername, setChoosingUsername] = useState(false);
  const returnTo = safeReturnPath(search.get('next'));

  useEffect(() => {
    if (authReady && signedIn) router.replace('/');
  }, [authReady, router, signedIn]);

  function finishSignIn(session: AuthSession) {
    const avatarId = session.avatarId ?? loadSavedAvatarId();
    const stored = { ...session, avatarId };
    setSession(stored);
    writeStoredSession(stored);
    saveAvatarId(avatarId);
    router.replace(returnTo);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      finishSignIn(await login(username.trim(), password));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  }

  if (!authReady || signedIn) {
    return <LoadingScreen compact label="Loading…" />;
  }

  const contextNote =
    returnTo === '/profile'
      ? 'Sign in to view your profile'
      : returnTo.startsWith('/public')
        ? 'Sign in to sit at a public table'
        : returnTo.startsWith('/analysis')
          ? 'Sign in to analyse your hands'
          : returnTo.startsWith('/friends')
            ? 'Sign in to see your friends'
            : returnTo.startsWith('/play')
              ? 'Sign in to host or join a table'
              : returnTo !== '/'
                ? `Sign in to continue to ${returnTo}`
                : null;

  return (
    <AuthSplitShell
      mode="sign-in"
      title="Welcome back"
      subtitle="Your chips, hands map, wallet and settings are waiting."
      contextNote={contextNote}
    >
      <div className="flex flex-col gap-5">
        <GoogleAuthPanel
          mode="sign-in"
          onSession={finishSignIn}
          onStepChange={setChoosingUsername}
          returnTo={returnTo}
          dividerLabel="or with username"
        />

        <form onSubmit={onSubmit} className={choosingUsername ? 'hidden' : 'flex flex-col gap-4'}>
          <div>
            <label htmlFor="sign-in-username" className="mb-1.5 block text-xs font-semibold text-[#2A0440]">
              Username
            </label>
            <div className="flex items-center gap-2.5 rounded-xl border border-[#D9CDD5] bg-white px-3.5 transition focus-within:border-[#8B5CF6] focus-within:ring-2 focus-within:ring-[#8B5CF6]/25">
              <svg
                className="h-4 w-4 shrink-0 text-muted"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
                <circle cx="12" cy="7" r="4" />
              </svg>
              <TextField
                variant="unstyled"
                id="sign-in-username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                minLength={1}
                maxLength={30}
                autoComplete="username"
                pattern="[a-zA-Z0-9._]+"
                placeholder="your_username"
                className="h-11 w-full bg-transparent text-sm text-[#2A0440] placeholder:text-muted/60 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="sign-in-password" className="text-xs font-semibold text-[#2A0440]">
                Password
              </label>
              <Link
                href="/forgot-password"
                className="text-xs font-semibold text-[#6D28D9] underline decoration-[#6D28D9]/50 underline-offset-2 transition hover:text-[#4C1D95]"
              >
                Forgot password?
              </Link>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-[#D9CDD5] bg-white px-3.5 transition focus-within:border-[#8B5CF6] focus-within:ring-2 focus-within:ring-[#8B5CF6]/25">
              <svg
                className="h-4 w-4 shrink-0 text-muted"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <input
                id="sign-in-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                autoComplete="current-password"
                placeholder="••••••••"
                className="h-11 w-full bg-transparent text-sm text-[#2A0440] placeholder:text-muted/60 focus:outline-none"
              />
              <Button variant="unstyled"
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition hover:text-[#2A0440]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? (
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
                    <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
                    <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
                    <line x1="2" x2="22" y1="2" y2="22" />
                  </svg>
                ) : (
                  <svg
                    className="h-4 w-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </Button>
            </div>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-medium text-[#2A0440]">
            <CheckboxField
              checked={keepSignedIn}
              onChange={(e) => setKeepSignedIn(e.target.checked)}
              className="h-4 w-4 rounded border-[#C8BAC4] accent-[#2A0440]"
            />
            Keep me signed in
          </label>

          {error && (
            <StatusChip tone="danger" role="alert" className="text-xs">
              {error}
            </StatusChip>
          )}

          <Button variant="unstyled"
            disabled={busy}
            type="submit"
            className="mt-1 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#28043F] px-5 text-sm font-semibold text-white shadow-sm transition hover:bg-[#3B0757] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? 'Signing in…' : 'Sign in'}
          </Button>

          <p className="mt-1 text-center text-xs text-muted">
            New to Pokr?{' '}
            <Link
              href={authHref('sign-up', returnTo)}
              className="font-semibold text-[#6D28D9] underline decoration-[#6D28D9]/50 underline-offset-2 transition hover:text-[#4C1D95]"
            >
              Create a free account
            </Link>
          </p>

          <div className="mt-2 flex justify-center">
            <Link
              href="/offline"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#6D28D9] transition hover:text-[#4C1D95]"
            >
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect width="18" height="10" x="3" y="11" rx="2" />
                <circle cx="12" cy="5" r="2" />
                <path d="M12 7v4" />
                <line x1="8" x2="8" y1="16" y2="16" />
                <line x1="16" x2="16" y1="16" y2="16" />
              </svg>
              <span>Continue as guest → Offline arena</span>
            </Link>
          </div>
        </form>
      </div>
    </AuthSplitShell>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={<LoadingScreen compact label="Loading…" />}>
      <SignInForm />
    </Suspense>
  );
}
