'use client';

import { Suspense, useCallback, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { isLobbyNavVisible } from '@poker/protocol';
import { HostTableForm } from '@/components/HostTableForm';
import { JoinTableForm } from '@/components/JoinTableForm';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ShellIcon } from '@/components/ShellIcon';
import { useLobbyNav } from '@/lib/useLobbyNav';
import { useLobbySession } from '@/lib/useLobbySession';
import { cn } from '@/lib/cn';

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
  const hostVisible = isLobbyNavVisible(lobbyNav, 'host');
  const joinVisible = isLobbyNavVisible(lobbyNav, 'join');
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
          <div className="inline-flex rounded-xl bg-brand-soft p-1" role="tablist" aria-label="Host or join">
            {(
              [
                ['host', 'Host a table', 'host'],
                ['join', 'Join with code', 'join'],
              ] as const
            ).map(([id, label, icon]) => {
              const on = active === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  id={`play-mode-${id}`}
                  aria-selected={on}
                  aria-controls={id === 'host' ? 'play-panel-host' : 'play-panel-join'}
                  onClick={() => setMode(id)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold',
                    on ? 'bg-sidebar text-on-chrome shadow-elev-sm' : 'text-primary',
                  )}
                >
                  <ShellIcon name={icon} size={16} />
                  {label}
                </button>
              );
            })}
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
