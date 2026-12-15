'use client';

import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useConfirm } from '@/components/ConfirmPopover';
import { CurrencyIcon, MoneyAmount } from '@/components/CurrencyIcon';
import { ArtHero, ArtHeroEyebrow } from '@/components/ArtHero';
import { LoadingScreen } from '@/components/LoadingScreen';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { MilestoneBadge } from '@/components/MilestoneBadge';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { AnchoredMenu } from '@/components/ui/AnchoredMenu';
import { Button } from '@/components/ui/Button';
import { StatusChip } from '@/components/ui/StatusChip';
import { ChallengeDialog } from '@/features/profile/ChallengeDialog';
import { ProfileSignInGate } from '@/features/profile/ProfileSignInGate';
import { TablesTogether } from '@/features/profile/TablesTogether';
import { authHref } from '@/lib/authRedirect';
import {
  cancelFriendChallenge,
  cancelFriendRequest,
  fetchPublicProfile,
  removeFriend,
  respondFriendRequest,
  sendFriendRequest,
  type PublicProfile,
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
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [challengeOpen, setChallengeOpen] = useState(false);
  const [gate, setGate] = useState<Gate>(null);
  const [copied, setCopied] = useState(false);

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
      if (data.relationship === 'self') router.replace('/profile?tab=tables');
    } catch (err) {
      setProfile(null);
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
      const sent = await sendFriendRequest(profile.id, { sessionToken: token });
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
      await cancelFriendRequest(profile.outgoingRequestId, { sessionToken: token });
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
      await respondFriendRequest(profile.incomingRequestId, accept, { sessionToken: token });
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
      await removeFriend(profile.id, { sessionToken: token });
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
      await cancelFriendChallenge(profile.outgoingChallengeId, { sessionToken: token });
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

  const joined = profile
    ? new Date(profile.createdAt).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : null;

  if (!authReady || (loading && !profile && !error)) {
    return <LoadingScreen label="Loading profile…" />;
  }
  if (profile?.relationship === 'self') {
    return <LoadingScreen label="Opening your profile…" />;
  }

  const presence = profile?.playing
    ? `Online · at ${profile.playing.name}`
    : profile?.online
      ? 'Online'
      : 'Offline';

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth={false} error={error}>
      {profile ? (
        <div className="flex w-full flex-col gap-4">
          <ArtHero
            art="/art/art-history.webp"
            tone="dark"
            height={260}
            className="lobby-art-bleed"
          >
            <ArtHeroEyebrow onDark>Player profile</ArtHeroEyebrow>
            <div className="mt-3 flex items-center gap-4">
              <PlayerAvatar
                avatarId={profile.avatarId}
                avatarUrl={profile.avatarUrl}
                userId={profile.id}
                size="xl"
                ring="gold"
                title={profile.username}
              />
              <h1 className="font-heading text-3xl font-bold text-on-chrome">{profile.username}</h1>
            </div>
          </ArtHero>
          <p className="flex items-center gap-1.5 text-sm text-muted">
            <Button variant="unstyled" type="button" className="font-semibold text-primary" onClick={() => router.push('/friends')}>
              Friends
            </Button>
            <ShellIcon name="chevron-right" size={14} />
            <span>{profile.username}</span>
          </p>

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

          <section className="surface-card flex flex-col gap-5 p-5 sm:p-7">
            <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
              <PlayerAvatar
                avatarId={profile.avatarId}
                avatarUrl={profile.avatarUrl}
                userId={profile.id}
                size={104}
                title={profile.username}
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-3">
                  <h1 className="font-display text-3xl font-bold text-primary sm:text-[34px]">{profile.username}</h1>
                  <MilestoneBadge badgeId={profile.equippedBadgeId} tone="surface" />
                  <span
                    className={`inline-flex items-center gap-1.5 text-sm font-bold ${profile.online || profile.playing ? 'text-positive' : 'text-muted'}`}
                  >
                    <span className={`h-2 w-2 rounded-full ${profile.online || profile.playing ? 'bg-positive' : 'bg-muted'}`} />
                    {presence}
                  </span>
                </div>
                <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted">
                  <ShellIcon name="calendar" size={14} />
                  {joined ? `Joined ${joined}` : 'Joined'}
                </p>
              </div>
              <div className="flex flex-wrap items-start gap-2">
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
                  onSignIn={() => setGate({ title: 'Sign in to add friend' })}
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-3">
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
              <Stat label="Hands played" value={<span className="font-display text-xl font-bold">{profile.handsPlayed.toLocaleString('en-US')}</span>} />
              <Stat label="Friends" value={<span className="font-display text-xl font-bold">{profile.friendCount.toLocaleString('en-US')}</span>} />
            </div>
          </section>

          {signedIn && token ? (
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
          )}
        </div>
      ) : !loading ? (
        <div className="surface-empty-lg">
          <p className="text-sm font-medium text-primary">Player not found</p>
          <p className="mt-1 text-xs leading-relaxed text-muted">No account matches that username.</p>
          <Button href="/" variant="ghost" className="mt-4 text-xs">
            Back to lobby
          </Button>
        </div>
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
    <div className="min-w-[9rem] flex-1 basis-[9rem]">
      <p className="text-xs font-bold uppercase tracking-wide text-caption">{label}</p>
      <div className="mt-1 text-primary">{value}</div>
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
  onSignIn: () => void;
}) {
  const friendsTriggerRef = useRef<HTMLButtonElement>(null);

  if (!signedIn) {
    return (
      <>
        <Button type="button" variant="ghost" onClick={onSignIn}>
          Add friend
        </Button>
        <Button type="button" onClick={onChallenge}>
          <ShellIcon name="swords" size={16} />
          Challenge
        </Button>
      </>
    );
  }
  if (profile.relationship === 'incoming') {
    return (
      <>
        <Button type="button" disabled={busy} onClick={onAccept}>
          {busy ? 'Saving…' : 'Accept'}
        </Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={onDecline}>
          Decline
        </Button>
      </>
    );
  }
  if (profile.relationship === 'outgoing') {
    return (
      <>
        <StatusChip>Request sent</StatusChip>
        <Button type="button" variant="ghost" disabled={busy || !profile.outgoingRequestId} onClick={onCancelRequest}>
          Cancel request
        </Button>
        <Button type="button" onClick={onChallenge}>
          <ShellIcon name="swords" size={16} />
          Challenge
        </Button>
      </>
    );
  }
  if (profile.relationship === 'friends') {
    return (
      <>
        <div className="relative">
          <Button ref={friendsTriggerRef} type="button" variant="ghost" onClick={onToggleMenu}>
            <ShellIcon name="check" size={16} />
            Friends
            <ShellIcon name="chevron-down" size={14} />
          </Button>
          <AnchoredMenu
            open={menuOpen}
            onClose={onCloseMenu}
            anchorRef={friendsTriggerRef}
            align="start"
            className="min-w-48 rounded-2xl border border-line-strong bg-panel p-1.5 shadow-elev-md"
          >
            <Button variant="unstyled" type="button" className="flex h-11 w-full items-center rounded-lg px-3 text-sm font-semibold" onClick={onCopy}>
              {copied ? 'Link copied' : canNativeShare() ? 'Share profile' : 'Copy profile link'}
            </Button>
            <Button variant="unstyled" type="button" className="flex h-11 w-full items-center rounded-lg px-3 text-sm font-semibold text-danger" onClick={onUnfriend}>
              Unfriend
            </Button>
          </AnchoredMenu>
        </div>
        {profile.outgoingChallengeId ? (
          <>
            <StatusChip>Challenge sent</StatusChip>
            <Button type="button" variant="ghost" disabled={busy} onClick={onCancelChallenge}>
              Cancel
            </Button>
            {profile.outgoingChallengeTableId ? (
              <Button href={`/table/${profile.outgoingChallengeTableId}`}>Open table</Button>
            ) : null}
          </>
        ) : (
          <Button type="button" onClick={onChallenge}>
            <ShellIcon name="swords" size={16} />
            Challenge
          </Button>
        )}
      </>
    );
  }
  return (
    <>
      <Button type="button" disabled={busy} onClick={onAdd}>
        {busy ? 'Sending…' : 'Add friend'}
      </Button>
      <Button type="button" onClick={onChallenge}>
        <ShellIcon name="swords" size={16} />
        Challenge
      </Button>
    </>
  );
}

export default function PublicProfilePage() {
  return <PublicProfilePageInner />;
}
