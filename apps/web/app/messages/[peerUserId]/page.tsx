'use client';

import { useParams } from 'next/navigation';
import { MessageThread } from '@/features/messages/MessageThread';
import { LoadingScreen } from '@/components/LoadingScreen';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { useLobbySession } from '@/lib/useLobbySession';

export default function MessageThreadPage() {
  const params = useParams<{ peerUserId: string }>();
  const raw = typeof params.peerUserId === 'string' ? params.peerUserId : '';
  const peerUserId = decodeURIComponent(raw);
  const { authReady, signedIn } = useLobbySession();

  if (!authReady) {
    return <LoadingScreen label="Loading…" />;
  }

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth fillHeight>
      <MessageThread peerUserId={peerUserId} disabled={!signedIn} />
    </LobbyPageShell>
  );
}
