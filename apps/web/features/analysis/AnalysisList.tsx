'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LobbyPageHead } from '@/components/LobbyPageArt';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { AnchoredMenu, Button, Modal, StatusChip, TextField } from '@/components/ui';
import { AnalyseButton } from '@/features/analysis/AnalyseButton';
import { ChallengeDialog } from '@/features/profile/ChallengeDialog';
import {
  fetchAnalysisTables,
  listFriends,
  type AnalysisHandsQuery,
  type AnalysisTableRow,
  type AnalysisTablesSummary,
} from '@/lib/api';
import { cn } from '@/lib/cn';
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
  vsDisplayLabel,
} from './analysisHand';
import { NewBadge } from '@/components/NewBadge';
import { recapHref } from '@/features/recap/recapFormat';
import { enterRecapFullscreen } from '@/lib/mobileFullscreen';
import { useNewFeature } from '@/lib/useNewFeature';
import { AnalysisQuotaCard, useCoachQuota } from './TableCoach';

type OpponentFilter = 'all' | 'bots' | 'players';
type StatusFilter = 'any' | 'analysed' | 'open';
type RangeFilter = 'all' | '7' | '30';

const PAGE = 20;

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
          // Aborted/superseded searches shouldn't spam toasts.
          silent: true,
        });
        if (id !== requestId.current || ac.signal.aborted) return;
        setItems((prev) => (before === undefined ? res.tables : mergeTables(prev, res.tables)));
        // First page returns summary; later pages skip the expensive full scan.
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

function chipClass(on: boolean) {
  return cn(
    'inline-flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold',
    on ? 'bg-sidebar text-on-chrome' : 'border border-line bg-panel text-primary',
  );
}

function SkeletonList() {
  return (
    <div className={`${ANALYSIS_PANEL} divide-y divide-line`} aria-hidden>
        {Array.from({ length: 7 }).map((_, i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-4">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-full bg-raised" />
              <div className="flex -space-x-2">
                {Array.from({ length: 3 }).map((__, j) => (
                  <span key={j} className="h-8 w-8 rounded-full bg-raised" />
                ))}
              </div>
            </div>
            <div className="h-3 flex-1 rounded-full bg-raised" />
            <span className="h-3 w-8 rounded bg-raised" />
            <span className="h-8 w-20 rounded-full bg-raised" />
          </div>
        ))}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className={`${ANALYSIS_PANEL} px-4 py-3`}>
      <p className="text-[11px] font-bold uppercase tracking-wide text-caption">{label}</p>
      <p className="mt-1 font-display text-3xl font-bold tabular-nums text-primary">{value}</p>
      <p className="mt-1 text-xs text-muted">{hint}</p>
    </div>
  );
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
    <div className={`${ANALYSIS_PANEL} px-6 py-14 text-center`}>
      <div className="relative mx-auto h-16 w-36 rounded-[999px] border border-dashed border-line bg-chrome [--on-chrome:255_255_255]">
        {[
          ['18%', '8%'],
          ['50%', '0%'],
          ['82%', '8%'],
          ['8%', '55%'],
          ['92%', '55%'],
          ['50%', '78%'],
        ].map(([left, top]) => (
          <span
            key={`${left}-${top}`}
            className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-on-chrome/60"
            style={{ left, top }}
          />
        ))}
      </div>
      <h2 className="mt-5 font-display text-xl font-bold text-primary">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-sm text-muted">{body}</p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Button href="/public" variant="ghost">
          <ShellIcon name="public" size={16} />
          Browse public tables
        </Button>
        <Button href="/play">
          <ShellIcon name="host" size={16} />
          Host a table
        </Button>
      </div>
    </div>
  );
}

