'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { usePageHeading } from '@/lib/usePageHeading';
import { aggregatePlayerTendencies } from '@poker/engine';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PlayingCard } from '@/components/PlayingCard';
import { sortHoleCards } from '@/lib/sortCards';
import { Skeleton } from '@/components/skeleton';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { ShellIcon } from '@/components/ShellIcon';
import { AnchoredMenu, Button, Modal, StatusChip, TextField } from '@/components/ui';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { ChallengeDialog } from '@/features/profile/ChallengeDialog';
import {
  fetchAnalysisHands,
  fetchAnalysisTables,
  fetchMyHandStats,
  fetchMyTables,
  listFriends,
  type AnalysisHandsQuery,
  type AnalysisTableRow,
  type AnalysisTablesSummary,
  type MyHandStats,
  type TableSession,
} from '@/lib/api';
import {
  ANALYSIS_PANEL,
  analysisTableHref,
  formatTableWhen,
  mergeTables,
  playersHeadingParts,
  sinceDaysAgo,
  summarizeTables,
  tableHasOpponent,
  tableLabel,
  toAnalysisRow,
  viewerMoney,
  vsDisplayLabel,
} from './analysisHand';
import { useCoachQuota } from './TableCoach';
import { SignedChips } from './SignedChips';

type OpponentFilter = 'all' | 'bots' | 'players';
type StatusFilter = 'any' | 'analysed' | 'open';
type RangeFilter = 'all' | '7' | '30';

const PAGE = 20;

type SessionCard = {
  tableId: string;
  title: string;
  when: string;
  hands: number;
  net: number | null;
  players: { userId: string; name: string }[];
  vsBots: boolean;
  coached: boolean;
};

type BiggestHand = {
  key: string;
  cards: [string, string] | null;
  title: string;
  subtitle: string;
  net: number;
  href: string | null;
};

