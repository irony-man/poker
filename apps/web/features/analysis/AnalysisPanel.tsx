'use client';
import { Button } from '@/components/ui';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChallengeDialog } from '@/features/profile/ChallengeDialog';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { fetchAnalysisHands, listFriends } from '@/lib/api';
import { formatHandWhen } from '@/features/progress/playedHand';
import { isDevEnvironment } from '@/lib/site';
import { toast } from '@/lib/toast';
import { AnalyseConfirm } from './AnalyseConfirm';
import { AnalysisList } from './AnalysisList';
import {
  ANALYSIS_PANEL,
  collectOpponents,
  formatTableWhen,
  handEnding,
  handHasOpponent,
  playersHeading,
  tableLabel,
  toAnalysisRow,
  viewerMoney,
  type AnalysisHandRow,
} from './analysisHand';
import { HandDetail } from './HandDetail';
import { TableOverview } from './TableOverview';
import { requestTableCoachOnce, useTableCoach } from './TableCoach';

const HANDS_PAGE_SIZE = 40;

function useHands(sessionToken: string, userId: string, tableId: string, since?: number) {
  const [items, setItems] = useState<AnalysisHandRow[]>([]);
  const [nextBefore, setNextBefore] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);
  const seen = useRef(new Set<number>());

  const load = useCallback(
    async (before?: number) => {
      const id = ++requestId.current;
      setLoading(true);
      setError(null);
      if (before === undefined) {
        setItems([]);
        setNextBefore(null);
        seen.current = new Set();
      }
      try {
        const res = await fetchAnalysisHands(
          sessionToken,
          {
            tableId,
            since,
            before,
            limit: HANDS_PAGE_SIZE,
          },
          { silent: true },
        );
        if (id !== requestId.current) return;
        const rows = res.hands.map((row) => toAnalysisRow(row, userId));
        setItems((prev) => (before === undefined ? rows : [...prev, ...rows]));
        setNextBefore(res.nextBefore);
      } catch (err) {
        if (id !== requestId.current) return;
        setError(err instanceof Error ? err.message : 'Could not load analysis');
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [sessionToken, since, tableId, userId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (loading || error || nextBefore == null || items.length >= 200) return;
    if (seen.current.has(nextBefore)) return;
    seen.current.add(nextBefore);
    void load(nextBefore);
  }, [error, items.length, load, loading, nextBefore]);

  return { items, nextBefore, loading, error };
}

function tableTitle(hands: AnalysisHandRow[], userId: string): string | null {
  if (hands.length === 0) return null;
  const names = collectOpponents(hands, userId).map((p) => p.name);
  const oldest = [...hands].sort((a, b) => a.played.startedAt - b.played.startedAt)[0];
  const label =
    names.length > 0
      ? playersHeading(names)
      : tableLabel({
          source: oldest?.row.source ?? 'online',
          opponents: hands.every((h) => h.vsBots) ? 'bots' : 'players',
        });
  const when = oldest ? formatHandWhen(oldest.played.startedAt) : '';
  return when ? `${label} · ${when}` : label;
}

export function AnalysisPanel({
  sessionToken,
  userId,
  tableId,
  since,
  requestCoach = false,
  handId,
  vs,
  onTrail,
}: {
  sessionToken: string;
  userId: string;
  tableId?: string;
  since?: number;
  requestCoach?: boolean;
  handId?: string;
  vs?: string;
  onTrail?: (trail: { table: string | null; hand: string | null }) => void;
}) {
  if (!tableId) return <AnalysisList sessionToken={sessionToken} userId={userId} vs={vs} />;
  return (
    <TableAnalysis
      sessionToken={sessionToken}
      userId={userId}
      tableId={tableId}
      since={since}
      requestCoach={requestCoach}
      handId={handId}
      vs={vs}
      onTrail={onTrail}
    />
  );
}

function TableAnalysis({
  sessionToken,
  userId,
  tableId,
  since,
  requestCoach,
  handId,
  vs,
  onTrail,
}: {
  sessionToken: string;
  userId: string;
  tableId: string;
  since?: number;
  requestCoach: boolean;
  handId?: string;
  vs?: string;
  onTrail?: (trail: { table: string | null; hand: string | null }) => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { items, nextBefore, loading, error } = useHands(sessionToken, userId, tableId, since);
  useToastOnMessage(error);
  const coach = useTableCoach(sessionToken, tableId);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rerunning, setRerunning] = useState(false);
  const [rematchOpen, setRematchOpen] = useState(false);
  const [friendIds, setFriendIds] = useState<Set<string> | null>(null);
  const dismissedCoach = useRef(false);
  const canRerun = isDevEnvironment();

  const rerunCoach = async () => {
    if (!canRerun || rerunning || coach.pending) return;
    setRerunning(true);
    try {
      const result = await requestTableCoachOnce(sessionToken, tableId, { rerun: true });
      if (result.queued) {
        coach.markPending();
        toast.success('Re-running analysis. We will notify you when it is ready.');
      } else {
        coach.reload();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not rerun analysis');
    } finally {
      setRerunning(false);
    }
  };

  const ordered = [...items].sort((a, b) => a.played.startedAt - b.played.startedAt);
  const selectedIndex = handId
    ? ordered.findIndex((hand) => hand.row.handId === handId || hand.row.id === handId)
    : -1;
  const selected = selectedIndex >= 0 ? ordered[selectedIndex]! : null;
  const title = tableTitle(ordered, userId);
  const opponents = collectOpponents(ordered, userId);
  const humans = opponents.filter((p) => !p.isBot && p.userId);
  const rematch = humans.length === 1 ? humans[0]! : null;

  useEffect(() => {
    onTrail?.({
      table: title,
      hand: selected ? `Hand #${selectedIndex + 1}` : null,
    });
  }, [onTrail, selected, selectedIndex, title]);

  useEffect(() => {
    if (dismissedCoach.current) return;
    if (requestCoach && coach.ready && !coach.coached && !coach.pending) setConfirmOpen(true);
  }, [coach.coached, coach.pending, coach.ready, requestCoach]);

  const rematchId = rematch?.userId ?? '';
  useEffect(() => {
    if (!rematchId) return;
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
  }, [rematchId, sessionToken]);

  const replaceParams = (edit: (params: URLSearchParams) => void) => {
    const params = new URLSearchParams(searchParams.toString());
    edit(params);
    const qs = params.toString();
    router.push(qs ? `${pathname}?${qs}` : pathname);
  };

  const closeConfirm = () => {
    dismissedCoach.current = true;
    setConfirmOpen(false);
    if (searchParams.get('coach') === '1') {
      const params = new URLSearchParams(searchParams.toString());
      params.delete('coach');
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname);
    }
  };

  const openHand = (id: string) => {
    replaceParams((params) => {
      params.delete('coach');
      params.set('hand', id);
    });
  };

  const numberOf = new Map(ordered.map((hand, index) => [hand.row.id, index + 1]));
  const visible = (vs ? ordered.filter((hand) => handHasOpponent(hand.result, vs)) : ordered).map((hand) => hand);
  const first = ordered[0]?.played.startedAt ?? 0;
  const last = ordered[ordered.length - 1]?.played.startedAt ?? 0;

  if (loading && ordered.length === 0) {
    return (
      <div className="space-y-3" aria-busy="true">
        <p className="text-sm text-muted">Loading this table…</p>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className={`${ANALYSIS_PANEL} h-24 animate-pulse`} />
          ))}
        </div>
        <div className={`${ANALYSIS_PANEL} h-64 animate-pulse`} />
      </div>
    );
  }

  return (
    <div>
      {!loading && ordered.length === 0 && !error ? (
        <div className={`${ANALYSIS_PANEL} p-8 text-center`}>
          <p className="font-semibold text-primary">No hands at this table can be analysed</p>
          <p className="mt-1 text-sm text-muted">Play a hand at this table and it will show up here.</p>
        </div>
      ) : null}
      {handId && !selected && (loading || nextBefore !== null) ? (
        <p className="mb-3 text-sm text-muted">Opening that hand…</p>
      ) : null}
      {handId && !selected && !loading && nextBefore === null && ordered.length > 0 ? (
        <div className={`${ANALYSIS_PANEL} mb-4 p-6 text-center`}>
          <p className="font-semibold text-primary">That hand is not in this table</p>
          <Button variant="textBrass"
            type="button"
            className="mt-3"
            onClick={() =>
              replaceParams((params) => {
                params.delete('hand');
              })
            }
          >
            Back to the table
          </Button>
        </div>
      ) : null}
      {selected ? (
        <HandDetail
          hand={selected}
          handNumber={selectedIndex + 1}
          handCount={ordered.length}
          userId={userId}
          review={coach.reviews[selected.row.handId]}
          coached={coach.coached}
          pending={coach.pending}
          sessionHands={ordered.map((hand, index) => ({
            handId: hand.row.handId,
            number: index + 1,
            net: viewerMoney(hand.result, userId)?.net ?? null,
            note: handEnding(hand.result, userId).note,
            title: tableTitle(ordered, userId) ?? 'This table',
          }))}
          tableTitle={title}
          onAnalyse={() => setConfirmOpen(true)}
          onOpenHand={openHand}
          onPrev={
            selectedIndex > 0 ? () => openHand(ordered[selectedIndex - 1]!.row.handId) : null
          }
          onNext={
            selectedIndex >= 0 && selectedIndex < ordered.length - 1
              ? () => openHand(ordered[selectedIndex + 1]!.row.handId)
              : null
          }
        />
      ) : null}
      {!handId && ordered.length > 0 ? (
        <TableOverview
          userId={userId}
          hands={visible}
          handNumbers={visible.map((hand) => numberOf.get(hand.row.id) ?? 1)}
          loadingMore={nextBefore !== null}
          reviews={coach.reviews}
          summary={coach.summary}
          coached={coach.coached}
          pending={coach.pending}
          coachReady={coach.ready}
          coachError={coach.error}
          onAnalyse={() => setConfirmOpen(true)}
          onRerun={canRerun ? () => void rerunCoach() : null}
          rerunning={rerunning}
          onOpenHand={openHand}
          onRematch={rematch ? () => setRematchOpen(true) : null}
          rematchName={rematch?.name ?? null}
        />
      ) : null}
      {vs && !selected && visible.length === 0 && ordered.length > 0 ? (
        <p className="mt-3 text-sm text-muted">No loaded hands at this table include that player.</p>
      ) : null}

      <AnalyseConfirm
        open={confirmOpen && ordered.length > 0}
        sessionToken={sessionToken}
        table={{
          tableId,
          opponents: ordered.every((h) => h.vsBots) ? 'bots' : 'players',
          hands: ordered.length,
          players: opponents.map((p) => ({ userId: p.userId || p.name, name: p.name, isBot: p.isBot })),
          title: title ?? 'This table',
          when: formatTableWhen(first, last),
        }}
        onClose={closeConfirm}
        onDone={(result) => {
          closeConfirm();
          if (result.queued) {
            coach.markPending();
            toast.success('Analysis started. We will notify you when it is ready.');
          } else {
            coach.reload();
          }
        }}
      />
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
