'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ContestHandSummary } from '@poker/protocol';
import {
  type ContestView,
  getContest,
  getContestHands,
  getContestHistory,
  inviteContestFriends,
  registerContest,
  startContest,
  unregisterContest,
} from '@/lib/api';
import { FriendInvitePicker } from '@/components/FriendInvitePicker';
import { ContestResults } from '@/features/contests/ContestResults';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import { MoneyAmount } from '@/components/CurrencyIcon';
import { LoadingScreen } from '@/components/LoadingScreen';
import { Button } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/StatusChip';
import { parsePlayedHand, type PlayedHandLevel } from '@/features/progress/playedHand';
import { SharedHandRow } from '@/features/progress/SharedHandRow';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyLabel } from '@/lib/currency';
import { clearStayOnContest, shouldStayOnContest } from '@/lib/contestStay';
import { readStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';
import { toast } from '@/lib/toast';
import { useContestSocket } from '@/lib/ws';

function modeDescription(contest: ContestView): string {
  const paid = contest.entryFee > 0;
  if (contest.mode === 'rounds') {
    const limit = contest.handLimit ?? 20;
    return paid
      ? `Play ${limit} hands, no top-ups. Highest stack when the session ends wins the pot.`
      : `Play ${limit} hands with top-ups. Highest stack when the session ends wins.`;
  }
  return paid
    ? 'Equal stacks, no top-ups. Last player standing wins the pot.'
    : 'Equal stacks, no top-ups. Last player standing wins.';
}

function statusLabel(status: ContestView['status']): string {
  switch (status) {
    case 'registering':
      return 'Registering';
    case 'running':
      return 'Running';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    default:
      return status;
  }
}

export default function ContestPage() {
  const params = useParams();
  const contestId = String(params.id ?? '');
  const router = useRouter();
  const userId = useSession((s) => s.userId);
  const ticket = useSession((s) => s.ticket);
  const sessionToken = useSession((s) => s.sessionToken);
  const setSession = useSession((s) => s.setSession);
  const setChipBalance = useSession((s) => s.setChipBalance);
  const liveContest = useSession((s) => s.contestById[contestId] ?? null);
  const contestEvent = useSession((s) => s.contestEvent);
  const [contest, setContest] = useState<ContestView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [inviteFriendIds, setInviteFriendIds] = useState<string[]>([]);
  const navigatedTable = useRef<string | null>(null);
  const [hands, setHands] = useState<ContestHandSummary[]>([]);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);

  useEffect(() => {
    if (sessionToken && ticket) return;
    const s = readStoredSession();
    if (!s) return;
    setSession({
      userId: s.userId,
      name: s.name,
      ticket: s.ticket,
      sessionToken: s.sessionToken,
      username: s.username,
    });
  }, [sessionToken, ticket, setSession]);

  // One-shot REST bootstrap before/while WS connects (cold load + unauth).
  useEffect(() => {
    let cancelled = false;
    void getContest(contestId)
      .then(({ contest: c }) => {
        if (!cancelled) {
          setContest(c);
          setError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Not found');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [contestId]);

  useContestSocket(ticket ? contestId : null);

  const contestStarted = contest?.status === 'running' || contest?.status === 'completed';
  const handsPlayed = contest?.handsPlayed ?? 0;
  useEffect(() => {
    if (!contestStarted) return;
    let cancelled = false;
    void Promise.all([
      getContestHands(contestId, sessionToken),
      getContestHistory(contestId, sessionToken).catch(() => ({ hands: [] })),
    ])
      .then(([{ hands: rows }, { hands: history }]) => {
        if (!cancelled) setHands(mergeContestHandDetails(rows, history));
      })
      .catch(() => {
        /* hand list is best-effort */
      });
    return () => {
      cancelled = true;
    };
  }, [contestId, contestStarted, handsPlayed, sessionToken]);

  useEffect(() => {
    if (liveContest) setContest(liveContest);
  }, [liveContest]);

  useEffect(() => {
    if (!contestEvent || contestEvent.contestId !== contestId) return;
    if (contestEvent.event === 'contest_completed') {
      navigatedTable.current = null;
      return;
    }
    // Never auto-route into a table once the contest has ended (stale match_assigned).
    if (contest && contest.status !== 'running') return;
    if (shouldStayOnContest(contestId)) return;
    if (contestEvent.event === 'match_assigned' && contestEvent.tableId) {
      if (navigatedTable.current !== contestEvent.tableId) {
        navigatedTable.current = contestEvent.tableId;
        enterMobileFullscreen();
        router.push(`/table/${contestEvent.tableId}?contest=${contestId}`);
      }
    }
  }, [contestEvent, contest, contestId, router]);

  // Auto-navigate when assignment appears via sync (only while contest is live)
  useEffect(() => {
    if (!contest || !userId || contest.status !== 'running') return;
    if (shouldStayOnContest(contestId)) return;
    const a = contest.assignments.find((x) => x.userId === userId);
    if (a?.tableId && navigatedTable.current !== a.tableId) {
      navigatedTable.current = a.tableId;
      enterMobileFullscreen();
      router.push(`/table/${a.tableId}?contest=${contestId}`);
    }
  }, [contest, userId, contestId, router]);

  const isHost = contest?.hostUserId === userId;
  const isRegistered = contest?.entrants.some((e) => e.userId === userId);
  const myAssignment = contest?.assignments.find((a) => a.userId === userId);
  const startingStack = contest?.startingStack ?? 0;
  const chipsWon = useMemo(() => chipsWonByUser(hands, startingStack), [hands, startingStack]);

  async function onRegister() {
    if (!sessionToken) {
      setError('Sign in from the lobby first');
      return;
    }
    setBusy(true);
    try {
      const { contest: c, chipBalance } = await registerContest(contestId, { sessionToken });
      setContest(c);
      setError(null);
      if (typeof chipBalance === 'number') setChipBalance(chipBalance);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  async function onUnregister() {
    if (!sessionToken) return;
    setBusy(true);
    try {
      const { contest: c, chipBalance } = await unregisterContest(contestId, { sessionToken });
      setContest(c);
      setError(null);
      if (typeof chipBalance === 'number') setChipBalance(chipBalance);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  async function onStart() {
    if (!sessionToken) return;
    setBusy(true);
    try {
      const { contest: c } = await startContest(contestId, { sessionToken });
      setContest(c);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  }

  async function onInviteFriends() {
    if (!sessionToken || inviteFriendIds.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const result = await inviteContestFriends(contestId, inviteFriendIds, { sessionToken });
      setInviteFriendIds([]);
      if (result.contest) setContest(result.contest);
      if (result.inviteCount > 0) {
        toast.success(
          `Invited ${result.inviteCount} friend${result.inviteCount === 1 ? '' : 's'}`,
        );
      } else {
        toast.info('No friends were invited');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invite failed');
    } finally {
      setBusy(false);
    }
  }

  if (error && !contest) {
    return (
      <div className="lobby-fade-up mx-auto max-w-lg py-12 text-center">
        <p className="text-danger">{error}</p>
        <Button href="/contests" variant="ghost" className="mt-4 inline-flex min-h-10 items-center justify-center px-5 text-xs">
          Back to contests
        </Button>
      </div>
    );
  }

  if (!contest) {
    return <LoadingScreen label="Loading contest…" />;
  }

  const seatsLabel = `${contest.entrants.length}/${contest.fieldSize} max`;
  const blinds = contest.blinds
    ? `${contest.blinds.smallBlind}/${contest.blinds.bigBlind}`
    : `${contest.smallBlind}/${contest.bigBlind}`;
  const paid = contest.entryFee > 0;
  const handMeta =
    contest.mode === 'rounds' && contest.handLimit
      ? ` · hand ${Math.min(contest.handsPlayed, contest.handLimit)}/${contest.handLimit}`
      : '';

  return (
    <div className="lobby-fade-up mx-auto w-full max-w-3xl">
      <Link
        href="/contests"
        className="inline-flex items-center gap-1.5 text-xs font-display font-semibold uppercase tracking-[0.14em] text-muted transition hover:text-sidebar"
      >
        <span aria-hidden>←</span> Contests
      </Link>

      <header className="mt-4 w-full sm:mt-5">
        <StatusChip
          tone={
            contest.status === 'completed'
              ? 'neutral'
              : contest.status === 'cancelled'
                ? 'danger'
                : 'neutral'
          }
          className="w-fit"
        >
          {contestModeLabel(contest.mode)} · {statusLabel(contest.status)}
        </StatusChip>
        <h1 className="font-title-page mt-3">
          {contest.name}
        </h1>
        <p className="font-prose-muted mt-2 sm:text-base">
          Code{' '}
          <span className="font-mono font-semibold tracking-widest text-primary">
            {contest.inviteCode}
          </span>
          {' · '}
          {seatsLabel} · stack {contest.startingStack} · blinds {blinds}
          {handMeta}
          {' · '}
          {paid
            ? `entry ${formatMoneyLabel(contest.entryFee)} · pot ${formatMoneyLabel(contest.prizePool)}`
            : 'free entry'}
        </p>
        <p className="font-prose-muted mt-2 max-w-2xl sm:text-base">
          {modeDescription(contest)}
        </p>
      </header>

      {error && (
        <StatusChip tone="danger" role="alert" className="mt-4 text-xs">
          {error}
        </StatusChip>
      )}

      {(contest.status === 'registering' ||
        (myAssignment?.tableId && contest.status === 'running')) && (
        <div className="mt-5 flex flex-wrap gap-2.5">
          {contest.status === 'registering' && !isRegistered && (
            <Button
              disabled={busy}
              type="button"
              className="min-h-11 px-6"
              onClick={() => {
                if (!sessionToken) {
                  setGateOpen(true);
                  return;
                }
                setRegisterOpen(true);
              }}
            >
              {paid ? `Register · ${formatMoneyLabel(contest.entryFee)} chips` : 'Register'}
            </Button>
          )}
          {contest.status === 'registering' && isRegistered && !isHost && (
            <Button
              disabled={busy}
              type="button"
              variant="ghost"
              className="min-h-11 px-6"
              onClick={onUnregister}
            >
              Unregister
            </Button>
          )}
          {contest.status === 'registering' && isHost && (
            <Button
              disabled={busy}
              type="button"
              className="min-h-11 px-6"
              onClick={onStart}
            >
              Start now
            </Button>
          )}
          {myAssignment?.tableId && contest.status === 'running' && (
            <Button
              type="button"
              className="min-h-11 px-6"
              onClick={() => {
                clearStayOnContest(contestId);
                enterMobileFullscreen();
                router.push(`/table/${myAssignment.tableId}?contest=${contestId}`);
              }}
            >
              Go to table
            </Button>
          )}
        </div>
      )}

      <section className="hud-panel mt-6 p-5 sm:p-6">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="hud-label">Entrants</h2>
          <span className="text-xs font-medium tabular text-muted">{seatsLabel}</span>
        </div>
        {contest.entrants.length === 0 && (contest.pendingInvites?.length ?? 0) === 0 ? (
          <p className="mt-3 text-sm text-muted">No one registered yet.</p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {contest.entrants.map((e) => {
              const placement = contest.placements.find((p) => p.userId === e.userId);
              const place = placement?.place;
              return (
                <li
                  key={e.userId}
                  className="surface-row flex items-center justify-between gap-2"
                >
                  <span className="min-w-0 truncate text-sm font-medium text-primary">
                    {e.name}
                    {e.isBot ? (
                      <span className="ml-1.5 text-[10px] font-display font-semibold uppercase tracking-wide text-muted">
                        bot
                      </span>
                    ) : null}
                    {e.userId === contest.hostUserId ? (
                      <span className="ml-1.5 text-[10px] font-display font-semibold uppercase tracking-wide text-sidebar/70">
                        host
                      </span>
                    ) : null}
                  </span>
                  {place != null && (
                    <span className="flex shrink-0 items-center gap-2">
                      {placement?.prizeChips ? (
                        <MoneyAmount
                          amount={placement.prizeChips}
                          prefix="+"
                          showChips
                          className="text-xs font-semibold text-sidebar"
                        />
                      ) : null}
                      <span className="font-mono text-xs font-semibold text-sidebar">#{place}</span>
                    </span>
                  )}
                </li>
              );
            })}
            {(contest.pendingInvites ?? []).map((inv) => (
              <li
                key={`invite-${inv.userId}`}
                className="surface-empty flex items-center justify-between gap-2 border-sidebar/18"
              >
                <span className="min-w-0 truncate text-sm font-medium text-muted">
                  {inv.name}
                </span>
                <span className="shrink-0 text-[10px] font-display font-semibold uppercase tracking-wide text-sidebar/65">
                  Invited
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {contest.status === 'registering' && isHost && sessionToken && (
        <section className="hud-panel mt-4 flex flex-col gap-3 p-5 sm:p-6">
          <FriendInvitePicker
            sessionToken={sessionToken}
            selectedIds={inviteFriendIds}
            onChange={setInviteFriendIds}
            disabled={busy}
            excludeUserIds={[
              ...contest.entrants.map((e) => e.userId),
              ...(contest.pendingInvites ?? []).map((inv) => inv.userId),
            ]}
            maxSelect={Math.min(
              8,
              Math.max(
                0,
                contest.fieldSize -
                  contest.entrants.length -
                  (contest.pendingInvites?.length ?? 0),
              ),
            )}
            title="Invite friends"
            help="Send a contest invite. Friends already seated or invited are hidden. Empty seats can fill with bots when you start."
          />
          <Button
            type="button"
            disabled={busy || inviteFriendIds.length === 0}
            onClick={() => void onInviteFriends()}
            className="min-h-10 w-full sm:w-auto sm:min-w-[12rem]"
          >
            {busy
              ? 'Sending…'
              : inviteFriendIds.length > 0
                ? `Send ${inviteFriendIds.length} invite${inviteFriendIds.length === 1 ? '' : 's'}`
                : 'Select friends to invite'}
          </Button>
        </section>
      )}

      {contest.status === 'running' && contest.mode === 'rounds' && contest.handLimit && (
        <section className="hud-panel mt-6 p-5 sm:p-6">
          <h2 className="hud-label">Progress</h2>
          <p className="mt-2 text-sm font-medium text-primary">
            Hand {Math.min(contest.handsPlayed, contest.handLimit)} of {contest.handLimit}
          </p>
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-sidebar/10">
            <div
              className="h-full rounded-full bg-sidebar transition-all duration-500"
              style={{
                width: `${Math.min(100, (contest.handsPlayed / contest.handLimit) * 100)}%`,
              }}
            />
          </div>
        </section>
      )}

      {contest.status === 'running' ? <ContestResults contest={contest} hands={hands} userId={userId} signedIn={Boolean(sessionToken)} /> : null}

      {(contest.status === 'completed' || contest.status === 'cancelled') ? (
        <div className="mt-6">
          <ContestResults contest={contest} hands={hands} userId={userId} signedIn={Boolean(sessionToken)} />
        </div>
      ) : null}

      {contest.status !== 'completed' && contest.status !== 'cancelled' && contest.placements.length > 0 && (
        <section className="hud-panel mt-4 p-5 sm:p-6">
          <h2 className="hud-label">Standings</h2>
          <ol className="mt-3 space-y-1.5">
            {[...contest.placements]
              .sort((a, b) => a.place - b.place)
              .map((p) => {
                const net = chipsWon.get(p.userId);
                return (
                  <li
                    key={p.userId}
                    className="surface-row flex items-center justify-between gap-2 py-2 text-sm"
                  >
                    <span className="min-w-0 truncate font-medium text-primary">{p.name}</span>
                    <span className="flex shrink-0 items-center gap-2 font-mono text-xs font-semibold text-sidebar">
                      {net != null && net !== 0 ? (
                        <MoneyAmount
                          amount={Math.abs(net)}
                          prefix={net > 0 ? '+' : '−'}
                          showChips
                          className={net > 0 ? 'text-positive' : 'text-danger'}
                        />
                      ) : null}
                      {(p.prizeWhuffies ?? 0) > 0 ? (
                        <MoneyAmount
                          amount={p.prizeWhuffies}
                          showWhuffies
                          prefix="+"
                          className="text-brass-dim"
                        />
                      ) : null}
                      <span>#{p.place}</span>
                    </span>
                  </li>
                );
              })}
          </ol>
        </section>
      )}

      {contestStarted && contest.status !== 'completed' && contest.status !== 'cancelled' && (
        <section className="hud-panel mt-4 p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="hud-label">Hands</h2>
            <span className="text-xs font-medium tabular text-muted">
              {hands.length} played
            </span>
          </div>
          {hands.length === 0 ? (
            <p className="mt-3 text-sm text-muted">No hands finished yet.</p>
          ) : (
            <ol className="mt-3 max-h-[36rem] space-y-3 overflow-y-auto pr-1">
              {hands.map((h) => {
                const parsed = parseContestHand(h, contestId, userId);
                const chipsWon = h.winners.reduce((sum, w) => sum + w.amount, 0);
                return (
                  <SharedHandRow
                    key={h.id}
                    hand={parsed}
                    handNumber={h.handNumber}
                    chipsWon={chipsWon > 0 ? chipsWon : parsed.winAmount}
                  />
                );
              })}
            </ol>
          )}
        </section>
      )}

      {registerOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-overlay/70 p-3 sm:items-center" role="presentation" onClick={() => setRegisterOpen(false)}>
          <div role="dialog" aria-labelledby="register-title" className="surface-card w-full max-w-md p-5" onClick={(event) => event.stopPropagation()}>
            <h2 id="register-title" className="font-display text-xl font-bold text-primary">Register for {contest.name}</h2>
            <p className="mt-2 text-sm text-muted">
              {paid
                ? `${formatMoneyLabel(contest.entryFee)} chips are held until the host starts. Unregister before then and the entry is refunded. Winner takes the pot.`
                : 'No chip entry on this contest. Winner takes the pot.'}
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setRegisterOpen(false)}>Not now</Button>
              <Button
                type="button"
                disabled={busy}
                onClick={() => {
                  setRegisterOpen(false);
                  void onRegister();
                }}
              >
                {busy ? 'Registering…' : 'Confirm'}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
      <ProfileSignInGate
        open={gateOpen}
        title="Sign in to register"
        summary="Free. Play money only. 18+."
        returnTo={`/contest/${contestId}`}
        onClose={() => setGateOpen(false)}
      />
    </div>
  );
}

function mergeContestHandDetails(
  summaries: ContestHandSummary[],
  history: Array<{
    id: string;
    handId: string;
    startedAt?: string | number | null;
    resultJson?: string | Record<string, unknown>;
  }>,
): ContestHandSummary[] {
  const byId = new Map(history.map((row) => [row.id, row]));
  const byHandId = new Map(history.map((row) => [row.handId, row]));
  return summaries.map((hand) => {
    if (hand.resultJson) return hand;
    const full = byId.get(hand.id) ?? byHandId.get(hand.id);
    if (!full?.resultJson) return hand;
    const started =
      typeof full.startedAt === 'number'
        ? full.startedAt
        : typeof full.startedAt === 'string'
          ? Date.parse(full.startedAt)
          : NaN;
    return {
      ...hand,
      resultJson: full.resultJson,
      startedAt: hand.startedAt ?? (Number.isFinite(started) ? started : hand.endedAt),
    };
  });
}

/** Net chips per player: stack after their latest hand minus the starting stack. */
function chipsWonByUser(hands: ContestHandSummary[], startingStack: number): Map<string, number> {
  const out = new Map<string, number>();
  const newestFirst = [...hands].sort((a, b) => b.handNumber - a.handNumber);
  for (const hand of newestFirst) {
    let result: unknown = hand.resultJson;
    if (typeof result === 'string') {
      try {
        result = JSON.parse(result);
      } catch {
        continue;
      }
    }
    const players = (result as { players?: unknown } | null)?.players;
    if (!Array.isArray(players)) continue;
    for (const p of players as Array<{ userId?: unknown; stack?: unknown }>) {
      if (typeof p?.userId !== 'string' || typeof p.stack !== 'number') continue;
      if (!out.has(p.userId)) out.set(p.userId, p.stack - startingStack);
    }
  }
  return out;
}

function parseContestHand(
  hand: ContestHandSummary,
  contestId: string,
  userId: string | null,
): PlayedHandLevel {
  const startedMs = hand.startedAt ?? hand.endedAt ?? 0;
  const parsed = parsePlayedHand(
    {
      id: hand.id,
      tableId: '',
      handId: hand.id,
      contestId,
      source: 'online',
      startedAt: new Date(startedMs).toISOString(),
      endedAt: hand.endedAt != null ? new Date(hand.endedAt).toISOString() : null,
      resultJson: hand.resultJson ?? {},
    },
    userId ?? '',
  );
  const winnerNames = [...new Set(hand.winners.map((w) => w.name).filter(Boolean))];
  const handName = hand.winners.find((w) => w.handName)?.handName ?? null;
  const chips = hand.winners.reduce((sum, w) => sum + w.amount, 0);
  return {
    ...parsed,
    winnerName: parsed.winnerName ?? (winnerNames.length ? winnerNames.join(' & ') : null),
    handName: parsed.handName ?? handName,
    winAmount: parsed.winAmount ?? (chips > 0 ? chips : null),
  };
}
