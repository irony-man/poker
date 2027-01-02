'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import {
  fetchMyTables,
  listFriends,
  listRecentTables,
  type PendingChallenge,
  type RecentTableSummary,
  type TableSession,
} from '@/lib/api';
import { formatMoneyLabel } from '@/lib/currency';
import { plural } from '@/lib/homeData';
import { joinIncomingChallenge, socialSnapshotFromList } from '@/lib/socialInvites';
import { useSession } from '@/lib/store';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { cn } from '@/lib/cn';

const EMPTY_CHALLENGES: PendingChallenge[] = [];
const RECENT_POLL_MS = 5000;

function isTableInvite(challenge: PendingChallenge): boolean {
  return !challenge.kind || challenge.kind === 'table';
}

function tableHref(table: RecentTableSummary): string {
  return table.inviteCode
    ? `/table/${table.tableId}?invite=${encodeURIComponent(table.inviteCode)}`
    : `/table/${table.tableId}`;
}

function signed(n: number): string {
  const abs = formatMoneyLabel(Math.abs(Math.round(n)));
  if (n > 0) return `+${abs}`;
  if (n < 0) return `−${abs}`;
  return abs;
}

function whenLabel(at: number): string {
  const d = new Date(at);
  const today = new Date();
  const sameDay =
    d.getFullYear() === today.getFullYear() &&
    d.getMonth() === today.getMonth() &&
    d.getDate() === today.getDate();
  return sameDay
    ? 'Today'
    : d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

function HomeTableInvites({ sessionToken }: { sessionToken: string }) {
  const router = useRouter();
  const socialLoaded = useSession((s) => s.socialLoaded);
  const applySocial = useSession((s) => s.applySocial);
  const pendingChallenges = useSession((s) => s.social?.pendingChallenges ?? EMPTY_CHALLENGES);
  const invites = pendingChallenges.filter(isTableInvite);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);

  useEffect(() => {
    if (socialLoaded) return;
    let cancelled = false;
    void listFriends({ sessionToken, silent: true })
      .then((data) => {
        if (!cancelled) applySocial(socialSnapshotFromList(data));
      })
      .catch(() => {
        /* social_sync remains source of truth */
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken, socialLoaded, applySocial]);

  async function joinChallenge(challenge: PendingChallenge) {
    if (joiningId) return;
    setJoiningId(challenge.id);
    setError(null);
    try {
      await joinIncomingChallenge(challenge, sessionToken, applySocial, router);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join table');
    } finally {
      setJoiningId(null);
    }
  }

  return (
    <section className="home-card home-panel gap-1" aria-labelledby="home-invites-title">
      {invites.length === 0 ? <></>:(
        <>
          <div className="flex min-w-0 items-center justify-between gap-2 pb-1">
            <h2 id="home-invites-title" className="home-panel-title min-w-0 truncate">
              Table invites
            </h2>
            {invites.length > 0 ? (
              <span className="text-[13px] text-muted">{invites.length}</span>
            ) : null}
          </div>
          
          <ul className="flex flex-col">
            {invites.map((challenge) => {
              const hostName = challenge.challenger.username ?? challenge.challenger.name;
              return (
                <li key={challenge.id} className="home-row">
                  <PlayerAvatar
                    userId={challenge.challenger.userId}
                    avatarId={challenge.challenger.avatarId}
                    avatarUrl={challenge.challenger.avatarUrl}
                    size={32}
                    title={hostName}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-primary">
                      {hostName} invited you
                    </span>
                    <span className="block truncate text-xs text-muted">
                      {challenge.groupName ?? 'Table invite'}
                      {challenge.inviteCode ? ` · code ${challenge.inviteCode}` : ''}
                    </span>
                  </span>
                  <Button
                    variant="ink"
                    size="sm"
                    type="button"
                    disabled={joiningId === challenge.id}
                    onClick={() => void joinChallenge(challenge)}
                    className="home-row-btn"
                  >
                    {joiningId === challenge.id ? '…' : 'Join'}
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function HomeOngoingTables({
  tables,
  loaded,
}: {
  tables: RecentTableSummary[];
  loaded: boolean;
}) {
  return (
    <section className="home-card home-panel gap-1" aria-labelledby="home-ongoing-title">
      <div className="flex min-w-0 items-center justify-between gap-2 pb-1">
        <div className="flex min-w-0 items-center gap-2">
          <h2 id="home-ongoing-title" className="home-panel-title min-w-0 truncate">
            Ongoing tables
          </h2>
          {tables.length > 0 ? <span className="crew-live-dot" aria-hidden /> : null}
        </div>
      </div>
      {!loaded ? (
        <p className="py-2 text-[13px] text-muted">Checking your tables…</p>
      ) : tables.length === 0 ? (
        <p className="py-2 text-[13px] text-muted">No tables running right now.</p>
      ) : (
        <ul className="flex flex-col">
          {tables.map((table) => (
            <li key={table.tableId} className="home-row">
              <span className="home-stake-tile" aria-hidden>
                <ShellIcon name="cards" size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-primary">{table.name}</span>
                <span className="block truncate text-xs text-muted">
                  {table.smallBlind != null && table.bigBlind != null
                    ? `${table.smallBlind}/${table.bigBlind} · `
                    : ''}
                  {table.seatedCount}/{table.maxSeats} seated
                  {table.seated ? ' · your seat' : ''}
                </span>
              </span>
              <Button href={tableHref(table)} variant="ink" size="sm" className="home-row-btn">
                {table.seated ? 'Return' : 'Rejoin'}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function HomeRecentResults({
  tables,
  loaded,
}: {
  tables: TableSession[];
  loaded: boolean;
}) {
  return (
    <section className="home-card home-panel gap-1" aria-labelledby="home-results-title">
      <div className="flex min-w-0 items-center justify-between gap-2 pb-1">
        <h2 id="home-results-title" className="home-panel-title min-w-0 truncate">
          Recent results
        </h2>
        <Button href="/profile?tab=tables" variant="text" className="shrink-0 text-[13px]">
          See all
        </Button>
      </div>
      {!loaded ? (
        <p className="py-2 text-[13px] text-muted">Loading results…</p>
      ) : tables.length === 0 ? (
        <p className="py-2 text-[13px] text-muted">Play a table and results show up here.</p>
      ) : (
        <ul className="flex flex-col">
          {tables.map((table) => {
            const who =
              table.winner === 'you'
                ? 'You won'
                : table.opponentName
                  ? `${table.opponentName} won`
                  : table.winner === 'tie'
                    ? 'Split'
                    : `${table.sharedHands} ${plural(table.sharedHands, 'hand', 'hands')}`;
            return (
              <li key={`${table.tableId}-${table.startedAt}`} className="home-row">
                <span className="home-stake-tile" aria-hidden>
                  <ShellIcon name="analysis" size={18} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-primary">{table.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {whenLabel(table.endedAt || table.startedAt)} · {who}
                  </span>
                </span>
                <span
                  className={cn(
                    'shrink-0 text-sm font-bold tabular-nums',
                    table.viewerNet > 0 ? 'text-positive' : table.viewerNet < 0 ? 'text-danger' : 'text-muted',
                  )}
                >
                  {signed(table.viewerNet)}
                </span>
                <Button
                  href={`/analysis/${table.tableId}`}
                  variant="ghost"
                  size="sm"
                  className="home-row-btn"
                >
                  Analysis
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Table invites, live tables, and recent results for the signed-in home page. */
export function HomePlayActivity({ sessionToken }: { sessionToken: string }) {
  const [recent, setRecent] = useState<RecentTableSummary[]>([]);
  const [recentLoaded, setRecentLoaded] = useState(false);
  const [results, setResults] = useState<TableSession[]>([]);
  const [resultsLoaded, setResultsLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const loadRecent = () => {
      void listRecentTables({ sessionToken, silent: true })
        .then((res) => {
          if (!cancelled) setRecent(res.tables ?? []);
        })
        .catch(() => {
          if (!cancelled) setRecent([]);
        })
        .finally(() => {
          if (!cancelled) setRecentLoaded(true);
        });
    };

    loadRecent();
    const timer = window.setInterval(loadRecent, RECENT_POLL_MS);
    const onFocus = () => loadRecent();
    window.addEventListener('focus', onFocus);

    void fetchMyTables(sessionToken, { sort: 'newest', limit: 5 }, { silent: true })
      .then((payload) => {
        if (!cancelled) setResults(payload.tables ?? []);
      })
      .catch(() => {
        if (!cancelled) setResults([]);
      })
      .finally(() => {
        if (!cancelled) setResultsLoaded(true);
      });

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, [sessionToken]);

  const ongoing = recent.filter((table) => table.isLive);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <HomeTableInvites sessionToken={sessionToken} />
        {ongoing.length > 0 ? <HomeOngoingTables tables={ongoing} loaded={recentLoaded} /> : <></>}
      </div>
      {results.length > 0 ? <HomeRecentResults tables={results} loaded={resultsLoaded} /> : <></>}
    </div>
  );
}