function TableLine({ table }: { table: AnalysisTableRow }) {
  const [open, setOpen] = useState(false);
  const playersTitleId = useId();
  const names = table.players?.map((p) => p.name) ?? [];
  const heading = playersHeadingParts(names, 3);
  const href = analysisTableHref(table.tableId);
  const coachHref = analysisTableHref(table.tableId, true);
  const rowHref = table.coached ? href : coachHref;
  const when = formatTableWhen(table.firstAt, table.lastAt);
  const wonPct = table.hands > 0 ? Math.round((table.handsWon / table.hands) * 100) : 0;
  const shown = table.players?.slice(0, 3) ?? [];

  return (
    <>
      <Link
        href={rowHref}
        className="flex items-center gap-3 px-3 py-3 transition hover:bg-raised sm:px-4"
        title={table.opponents === 'bots' ? 'Vs bots' : 'Vs players'}
      >
        <span className="flex shrink-0 items-center gap-2">
          <span
            className={cn(
              'inline-flex h-7 w-7 items-center justify-center rounded-full',
              table.opponents === 'bots' ? 'bg-brass/15 text-brass' : 'bg-raised text-muted',
            )}
            aria-hidden
          >
            <ShellIcon name={table.opponents === 'bots' ? 'offline' : 'user'} size={14} />
          </span>
          <span className="flex -space-x-2">
            {shown.map((p) => (
              <PlayerAvatar key={p.userId} userId={p.userId} size={32} className="ring-2 ring-panel" title={p.name} />
            ))}
          </span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex min-w-0 items-baseline gap-1">
            <span className="truncate text-sm font-bold text-primary" title={names.join(', ') || undefined}>
              {names.length ? heading.text : tableLabel(table)}
            </span>
            {heading.more > 0 ? (
              <Button variant="unstyled"
                type="button"
                className="shrink-0 font-bold text-brass"
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                  setOpen(true);
                }}
              >
                +{heading.more} more
              </Button>
            ) : null}
          </span>
          <span className="mt-0.5 block truncate text-xs text-muted">{when || 'Unknown time'}</span>
        </span>
        <span className="hidden w-14 shrink-0 text-center text-sm font-semibold tabular-nums text-primary md:block">
          {table.hands}
        </span>
        <span className="hidden w-24 shrink-0 text-center text-sm tabular-nums text-primary md:block">
          {table.handsWon} ({wonPct}%)
        </span>
        <span className="shrink-0">
          {table.coached ? (
            <StatusChip tone="positive">
              Analyzed
            </StatusChip>
          ) : (
            <AnalyseButton decorative />
          )}
        </span>
      </Link>
      {open ? (
        <Modal
          open={open}
          onClose={() => setOpen(false)}
          labelledBy={playersTitleId}
          size="sm"
          overlayClassName="lobby-paper"
          panelClassName={ANALYSIS_PANEL}
          contentClassName="p-5"
        >
            <div className="flex items-start justify-between gap-3">
              <h3 id={playersTitleId} className="font-display text-lg font-bold text-primary">Players at this table</h3>
              <Button variant="unstyled" type="button" className="btn-ghost h-10 w-10 px-0" aria-label="Close" onClick={() => setOpen(false)}>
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
      ) : null}
    </>
  );
}

