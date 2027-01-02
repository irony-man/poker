'use client';

import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useConfirm } from '@/components/ConfirmPopover';
import { ChipsImage, CurrencyIcon, MoneyAmount } from '@/components/CurrencyIcon';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { MilestoneBadge } from '@/components/MilestoneBadge';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { AnchoredMenu } from '@/components/ui/AnchoredMenu';
import { Button } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/StatusChip';
import { Tabs } from '@/components/ui/Tabs';
import { Typography } from '@/components/ui/Typography';
import { ChallengeDialog } from '@/features/profile/ChallengeDialog';
import { GiftWhuffiesDialog } from '@/features/profile/GiftWhuffiesDialog';
import { ProfileFriends } from '@/features/profile/ProfileFriends';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import { TablesTogether } from '@/features/profile/TablesTogether';
import { TrophyBadgeImg } from '@/features/profile/TrophyBadgeImg';
import { TrophyShelf } from '@/features/profile/TrophyShelf';
import { authHref } from '@/lib/authRedirect';
import {
  cancelFriendChallenge,
  cancelFriendRequest,
  fetchPublicProfile,
  fetchPublicTrophies,
  removeFriend,
  respondFriendRequest,
  sendFriendRequest,
  type PublicProfile,
  type TrophyRow,
} from '@/lib/api';
import { publicProfileHref } from '@/lib/publicProfile';
import { readStoredSession } from '@/lib/session';
import { canNativeShare, shareOrCopy } from '@/lib/share';
import { useSession } from '@/lib/store';
import { useLobbySession } from '@/lib/useLobbySession';

type Gate = { title: string; summary?: string } | null;

