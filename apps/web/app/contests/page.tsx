import type { Metadata } from 'next';
import type { ContestView } from '@poker/protocol';
import { JsonLd } from '@/components/JsonLd';
import { SeoGuide } from '@/components/SeoGuide';
import { PAGE_SEO } from '@/lib/pageSeo';
import { pageJsonLd, publicPageMetadata } from '@/lib/site';
import { fetchPublicApiServer } from '@/lib/siteServer';
import { ContestsLobby } from './ContestsLobby';

export const revalidate = 60;

const { title, description, path } = PAGE_SEO.contests;

export const metadata: Metadata = publicPageMetadata(PAGE_SEO.contests);

export default async function ContestsListPage() {
  const browse = await fetchPublicApiServer<{ contests?: ContestView[] }>('/api/contests/browse', revalidate);
  const active = (browse?.contests ?? []).filter(
    (contest) => !contest.isPrivate && (contest.status === 'registering' || contest.status === 'running'),
  );

  return (
    <>
      <JsonLd data={pageJsonLd({ path, name: title, description })} />
      <ContestsLobby
        initialContests={active}
        guide={
          <SeoGuide
            sections={[
              {
                heading: 'Knockout vs fixed-hand contests',
                body: (
                  <>
                    <p>
                      Knockout contests are freezeouts. Everyone starts with the same stack, there are no top-ups,
                      and the last player holding chips wins.
                    </p>
                    <p>
                      Rounds contests run for a fixed number of hands chosen by the host. Players start level, and
                      whoever has the most chips after the final hand takes first place.
                    </p>
                  </>
                ),
              },
              {
                heading: 'Free play-money buy-ins',
                body: (
                  <p>
                    Contests on pokr.site are 100% free. Buy-ins come from your play-money chip balance and stay as the entry.
                    Finish awards podium Whuffies only. No real money is ever staked, and chips and Whuffies have no cash value.
                  </p>
                ),
              },
              {
                heading: 'Standings and results',
                body: (
                  <p>
                    Each contest page shows the field, the payouts and the final standings. Finishers earn Whuffies
                    based on where they place, and your results feed your player rating. Open the Past tab to
                    review finished contests, or host your own public or private event.
                  </p>
                ),
              },
            ]}
          />
        }
      />
    </>
  );
}
