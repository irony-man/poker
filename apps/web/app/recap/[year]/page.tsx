'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import { RecapEmpty, RecapStory } from '@/features/recap/RecapStory';
import { RECAP_MIN_HANDS } from '@/features/recap/recapFormat';
import { fetchMyRecap, fetchMyRecapBanter, type RecapYearPayload } from '@/lib/api';
import { parseRecapYear } from '@poker/protocol';
import { markFeatureSeen } from '@/lib/newFeatures';
import { useLobbySession } from '@/lib/useLobbySession';

export default function RecapYearPage() {
  const params = useParams<{ year: string }>();
  const router = useRouter();
  const { authReady, signedIn, sessionToken } = useLobbySession();
  const year = parseRecapYear(typeof params.year === 'string' ? params.year : '');
  const [data, setData] = useState<RecapYearPayload | null>(null);
  const [banter, setBanter] = useState<string | null>(null);
  const [banterLoading, setBanterLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [gateOpen, setGateOpen] = useState(true);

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
  }, [sessionToken, year, data]);

  if (!authReady || year == null) return <LoadingScreen label="Loading…" />;

  if (!signedIn || !sessionToken) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#1E0536] px-6">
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

  if (loading) return <LoadingScreen label="Building your year…" />;

  if (error || !data) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#1E0536] px-6 text-center text-[#E6D9D7]">
        <p className="font-display text-xl font-bold">{error ?? 'Could not load Recap'}</p>
      </div>
    );
  }

  if (data.hands < RECAP_MIN_HANDS) {
    return <RecapEmpty year={data.year} hands={data.hands} isOwner />;
  }

  return (
    <RecapStory
      data={data}
      isOwner
      onCloseHref="/analysis"
      banter={banter}
      banterLoading={banterLoading}
    />
  );
}
