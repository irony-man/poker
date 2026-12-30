'use client';

import type { ReactNode } from 'react';
import type { ContestView } from '@poker/protocol';
import { ContestHub } from '@/features/contests/ContestHub';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { useLobbySession } from '@/lib/useLobbySession';

export function ContestsLobby({
  initialContests,
  guide,
}: {
  initialContests: ContestView[];
  guide?: ReactNode;
}) {
  const { signedIn, name, sessionToken } = useLobbySession();

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth={false}>
      <ContestHub
        signedIn={signedIn}
        sessionToken={sessionToken}
        displayName={name || 'You'}
        initialContests={initialContests}
        guide={guide}
      />
    </LobbyPageShell>
  );
}