function PublicProfilePageInner() {
  const confirm = useConfirm();
  const params = useParams<{ username: string }>();
  const router = useRouter();
  const rawParam = typeof params.username === 'string' ? params.username : '';
  const usernameParam = decodeURIComponent(rawParam);
  const { authReady, signedIn } = useLobbySession();
  const sessionToken = useSession((s) => s.sessionToken);
  const token = sessionToken ?? readStoredSession()?.sessionToken ?? null;
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [trophies, setTrophies] = useState<TrophyRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [gate, setGate] = useState<Gate>(null);
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<'overview' | 'friends' | 'trophies' | 'tables'>('overview');

  const returnPath = usernameParam ? publicProfileHref(usernameParam) : '/';

  const load = useCallback(async () => {
    if (!usernameParam) {
      setProfile(null);
      setError('User not found');
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const data = await fetchPublicProfile(usernameParam, token);
      setProfile(data);
      if (data.relationship === 'self') router.replace('/profile');
      const shelf = await fetchPublicTrophies(data.username, token).catch(() => ({ trophies: [] }));
      setTrophies(shelf.trophies ?? []);
    } catch (err) {
      setProfile(null);
      setTrophies([]);
      setError(err instanceof Error ? err.message : 'Could not load profile');
    } finally {
      setLoading(false);
    }
  }, [usernameParam, token, router]);

  useEffect(() => {
    if (!authReady) return;
    void load();
  }, [authReady, load]);

  const requireSignIn = (title: string, summary?: string) => {
    if (signedIn && token) return false;
    setGate({ title, summary });
    return true;
  };

  const onAddFriend = async () => {
    if (!token || !profile || busy) return;
    if (requireSignIn('Sign in to add friend', `Add ${profile.username} and see tables you've shared.`)) return;
    setBusy(true);
    setError(null);
    try {
      const sent = await sendFriendRequest(profile.id, { sessionToken: token, silent: true });
      setProfile((prev) =>
        prev ? { ...prev, relationship: 'outgoing', outgoingRequestId: sent.request.id } : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send request');
    } finally {
      setBusy(false);
    }
  };

  const onCancelRequest = async () => {
    if (!token || !profile?.outgoingRequestId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await cancelFriendRequest(profile.outgoingRequestId, { sessionToken: token, silent: true });
      setProfile((prev) => (prev ? { ...prev, relationship: 'none', outgoingRequestId: undefined } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel request');
    } finally {
      setBusy(false);
    }
  };

  const onRespond = async (accept: boolean) => {
    if (!token || !profile?.incomingRequestId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await respondFriendRequest(profile.incomingRequestId, accept, { sessionToken: token, silent: true });
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              relationship: accept ? 'friends' : 'none',
              incomingRequestId: undefined,
              friendCount: accept ? prev.friendCount + 1 : prev.friendCount,
            }
          : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update request');
    } finally {
      setBusy(false);
    }
  };

  const onUnfriend = async () => {
    if (!token || !profile || busy) return;
    setMenuOpen(false);
    const ok = await confirm({
      title: `Unfriend ${profile.username}?`,
      description: 'They will leave your friends list. You can add them again later.',
      confirmLabel: 'Unfriend',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    setError(null);
    try {
      await removeFriend(profile.id, { sessionToken: token, silent: true });
      setProfile((prev) =>
        prev
          ? { ...prev, relationship: 'none', friendCount: Math.max(0, prev.friendCount - 1) }
          : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove friend');
    } finally {
      setBusy(false);
    }
  };

  const onCancelChallenge = async () => {
    if (!token || !profile?.outgoingChallengeId || busy) return;
    setBusy(true);
    setError(null);
    try {
      await cancelFriendChallenge(profile.outgoingChallengeId, { sessionToken: token, silent: true });
      setProfile((prev) =>
        prev ? { ...prev, outgoingChallengeId: undefined, outgoingChallengeTableId: undefined } : prev,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel challenge');
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    const url = `${window.location.origin}${returnPath}`;
    const result = await shareOrCopy({
      url,
      title: profile ? `${profile.username} on POKR` : 'POKR profile',
      text: profile ? `Check out ${profile.username} on POKR` : undefined,
    });
    if (result === 'copied') {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } else if (result === 'failed') {
      setError('Could not share the profile link');
    }
    setMenuOpen(false);
  };

  if (!authReady || (loading && !profile && !error)) {
    return <PageSkeleton variant="profile" label="Loading profile…" />;
  }
  if (profile?.relationship === 'self') {
    return <PageSkeleton variant="profile" label="Opening your profile…" />;
  }

  const presence = profile?.playing
    ? `at ${profile.playing.name}`
    : profile?.online
      ? 'Online'
      : 'Offline';

  const bio = profile?.bio?.trim() || '';
  const city = profile?.city?.trim() || '';
  const joined = profile
    ? new Date(profile.createdAt).toLocaleDateString(undefined, { month: 'short', year: 'numeric' })
    : '';
  const earnedTrophies = trophies.filter((trophy) => trophy.earned);

  const hidden = !profile && Boolean(error);

  return (
    <LobbyPageShell
      signedIn={signedIn}
      requireAuth={false}
      error={error}
      breadcrumb={
        profile ? (
          <p className="mb-2 text-xs text-muted">
            <Button type="button" variant="text" className="h-auto px-0 py-0 text-xs font-semibold" onClick={() => router.push('/friends')}>
              Friends
            </Button>
            <span aria-hidden> › </span>
            {profile.username}
          </p>
        ) : null
      }
    >
      {profile ? (
        <div className="flex w-full flex-col gap-5">
          <section className="relative overflow-hidden rounded-[28px] bg-chrome text-on-chrome [--on-chrome:255_255_255]">
            <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between sm:p-7">
              <div className="flex min-w-0 items-start gap-4">
                <span className="relative shrink-0">
                  <PlayerAvatar
                    avatarId={profile.avatarId}
                    avatarUrl={profile.avatarUrl}
                    userId={profile.id}
                    size="2xl"
                    ring="gold"
                    title={profile.username}
                  />
                  {profile.online || profile.playing ? (
                    <span className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full border-2 border-[rgb(var(--bg-chrome))] bg-positive" />
                  ) : null}
                </span>
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <h1 className="truncate font-display text-3xl font-bold leading-none tracking-tight sm:text-[40px]">
                      {profile.username}
                    </h1>
                    <MilestoneBadge badgeId={profile.equippedBadgeId} tone="surface" />
                    {profile.relationship === 'friends' ? (
                      <span className="rounded-full bg-brass px-3 py-1 text-xs font-bold text-[#1E0536]">
                        Friends
                      </span>
                    ) : profile.relationship === 'incoming' ? (
                      <span className="rounded-full bg-brass/90 px-3 py-1 text-xs font-bold text-[#1E0536]">
                        Friend request
                      </span>
                    ) : null}
                  </div>
                  <p className="text-sm leading-5 text-on-chrome/75">
                    @{profile.username}
                    {city ? ` · ${city}` : ''}
                  </p>
                  {bio ? <p className="max-w-xl text-sm leading-5 text-on-chrome">{bio}</p> : null}
                  <p className="text-xs leading-4 text-on-chrome/70">
                    {[
                      joined ? `Joined ${joined}` : null,
                      `${profile.friendCount} ${profile.friendCount === 1 ? 'friend' : 'friends'}`,
                      `${profile.handsPlayed.toLocaleString('en-US')} hands`,
                      profile.weeklyRank != null ? `Rank #${profile.weeklyRank}` : null,
                      presence,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-start gap-2">
                {profile.playing && !profile.playing.isPrivate ? (
                  <Button href={`/table/${profile.playing.tableId}`} variant="gold">
                    Join {profile.username}&apos;s table
                  </Button>
                ) : null}
                <FriendActions
                  profile={profile}
                  signedIn={signedIn}
                  busy={busy}
                  menuOpen={menuOpen}
                  copied={copied}
                  onAdd={() => void onAddFriend()}
                  onCancelRequest={() => void onCancelRequest()}
                  onAccept={() => void onRespond(true)}
                  onDecline={() => void onRespond(false)}
                  onUnfriend={() => void onUnfriend()}
                  onCopy={() => void copyLink()}
                  onToggleMenu={() => setMenuOpen((open) => !open)}
                  onCloseMenu={() => setMenuOpen(false)}
                  onChallenge={() => {
                    if (requireSignIn('Sign in to challenge', `Heads-up with ${profile.username}. Play chips only.`)) return;
                    setChallengeOpen(true);
                  }}
                  onCancelChallenge={() => void onCancelChallenge()}
                  onMessage={() => {
                    if (requireSignIn('Sign in to message', `Chat with ${profile.username}.`)) return;
                    router.push(`/messages/${encodeURIComponent(profile.id)}`);
                  }}
                  onGift={() => {
                    if (requireSignIn('Sign in to gift Whuffies', `Send Whuffies to ${profile.username}.`)) return;
                    setGiftOpen(true);
                  }}
                  onSignIn={() => setGate({ title: 'Sign in to add friend' })}
                />
              </div>
            </div>
            <div className="px-5 sm:px-7">
              <Tabs
                label="Profile sections"
                variant="underlineChrome"
                idPrefix="public-profile-tab"
                selected={tab}
                onSelect={setTab}
                options={[
                  { id: 'overview', label: 'Overview' },
                  { id: 'friends', label: 'Friends' },
                  { id: 'trophies', label: 'Trophies' },
                  { id: 'tables', label: 'Tables' },
                ]}
              />
            </div>
          </section>

          {!signedIn ? (
            <div className="surface-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-primary">
                You&apos;re viewing {profile.username}&apos;s public profile. Sign in to add friends, challenge, and see tables you&apos;ve shared.
              </p>
              <div className="flex shrink-0 gap-2">
                <Button href={authHref('sign-up', returnPath)}>Join free</Button>
                <Button variant="ghost" href={authHref('sign-in', returnPath)}>
                  Sign in
                </Button>
              </div>
            </div>
          ) : null}

          {tab === 'overview' ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
              <Stat
                label="Chips"
                value={
                  <MoneyAmount
                    amount={profile.chipBalance}
                    showChips
                    chipsClassName="!h-6 sm:!h-7"
                    className="font-display text-xl font-bold"
                  />
                }
              />
              <Stat
                label="Whuffies"
                value={
                  <span className="inline-flex items-center gap-1 font-display text-xl font-bold">
                    <CurrencyIcon size="em" />
                    {profile.whuffieBalance.toLocaleString('en-US')}
                  </span>
                }
              />
              <Stat
                label="Rating"
                value={
                  <span className="inline-flex flex-wrap items-baseline gap-x-1.5 font-display text-xl font-bold">
                    {profile.rating ? profile.rating.value.toLocaleString('en-US') : '—'}
                    {profile.rating?.provisional ? (
                      <span className="text-xs font-semibold text-muted">Provisional</span>
                    ) : null}
                  </span>
                }
              />
              <Stat
                label="Hands played"
                value={<span className="font-display text-xl font-bold">{profile.handsPlayed.toLocaleString('en-US')}</span>}
              />
              <Stat
                label="Weekly rank"
                value={
                  <span className="font-display text-xl font-bold">
                    {profile.weeklyRank != null ? `#${profile.weeklyRank}` : '—'}
                  </span>
                }
              />
            </div>
          ) : null}

          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_16.5rem]">
            <div className="flex min-w-0 flex-col gap-5">
              {tab === 'friends' ? (
                <ProfileFriends
                  username={profile.username}
                  friendCount={profile.friendCount}
                  sessionToken={token}
                />
              ) : null}

              {tab === 'trophies' ? (
                <section className="surface-card p-4 sm:p-5">
                  <Typography as="h2" variant="heading" color="primary">
                    Trophies ({earnedTrophies.length})
                  </Typography>
                  <TrophyShelf
                    layout="tiles"
                    trophies={trophies}
                    emptyLabel={`No trophies earned by ${profile.username} yet.`}
                  />
                </section>
              ) : null}

              {tab === 'overview' ? (
                signedIn && token ? (
                  <TablesTogether
                    mode="together"
                    username={profile.username}
                    userId={profile.id}
                    sessionToken={token}
                    onChallenge={profile.relationship === 'friends' ? () => setChallengeOpen(true) : undefined}
                  />
                ) : (
                  <section className="surface-card p-5">
                    <h2 className="font-display text-xl font-bold text-primary">Sign in to see tables together</h2>
                    <p className="mt-2 max-w-xl text-sm text-muted">
                      Tables you&apos;ve shared with {profile.username}, with hands and Analyze, show up here once you&apos;re signed in.
                    </p>
                    <Button className="mt-4" href={authHref('sign-in', returnPath)}>
                      Sign in
                    </Button>
                    {profile.playing && !profile.playing.isPrivate ? (
                      <div className="mt-4 rounded-2xl border border-line bg-raised p-4">
                        <p className="text-sm font-semibold text-primary">Sign in to sit down</p>
                        <p className="mt-1 text-sm text-muted">
                          {profile.username} is at {profile.playing.name}. After you sign in you can open that table.
                        </p>
                        <Button className="mt-3" href={authHref('sign-in', `/table/${profile.playing.tableId}`)}>
                          {profile.playing.name}
                        </Button>
                      </div>
                    ) : null}
                  </section>
                )
              ) : null}

              {tab === 'tables' ? (
                <TablesTogether
                  mode="player"
                  username={profile.username}
                  userId={profile.id}
                  sessionToken={token}
                />
              ) : null}
            </div>

            <aside className="flex flex-col gap-4">
              <section className="surface-card p-4">
                <Typography as="h2" variant="title" color="primary">
                  Trophies ({earnedTrophies.length})
                </Typography>
                {earnedTrophies.length === 0 ? (
                  <p className="mt-3 text-sm text-muted">No trophies yet.</p>
                ) : (
                  <ul className="mt-3 space-y-1.5">
                    {earnedTrophies.map((trophy) => (
                      <li key={trophy.id}>
                        <Button
                          type="button"
                          variant="text"
                          className="h-auto w-full justify-start px-0 py-0.5 text-left text-sm font-medium text-muted"
                          onClick={() => setTab('trophies')}
                        >
                          {trophy.title}
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              {earnedTrophies.length > 0 ? (
                <section className="surface-card p-4">
                  <Typography as="h2" variant="title" color="primary">
                    Showcase ({Math.min(3, earnedTrophies.length)})
                  </Typography>
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {earnedTrophies.slice(0, 3).map((trophy) => (
                      <li key={trophy.id}>
                        <TrophyBadgeImg
                          path={trophy.badgeImage}
                          alt={trophy.badgeAlt || trophy.title}
                          className="h-14 w-14 object-contain"
                        />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </aside>
          </div>
        </div>
      ) : hidden ? (
        <LobbyFeatured
          heading="Player not found"
          subtitle="No public profile matches that username. Hidden profiles stay unavailable."
        >
          <Button href="/" variant="ghost">
            Back to lobby
          </Button>
        </LobbyFeatured>
      ) : null}

      {profile && token ? (
        <ChallengeDialog
          open={challengeOpen}
          username={profile.username}
          friendUserId={profile.id}
          sessionToken={token}
          canSend={profile.relationship === 'friends'}
          onClose={() => setChallengeOpen(false)}
          onSent={(result) =>
            setProfile((prev) =>
              prev
                ? {
                    ...prev,
                    outgoingChallengeId: result.challengeId,
                    outgoingChallengeTableId: result.tableId,
                  }
                : prev,
            )
          }
        />
      ) : null}
      {profile && token ? (
        <GiftWhuffiesDialog
          open={giftOpen}
          username={profile.username}
          sessionToken={token}
          onClose={() => setGiftOpen(false)}
          onSent={(result) =>
            setProfile((prev) => (prev ? { ...prev, whuffieBalance: result.recipientBalance } : prev))
          }
        />
      ) : null}
      <ProfileSignInGate
        open={gate != null}
        title={gate?.title ?? 'Sign in'}
        summary={gate?.summary}
        returnTo={returnPath}
        onClose={() => setGate(null)}
      />
    </LobbyPageShell>
  );
}

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="surface-card min-w-0 p-4">
      <div className="text-primary">{value}</div>
      <p className="mt-1 inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide text-caption">
        {label === 'Chips' ? <ChipsImage className="!h-3.5" /> : null}
        {label === 'Whuffies' ? <CurrencyIcon size={12} /> : null}
        {label}
      </p>
    </div>
  );
}

function FriendActions({
  profile,
  signedIn,
  busy,
  menuOpen,
  copied,
  onAdd,
  onCancelRequest,
  onAccept,
  onDecline,
  onUnfriend,
  onCopy,
  onToggleMenu,
  onCloseMenu,
  onChallenge,
  onCancelChallenge,
  onMessage,
  onGift,
  onSignIn,
}: {
  profile: PublicProfile;
  signedIn: boolean;
  busy: boolean;
  menuOpen: boolean;
  copied: boolean;
  onAdd: () => void;
  onCancelRequest: () => void;
  onAccept: () => void;
  onDecline: () => void;
  onUnfriend: () => void;
  onCopy: () => void;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onChallenge: () => void;
  onCancelChallenge: () => void;
  onMessage: () => void;
  onGift: () => void;
  onSignIn: () => void;
}) {
  const friendsTriggerRef = useRef<HTMLButtonElement>(null);

  if (!signedIn) {
    return (
      <>
        <Button type="button" variant="ghostOnChrome" onClick={onSignIn}>
          Add friend
        </Button>
        <Button type="button" variant="gold" onClick={onChallenge}>
          Challenge
        </Button>
        <Button type="button" variant="ghostOnChrome" onClick={onMessage}>
          Message
        </Button>
        <Button type="button" variant="ghostOnChrome" onClick={onGift}>
          Gift
        </Button>
      </>
    );
  }
  if (profile.relationship === 'incoming') {
    return (
      <>
        <Button type="button" variant="gold" disabled={busy} onClick={onAccept}>
          {busy ? 'Saving…' : 'Accept'}
        </Button>
        <Button type="button" variant="ghostOnChrome" disabled={busy} onClick={onDecline}>
          Decline
        </Button>
        <Button type="button" variant="ghostOnChrome" onClick={onMessage}>
          Message
        </Button>
        <Button type="button" variant="ghostOnChrome" onClick={onGift}>
          Gift
        </Button>
      </>
    );
  }
  if (profile.relationship === 'outgoing') {
    return (
      <>
        <StatusChip tone="playMuted">Request sent</StatusChip>
        <Button type="button" variant="ghostOnChrome" disabled={busy || !profile.outgoingRequestId} onClick={onCancelRequest}>
          Cancel request
        </Button>
        <Button type="button" variant="gold" onClick={onChallenge}>
          Challenge
        </Button>
        <Button type="button" variant="ghostOnChrome" onClick={onMessage}>
          Message
        </Button>
        <Button type="button" variant="ghostOnChrome" onClick={onGift}>
          Gift
        </Button>
      </>
    );
  }
  if (profile.relationship === 'friends') {
    return (
      <>
        {profile.outgoingChallengeId ? (
          <>
            <StatusChip tone="playMuted">Challenge sent</StatusChip>
            <Button type="button" variant="ghostOnChrome" disabled={busy} onClick={onCancelChallenge}>
              Cancel
            </Button>
            {profile.outgoingChallengeTableId ? (
              <Button href={`/table/${profile.outgoingChallengeTableId}`}>Open table</Button>
            ) : null}
          </>
        ) : (
          <Button type="button" variant="gold" onClick={onChallenge}>
            Challenge
          </Button>
        )}
        <Button type="button" variant="ghostOnChrome" onClick={onMessage}>
          Message
        </Button>
        <Button type="button" variant="ghostOnChrome" onClick={onGift}>
          Gift
        </Button>
        <div className="relative">
          <Button ref={friendsTriggerRef} type="button" variant="ghostOnChrome" onClick={onToggleMenu} aria-label="More">
            ···
          </Button>
          <AnchoredMenu
            open={menuOpen}
            onClose={onCloseMenu}
            anchorRef={friendsTriggerRef}
            align="end"
            className="min-w-48 rounded-2xl border border-line-strong bg-panel p-1.5 shadow-elev-md"
          >
            <Button variant="menu" type="button" onClick={onCopy}>
              {copied ? 'Link copied' : canNativeShare() ? 'Share profile' : 'Copy profile link'}
            </Button>
            <Button variant="menuDanger" type="button" onClick={onUnfriend}>
              Unfriend
            </Button>
          </AnchoredMenu>
        </div>
      </>
    );
  }
  return (
    <>
      <Button type="button" variant="gold" disabled={busy} onClick={onAdd}>
        {busy ? 'Sending…' : 'Add friend'}
      </Button>
      <Button type="button" variant="gold" onClick={onChallenge}>
        Challenge
      </Button>
      <Button type="button" variant="ghostOnChrome" onClick={onMessage}>
        Message
      </Button>
      <Button type="button" variant="ghostOnChrome" onClick={onGift}>
        Gift
      </Button>
    </>
  );
}

export default function PublicProfilePage() {
  return <PublicProfilePageInner />;
}
