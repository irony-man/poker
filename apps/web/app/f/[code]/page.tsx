'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PageSkeleton } from '@/components/skeleton';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import {
  fetchPublicProfile,
  listFriends,
  listPublicTables,
  redeemFriendLink,
  resolveFriendLink,
  type FriendLinkOwner,
  type FriendLinkRedeemResult,
  type PublicTableSummary,
} from '@/lib/api';
import { authHref } from '@/lib/authRedirect';
import { readStoredSession } from '@/lib/session';
import { useSession } from '@/lib/store';

type JoinTarget =
  | { kind: 'friend'; name: string; tableId: string; tableName: string; avatarId: number; avatarUrl: string | null }
  | { kind: 'public'; table: PublicTableSummary };

type State =
  | { kind: 'loading' }
  | { kind: 'invalid' }
  | { kind: 'signed_out'; owner: FriendLinkOwner }
  | { kind: 'prompt'; owner: FriendLinkOwner }
  | { kind: 'own'; owner: FriendLinkOwner }
  | { kind: 'redeemed'; owner: FriendLinkOwner; result: FriendLinkRedeemResult }
  | { kind: 'declined'; owner: FriendLinkOwner }
  | { kind: 'error'; owner: FriendLinkOwner | null; message: string };

function resultCopy(result: FriendLinkRedeemResult, name: string): { title: string; body: string } {
  if (result === 'already_friends') {
    return { title: 'You are already friends', body: `${name} is already on your friends list.` };
  }
  return {
    title: `You and ${name} are now friends`,
    body: 'Challenge them to a table or add them to a group from your Friends page.',
  };
}

function currentToken(storeToken: string | null): string | null {
  return storeToken ?? readStoredSession()?.sessionToken ?? null;
}

