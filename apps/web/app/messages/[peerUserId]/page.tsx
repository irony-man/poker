'use client';

import { useParams } from 'next/navigation';
import { MessagesWorkspace } from '@/features/messages/MessagesWorkspace';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { useLobbySession } from '@/lib/useLobbySession';

export default function MessageThreadPage() {
  const params = useParams<{ peerUserId: string }>();
  const raw = typeof params.peerUserId === 'string' ? params.peerUserId : '';
  const peerUserId = decodeURIComponent(raw);
  const { authReady, signedIn } = useLobbySession();

  if (!authReady) {
    return <PageSkeleton variant="messages" label="Loading…" />;
  }

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth fillHeight>
      <div className="flex h-full min-h-0 w-full flex-1 flex-col">
        <MessagesWorkspace peerUserId={peerUserId} disabled={!signedIn} />
      </div>
    </LobbyPageShell>
  );
}
