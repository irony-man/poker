'use client';

import dynamic from 'next/dynamic';
import { useEffect, useMemo, useState } from 'react';
import { HomeFeatureRows } from '@/components/HomeFeatureRows';
import { HomeGuestHero } from '@/components/HomeGuestHero';
import { ShellIcon } from '@/components/ShellIcon';
import type { HomeLandingFeature } from '@/lib/api/site';
import { filterHomeFeaturesByLobbyNav } from '@/lib/homeFeatures';
import { readStoredSession } from '@/lib/session';
import { HOME_FAQ_ITEMS } from '@/lib/site';
import { useSession } from '@/lib/store';
import { useLobbyNav } from '@/lib/useLobbyNav';

const HomeSignedIn = dynamic(() => import('@/components/HomeSignedIn').then((m) => m.HomeSignedIn), {
  ssr: false,
});

function Questions() {
  return (
    <section className="home-card home-panel gap-1" aria-labelledby="home-faq-title">
      <h2 id="home-faq-title" className="home-panel-title pb-1">
        FAQs
      </h2>
      {HOME_FAQ_ITEMS.map((item, i) => (
        <details key={item.question} className="home-faq" open={i === 0}>
          <summary>
            <span>{item.question}</span>
            <ShellIcon name="chevron-down" size={16} className="home-faq-chevron" />
          </summary>
          <p>{item.answer}</p>
        </details>
      ))}
    </section>
  );
}

/**
 * Auth state for Home. The session lives in localStorage only (no cookie), so SSR
 * renders the signed-out landing, then the client swaps to the dashboard if needed.
 * Re-reads on token changes so a cleared session (e.g. /api/me 401) drops to signed out.
 */
function useHomeAuth(): 'pending' | 'in' | 'out' {
  const sessionToken = useSession((s) => s.sessionToken);
  const [stored, setStored] = useState<boolean | null>(null);
  useEffect(() => {
    setStored(readStoredSession() != null);
  }, [sessionToken]);
  if (sessionToken) return 'in';
  if (stored == null) return 'pending';
  return stored ? 'in' : 'out';
}

/**
 * Home: marketing landing for signed-out visitors; redesigned dashboard when signed in.
 * Unknown auth is treated as signed out so crawlers receive the public H1, links, and FAQ.
 */
export function HomeDashboard({ initialFeatures }: { initialFeatures: HomeLandingFeature[] }) {
  const auth = useHomeAuth();
  const nav = useLobbyNav();
  const guestFeatures = useMemo(
    () => filterHomeFeaturesByLobbyNav(initialFeatures, nav),
    [initialFeatures, nav],
  );

  if (auth === 'in') return <HomeSignedIn footer={<Questions />} />;

  return (
    <div className="home-page">
      <HomeGuestHero />
      {guestFeatures.length > 0 ? (
        <div className="mt-10">
          <HomeFeatureRows features={guestFeatures} />
        </div>
      ) : null}
      <Questions />
    </div>
  );
}
