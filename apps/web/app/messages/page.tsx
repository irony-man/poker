'use client';

import { MessagesInbox } from '@/features/messages/MessagesInbox';
import { LoadingScreen } from '@/components/LoadingScreen';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { useLobbySession } from '@/lib/useLobbySession';

export default function MessagesPage() {
  const { authReady, signedIn } = useLobbySession();

  if (!authReady) {
    return <LoadingScreen label="Loading…" />;
  }

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth>
      <MessagesInbox disabled={!signedIn} />
    </LobbyPageShell>
  );
}
