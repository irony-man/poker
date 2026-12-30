'use client';

import { useRouter } from 'next/navigation';
import { FriendsPanel } from '@/components/FriendsPanel';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { useLobbySession } from '@/lib/useLobbySession';
import { usePageCopy } from '@/lib/usePageCopy';

export default function FriendsPage() {
  const router = useRouter();
  const { authReady, signedIn } = useLobbySession();
  const pageCopy = usePageCopy('friends');

  if (!authReady) {
    return <PageSkeleton variant="list" label="Loading…" />;
  }

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth={false}>
      <FriendsPanel
        disabled={!signedIn}
        imageSrc={pageCopy.image}
        imageAlt={pageCopy.imageAlt}
        onNavigateTable={(tableId, inviteCode) => {
          enterMobileFullscreen();
          router.push(`/table/${tableId}?invite=${inviteCode}`);
        }}
        onNavigateContest={(contestId) => {
          enterMobileFullscreen();
          router.push(`/contest/${contestId}`);
        }}
        onNavigateLudo={(ludoId, inviteCode) => {
          enterMobileFullscreen();
          router.push(`/ludo/${ludoId}?invite=${inviteCode}`);
        }}
        onNavigateSnakes={(snakesId, inviteCode) => {
          enterMobileFullscreen();
          router.push(`/snakes/${snakesId}?invite=${inviteCode}`);
        }}
        onNavigateMemory={(memoryId, inviteCode) => {
          enterMobileFullscreen();
          router.push(`/memory/${memoryId}?invite=${inviteCode}`);
        }}
        onNavigateCourtpiece={(courtpieceId, inviteCode) => {
          enterMobileFullscreen();
          router.push(`/court-piece/${courtpieceId}?invite=${inviteCode}`);
        }}
      />
    </LobbyPageShell>
  );
}
