'use client';

import Link from 'next/link';
import { useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Breadcrumb } from '@/components/Breadcrumb';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { authHref } from '@/lib/authRedirect';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';
import { usePageHeading } from '@/lib/usePageHeading';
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
  const pageHeading = usePageHeading('analysis');
  const userId = useSession((s) => s.userId);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [trail, setTrail] = useState<{ table: string | null; hand: string | null }>({
    table: null,
    hand: null,
  });

  if (!authReady) return <PageSkeleton variant="list" label="Loading…" />;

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
          <div className="mb-5">
            <LobbyFeatured
              heading={pageHeading.heading}
              subtitle={pageHeading.subtitle}
              artSrc="/art/art-analysis.webp"
              artAlt="Coach reviewing hand stats"
            >
              <span className="inline-flex rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-muted">
                Sample data shown
              </span>
            </LobbyFeatured>
          </div>

          <div className="relative min-h-[34rem] overflow-hidden rounded-[24px] border border-line bg-panel shadow-elev-sm sm:min-h-[28rem]">
            <div
              className="pointer-events-none absolute inset-3 select-none space-y-3 opacity-75 blur-[2px] sm:inset-6"
              aria-hidden
            >
              {[
                ['Friday Home Game', '5/10 · 42 hands', '+1,240 chips'],
                ['Low Stakes Public', '5/10 · 18 hands', '+380 chips'],
                ['Mid Stakes Table', '10/25 · 31 hands', '-420 chips'],
                ['Weekend Knockout', 'Contest · 24 hands', '+2,100 chips'],
                ['Late Night 6-Max', '25/50 · 56 hands', '+890 chips'],
                ['Sunday Deep Stack', '10/25 · 38 hands', '+610 chips'],
              ].map(([name, meta, delta]) => (
                <div
                  key={name}
                  className="flex items-center justify-between rounded-2xl border border-line bg-page/60 px-4 py-3.5"
                >
                  <div>
                    <p className="font-display text-sm font-bold text-primary">{name}</p>
                    <p className="text-xs text-muted">{meta}</p>
                  </div>
                  <span className="font-display text-sm font-bold text-primary">{delta}</span>
                </div>
              ))}
            </div>

            <div className="relative z-10 flex min-h-[34rem] items-center justify-center bg-page/20 px-4 py-14 sm:min-h-[28rem] sm:p-6">
              <div className="w-full max-w-[21rem] rounded-[24px] border border-line bg-panel p-5 text-center shadow-elev-md sm:max-w-md sm:p-6">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-sidebar text-on-chrome">
                  <ShellIcon name="analysis" size={22} />
                </span>
                <h2 className="mt-4 font-display text-xl font-bold text-primary">
                  Create an account to analyse your hands
                </h2>
                <ul className="mt-4 space-y-2 text-left text-sm text-primary">
                  {[
                    'Replay every hand street by street',
                    'Get AI coach notes on key decisions',
                    '30 free hand analyses every day',
                  ].map((item) => (
                    <li key={item} className="flex items-center gap-2.5">
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-positive/15 text-positive">
                        <ShellIcon name="check" size={12} />
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-5 flex flex-col gap-2.5">
                  <Button
                    href={authHref('sign-up', returnTo)}
                    variant="gold"
                    className="min-h-11 w-full rounded-[12px] px-4"
                  >
                    Join free
                  </Button>
                  <p className="text-center text-[13px] text-muted">
                    Already playing?{' '}
                    <Link
                      href={authHref('sign-in', returnTo)}
                      className="font-semibold text-primary underline-offset-2 hover:underline"
                    >
                      Sign in
                    </Link>
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </LobbyPageShell>
  );
}