export default function FriendLinkPage() {
  const params = useParams<{ code: string }>();
  const code = String(params?.code ?? '');
  const storeToken = useSession((s) => s.sessionToken);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [accepting, setAccepting] = useState(false);
  const [join, setJoin] = useState<JoinTarget | null>(null);

  useEffect(() => {
    if (!code) {
      setState({ kind: 'invalid' });
      return;
    }
    let cancelled = false;
    const sessionToken = currentToken(storeToken);
    resolveFriendLink(code, sessionToken)
      .then((data) => {
        if (cancelled) return;
        if (!data) {
          setState({ kind: 'invalid' });
          return;
        }
        const { owner, relationship } = data;
        if (!sessionToken) setState({ kind: 'signed_out', owner });
        else if (relationship === 'self') setState({ kind: 'own', owner });
        else if (relationship === 'friends') {
          setState({ kind: 'redeemed', owner, result: 'already_friends' });
        } else setState({ kind: 'prompt', owner });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setState({
          kind: 'error',
          owner: null,
          message: err instanceof Error ? err.message : 'Could not load this invite',
        });
      });
    return () => {
      cancelled = true;
    };
  }, [code, storeToken]);

  useEffect(() => {
    let cancelled = false;
    const sessionToken = currentToken(storeToken);
    const owner = 'owner' in state ? state.owner : null;

    async function loadJoin() {
      try {
        if (sessionToken && owner && state.kind !== 'own') {
          const friends = await listFriends({ sessionToken, silent: true });
          const seated = friends.friends.find((friend) => friend.playing && !friend.playing.isPrivate);
          if (seated?.playing) {
            if (!cancelled) {
              setJoin({
                kind: 'friend',
                name: seated.name,
                tableId: seated.playing.tableId,
                tableName: seated.playing.name,
                avatarId: seated.avatarId,
                avatarUrl: seated.avatarUrl ?? null,
              });
            }
            return;
          }
          const profile = await fetchPublicProfile(owner.username, sessionToken).catch(() => null);
          if (profile?.playing && !profile.playing.isPrivate) {
            if (!cancelled) {
              setJoin({
                kind: 'friend',
                name: owner.name,
                tableId: profile.playing.tableId,
                tableName: profile.playing.name,
                avatarId: owner.avatarId,
                avatarUrl: owner.avatarUrl,
              });
            }
            return;
          }
        }
        const tables = await listPublicTables({ silent: true });
        const open = [...(tables.tables ?? [])]
          .filter((row) => row.seatedCount < row.maxSeats)
          .sort((a, b) => b.seatedCount - a.seatedCount)[0];
        if (!cancelled) setJoin(open ? { kind: 'public', table: open } : null);
      } catch {
        if (!cancelled) setJoin(null);
      }
    }

    if (state.kind === 'loading' || state.kind === 'invalid') return;
    void loadJoin();
    return () => {
      cancelled = true;
    };
  }, [state, storeToken]);

  async function accept(owner: FriendLinkOwner) {
    const sessionToken = currentToken(storeToken);
    if (!sessionToken || accepting) return;
    setAccepting(true);
    try {
      const { result } = await redeemFriendLink(code, { sessionToken, silent: true });
      setState({ kind: 'redeemed', owner, result });
    } catch (err) {
      setState({
        kind: 'error',
        owner,
        message: err instanceof Error ? err.message : 'Could not accept this invite',
      });
    } finally {
      setAccepting(false);
    }
  }

  const returnTo = `/f/${encodeURIComponent(code)}`;
  const owner = 'owner' in state ? state.owner : null;

  return (
    <div className="mx-auto grid w-full max-w-5xl items-center gap-8 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(16rem,0.9fr)]">
      <div>
        {state.kind === 'loading' ? (
          <PageSkeleton variant="compact" label="Loading invite…" />
        ) : (
          <>
            <div className="flex items-start gap-4">
              {owner ? (
                <PlayerAvatar
                  userId={owner.userId}
                  avatarId={owner.avatarId}
                  avatarUrl={owner.avatarUrl}
                  size="xl"
                  ring="gold"
                  title={owner.name}
                />
              ) : null}
              <p className="rounded-2xl bg-white px-4 py-3 text-sm text-primary shadow-elev-sm">
                “Come play with us on Pokr!”
              </p>
            </div>
            {state.kind === 'invalid' ? (
              <>
                <h1 className="mt-6 font-display text-[40px] font-bold leading-none text-primary">
                  This invite isn&apos;t valid
                </h1>
                <p className="mt-3 text-muted">Ask your friend to send their link again.</p>
                <Button href="/" variant="gold" className="mt-6 min-h-11">
                  Go to Pokr
                </Button>
              </>
            ) : null}

            {state.kind === 'signed_out' ? (
              <>
                <h1 className="mt-6 font-display text-[40px] font-bold leading-[0.98] text-primary">
                  {state.owner.name} wants to be friends on Pokr
                </h1>
                <p className="mt-3 max-w-md text-muted">
                  Join free to add {state.owner.name}, sit at their tables and challenge them heads-up.
                  Play money only · 18+.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button href={authHref('sign-up', returnTo)} variant="gold" className="min-h-11 px-5">
                    Join free & add {state.owner.name.split(' ')[0]}
                  </Button>
                  <Button href={authHref('sign-in', returnTo)} variant="ghost" className="min-h-11 px-5">
                    Sign in
                  </Button>
                </div>
              </>
            ) : null}

            {state.kind === 'prompt' ? (
              <>
                <h1 className="mt-6 font-display text-[40px] font-bold leading-[0.98] text-primary">
                  {state.owner.name} wants to be friends on Pokr
                </h1>
                <p className="mt-3 max-w-md text-muted">
                  Accept to add {state.owner.name} so you can challenge each other and share tables.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <Button
                    type="button"
                    variant="gold"
                    disabled={accepting}
                    onClick={() => void accept(state.owner)}
                    className="min-h-11 px-5"
                  >
                    {accepting ? 'Accepting…' : `Add ${state.owner.name.split(' ')[0]}`}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={accepting}
                    onClick={() => setState({ kind: 'declined', owner: state.owner })}
                    className="min-h-11 px-5"
                  >
                    Decline
                  </Button>
                </div>
              </>
            ) : null}

            {state.kind === 'own' ? (
              <>
                <h1 className="mt-6 font-display text-[40px] font-bold text-primary">This is your own friend link</h1>
                <p className="mt-3 text-muted">Share it with friends. When they open it and accept, you become friends.</p>
                <Button href="/friends" variant="gold" className="mt-6 min-h-11">
                  Go to Friends
                </Button>
              </>
            ) : null}

            {state.kind === 'redeemed' ? (
              <>
                <h1 className="mt-2 font-display text-[36px] font-bold text-primary">
                  {resultCopy(state.result, state.owner.name).title}
                </h1>
                <p className="mt-3 text-muted">{resultCopy(state.result, state.owner.name).body}</p>
                <Button href="/friends" variant="gold" className="mt-6 min-h-11">
                  Go to Friends
                </Button>
              </>
            ) : null}

            {state.kind === 'declined' ? (
              <>
                <h1 className="mt-2 font-display text-[36px] font-bold text-primary">Invite declined</h1>
                <p className="mt-3 text-muted">Nothing was sent to {state.owner.name}.</p>
                <Button href="/friends" variant="gold" className="mt-6 min-h-11">
                  Go to Friends
                </Button>
              </>
            ) : null}

            {state.kind === 'error' ? (
              <>
                <Notice tone="danger" role="alert" title={state.message} className="mt-4" />
                <Button href="/friends" variant="gold" className="mt-6 min-h-11">
                  Go to Friends
                </Button>
              </>
            ) : null}

            {join ? (
              <div className="mt-6 flex items-center gap-3 rounded-2xl border border-line bg-white px-3 py-3 shadow-elev-sm">
                {join.kind === 'friend' ? (
                  <PlayerAvatar avatarId={join.avatarId} avatarUrl={join.avatarUrl} size="md" />
                ) : (
                  <PlayerAvatar
                    avatarId={join.table.players?.[0]?.avatarId ?? 0}
                    avatarUrl={join.table.players?.[0]?.avatarUrl}
                    size="md"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-primary">
                    {join.kind === 'friend'
                      ? `${join.name} is at ${join.tableName}`
                      : `${join.table.players?.[0]?.name ?? 'A table'} is at ${join.table.name}`}
                  </span>
                  <span className="block text-sm text-muted">
                    {join.kind === 'friend'
                      ? 'Live table · join them now'
                      : `${join.table.seatedCount} of ${join.table.maxSeats} seats · blinds ${join.table.config.smallBlind}/${join.table.config.bigBlind}`}
                  </span>
                </span>
                <Button
                  href={
                    join.kind === 'friend'
                      ? `/table/${join.tableId}`
                      : `/table/${join.table.tableId}?invite=${encodeURIComponent(join.table.inviteCode)}`
                  }
                  variant="gold"
                  size="sm"
                  className="min-h-10 px-4"
                >
                  Join
                </Button>
              </div>
            ) : null}
          </>
        )}
      </div>
      <div className="order-first flex justify-center lg:order-none" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/art/art-friends.webp" alt="" className="max-h-[280px] object-contain lg:max-h-[380px]" />
      </div>
    </div>
  );
}
