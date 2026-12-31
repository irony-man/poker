'use client';

import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { ContestHandSummary } from '@poker/protocol';
import {
  type ContestView,
  getContest,
  getContestHands,
  getContestHistory,
  inviteContestFriends,
  listLastWeekContests,
  registerContest,
  startContest,
  unregisterContest,
  type LastWeekWinner,
} from '@/lib/api';
import { FriendInvitePicker } from '@/components/FriendInvitePicker';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ContestResults } from '@/features/contests/ContestResults';
import {
  ContestAboutCard,
  ContestDetailHero,
  ContestLastWeekWinners,
  ContestMobileAbout,
  ContestPrizeTable,
  ContestWhoIsIn,
  PAYOUT_LADDER_COPY,
  contestDefaultTab,
  useContestTabFromSearch,
  useNow,
} from '@/features/contests/ContestDetailPanels';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import { PageSkeleton } from '@/components/skeleton';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { formatMoneyLabel } from '@/lib/currency';
import { shouldStayOnContest } from '@/lib/contestStay';
import { readStoredSession } from '@/lib/session';
import { shareOrCopy } from '@/lib/share';
import { useSession } from '@/lib/store';
import { toast } from '@/lib/toast';
import { useContestSocket } from '@/lib/ws';

function modeDescription(contest: ContestView): string {
  const paid = contest.entryFee > 0;
  if (contest.mode === 'rounds') {
    const limit = contest.handLimit ?? 20;
    return paid
      ? `Play ${limit} hands, no top-ups. Highest stack when the session ends takes first.`
      : `Play ${limit} hands with top-ups. Highest stack when the session ends takes first.`;
  }
  return paid
    ? 'Equal stacks, no top-ups. Last player standing takes first.'
    : 'Equal stacks, no top-ups. Last player standing takes first.';
}

