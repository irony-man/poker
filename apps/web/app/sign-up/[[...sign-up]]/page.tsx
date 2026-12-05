'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useEffect, useState } from 'react';
import { LEGAL_DOC_PATHS, type AuthSession } from '@poker/protocol';
import { GoogleAuthPanel } from '@/components/GoogleAuthPanel';
import { LobbySplitCard } from '@/components/LobbySplitCard';
import { resolvePublicImage } from '@/lib/assets';
import { LoadingScreen } from '@/components/LoadingScreen';
import { Button } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/StatusChip';
import { TextField } from '@/components/ui/TextField';
import { AvatarPicker } from '@/components/PlayerAvatar';
import { signup } from '@/lib/api';
import { authHref, safeReturnPath } from '@/lib/authRedirect';
import { loadSavedAvatarId, saveAvatarId } from '@/lib/avatars';
import { writeStoredSession } from '@/lib/session';
import { LEGAL_MIN_AGE } from '@/lib/site';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';
import { usePageCopy } from '@/lib/usePageCopy';

function SignUpForm() {
  const router = useRouter();
  const search = useSearchParams();
  const setSession = useSession((s) => s.setSession);
  const { authReady, signedIn } = useLobbySession();
  const pageCopy = usePageCopy('signUp');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [email, setEmail] = useState('');
  const [avatarId, setAvatarId] = useState(() =>
    typeof window !== 'undefined' ? loadSavedAvatarId() : 0,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choosingUsername, setChoosingUsername] = useState(false);
  const returnTo = safeReturnPath(search.get('next'));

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
    return <LoadingScreen compact label="Loading…" />;
  }

  return (
    <div className="lobby-page-intro">
      <div className="mb-4 sm:mb-5">
        <h1 className="font-title-page">
          {pageCopy.title}
        </h1>
        <p className="mt-2 text-sm text-muted">{pageCopy.subtitle}</p>
      </div>
      <LobbySplitCard
        imageSrc={resolvePublicImage(pageCopy.image ?? '/home-knockout.webp')}
        imageAlt={pageCopy.imageAlt ?? 'Join the table — create your account'}
      >
        <GoogleAuthPanel
          mode="sign-up"
          initialAvatarId={avatarId}
          onSession={finishSignUp}
          onStepChange={setChoosingUsername}
          returnTo={returnTo}
        />
        <form onSubmit={onSubmit} className={choosingUsername ? 'hidden' : 'flex flex-col gap-4'}>
          <TextField
            variant="hud"
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            minLength={1}
            maxLength={30}
            autoComplete="username"
            pattern="[a-zA-Z0-9._]+"
            help="Letters, numbers, periods, and underscores · up to 30 characters"
          />
          <TextField
            variant="hud"
            label="Password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={6}
            maxLength={128}
            autoComplete="new-password"
            help="At least 6 characters"
          />
          <TextField
            variant="hud"
            label="Email (optional)"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={254}
            autoComplete="email"
            help="For a welcome note and resetting your password if you forget it"
          />
          <AvatarPicker
            value={avatarId}
            onChange={(id) => {
              setAvatarId(id);
              saveAvatarId(id);
            }}
          />
          {error && (
            <StatusChip tone="danger" role="alert" className="text-xs">
              {error}
            </StatusChip>
          )}
          <Button disabled={busy} type="submit" className="min-h-11 w-full">
            {busy ? 'Creating…' : 'Create account'}
          </Button>
          <p className="text-sm text-muted">
            Already have an account?{' '}
            <Link
              href={authHref('sign-in', returnTo)}
              className="font-semibold text-sidebar hover:underline"
            >
              Sign in
            </Link>
          </p>
        </form>
        <p className="mt-4 text-xs leading-relaxed text-muted">
          By creating an account you confirm you are {LEGAL_MIN_AGE} or older and agree to the{' '}
          <Link href={LEGAL_DOC_PATHS.terms} className="font-semibold text-sidebar hover:underline">
            Terms &amp; Conditions
          </Link>{' '}
          and{' '}
          <Link href={LEGAL_DOC_PATHS.privacy} className="font-semibold text-sidebar hover:underline">
            Privacy Policy
          </Link>
          .
        </p>
      </LobbySplitCard>
    </div>
  );
}

export default function SignUpPage() {
  return (
    <Suspense fallback={<LoadingScreen compact label="Loading…" />}>
      <SignUpForm />
    </Suspense>
  );
}
