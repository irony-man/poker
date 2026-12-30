'use client';

import { NewMessageView } from '@/features/messages/NewMessageView';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { useLobbySession } from '@/lib/useLobbySession';

export default function NewMessagePage() {
  const { authReady, signedIn } = useLobbySession();

  if (!authReady) {
    return <PageSkeleton variant="messages" label="Loading…" />;
  }

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth fillHeight>
      <div className="flex h-full min-h-0 w-full flex-1 flex-col">
        <NewMessageView disabled={!signedIn} />
      </div>
    </LobbyPageShell>
  );
}
