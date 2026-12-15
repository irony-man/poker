'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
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
import { ArtHero, ArtHeroEyebrow } from '@/components/ArtHero';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Card, Table, Tabs } from '@/components/ui';
import { ContestResults } from '@/features/contests/ContestResults';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import { LoadingScreen } from '@/components/LoadingScreen';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { StatusChip } from '@/components/ui/StatusChip';
import { enterMobileFullscreen } from '@/lib/mobileFullscreen';
import { contestModeLabel } from '@/lib/contestLabels';
import { formatMoneyLabel } from '@/lib/currency';
import { clearStayOnContest, shouldStayOnContest } from '@/lib/contestStay';
import { readStoredSession } from '@/lib/session';
import { canNativeShare, shareOrCopy } from '@/lib/share';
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
  const [panel, setPanel] = useState<'overview' | 'players' | 'rules'>('overview');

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

  const hostName = contest.entrants.find((entrant) => entrant.userId === contest.hostUserId)?.name ?? 'the host';
  const seatsLabel = `${contest.entrants.length}/${contest.fieldSize}`;
  const blinds = contest.blinds
    ? `${contest.blinds.smallBlind}/${contest.blinds.bigBlind}`
    : `${contest.smallBlind}/${contest.bigBlind}`;
  const paid = contest.entryFee > 0;
  const handMeta =
    contest.mode === 'rounds' && contest.handLimit
      ? ` · hand ${Math.min(contest.handsPlayed, contest.handLimit)}/${contest.handLimit}`
      : '';

  return (
    <div className="lobby-fade-up w-full">
      <ArtHero
        art="/art/art-leaderboard.webp"
        tone="dark"
        height={320}
        className="lobby-art-bleed mb-5"
        artAlt="Contest leaderboard podium"
      >
        <ArtHeroEyebrow onDark>Contest</ArtHeroEyebrow>
        <p className="mt-2 text-xs text-on-chrome/70">
          <Link href="/contests" className="font-semibold text-brass">
            Contests
          </Link>
          <span aria-hidden> › </span>
          <span>{contest.name}</span>
        </p>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-[32px] font-bold tracking-tight text-on-chrome md:text-[40px]">
                {contest.name}
              </h1>
              <span className="rounded-full bg-on-chrome/15 px-2 py-0.5 text-[11px] font-bold text-on-chrome">
                {contest.isPrivate ? 'Private' : 'Public'}
              </span>
            </div>
            <p className="mt-2 text-sm text-on-chrome/75">
              Hosted by {hostName} · {contestModeLabel(contest.mode)} · {contest.fieldSize}-max · {blinds}
              {handMeta}
            </p>
          </div>
          {isHost ? (
            <Button href="/contests/manage" variant="ghost" className="h-11 !border-on-chrome/30 !text-on-chrome">
              Manage
            </Button>
          ) : null}
        </div>
      </ArtHero>

      {error && (
        <StatusChip tone="danger" role="alert" className="mt-4 text-xs">
          {error}
        </StatusChip>
      )}

      {contest.status === 'registering' ? (
      <>
      <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="flex min-w-0 flex-col gap-4">
          <Tabs
            label="Contest sections"
            variant="underline"
            idPrefix="contest-detail-tab"
            selected={panel}
            onSelect={setPanel}
            options={[
              { id: 'overview', label: 'Overview' },
              { id: 'players', label: `Players · ${contest.entrants.length}` },
              { id: 'rules', label: 'Rules' },
            ]}
          />

          {panel === 'overview' ? (
            <>
              <section className="surface-card p-5">
                <h2 className="font-display text-lg font-bold text-primary">About</h2>
                <p className="mt-2 text-sm text-muted">{modeDescription(contest)} Code {contest.inviteCode}.</p>
              </section>
              <div className="grid gap-4 lg:grid-cols-2">
                <Card as="section" variant="surface" className="p-5">
                  <h2 className="font-display text-lg font-bold text-primary">Prize structure</h2>
                  <p className="mt-1 text-xs text-muted">Winner takes the pot. There is no split.</p>
                  <Table framed={false} className="mt-3">
                    <thead className="text-left text-[11px] uppercase tracking-wide text-caption">
                      <tr><th className="py-2">Place</th><th>Chips</th><th>Whuffies</th></tr>
                    </thead>
                    <tbody>
                      <tr className="border-t border-line">
                        <td className="py-2 font-bold">1st</td>
                        <td>{formatMoneyLabel(contest.prizePool)}</td>
                        <td className="text-brass">+1</td>
                      </tr>
                      <tr className="border-t border-line">
                        <td className="py-2">Every finisher</td>
                        <td>—</td>
                        <td className="text-brass">+1</td>
                      </tr>
                    </tbody>
                  </Table>
                </Card>
                <Card as="section" variant="surface" className="p-5">
                  <h2 className="font-display text-lg font-bold text-primary">Blind level</h2>
                  <p className="mt-1 text-xs text-muted">Blinds stay at this level for the whole contest.</p>
                  <Table framed={false} className="mt-3">
                    <thead className="text-left text-[11px] uppercase tracking-wide text-caption">
                      <tr><th className="py-2">Level</th><th>Blinds</th><th>Length</th></tr>
                    </thead>
                    <tbody>
                      <tr className="border-t border-line">
                        <td className="py-2 font-bold">1</td>
                        <td>{blinds}</td>
                        <td>Until it ends</td>
                      </tr>
                    </tbody>
                  </Table>
                </Card>
              </div>
            </>
          ) : null}

          {panel === 'players' ? (
            <section className="surface-card p-5">
              <h2 className="font-display text-lg font-bold text-primary">Players · {seatsLabel}</h2>
              {contest.entrants.length === 0 && (contest.pendingInvites?.length ?? 0) === 0 ? (
                <p className="mt-3 text-sm text-muted">No one registered yet.</p>
              ) : (
                <ul className="mt-3">
                  {contest.entrants.map((entrant) => (
                    <li key={entrant.userId} className="flex items-center gap-3 border-t border-line py-3 first:border-t-0">
                      <PlayerAvatar userId={entrant.userId} size={36} />
                      <span className="min-w-0 flex-1 truncate font-semibold text-primary">
                        {entrant.name}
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
            <section className="surface-card p-5 text-sm text-muted">
              <h2 className="font-display text-lg font-bold text-primary">Rules</h2>
              <ul className="mt-3 space-y-2">
                <li>{modeDescription(contest)}</li>
                <li>Action time is {Math.round(contest.turnTimeMs / 1000)} seconds.</li>
                <li>{paid ? 'Unregister before the host starts and the buy-in is refunded.' : 'No chip entry on this contest.'}</li>
                <li>Winner takes the pot. Every finisher earns 1 Whuffie. Cancelled contests pay nothing.</li>
              </ul>
            </section>
          ) : null}
        </div>

        <aside className="surface-card p-5">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold uppercase tracking-wide text-caption">{statusLabel(contest.status)}</p>
            <span className="rounded-full bg-raised px-2 py-0.5 text-[11px] font-bold text-muted">{contest.status === 'registering' ? 'Open' : statusLabel(contest.status)}</span>
          </div>
          <dl className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Buy-in</dt><dd className="font-bold text-primary">{paid ? formatMoneyLabel(contest.entryFee) : 'Free'}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Starting stack</dt><dd className="font-bold text-primary">{formatMoneyLabel(contest.startingStack)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Prize pool</dt><dd className="font-bold text-primary">{formatMoneyLabel(contest.prizePool)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Players</dt><dd className="font-bold text-primary">{seatsLabel}</dd></div>
          </dl>
          <div className="mt-4 flex flex-col gap-2">
            {isRegistered && contest.status === 'registering' ? (
              <p className="rounded-xl bg-brand-soft px-3 py-2 text-sm font-semibold text-primary">You&apos;re registered{paid ? ` · ${formatMoneyLabel(contest.entryFee)} held` : ''}</p>
            ) : null}
            {contest.status === 'registering' && !isRegistered ? (
              <Button type="button" disabled={busy} onClick={() => (sessionToken ? setRegisterOpen(true) : setGateOpen(true))}>
                {paid ? `Register · ${formatMoneyLabel(contest.entryFee)}` : 'Register'}
              </Button>
            ) : null}
            {contest.status === 'registering' && isRegistered && !isHost ? (
              <Button type="button" variant="ghost" disabled={busy} onClick={() => void onUnregister()}>Unregister · chips back</Button>
            ) : null}
            {contest.status === 'registering' && isHost ? (
              <Button type="button" disabled={busy} onClick={() => void onStart()}>Start now</Button>
            ) : null}
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                const url = `${window.location.origin}/contest/${contest.id}`;
                void shareOrCopy({
                  url,
                  title: contest.name,
                  text: `Join ${contest.name} on POKR`,
                }).then((result) => {
                  if (result === 'copied') toast.success('Link copied');
                });
              }}
            >
              {canNativeShare() ? 'Share link' : 'Copy share link'}
            </Button>
          </div>
        </aside>
      </div>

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

      </>
      ) : (
        <div className="mt-5">
          <ContestResults contest={contest} hands={hands} userId={userId} signedIn={Boolean(sessionToken)} />
        </div>
      )}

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
