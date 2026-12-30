import Link from 'next/link';
import { STAKE_PRESETS, type ContestView } from '@poker/protocol';
import { SeoGuide } from '@/components/SeoGuide';
import type { PublicTableSummary } from '@/lib/api';
import { formatMoneyLabel } from '@/lib/currency';
import { fetchPublicApiServer } from '@/lib/siteServer';
import { PublicLobby } from './PublicLobby';

export const revalidate = 60;

export default async function PublicTablesPage() {
  const [tables, contests] = await Promise.all([
    fetchPublicApiServer<{ tables?: PublicTableSummary[] }>('/api/tables', revalidate),
    fetchPublicApiServer<{ contests?: ContestView[] }>('/api/contests', revalidate),
  ]);

  return (
    <PublicLobby
      initialTables={tables?.tables ?? []}
      initialContests={contests?.contests ?? []}
      guide={
        <SeoGuide
          sections={[
            {
              heading: 'How public poker tables work',
              body: (
                <p>
                  Public tables are open No-Limit Texas Hold&apos;em games that anyone in the pokr.site community can
                  join. Browse the live list, check how many seats are free, and take a seat with a free account.
                  There is no fixed number of hands, so you can play as long as you like and leave whenever you are
                  done. Quick seat finds the busiest open table for you.
                </p>
              ),
            },
            {
              heading: 'Stake levels',
              body: (
                <>
                  <p>Choose the blinds that suit your chip balance. Each level has its own buy-in:</p>
                  <ul className="list-disc pl-5">
                    {STAKE_PRESETS.map((stake) => (
                      <li key={stake.id}>
                        {stake.label}: {stake.smallBlind}/{stake.bigBlind} blinds,{' '}
                        {formatMoneyLabel(stake.buyIn)} chip buy-in
                      </li>
                    ))}
                  </ul>
                </>
              ),
            },
            {
              heading: 'Spectate live games for free',
              body: (
                <p>
                  You do not need chips or an account to watch. Select Watch on any table to follow the action as a
                  spectator. It is an easy way to learn how other players bet, see the pace of a table, and decide
                  whether you want to sit down.
                </p>
              ),
            },
            {
              heading: 'Free play money, no real money',
              body: (
                <p>
                  Every public table is 100% free and uses play money only. Chips have no cash value and cannot be
                  bought or cashed out. New accounts receive starter chips, and you can top up your stack from your
                  play-money balance. Prefer a quieter game?{' '}
                  <Link href="/host" className="link-sidebar font-semibold">
                    Host a private table
                  </Link>{' '}
                  or{' '}
                  <Link href="/solo" className="link-sidebar font-semibold">
                    practice against bots
                  </Link>
                  .
                </p>
              ),
            },
          ]}
        />
      }
    />
  );
}
