'use client';

import { ContestHub } from '@/features/contests/ContestHub';
import { LoadingScreen } from '@/components/LoadingScreen';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { useLobbySession } from '@/lib/useLobbySession';

export default function ContestsListPage() {
  const { authReady, signedIn, name, sessionToken } = useLobbySession();

  if (!authReady) return <LoadingScreen label="Loading…" />;

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth={false}>
      <ContestHub signedIn={signedIn} sessionToken={sessionToken} displayName={name || 'You'} />
    </LobbyPageShell>
  );
}
