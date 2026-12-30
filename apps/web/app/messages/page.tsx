'use client';

import { MessagesWorkspace } from '@/features/messages/MessagesWorkspace';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { useLobbySession } from '@/lib/useLobbySession';

export default function MessagesPage() {
  const { authReady, signedIn } = useLobbySession();

  if (!authReady) {
    return <PageSkeleton variant="messages" label="Loading…" />;
  }

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth fillHeight>
      <div className="flex h-full min-h-0 w-full flex-1 flex-col">
        <MessagesWorkspace disabled={!signedIn} />
      </div>
    </LobbyPageShell>
  );
}
