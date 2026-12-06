'use client';

import Link from 'next/link';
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
    <LobbyPageShell
      title="Messages"
      subtitle="Private chats with your friends."
      signedIn={signedIn}
      requireAuth
      breadcrumb={
        <p className="mb-2 text-sm text-muted">
          <Link href="/friends" className="font-semibold text-brass hover:underline">
            Friends
          </Link>
          <span aria-hidden> · </span>
          Messages
        </p>
      }
    >
      <MessagesInbox disabled={!signedIn} />
    </LobbyPageShell>
  );
}
