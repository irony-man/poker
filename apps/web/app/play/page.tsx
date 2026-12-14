'use client';
import { Button } from '@/components/ui';

import Link from 'next/link';
import { Suspense, useCallback, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { isLobbyNavVisible } from '@poker/protocol';
import { HostTableForm } from '@/components/HostTableForm';
import { JoinTableForm } from '@/components/JoinTableForm';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { LoadingScreen } from '@/components/LoadingScreen';
import { LobbyPageArt } from '@/components/LobbyPageArt';
import { ShellIcon } from '@/components/ShellIcon';
import { ChoiceRow } from '@/components/ui/ChoiceRow';
import { canShowTestingPages } from '@/lib/adminTestingNav';
import { authHref } from '@/lib/authRedirect';
import { useLobbyNav } from '@/lib/useLobbyNav';
import { useLobbySession } from '@/lib/useLobbySession';
import { useSession } from '@/lib/store';

export type PlayMode = 'host' | 'join';

function parsePlayMode(value: string | null): PlayMode {
  return value === 'join' ? 'join' : 'host';
}

function PlayPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const mode = parsePlayMode(searchParams.get('mode'));
  const { authReady, signedIn, sessionToken, ensureSession } = useLobbySession();
  const lobbyNav = useLobbyNav();
  const isSuperAdmin = useSession((s) => s.isSuperAdmin);
  const showTesting = canShowTestingPages(isSuperAdmin);
  const hostVisible = showTesting || isLobbyNavVisible(lobbyNav, 'host');
  const joinVisible = showTesting || isLobbyNavVisible(lobbyNav, 'join');
  const [error, setError] = useState<string | null>(null);

  const setMode = useCallback(
    (next: PlayMode) => {
      setError(null);
      const params = new URLSearchParams(searchParams.toString());
      if (next === 'host') params.delete('mode');
      else params.set('mode', next);
      const qs = params.toString();
      router.replace(qs ? `/play?${qs}` : '/play', { scroll: false });
    },
    [router, searchParams],
  );

  if (!authReady) {
    return <LoadingScreen label="Loading…" />;
  }

  if (!hostVisible && !joinVisible) {
    return (
      <LobbyPageShell signedIn={signedIn} requireAuth={false}>
        <p className="text-sm text-muted">Hosting and joining are turned off.</p>
      </LobbyPageShell>
    );
  }

  const active: PlayMode =
    mode === 'join' && joinVisible ? 'join' : hostVisible ? 'host' : 'join';
  const publicVisible = showTesting || isLobbyNavVisible(lobbyNav, 'public');

  return (
    <LobbyPageShell signedIn={signedIn} error={error} requireAuth={false}>
      {/* Mobile-only yellow/gold guest banner + 3-tab Host / Join / Public switcher */}
      <div className="mb-4 flex flex-col gap-3 md:hidden">
        {!signedIn ? (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#e2c25d] bg-[#f4dc85] px-4 py-3 text-[#1e0536]">
            <div className="flex min-w-0 items-start gap-2.5">
              <ShellIcon name="sparkles" size={18} className="mt-0.5 shrink-0 text-[#7a5b08]" />
              <div className="min-w-0">
                <p className="text-sm font-bold leading-snug">
                  {active === 'host'
                    ? 'Hosting needs a free account'
                    : 'Joining needs a free account'}
                </p>
                <p className="mt-0.5 text-xs leading-snug text-[#4d3806]">
                  {active === 'host'
                    ? "Set it up now — we\u2019ll keep your settings."
                    : 'You can enter the room code first.'}
                </p>
              </div>
            </div>
            <Link
              href={authHref('sign-up', active === 'host' ? '/play' : '/play?mode=join')}
              className="shrink-0 rounded-xl bg-[#1e0536] px-3.5 py-2 text-xs font-semibold text-white"
            >
              Join free
            </Link>
          </div>
        ) : null}

        {hostVisible && joinVisible ? (
          <nav
            aria-label="Play modes"
            className={`grid gap-1 rounded-2xl bg-black/[0.06] p-1 ${
              publicVisible ? 'grid-cols-3' : 'grid-cols-2'
            }`}
          >
            <Button variant="unstyled"
              type="button"
              onClick={() => setMode('host')}
              className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition ${
                active === 'host'
                  ? 'bg-panel text-primary shadow-sm'
                  : 'text-muted hover:text-primary'
              }`}
            >
              <ShellIcon name="host" size={15} />
              Host
            </Button>
            <Button variant="unstyled"
              type="button"
              onClick={() => setMode('join')}
              className={`inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold transition ${
                active === 'join'
                  ? 'bg-panel text-primary shadow-sm'
                  : 'text-muted hover:text-primary'
              }`}
            >
              <ShellIcon name="join" size={15} />
              Join
            </Button>
            {publicVisible ? (
              <Link
                href="/public"
                className="inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-muted transition hover:text-primary"
              >
                <ShellIcon name="public" size={15} />
                Public
              </Link>
            ) : null}
          </nav>
        ) : null}
      </div>

      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <LobbyPageArt
            src={active === 'host' ? '/host-table.webp' : '/join-table.webp'}
            alt={active === 'host' ? 'Host a private table' : 'Join with a room code'}
          />
          <div className="min-w-0">
            <h1 className="font-title-page">{active === 'host' ? 'Host a table' : 'Join with code'}</h1>
            <p className="font-prose-muted mt-2 max-w-xl">
              {active === 'host'
                ? "Set up a private No-Limit Hold'em game in under a minute."
                : 'Your host shares a 6-character room code.'}
            </p>
            {!signedIn ? (
              <p className="mt-2 hidden text-sm text-muted md:block">
                {active === 'host'
                  ? 'Hosting needs a free account so your table and chips are saved.'
                  : 'Taking a seat needs a free account. You can enter the code first.'}
              </p>
            ) : null}
          </div>
        </div>
        {hostVisible && joinVisible ? (
          <div className="hidden md:block">
            <ChoiceRow
              name="play-mode"
              selected={active}
              options={['host', 'join'] as const}
              onSelect={setMode}
              variant="segmented"
              trackClassName="w-full sm:w-auto shrink-0"
              optionClassName="min-h-10 gap-2 whitespace-nowrap px-3.5 text-sm font-semibold"
              format={(id) => (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <ShellIcon name={id === 'host' ? 'host' : 'join'} size={15} />
                  {id === 'host' ? 'Host a table' : 'Join with code'}
                </span>
              )}
            />
          </div>
        ) : null}
      </div>

      <div
        id={active === 'host' ? 'play-panel-host' : 'play-panel-join'}
        role="tabpanel"
        aria-labelledby={`play-mode-${active}`}
      >
        {active === 'host' ? (
          <HostTableForm sessionToken={sessionToken} ensureSession={ensureSession} onError={setError} />
        ) : (
          <JoinTableForm ensureSession={ensureSession} onError={setError} />
        )}
      </div>
    </LobbyPageShell>
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={<LoadingScreen label="Loading…" />}>
      <PlayPageInner />
    </Suspense>
  );
}
