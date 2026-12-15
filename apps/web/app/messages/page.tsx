'use client';

import { LobbyPageHead } from '@/components/LobbyPageArt';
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
      <LobbyPageHead
        hero={{ tone: 'dark', height: 280 }}
        className="lobby-art-bleed mb-4 hidden lg:block"
        eyebrow="Inbox"
        title="Messages"
        subtitle="Private chats with friends — invites, hands, and table banter."
        artSrc="/join-table.webp"
        artAlt="Friends at a poker table"
      />
      <MessagesWorkspace disabled={!signedIn} />
    </LobbyPageShell>
  );
}
