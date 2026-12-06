'use client';

import { useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Breadcrumb } from '@/components/Breadcrumb';
import { LoadingScreen } from '@/components/LoadingScreen';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { Button } from '@/components/ui/Button';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';
import { AnalysisPanel } from './AnalysisPanel';

const BLURB =
  "Every table you play is saved here. Open one to see each hand, your win chance and the coach's notes.";

/** Analysis list, or one table when `tableId` is set. `hand` and `vs` come from the URL. */
export function AnalysisScreen({
  tableId,
  since,
  requestCoach = false,
  handId,
  vs,
}: {
  tableId?: string;
  since?: number;
  requestCoach?: boolean;
  handId?: string;
  vs?: string;
}) {
  const { authReady, signedIn, sessionToken } = useLobbySession();
  const userId = useSession((s) => s.userId);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [gateOpen, setGateOpen] = useState(true);
  const [trail, setTrail] = useState<{ table: string | null; hand: string | null }>({
    table: null,
    hand: null,
  });

  if (!authReady) return <LoadingScreen label="Loading…" />;

  const qs = searchParams.toString();
  const returnTo = `${pathname}${qs ? `?${qs}` : ''}`;
  const tableParams = new URLSearchParams();
  if (since) tableParams.set('since', String(since));
  if (vs) tableParams.set('vs', vs);
  const vsAs = searchParams.get('as')?.trim();
  if (vs && vsAs) tableParams.set('as', vsAs);
  const tableQs = tableParams.toString();
  const tableHref = tableId
    ? `/analysis/${encodeURIComponent(tableId)}${tableQs ? `?${tableQs}` : ''}`
    : '/analysis';

  const crumbs = tableId
    ? [
        { label: 'Analysis', href: '/analysis' },
        { label: trail.table ?? 'Table', href: handId ? tableHref : undefined },
        ...(handId ? [{ label: trail.hand ?? 'Hand' }] : []),
      ]
    : [];

  return (
    <LobbyPageShell
      signedIn={signedIn}
      requireAuth={false}
      breadcrumb={crumbs.length ? <Breadcrumb items={crumbs} /> : undefined}
    >
      {signedIn && sessionToken && userId ? (
        <AnalysisPanel
          sessionToken={sessionToken}
          userId={userId}
          tableId={tableId}
          since={since}
          requestCoach={requestCoach}
          handId={handId}
          vs={vs}
          onTrail={setTrail}
        />
      ) : (
        <div>
          <header className="mb-5 max-w-2xl">
            <h1 className="font-title-page">Hand analysis</h1>
            <p className="mt-2 text-sm text-muted sm:text-base">{BLURB}</p>
          </header>
          <div className="rounded-2xl border border-line bg-panel p-8 text-center shadow-elev-sm">
            <p className="font-display text-xl font-bold text-primary">Sign in to see your hands</p>
            <p className="mx-auto mt-2 max-w-md text-sm text-muted">
              Tables you play are saved to your account. Play money only.
            </p>
            <Button className="mt-4" onClick={() => setGateOpen(true)}>
              Sign in
            </Button>
          </div>
          <ProfileSignInGate
            open={gateOpen}
            title="Hand analysis"
            summary="See every table you played, each hand, and the coach notes."
            returnTo={returnTo}
            onClose={() => setGateOpen(false)}
          />
        </div>
      )}
    </LobbyPageShell>
  );
}
