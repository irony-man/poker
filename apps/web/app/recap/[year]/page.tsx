'use client';

import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { PageSkeleton } from '@/components/skeleton';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import { RecapDashboard } from '@/features/recap/RecapDashboard';
import { RecapEmpty, RecapStory } from '@/features/recap/RecapStory';
import { RECAP_MIN_HANDS } from '@/features/recap/recapFormat';
import { fetchMyRecap, fetchMyRecapBanter, type RecapYearPayload } from '@/lib/api';
import { parseRecapYear } from '@poker/protocol';
import { safeReturnPath } from '@/lib/authRedirect';
import { markFeatureSeen } from '@/lib/newFeatures';
import { toast } from '@/lib/toast';
import { useLobbySession } from '@/lib/useLobbySession';

function RecapYearPageInner() {
  const params = useParams<{ year: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const { authReady, signedIn, sessionToken } = useLobbySession();
  const year = parseRecapYear(typeof params.year === 'string' ? params.year : '');
  const fromHref = useMemo(
    () => safeReturnPath(searchParams.get('from'), '/profile'),
    [searchParams],
  );
  const backHref = fromHref === '/' ? '/profile' : fromHref;
  const [data, setData] = useState<RecapYearPayload | null>(null);
  const [banter, setBanter] = useState<string | null>(null);
  const [banterLoading, setBanterLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [gateOpen, setGateOpen] = useState(true);
  const [storyOpen, setStoryOpen] = useState(false);

  useEffect(() => {
    markFeatureSeen('recap');
  }, []);

  useEffect(() => {
    if (year == null) {
      router.replace(`/recap/${new Date().getUTCFullYear()}`);
    }
  }, [year, router]);

  useEffect(() => {
    if (!authReady || !signedIn || !sessionToken || year == null) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setBanter(null);
    fetchMyRecap(sessionToken, year)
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
  }, [authReady, signedIn, sessionToken, year]);

  useEffect(() => {
    if (!sessionToken || year == null || !data || data.hands < RECAP_MIN_HANDS) return;
    if (regenerating) return;
    let cancelled = false;
    setBanterLoading(true);
    fetchMyRecapBanter(sessionToken, year, { silent: true })
      .then((res) => {
        if (!cancelled && res.text) setBanter(res.text);
      })
      .catch(() => {
        /* template fallback lives server-side; ignore client errors */
      })
      .finally(() => {
        if (!cancelled) setBanterLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken, year, data, regenerating]);

  const regenerate = useCallback(async () => {
    if (!sessionToken || year == null || regenerating) return;
    setRegenerating(true);
    try {
      const [payload, roast] = await Promise.all([
        fetchMyRecap(sessionToken, year, { refresh: true }),
        fetchMyRecapBanter(sessionToken, year, { force: true, silent: true }),
      ]);
      setData(payload);
      if (roast.text) setBanter(roast.text);
      toast.success('Recap summary updated');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not regenerate summary');
    } finally {
      setRegenerating(false);
    }
  }, [regenerating, sessionToken, year]);

  if (!authReady || year == null) return <PageSkeleton variant="default" label="Loading…" />;

  if (!signedIn || !sessionToken) {
    return (
      <div className="flex h-full min-h-0 flex-1 items-center justify-center bg-[#1E0536] px-6">
        <ProfileSignInGate
          open={gateOpen}
          title="POKR Recap"
          summary="Sign in to see your year at the tables."
          returnTo={`/recap/${year}`}
          onClose={() => setGateOpen(false)}
        />
      </div>
    );
  }

  if (loading) return <PageSkeleton variant="default" label="Building your year…" />;

  if (error || !data) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col items-center justify-center bg-[#1E0536] px-6 text-center text-[#E6D9D7]">
        <p className="font-display text-xl font-bold">{error ?? 'Could not load Recap'}</p>
      </div>
    );
  }

  if (data.hands < RECAP_MIN_HANDS) {
    return <RecapEmpty year={data.year} hands={data.hands} isOwner />;
  }

  if (storyOpen) {
    return (
      <RecapStory
        data={data}
        isOwner
        onCloseHref={backHref}
        onClose={() => setStoryOpen(false)}
        banter={banter}
        banterLoading={banterLoading}
        regenerating={regenerating}
        onRegenerate={regenerate}
      />
    );
  }

  return (
    <RecapDashboard
      data={data}
      isOwner
      backHref={backHref}
      banter={banter}
      onOpenStory={() => setStoryOpen(true)}
    />
  );
}

export default function RecapYearPage() {
  return (
    <Suspense fallback={<PageSkeleton variant="default" label="Loading…" />}>
      <RecapYearPageInner />
    </Suspense>
  );
}
