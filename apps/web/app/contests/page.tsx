'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ContestHub } from '@/features/contests/ContestHub';
import { LoadingScreen } from '@/components/LoadingScreen';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { resolveContestInvite, registerContest } from '@/lib/api';
import { useLobbySession } from '@/lib/useLobbySession';

export default function ContestsListPage() {
  const router = useRouter();
  const { authReady, signedIn, name, sessionToken, ensureSession } = useLobbySession();
  const [error, setError] = useState<string | null>(null);

  async function enterContestCode(code: string) {
    const session = await ensureSession();
    const { contest } = await resolveContestInvite(code);
    if (contest.status === 'registering') {
      await registerContest(contest.id, { sessionToken: session.sessionToken });
    }
    router.push(`/contest/${contest.id}`);
  }

  if (!authReady) return <LoadingScreen label="Loading…" />;

  return (
    <LobbyPageShell
      title="Contests"
      subtitle="Play-money knockout and rounds. Chips and Whuffies only."
      signedIn={signedIn}
      requireAuth={false}
      error={error}
    >
      <ContestHub
        signedIn={signedIn}
        sessionToken={sessionToken}
        displayName={name || 'You'}
        onJoinCode={async (code) => {
          setError(null);
          try {
            await enterContestCode(code);
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not join');
          }
        }}
      />
    </LobbyPageShell>
  );
}