export function AnalysisList({ sessionToken, vs }: { sessionToken: string; vs?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const vsAs = searchParams.get('as')?.trim() || undefined;
  const quota = useCoachQuota(sessionToken);
  const recapNew = useNewFeature('recap');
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

  // Search drives the API `vs` filter (≥2 chars). Profile deep-links use URL `vs` when search is empty.
  const searchVs = debouncedSearch.trim().length >= 2 ? debouncedSearch.trim() : undefined;
  const apiVs = searchVs || vs;

  const { items, summary: allSummary, nextBefore, loading, error, loadMore } = usePagedTables(
    sessionToken,
    filter,
    range,
    apiVs,
  );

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
      // Server already scopes by `vs`; keep a client guard for older responses.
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
    void listFriends({ sessionToken })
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

  // Status is still client-only; search/`vs` go through the API so summary is complete.
  const clientFiltered = status !== 'any';
  const summary = !clientFiltered && allSummary ? allSummary : summarizeTables(visible);
  const hands = summary.hands;
  const won = summary.handsWon;
  const lost = hands - won;
  const analysed = summary.analyzedTables;
  const wonPct = hands > 0 ? Math.round((won / hands) * 100) : 0;
  const lostPct = hands > 0 ? Math.round((lost / hands) * 100) : 0;
  const analysedPct = summary.tables > 0 ? Math.round((analysed / summary.tables) * 100) : 0;
  const botsWonPct = summary.vsBots.hands > 0 ? Math.round((summary.vsBots.handsWon / summary.vsBots.hands) * 100) : 0;
  const playersWonPct =
    summary.vsPlayers.hands > 0 ? Math.round((summary.vsPlayers.handsWon / summary.vsPlayers.hands) * 100) : 0;
  const opponentsFaced = summary.opponents.players + summary.opponents.bots;
  const scopeHint = clientFiltered
    ? nextBefore
      ? 'matching · loaded so far'
      : 'matching tables'
    : apiVs
      ? summary.complete
        ? `vs ${vsLabel || 'player'} · all tables`
        : `vs ${vsLabel || 'player'} · recent tables`
      : range === '7'
        ? 'last 7 days · all tables'
        : range === '30'
          ? 'last 30 days · all tables'
          : summary.complete
            ? 'all saved tables'
            : 'most recent tables';
  const showSkeleton = loading && items.length === 0;
  const serverEmpty = !loading && items.length === 0 && !error;
  const filteredEmpty = !showSkeleton && !error && !serverEmpty && visible.length === 0;

  const clearVs = () => {
    setSearch('');
    if (vs) router.replace('/analysis');
  };

  const onSearchChange = (value: string) => {
    setSearch(value);
  };

  // Once search is live (≥2 chars), drop a profile deep-link so the API uses the typed query.
  useEffect(() => {
    if (searchVs && vs) router.replace('/analysis');
  }, [searchVs, vs, router]);

  return (
    <div>
      <LobbyPageHead
        hero={{ tone: 'blush', height: 300 }}
        className="lobby-art-bleed mb-5"
        eyebrow="Coach review"
        title={apiVs ? `Analysis vs ${vsLabel || 'player'}` : 'Hand analysis'}
        subtitle={
          apiVs
            ? `Tables and hands where you played against ${vsLabel || 'this player'}. Open one to see each hand, your win chance and the coach’s notes.`
            : 'Every table you play is saved here. Open one to see each hand, your win chance and the coach’s notes.'
        }
        artSrc="/art/art-analysis.webp"
        artAlt="Hand analysis coach"
        aside={quota ? <AnalysisQuotaCard quota={quota} /> : null}
      />

      {showSkeleton ? (
        <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5" aria-hidden>
          {Array.from({ length: 9 }).map((_, i) => (
            <div key={i} className={`${ANALYSIS_PANEL} h-24 animate-pulse`} />
          ))}
        </div>
      ) : null}

      {!showSkeleton && !serverEmpty && !error ? (
        <section aria-label="Summary" className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
          <Stat label="Tables" value={String(summary.tables)} hint={scopeHint} />
          <Stat label="Hands played" value={String(hands)} hint={`across ${summary.tables} tables`} />
          <Stat label="Hands won" value={`${wonPct}%`} hint={`${won} of ${hands}`} />
          <Stat label="Hands lost" value={String(lost)} hint={`${lostPct}% of ${hands}`} />
          <Stat label="Analyzed" value={String(analysed)} hint={`${analysedPct}% of ${summary.tables} tables`} />
          <Stat label="Not analyzed" value={String(summary.tables - analysed)} hint="ready for the coach" />
          <Stat
            label="Vs bots"
            value={String(summary.vsBots.tables)}
            hint={`${summary.vsBots.hands} hands · ${botsWonPct}% won`}
          />
          <Stat
            label="Vs players"
            value={String(summary.vsPlayers.tables)}
            hint={`${summary.vsPlayers.hands} hands · ${playersWonPct}% won`}
          />
          <Stat
            label="Opponents"
            value={String(opponentsFaced)}
            hint={`${summary.opponents.players} players · ${summary.opponents.bots} bots`}
          />
        </section>
      ) : null}

      <div ref={menuRef} className="mb-3 flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', 'All tables', 'cards'],
              ['bots', 'Vs bots', 'offline'],
              ['players', 'Vs players', 'user'],
            ] as const
          ).map(([id, label, icon]) => (
            <Button variant="unstyled" key={id} type="button" className={chipClass(filter === id)} aria-pressed={filter === id} onClick={() => setFilter(id)}>
              <ShellIcon name={icon} size={15} />
              {label}
              {filter === id && !error ? <span className="text-on-chrome/80">{visible.length}</span> : null}
            </Button>
          ))}
          {apiVs ? (
            <Button variant="unstyled" type="button" className={chipClass(true)} onClick={clearVs}>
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
              onChange={(event) => onSearchChange(event.target.value)}
              placeholder="Search opponents"
              className="h-10 w-full rounded-full border border-line bg-panel px-4 text-sm text-primary"
            />
          </label>
          <div className="relative hidden sm:block">
            <Button variant="unstyled"
              ref={rangeTriggerRef}
              type="button"
              className={chipClass(false)}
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
              className="min-w-40 rounded-2xl border border-line bg-panel p-1 shadow-elev-md"
            >
              {(
                [
                  ['all', 'Any time'],
                  ['7', 'Last 7 days'],
                  ['30', 'Last 30 days'],
                ] as const
              ).map(([id, label]) => (
                <Button variant="unstyled"
                  key={id}
                  type="button"
                  className="block w-full rounded-xl px-3 py-2 text-left text-sm font-semibold text-primary hover:bg-raised"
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
            <Button variant="unstyled"
              ref={statusTriggerRef}
              type="button"
              className={chipClass(false)}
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
              className="min-w-44 rounded-2xl border border-line bg-panel p-1 shadow-elev-md"
            >
              {(
                [
                  ['any', 'Any status'],
                  ['analysed', 'Analyzed'],
                  ['open', 'Not analysed'],
                ] as const
              ).map(([id, label]) => (
                <Button variant="unstyled"
                  key={id}
                  type="button"
                  className="block w-full rounded-xl px-3 py-2 text-left text-sm font-semibold text-primary hover:bg-raised"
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
          <Button variant="unstyled" type="button" className={`${chipClass(false)} sm:hidden`} onClick={() => setMenu(menu === 'filters' ? null : 'filters')}>
            <ShellIcon name="filter" size={15} />
            Filters
          </Button>
        </div>
        {menu === 'filters' ? (
          <div className="rounded-2xl border border-line bg-panel p-3 sm:hidden">
            <p className="text-[11px] font-bold uppercase tracking-wide text-caption">Time</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {(
                [
                  ['all', 'Any time'],
                  ['7', 'Last 7 days'],
                  ['30', 'Last 30 days'],
                ] as const
              ).map(([id, label]) => (
                <Button variant="unstyled" key={id} type="button" className={chipClass(range === id)} onClick={() => setRange(id)}>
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
                <Button variant="unstyled" key={id} type="button" className={chipClass(status === id)} onClick={() => setStatus(id)}>
                  {label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {showSkeleton ? (
        <>
          <p className="mb-3 text-sm text-muted">Fetching your latest tables. Filters still work while this loads.</p>
          <SkeletonList />
        </>
      ) : null}

      {error ? (
        <StatusChip tone="danger" role="alert" className="mb-3 text-xs normal-case tracking-normal">
          {error}
        </StatusChip>
      ) : null}

      {loading && items.length > 0 ? (
        <p className="mb-2 text-sm text-muted">Fetching your latest tables. Filters still work while this loads.</p>
      ) : null}

      {serverEmpty ? <EmptyTables filter={filter} searched={false} /> : null}
      {filteredEmpty ? <EmptyTables filter={filter} searched={Boolean(apiVs || status !== 'any')} /> : null}

      {visible.length > 0 ? (
        <div className={`${ANALYSIS_PANEL} overflow-hidden`}>
          <div className="hidden items-center gap-3 border-b border-line px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-caption md:flex">
            <span className="w-[6.25rem]" />
            <span className="flex-1">Table</span>
            <span className="w-14 text-center">Hands</span>
            <span className="w-24 text-center">Won</span>
            <span className="w-28 text-center">Coach</span>
            <span className="w-4" />
          </div>
          <div className="divide-y divide-line">
            {visible.map((table) => (
              <TableLine key={table.tableId} table={table} />
            ))}
          </div>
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
            {nextBefore !== null ? ' loaded' : ''}
          </p>
        ) : null}
      </div>

      {rematch ? (
        <div className={`${ANALYSIS_PANEL} mt-4 flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between`}>
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-primary">
              <ShellIcon name="swords" size={18} />
            </span>
            <div>
              <p className="font-display text-base font-bold text-primary">Challenge {rematch.name}?</p>
              <p className="text-sm text-muted">Another heads-up table. Play chips only.</p>
            </div>
          </div>
          <Button type="button" onClick={() => setRematchOpen(true)}>
            <ShellIcon name="swords" size={16} />
            Challenge {rematch.name}
          </Button>
        </div>
      ) : null}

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
