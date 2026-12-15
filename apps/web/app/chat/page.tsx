'use client';

import { LobbyPageHead } from '@/components/LobbyPageArt';
import { BotChatPanel } from '@/components/BotChatPanel';
import { LoadingScreen } from '@/components/LoadingScreen';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { useLobbySession } from '@/lib/useLobbySession';
import { usePageCopy } from '@/lib/usePageCopy';

export default function ChatPage() {
  const { authReady, signedIn } = useLobbySession();
  const pageCopy = usePageCopy('chat');

  if (!authReady) {
    return <LoadingScreen label="Loading…" />;
  }

  return (
    <LobbyPageShell
      // title={pageCopy.title}
      // subtitle={pageCopy.subtitle}
      signedIn={signedIn}
      requireAuth
      fillHeight
    >
      <LobbyPageHead
        hero={{ tone: 'dark', height: 240 }}
        className="lobby-art-bleed mb-4 max-lg:hidden"
        eyebrow="Banter bot"
        title={pageCopy.title}
        subtitle={pageCopy.subtitle}
        artSrc="/art/art-solo-bots.webp"
        artAlt="Pokr assistant"
      />
      <div className="bot-chat-page">
        <BotChatPanel disabled={!signedIn} />
      </div>
    </LobbyPageShell>
  );
}
