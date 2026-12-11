'use client';

import { Suspense, useCallback, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { isLobbyNavVisible } from '@poker/protocol';
import { HostTableForm } from '@/components/HostTableForm';
import { JoinTableForm } from '@/components/JoinTableForm';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ShellIcon } from '@/components/ShellIcon';
import { ChoiceRow } from '@/components/ui/ChoiceRow';
import { canShowTestingPages } from '@/lib/adminTestingNav';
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

  return (
    <LobbyPageShell signedIn={signedIn} error={error} requireAuth={false}>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-title-page">{active === 'host' ? 'Host a table' : 'Join with code'}</h1>
          <p className="font-prose-muted mt-2 max-w-xl">
            {active === 'host'
              ? "Set up a private No-Limit Hold'em game in under a minute."
              : 'Your host shares a 6-character room code.'}
          </p>
          {!signedIn ? (
            <p className="mt-2 text-sm text-muted">
              {active === 'host'
                ? 'Hosting needs a free account so your table and chips are saved.'
                : 'Taking a seat needs a free account. You can enter the code first.'}
            </p>
          ) : null}
        </div>
        {hostVisible && joinVisible ? (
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
