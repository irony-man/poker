'use client';

import { useRouter } from 'next/navigation';
import { CrewPanel } from '@/features/friends/CrewPanel';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { useLobbySession } from '@/lib/useLobbySession';

export default function CrewPage() {
  const router = useRouter();
  const { authReady, signedIn } = useLobbySession();

  if (!authReady) {
    return <PageSkeleton variant="list" label="Loading…" />;
  }

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth={false}>
      <CrewPanel
        disabled={!signedIn}
        onNavigateTable={(tableId, inviteCode) => {
          enterMobileFullscreen();
          router.push(`/table/${tableId}?invite=${inviteCode}`);
        }}
      />
    </LobbyPageShell>
  );
}
