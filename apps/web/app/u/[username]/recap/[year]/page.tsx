'use client';

import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { PageSkeleton } from '@/components/skeleton';
import { Button } from '@/components/ui/Button';
import { RecapDashboard } from '@/features/recap/RecapDashboard';
import { RecapEmpty, RecapStory } from '@/features/recap/RecapStory';
import { RECAP_MIN_HANDS } from '@/features/recap/recapFormat';
import {
  fetchMyRecapBanter,
  fetchPublicRecap,
  fetchPublicRecapBanter,
  type RecapYearPayload,
} from '@/lib/api';
import { parseRecapYear } from '@poker/protocol';
import { safeReturnPath } from '@/lib/authRedirect';
import { useLobbySession } from '@/lib/useLobbySession';
import { useSession } from '@/lib/store';
import { readStoredSession } from '@/lib/session';

function PublicRecapPageInner() {
  const params = useParams<{ username: string; year: string }>();
  const searchParams = useSearchParams();
  const username = typeof params.username === 'string' ? decodeURIComponent(params.username) : '';
  const year = parseRecapYear(typeof params.year === 'string' ? params.year : '');
  const fallbackClose = username ? `/u/${encodeURIComponent(username)}` : '/';
  const closeHref = useMemo(
    () => safeReturnPath(searchParams.get('from'), fallbackClose),
    [fallbackClose, searchParams],
  );
  const { authReady, signedIn } = useLobbySession();
  const sessionToken = useSession((s) => s.sessionToken);
  const meUsername = useSession((s) => s.username);
  const token = sessionToken ?? readStoredSession()?.sessionToken ?? null;
  const [data, setData] = useState<RecapYearPayload | null>(null);
  const [banter, setBanter] = useState<string | null>(null);
  const [banterLoading, setBanterLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [storyOpen, setStoryOpen] = useState(false);

  const isOwner =
    signedIn &&
    !!meUsername &&
    meUsername.toLowerCase() === username.toLowerCase();

  useEffect(() => {
    if (!authReady || !username || year == null) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setBanter(null);
    fetchPublicRecap(username, year, token)
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err) => {
        if (!cancelled) {
          setData(null);
          setError(err instanceof Error ? err.message : 'Could not load Recap');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, username, year, token]);

  useEffect(() => {
    if (!username || year == null || !data || data.hands < RECAP_MIN_HANDS) return;
    let cancelled = false;
    setBanterLoading(true);
    const load = isOwner && token
      ? fetchMyRecapBanter(token, year, { silent: true }).then((res) => res.text)
      : fetchPublicRecapBanter(username, year).then((res) => res.text);
    load
      .then((text) => {
        if (!cancelled && text) setBanter(text);
      })
      .catch(() => {
        /* optional */
      })
      .finally(() => {
        if (!cancelled) setBanterLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [username, year, data, isOwner, token]);

  if (!authReady || year == null) return <PageSkeleton variant="default" label="Loading…" />;

  if (loading) return <PageSkeleton variant="default" label="Loading Recap…" />;

  if (error || !data) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col items-center justify-center gap-4 bg-[#1E0536] px-6 text-center text-[#E6D9D7]">
        <p className="font-display text-xl font-bold">{error ?? 'Not found'}</p>
        <Button href="/" variant="textBrass">
          Back to POKR
        </Button>
      </div>
    );
  }

  if (data.hands < RECAP_MIN_HANDS) {
    return <RecapEmpty year={data.year} hands={data.hands} isOwner={isOwner} />;
  }

  const backHref = isOwner ? '/profile' : closeHref;

  if (storyOpen) {
    return (
      <RecapStory
        data={data}
        isOwner={isOwner}
        onCloseHref={backHref}
        onClose={() => setStoryOpen(false)}
        banter={banter}
        banterLoading={banterLoading}
      />
    );
  }

  return (
    <RecapDashboard
      data={data}
      isOwner={isOwner}
      backHref={backHref}
      banter={banter}
      onOpenStory={() => setStoryOpen(true)}
    />
  );
}

export default function PublicRecapPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="default" label="Loading…" />}>
      <PublicRecapPageInner />
    </Suspense>
  );
}