type ContestPanel = 'overview' | 'players' | 'rules' | 'results';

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
  useToastOnMessage(contest ? error : null);
  const [inviteFriendIds, setInviteFriendIds] = useState<string[]>([]);
  const navigatedTable = useRef<string | null>(null);
  const [hands, setHands] = useState<ContestHandSummary[]>([]);
  const [registerOpen, setRegisterOpen] = useState(false);
  const [gateOpen, setGateOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [panel, setPanel] = useState<ContestPanel>('overview');
  const [lastWeek, setLastWeek] = useState<LastWeekWinner[]>([]);
  const searchTab = useContestTabFromSearch();
  const now = useNow(contest?.startsAt != null && contest.status === 'registering');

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

  useEffect(() => {
    let cancelled = false;
    void getContest(contestId)
      .then(({ contest: c }) => {
        if (!cancelled) {
          setContest(c);
          setError(null);
          setPanel(searchTab ?? contestDefaultTab(c));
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
  }, [contestId, searchTab]);

  useEffect(() => {
    let cancelled = false;
    void listLastWeekContests()
      .then(({ winners }) => {
        if (!cancelled) setLastWeek(winners);
      })
      .catch(() => {
        if (!cancelled) setLastWeek([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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

  async function onRegister() {
    if (!sessionToken) {
      setError('Sign in from the lobby first');
      return;
    }
    setBusy(true);
    try {
      const { contest: c, chipBalance } = await registerContest(contestId, { sessionToken, silent: true });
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
      const { contest: c, chipBalance } = await unregisterContest(contestId, { sessionToken, silent: true });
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
      const { contest: c } = await startContest(contestId, { sessionToken, silent: true });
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
      const result = await inviteContestFriends(contestId, inviteFriendIds, { sessionToken, silent: true });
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

  function onInvite() {
    if (!sessionToken) {
      setGateOpen(true);
      return;
    }
    if (isHost) {
      setInviteOpen(true);
      return;
    }
    const url = `${window.location.origin}/contest/${contestId}`;
    void shareOrCopy({
      url,
      title: contest?.name ?? 'Contest',
      text: `Join ${contest?.name ?? 'this contest'} on POKR`,
    }).then((result) => {
      if (result === 'copied') toast.success('Link copied');
    });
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
    return <PageSkeleton variant="hero" label="Loading contest…" />;
  }

  const hostName = contest.entrants.find((entrant) => entrant.userId === contest.hostUserId)?.name ?? 'the host';
  const seatsLabel = `${contest.entrants.length}/${contest.fieldSize}`;
  const paid = contest.entryFee > 0;

  return (
    <div className="lobby-fade-up w-full">
      <ContestDetailHero
        contest={contest}
        hostName={hostName}
        isHost={Boolean(isHost)}
        isRegistered={Boolean(isRegistered)}
        busy={busy}
        now={now}
        onRegister={() => (sessionToken ? setRegisterOpen(true) : setGateOpen(true))}
        onUnregister={() => void onUnregister()}
        onStart={() => void onStart()}
        onInvite={onInvite}
      />


      <div
        role="tablist"
        aria-label="Contest sections"
        className="mt-5 flex flex-nowrap items-center gap-1.5 overflow-x-auto"
      >
        {(
          [
            { id: 'overview', label: 'Overview', mobile: 'Overview' },
            { id: 'players', label: `Players · ${seatsLabel}`, mobile: 'Players' },
            { id: 'rules', label: 'Rules', mobile: 'Rules' },
            { id: 'results', label: 'Results', mobile: 'Results' },
          ] as const
        ).map((tab) => {
          const selected = panel === tab.id;
          return (
            <Button
              variant={selected ? 'filterSelected' : 'filter'}
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setPanel(tab.id)}
              className="h-auto shrink-0 px-3.5 py-1.5"
            >
              <span className="md:hidden">{tab.mobile}</span>
              <span className="hidden md:inline">{tab.label}</span>
            </Button>
          );
        })}
      </div>

      {panel === 'overview' ? (
        <div className="mt-4 flex flex-col gap-4">
          <ContestMobileAbout contest={contest} />
          <div className="hidden gap-4 md:grid md:grid-cols-2 lg:grid-cols-3">
            <ContestAboutCard contest={contest} hostName={hostName} />
            <ContestPrizeTable contest={contest} />
            <ContestWhoIsIn contest={contest} userId={userId} />
          </div>
          <div className="flex flex-col gap-4 md:hidden">
            <ContestPrizeTable contest={contest} />
            <ContestWhoIsIn contest={contest} userId={userId} />
          </div>
          <ContestLastWeekWinners winners={lastWeek} />
        </div>
      ) : null}

      {panel === 'players' ? (
        <section className="surface-card mt-4 p-5">
          <h2 className="font-display text-lg font-bold text-[#1E0536]">Players · {seatsLabel}</h2>
          {contest.entrants.length === 0 && (contest.pendingInvites?.length ?? 0) === 0 ? (
            <p className="mt-3 text-sm text-muted">No one registered yet.</p>
          ) : (
            <ul className="mt-3">
              {contest.entrants.map((entrant) => (
                <li key={entrant.userId} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                  <PlayerAvatar userId={entrant.userId} size={36} />
                  <span className="min-w-0 flex-1 truncate font-semibold text-[#1E0536]">
                    {entrant.userId === userId ? 'You' : entrant.name}
                    {entrant.userId === contest.hostUserId ? <span className="ml-2 text-xs font-bold text-muted">Host</span> : null}
                  </span>
                </li>
              ))}
              {(contest.pendingInvites ?? []).map((invite) => (
                <li key={invite.userId} className="flex items-center gap-3 border-t border-line py-3 text-muted">
                  <PlayerAvatar userId={invite.userId} size={36} />
                  <span className="flex-1">{invite.name}</span>
                  <span className="text-xs font-bold">Invited</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {panel === 'rules' ? (
        <section className="surface-card mt-4 p-5 text-sm text-muted">
          <h2 className="font-display text-lg font-bold text-[#1E0536]">Rules</h2>
          <ul className="mt-3 space-y-2">
            <li>{modeDescription(contest)}</li>
            <li>Action time is {Math.round(contest.turnTimeMs / 1000)} seconds.</li>
            <li>{paid ? 'Unregister before the host starts and the buy-in is refunded.' : 'No chip entry on this contest.'}</li>
            <li>{PAYOUT_LADDER_COPY}</li>
            <li>Cancelled contests pay nothing.</li>
          </ul>
        </section>
      ) : null}

      {panel === 'results' ? (
        <div className="mt-4">
          {contest.status === 'registering' ? (
            <section className="surface-card p-5">
              <h2 className="font-display text-lg font-bold text-[#1E0536]">Results</h2>
              <p className="mt-2 text-sm text-muted">Results show after the contest starts.</p>
            </section>
          ) : (
            <ContestResults contest={contest} hands={hands} userId={userId} signedIn={Boolean(sessionToken)} />
          )}
        </div>
      ) : null}

      {inviteOpen && contest.status === 'registering' && isHost && sessionToken ? (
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
      ) : null}

      {registerOpen ? (
        <Modal
          open={registerOpen}
          onClose={() => setRegisterOpen(false)}
          labelledBy="register-title"
          size="md"
          overlayClassName="lobby-paper"
          panelClassName="surface-card"
          contentClassName="p-5"
        >
            <h2 id="register-title" className="font-display text-xl font-bold text-[#1E0536]">Register for {contest.name}</h2>
            <p className="mt-2 text-sm text-muted">
              {paid
                ? `${formatMoneyLabel(contest.entryFee)} chips are taken when you register. Unregister before the host starts and the entry is refunded. Leaving after start does not refund. ${PAYOUT_LADDER_COPY}`
                : `No chip entry on this contest. ${PAYOUT_LADDER_COPY}`}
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
        </Modal>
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
