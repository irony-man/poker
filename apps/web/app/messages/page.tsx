'use client';

import { MessagesWorkspace } from '@/features/messages/MessagesWorkspace';
import { LoadingScreen } from '@/components/LoadingScreen';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { useLobbySession } from '@/lib/useLobbySession';

export default function MessagesPage() {
  const { authReady, signedIn } = useLobbySession();

  if (!authReady) {
    return <LoadingScreen label="Loading…" />;
  }

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth fillHeight>
      <MessagesWorkspace disabled={!signedIn} />
    </LobbyPageShell>
  );
}
