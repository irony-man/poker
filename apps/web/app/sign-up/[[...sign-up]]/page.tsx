'use client';
import { Button } from '@/components/ui';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { LEGAL_DOC_PATHS, type AuthSession } from '@poker/protocol';
import { AuthSplitShell } from '@/components/AuthSplitShell';
import { GoogleAuthPanel } from '@/components/GoogleAuthPanel';
import { PageSkeleton } from '@/components/skeleton';
import { AvatarPicker } from '@/components/PlayerAvatar';
import { TextField } from '@/components/ui';
import { fetchPublicSite, signup } from '@/lib/api';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { authHref, safeReturnPath } from '@/lib/authRedirect';
import { loadSavedAvatarId, saveAvatarId } from '@/lib/avatars';
import { formatMoneyLabel } from '@/lib/currency';
import { writeStoredSession } from '@/lib/session';
import { LEGAL_MIN_AGE } from '@/lib/site';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';
import { usePageHeading } from '@/lib/usePageHeading';

function SignUpForm() {
  const router = useRouter();
  const search = useSearchParams();
  const setSession = useSession((s) => s.setSession);
  const { authReady, signedIn } = useLobbySession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [email, setEmail] = useState('');
  const [avatarId, setAvatarId] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choosingUsername, setChoosingUsername] = useState(false);
  const [startingChipGrant, setStartingChipGrant] = useState<number | null>(null);
  const returnTo = safeReturnPath(search.get('next'));
  const pageHeading = usePageHeading('signUp');
  useToastOnMessage(error);

  useEffect(() => {
    void fetchPublicSite()
      .then((site) => {
        if (typeof site.startingChipGrant === 'number' && Number.isFinite(site.startingChipGrant)) {
          setStartingChipGrant(Math.floor(site.startingChipGrant));
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setAvatarId(loadSavedAvatarId());
  }, []);

  useEffect(() => {
    if (authReady && signedIn) router.replace('/');
  }, [authReady, router, signedIn]);

  function finishSignUp(session: AuthSession) {
    const stored = { ...session, avatarId: session.avatarId ?? avatarId };
    setSession(stored);
    writeStoredSession(stored);
    saveAvatarId(stored.avatarId);
    router.replace(returnTo);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      finishSignUp(await signup(username.trim(), password, avatarId, email));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signup failed');
    } finally {
      setBusy(false);
    }
  }

  if (!authReady || signedIn) {
    return <PageSkeleton variant="compact" label="Loading…" />;
  }

  return (
    <AuthSplitShell
      mode="sign-up"
      title={pageHeading.heading}
      subtitle={pageHeading.subtitle}
      heroTitle="Pull up a seat. It's free."
      heroSubtitle="Play-money poker with friends. No downloads, no real money · 18+."
    >
      <div className="flex flex-col gap-5">
        <GoogleAuthPanel
          mode="sign-up"
          initialAvatarId={avatarId}
          onSession={finishSignUp}
          onStepChange={setChoosingUsername}
          returnTo={returnTo}
          dividerLabel="or with username"
        />

        <form onSubmit={onSubmit} className={choosingUsername ? 'hidden' : 'flex flex-col gap-4'}>
          <div>
            <p className="mb-2 text-xs font-semibold text-[#1E0536]">Pick your character</p>
            <AvatarPicker
              value={avatarId}
              onChange={(id) => {
                setAvatarId(id);
                saveAvatarId(id);
              }}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="sign-up-username" className="mb-1.5 block text-xs font-semibold text-[#2A0440]">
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
                id="sign-up-username"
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
            <p className="mt-1 text-[11px] text-muted">
              Letters, numbers, periods, and underscores · up to 30 characters
            </p>
          </div>

          <div>
            <label htmlFor="sign-up-email" className="mb-1.5 block text-xs font-semibold text-[#2A0440]">
              Email <span className="font-normal text-muted">(optional)</span>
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
                <rect width="20" height="16" x="2" y="4" rx="2" />
                <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
              </svg>
              <TextField
                variant="unstyled"
                id="sign-up-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                autoComplete="email"
                placeholder="you@example.com"
                className="h-11 w-full bg-transparent text-sm text-[#2A0440] placeholder:text-muted/60 focus:outline-none"
              />
            </div>
            <p className="mt-1 text-[11px] text-muted">
              For password recovery if you ever forget it
            </p>
          </div>
          </div>

          <div>
            <label htmlFor="sign-up-password" className="mb-1.5 block text-xs font-semibold text-[#2A0440]">
              Password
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
                <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
              </svg>
              <input
                id="sign-up-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                maxLength={128}
                autoComplete="new-password"
                placeholder="At least 6 characters"
                className="h-11 w-full bg-transparent text-sm text-[#2A0440] placeholder:text-muted/60 focus:outline-none"
              />
              <Button variant="iconGhost"
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="h-8 w-8"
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

          <Button
            variant="gold"
            disabled={busy}
            type="submit"
            className="mt-1 min-h-12 w-full px-5 font-bold"
          >
            {busy
              ? 'Creating…'
              : startingChipGrant != null
                ? `Create free account · get ${formatMoneyLabel(startingChipGrant)} chips`
                : 'Create free account'}
          </Button>

          <p className="mt-1 text-center text-xs text-muted">
            Already playing?{' '}
            <Button href={authHref('sign-in', returnTo)} variant="text" className="underline underline-offset-2">
              Sign in
            </Button>
          </p>

          <p className="text-center text-[11px] leading-relaxed text-muted">
            By creating an account you confirm you are {LEGAL_MIN_AGE} or older and agree to the{' '}
            <Link href={LEGAL_DOC_PATHS.terms} className="font-semibold text-[#6D28D9] hover:underline">
              Terms &amp; Conditions
            </Link>{' '}
            and{' '}
            <Link href={LEGAL_DOC_PATHS.privacy} className="font-semibold text-[#6D28D9] hover:underline">
              Privacy Policy
            </Link>
            .
          </p>

          <div className="mt-1 flex justify-center">
            <Button href="/offline" variant="text" className="gap-2 text-xs">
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
            </Button>
          </div>
        </form>
      </div>
    </AuthSplitShell>
  );
}

export default function SignUpPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="compact" label="Loading…" />}>
      <SignUpForm />
    </Suspense>
  );
}