/** Debounce search so each keystroke doesn't hit the analysis API. */
function useDebouncedValue(value: string, ms: number): string {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

function usePagedTables(
  sessionToken: string,
  opponents: OpponentFilter,
  range: RangeFilter,
  vs?: string,
) {
  const [items, setItems] = useState<AnalysisTableRow[]>([]);
  const [summary, setSummary] = useState<AnalysisTablesSummary | null>(null);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const abortRef = useRef<AbortController | null>(null);
  const vsKey = vs?.trim() || undefined;

  const load = useCallback(
    async (before?: number) => {
      const id = ++requestId.current;
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      setLoading(true);
      setError(null);
      if (before === undefined) {
        setItems([]);
        setNextBefore(null);
        setSummary(null);
      }
      const query: AnalysisHandsQuery = {
        before,
        limit: PAGE,
        opponents: opponents === 'all' ? undefined : opponents,
        since: range === 'all' ? undefined : sinceDaysAgo(range === '7' ? 7 : 30),
        vs: vsKey,
      };
      try {
        const res = await fetchAnalysisTables(sessionToken, query, {
          signal: ac.signal,
          silent: true,
        });
        if (id !== requestId.current || ac.signal.aborted) return;
        setItems((prev) => (before === undefined ? res.tables : mergeTables(prev, res.tables)));
        if (res.summary) setSummary(res.summary);
        else if (before === undefined) setSummary(null);
        setNextBefore(res.nextBefore);
      } catch (err) {
        if (id !== requestId.current || ac.signal.aborted) return;
        if ((err as { name?: string } | null)?.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Could not load analysis');
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [opponents, range, sessionToken, vsKey],
  );

  useEffect(() => {
    void load();
    return () => {
      abortRef.current?.abort();
    };
  }, [load]);

  return {
    items,
    summary,
    nextBefore,
    loading,
    error,
    loadMore: () => {
      if (nextBefore !== null) void load(nextBefore);
    },
  };
}

/** Chip totals from the first-page summary (every matching table), not the loaded page. */
function filterChipCount(
  id: OpponentFilter,
  active: OpponentFilter,
  allSummary: AnalysisTablesSummary | null,
  loaded: number,
): number | null {
  if (!allSummary) return active === id ? loaded : null;
  if (active === 'all') {
    if (id === 'bots') return allSummary.vsBots.tables;
    if (id === 'players') return allSummary.vsPlayers.tables;
    return allSummary.tables;
  }
  return active === id ? allSummary.tables : null;
}

function sessionTitle(table: AnalysisTableRow, named?: string | null): string {
  if (named?.trim()) return named.trim();
  const names = table.players?.map((p) => p.name) ?? [];
  if (names.length) return playersHeadingParts(names, 2).text.replace(/^You vs /, '');
  return tableLabel(table);
}

function EmptyTables({
  filter,
  searched,
}: {
  filter: OpponentFilter;
  searched: boolean;
}) {
  const title = searched
    ? 'No tables match that player'
    : filter === 'players'
      ? 'No tables vs players yet'
      : filter === 'bots'
        ? 'No tables vs bots yet'
        : 'No tables to analyse yet';
  const body = searched
    ? 'Try another name, or load more tables.'
    : filter === 'players'
      ? 'Hands you play against real people at private or public tables show up here, ready for the coach to review.'
      : filter === 'bots'
        ? 'Play a table against bots and the hands will show up here.'
        : 'Play a table and each hand is saved here.';
  return (
    <div className="rounded-[22px] border border-line bg-white px-6 py-14 text-center shadow-elev-sm">
      <h2 className="font-display text-xl font-bold text-[#1E0536]">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">{body}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button href="/public" variant="ghost">
          <ShellIcon name="public" size={16} />
          Browse public tables
        </Button>
        <Button href="/host" variant="gold">
          <ShellIcon name="host" size={16} />
          Host a table
        </Button>
      </div>
    </div>
  );
}

function TablePlayersModal({
  table,
  open,
  onClose,
}: {
  table: AnalysisTableRow;
  open: boolean;
  onClose: () => void;
}) {
  const playersTitleId = useId();
  if (!open) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy={playersTitleId}
      size="sm"
      overlayClassName="lobby-paper"
      panelClassName={ANALYSIS_PANEL}
      contentClassName="p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <h3 id={playersTitleId} className="font-display text-lg font-bold text-primary">
          Players at this table
        </h3>
        <Button variant="close" type="button" aria-label="Close" onClick={onClose}>
          <ShellIcon name="close" size={18} />
        </Button>
      </div>
      <ul className="mt-3 divide-y divide-line">
        {(table.players ?? []).map((p) => (
          <li key={p.userId} className="flex items-center justify-between gap-3 py-2">
            <span className="flex min-w-0 items-center gap-2">
              <PlayerAvatar userId={p.userId} size={28} title={p.name} />
              <span className="truncate text-sm font-semibold text-primary">{p.name}</span>
            </span>
            <StatusChip tone={p.isBot ? 'muted' : 'neutral'}>{p.isBot ? 'Bot' : 'Player'}</StatusChip>
          </li>
        ))}
      </ul>
    </Modal>
  );
}

function SessionCardView({
  card,
  table,
}: {
  card: SessionCard;
  table: AnalysisTableRow | undefined;
}) {
  const [open, setOpen] = useState(false);
  const href = analysisTableHref(card.tableId);
  const heading = playersHeadingParts(card.players.map((p) => p.name), 3);
  const shown = card.players.slice(0, 3);

  return (
    <article className="flex overflow-hidden rounded-[22px] border border-line bg-white shadow-elev-sm">
      <div className="hidden w-[42%] shrink-0 items-center justify-center bg-[#F6EBE9] p-3 sm:flex">
        <div className="flex w-full flex-col items-center gap-2 rounded-[18px] border border-dashed border-[#1E0536]/15 bg-[#EFE4E2] px-3 py-5">
          <div className="flex -space-x-2">
            {shown.map((p) => (
              <PlayerAvatar key={p.userId} userId={p.userId} size={32} className="ring-2 ring-white" title={p.name} />
            ))}
            {shown.length === 0 ? (
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#1E0536]">
                <ShellIcon name={card.vsBots ? 'offline' : 'cards'} size={14} />
              </span>
            ) : null}
          </div>
          <p className="text-[11px] font-semibold text-muted">{card.hands} hands</p>
        </div>
      </div>
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-3 p-4">
        <div>
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-[#1E0536]">{card.title}</h3>
            {card.net != null ? <SignedChips amount={card.net} className="shrink-0 text-base" /> : null}
          </div>
          <p className="mt-1 text-xs text-muted">
            {card.when || 'Unknown time'} · {card.hands} {card.hands === 1 ? 'hand' : 'hands'}
          </p>
        </div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="flex -space-x-2 sm:hidden">
              {shown.map((p) => (
                <PlayerAvatar key={p.userId} userId={p.userId} size={26} className="ring-2 ring-white" title={p.name} />
              ))}
            </span>
            {card.vsBots ? (
              <span className="rounded-full bg-[#EFE6F6] px-2 py-0.5 text-[11px] font-bold text-[#1E0536]">vs bots</span>
            ) : heading.more > 0 && table ? (
              <Button
                variant="textBrass"
                type="button"
                onClick={() => setOpen(true)}
              >
                +{heading.more} more
              </Button>
            ) : null}
          </div>
          <Button href={card.coached ? href : analysisTableHref(card.tableId, true)} variant="gold" size="sm">
            Review
          </Button>
        </div>
      </div>
      {table ? <TablePlayersModal table={table} open={open} onClose={() => setOpen(false)} /> : null}
    </article>
  );
}

export function AnalysisList({
  sessionToken,
  userId,
  vs,
}: {
  sessionToken: string;
  userId: string;
  vs?: string;
}) {
  const router = useRouter();
  const pageHeading = usePageHeading('analysis');
  const searchParams = useSearchParams();
  const vsAs = searchParams.get('as')?.trim() || undefined;
  const quota = useCoachQuota(sessionToken);
  const [filter, setFilter] = useState<OpponentFilter>('all');
  const [status, setStatus] = useState<StatusFilter>('any');
  const [range, setRange] = useState<RangeFilter>('all');
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebouncedValue(search, 300);
  const [menu, setMenu] = useState<'range' | 'status' | 'filters' | null>(null);
  const [rematchOpen, setRematchOpen] = useState(false);
  const [friendIds, setFriendIds] = useState<Set<string> | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rangeTriggerRef = useRef<HTMLButtonElement>(null);
  const statusTriggerRef = useRef<HTMLButtonElement>(null);

  const searchVs = debouncedSearch.trim().length >= 2 ? debouncedSearch.trim() : undefined;
  const apiVs = searchVs || vs;

  const { items, summary: allSummary, nextBefore, loading, error, loadMore } = usePagedTables(
    sessionToken,
    filter,
    range,
    apiVs,
  );
  useToastOnMessage(error);

  const [weekHands, setWeekHands] = useState<number | null>(null);
  const [weekNet, setWeekNet] = useState<number | null>(null);
  const [weekVpip, setWeekVpip] = useState<number | null>(null);
  const [sessions, setSessions] = useState<TableSession[]>([]);
  const [handStats, setHandStats] = useState<MyHandStats | null>(null);
  const [recentHands, setRecentHands] = useState<ReturnType<typeof toAnalysisRow>[]>([]);

  useEffect(() => {
    let cancelled = false;
    const since = sinceDaysAgo(7);
    void fetchAnalysisTables(sessionToken, { since, limit: 1 }, { silent: true })
      .then((res) => {
        if (!cancelled) setWeekHands(res.summary?.hands ?? 0);
      })
      .catch(() => {
        if (!cancelled) setWeekHands(null);
      });
    void fetchMyTables(sessionToken, { since, limit: 50 }, { silent: true })
      .then((res) => {
        if (cancelled) return;
        setWeekNet(res.summary.viewerNet);
        setSessions(res.tables);
      })
      .catch(() => {
        if (!cancelled) {
          setWeekNet(null);
          setSessions([]);
        }
      });
    void fetchMyHandStats(sessionToken)
      .then((res) => {
        if (!cancelled) setHandStats(res);
      })
      .catch(() => {
        if (!cancelled) setHandStats(null);
      });
    void fetchAnalysisHands(sessionToken, { since, limit: 50 }, { silent: true })
      .then((res) => {
        if (cancelled) return;
        const rows = res.hands.map((row) => toAnalysisRow(row, userId));
        setRecentHands(rows);
        const snap = aggregatePlayerTendencies(
          rows.map((row) => row.result),
          userId,
        );
        setWeekVpip(snap && snap.handsSampled > 0 ? Math.round(snap.vpip * 100) : null);
      })
      .catch(() => {
        if (!cancelled) {
          setRecentHands([]);
          setWeekVpip(null);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken, userId]);

  useEffect(() => {
    if (menu !== 'filters') return;
    const onDoc = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenu(null);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [menu]);

  const visible = useMemo(() => {
    return items.filter((table) => {
      if (apiVs && !tableHasOpponent(table, apiVs)) return false;
      if (status === 'analysed' && !table.coached) return false;
      if (status === 'open' && table.coached) return false;
      return true;
    });
  }, [items, status, apiVs]);

  const vsLabel = useMemo(() => {
    const players = items.flatMap((table) => table.players ?? []);
    return vsDisplayLabel(apiVs, players, searchVs ? undefined : vsAs);
  }, [items, apiVs, searchVs, vsAs]);

  const humans = useMemo(() => {
    const map = new Map<string, { userId: string; name: string }>();
    for (const table of visible) {
      for (const p of table.players ?? []) {
        if (p.isBot) continue;
        map.set(p.userId, { userId: p.userId, name: p.name });
      }
    }
    return [...map.values()];
  }, [visible]);
  const rematch = (filter === 'players' || Boolean(apiVs)) && humans.length === 1 ? humans[0]! : null;

  useEffect(() => {
    if (!rematch) return;
    let cancelled = false;
    void listFriends({ sessionToken, silent: true })
      .then((res) => {
        if (!cancelled) setFriendIds(new Set(res.friends.map((f) => f.userId)));
      })
      .catch(() => {
        if (!cancelled) setFriendIds(new Set());
      });
    return () => {
      cancelled = true;
    };
  }, [rematch, sessionToken]);

  const clientFiltered = status !== 'any';
  const summary = !clientFiltered && allSummary ? allSummary : summarizeTables(visible);
  const showSkeleton = loading && items.length === 0;
  const serverEmpty = !loading && items.length === 0 && !error;
  const filteredEmpty = !showSkeleton && !error && !serverEmpty && visible.length === 0;

  const sessionById = useMemo(() => {
    const map = new Map<string, TableSession>();
    for (const session of sessions) map.set(session.tableId, session);
    return map;
  }, [sessions]);

  const cards: SessionCard[] = visible.map((table) => {
    const session = sessionById.get(table.tableId);
    return {
      tableId: table.tableId,
      title: sessionTitle(table, session?.name),
      when: formatTableWhen(table.firstAt, table.lastAt),
      hands: table.hands,
      net: session?.viewerNet ?? null,
      players: table.players ?? [],
      vsBots: table.opponents === 'bots',
      coached: Boolean(table.coached),
    };
  });

  const biggestHands: BiggestHand[] = useMemo(() => {
    const fromStats = handStats?.bestHands ?? [];
    const fromList = [...recentHands]
      .map((hand) => {
        const money = viewerMoney(hand.result, userId);
        if (!money) return null;
        return { hand, net: money.net };
      })
      .filter((row): row is { hand: (typeof recentHands)[number]; net: number } => row != null)
      .sort((a, b) => Math.abs(b.net) - Math.abs(a.net));

    if (fromStats.length > 0) {
      return fromStats.slice(0, 5).map((row, i) => {
        const match = fromList.find(
          (item) =>
            item.hand.played.handName === row.handName && Math.abs(item.net - row.net) < 1,
        );
        const href = match
          ? `/analysis/${encodeURIComponent(match.hand.row.tableId)}?hand=${encodeURIComponent(match.hand.row.handId)}`
          : null;
        return {
          key: `${row.at}-${row.handName}-${i}`,
          cards: match?.hand.played.holeCards ?? null,
          title: row.handName,
          subtitle: row.tableName ?? (match ? sessionTitleFromHand(match.hand) : 'Saved hand'),
          net: row.net,
          href,
        };
      });
    }

    return fromList.slice(0, 5).map(({ hand, net }) => ({
      key: hand.row.id,
      cards: hand.played.holeCards,
      title: hand.played.handName && hand.played.handName !== 'Uncontested' ? hand.played.handName : 'Hand',
      subtitle: sessionTitleFromHand(hand),
      net,
      href: `/analysis/${encodeURIComponent(hand.row.tableId)}?hand=${encodeURIComponent(hand.row.handId)}`,
    }));
  }, [handStats, recentHands, userId]);

  const handsThisWeek = weekHands ?? (range === '7' ? summary.hands : null);
  const netThisWeek =
    weekNet ??
    (recentHands.length
      ? recentHands.reduce((sum, hand) => sum + (viewerMoney(hand.result, userId)?.net ?? 0), 0)
      : null);
  const coachLeft = quota ? `${quota.remaining}/${quota.limit}` : '—';

  const clearVs = () => {
    setSearch('');
    if (vs) router.replace('/analysis');
  };

  useEffect(() => {
    if (searchVs && vs) router.replace('/analysis');
  }, [searchVs, vs, router]);

  return (
    <div className="pb-8">
      <div className="mb-6">
        <LobbyFeatured
          heading={apiVs ? `Tables vs ${vsLabel || 'this player'}` : pageHeading.heading}
          subtitle={
            apiVs
              ? `Tables and hands where you played against ${vsLabel || 'this player'}. Open one to see each hand, your win chance and the coach’s notes.`
              : pageHeading.subtitle
          }
          artSrc="/art/art-analysis.webp"
          artAlt="Coach reviewing hand stats"
        >
          <dl className="grid max-w-lg grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-x-6">
            <div className="px-1">
              <dt className="text-[11px] font-semibold text-muted">hands this week</dt>
              <dd className="font-display text-2xl font-bold tabular-nums text-primary">
                {handsThisWeek == null ? '—' : handsThisWeek.toLocaleString()}
              </dd>
            </div>
            <div className="px-1">
              <dt className="text-[11px] font-semibold text-muted">net chips</dt>
              <dd className="font-display text-2xl font-bold tabular-nums text-primary">
                {netThisWeek == null ? '—' : <SignedChips amount={netThisWeek} className="text-2xl" />}
              </dd>
            </div>
            <div className="px-1">
              <dt className="text-[11px] font-semibold text-muted">VPIP</dt>
              <dd className="font-display text-2xl font-bold tabular-nums text-primary">
                {weekVpip == null ? '—' : `${weekVpip}%`}
              </dd>
            </div>
            <div className="px-1">
              <dt className="text-[11px] font-semibold text-muted">coach reviews left</dt>
              <dd className="font-display text-2xl font-bold tabular-nums text-primary">{coachLeft}</dd>
            </div>
          </dl>
        </LobbyFeatured>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_18.5rem]">
        <div>
          <div className="mb-3">
            <h2 className="font-display text-xl font-bold text-[#1E0536]">Your tables</h2>
          </div>

          <div ref={menuRef} className="mb-3 flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['all', 'All tables', 'cards'],
                  ['bots', 'Vs bots', 'offline'],
                  ['players', 'Vs players', 'user'],
                ] as const
              ).map(([id, label, icon]) => {
                const count = error ? null : filterChipCount(id, filter, allSummary, visible.length);
                return (
                  <Button
                    variant={filter === id ? 'filterSelected' : 'filter'}
                    key={id}
                    type="button"
                    aria-pressed={filter === id}
                    onClick={() => setFilter(id)}
                  >
                    <ShellIcon name={icon} size={15} />
                    {label}
                    {count != null ? <span className="opacity-80">{count}</span> : null}
                  </Button>
                );
              })}
              {apiVs ? (
                <Button variant="filterSelected" type="button" onClick={clearVs}>
                  Vs {vsLabel}
                  <ShellIcon name="close" size={14} />
                </Button>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="relative min-w-[12rem] flex-1">
                <span className="sr-only">Search opponents</span>
                <TextField
                  variant="unstyled"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search opponents"
                  className="h-10 w-full rounded-full border border-line bg-white px-4 text-sm text-primary"
                />
              </label>
              <div className="relative hidden sm:block">
                <Button
                  variant="filter"
                  ref={rangeTriggerRef}
                  type="button"
                  onClick={() => setMenu(menu === 'range' ? null : 'range')}
                >
                  <ShellIcon name="calendar" size={15} />
                  {range === '7' ? 'Last 7 days' : range === '30' ? 'Last 30 days' : 'Any time'}
                </Button>
                <AnchoredMenu
                  open={menu === 'range'}
                  onClose={() => setMenu(null)}
                  anchorRef={rangeTriggerRef}
                  align="end"
                  className="min-w-40 rounded-2xl border border-line bg-white p-1 shadow-elev-md"
                >
                  {(
                    [
                      ['all', 'Any time'],
                      ['7', 'Last 7 days'],
                      ['30', 'Last 30 days'],
                    ] as const
                  ).map(([id, label]) => (
                    <Button
                      variant="menu"
                      key={id}
                      type="button"
                      className="w-full"
                      onClick={() => {
                        setRange(id);
                        setMenu(null);
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                </AnchoredMenu>
              </div>
              <div className="relative hidden sm:block">
                <Button
                  variant="filter"
                  ref={statusTriggerRef}
                  type="button"
                  onClick={() => setMenu(menu === 'status' ? null : 'status')}
                >
                  <ShellIcon name="filter" size={15} />
                  {status === 'analysed' ? 'Analyzed' : status === 'open' ? 'Not analysed' : 'Any status'}
                </Button>
                <AnchoredMenu
                  open={menu === 'status'}
                  onClose={() => setMenu(null)}
                  anchorRef={statusTriggerRef}
                  align="end"
                  className="min-w-44 rounded-2xl border border-line bg-white p-1 shadow-elev-md"
                >
                  {(
                    [
                      ['any', 'Any status'],
                      ['analysed', 'Analyzed'],
                      ['open', 'Not analysed'],
                    ] as const
                  ).map(([id, label]) => (
                    <Button
                      variant="menu"
                      key={id}
                      type="button"
                      className="w-full"
                      onClick={() => {
                        setStatus(id);
                        setMenu(null);
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                </AnchoredMenu>
              </div>
              <Button
                variant="filter"
                type="button"
                className="sm:hidden"
                onClick={() => setMenu(menu === 'filters' ? null : 'filters')}
              >
                <ShellIcon name="filter" size={15} />
                Filters
              </Button>
            </div>
            {menu === 'filters' ? (
              <div className="rounded-2xl border border-line bg-white p-3 sm:hidden">
                <p className="text-[11px] font-bold uppercase tracking-wide text-caption">Time</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      ['all', 'Any time'],
                      ['7', 'Last 7 days'],
                      ['30', 'Last 30 days'],
                    ] as const
                  ).map(([id, label]) => (
                    <Button variant={range === id ? 'filterSelected' : 'filter'} key={id} type="button" onClick={() => setRange(id)}>
                      {label}
                    </Button>
                  ))}
                </div>
                <p className="mt-3 text-[11px] font-bold uppercase tracking-wide text-caption">Status</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {(
                    [
                      ['any', 'Any status'],
                      ['analysed', 'Analyzed'],
                      ['open', 'Not analysed'],
                    ] as const
                  ).map(([id, label]) => (
                    <Button variant={status === id ? 'filterSelected' : 'filter'} key={id} type="button" onClick={() => setStatus(id)}>
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>


          {showSkeleton ? (
            <div className="grid gap-3 sm:grid-cols-2" aria-hidden>
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-36 w-full bg-white" rounded="2xl" />
              ))}
            </div>
          ) : null}

          {loading && items.length > 0 ? (
            <p className="mb-2 text-sm text-muted">Fetching your latest tables. Filters still work while this loads.</p>
          ) : null}

          {error && items.length === 0 && !loading ? (
            <p className="rounded-[22px] bg-white px-5 py-8 text-center text-sm text-muted">Could not load analysis.</p>
          ) : null}
          {serverEmpty ? <EmptyTables filter={filter} searched={false} /> : null}
          {filteredEmpty ? <EmptyTables filter={filter} searched={Boolean(apiVs || status !== 'any')} /> : null}

          {cards.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {cards.map((card) => (
                <SessionCardView
                  key={card.tableId}
                  card={card}
                  table={visible.find((table) => table.tableId === card.tableId)}
                />
              ))}
            </div>
          ) : null}

          <div className="mt-4 flex flex-col items-center gap-2">
            {nextBefore !== null ? (
              <Button type="button" variant="ghost" onClick={loadMore} disabled={loading}>
                {loading ? 'Loading…' : 'Load more tables'}
              </Button>
            ) : null}
            {items.length > 0 ? (
              <p className="text-xs text-muted">
                Showing {visible.length}
                {allSummary && allSummary.tables !== visible.length
                  ? ` of ${allSummary.tables}`
                  : ''}
              </p>
            ) : null}
          </div>

          {rematch ? (
            <div className="mt-4 flex flex-col gap-3 rounded-[22px] border border-line bg-white p-4 shadow-elev-sm sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-primary">
                  <ShellIcon name="swords" size={18} />
                </span>
                <div>
                  <p className="font-display text-base font-bold text-primary">Challenge {rematch.name}?</p>
                  <p className="text-sm text-muted">Another heads-up table. Play chips only.</p>
                </div>
              </div>
              <Button type="button" variant="gold" onClick={() => setRematchOpen(true)}>
                <ShellIcon name="swords" size={16} />
                Challenge {rematch.name}
              </Button>
            </div>
          ) : null}
        </div>

        <aside className="rounded-[22px] border border-line bg-white p-4 shadow-elev-sm">
          <h2 className="font-display text-lg font-bold text-[#1E0536]">Biggest hands</h2>
          {biggestHands.length === 0 ? (
            <p className="mt-3 text-sm text-muted">Biggest pots from your saved history will show here.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {biggestHands.map((hand) => {
                const handCards = sortHoleCards(hand.cards);
                const inner = (
                  <>
                    <span className="flex shrink-0 gap-0.5">
                      <PlayingCard code={handCards?.[0]} faceDown={!hand.cards} size="peek" dealDelay={0} />
                      <PlayingCard code={handCards?.[1]} faceDown={!hand.cards} size="peek" dealDelay={0} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-[#1E0536]">{hand.title}</span>
                      <span className="block truncate text-xs text-muted">{hand.subtitle}</span>
                    </span>
                    <SignedChips amount={hand.net} className="shrink-0 text-sm" />
                  </>
                );
                return (
                  <li key={hand.key}>
                    {hand.href ? (
                      <Button href={hand.href} variant="row" className="gap-2 px-1 py-1.5">
                        {inner}
                      </Button>
                    ) : (
                      <div className="flex items-center gap-2 px-1 py-1.5">{inner}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>

      {rematch ? (
        <ChallengeDialog
          open={rematchOpen}
          username={rematch.name}
          friendUserId={rematch.userId}
          sessionToken={sessionToken}
          canSend={friendIds?.has(rematch.userId) ?? false}
          onClose={() => setRematchOpen(false)}
          onSent={(result) => {
            router.push(`/table/${encodeURIComponent(result.tableId)}`);
          }}
        />
      ) : null}
    </div>
  );
}

function sessionTitleFromHand(hand: ReturnType<typeof toAnalysisRow>): string {
  const names = (hand.result.players ?? [])
    .filter((p) => p && p.userId && p.userId !== undefined)
    .map((p) => (typeof p.name === 'string' && p.name ? p.name : 'Player'));
  return names.length ? names.slice(0, 2).join(', ') : 'Saved hand';
}
