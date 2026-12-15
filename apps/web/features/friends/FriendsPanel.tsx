'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { NewBadge } from '@/components/NewBadge';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { AnchoredMenu, Button, Tabs } from '@/components/ui';
import { LobbyPageHead } from '@/components/LobbyPageArt';
import { resolvePublicImage } from '@/lib/assets';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import { markFeatureSeen } from '@/lib/newFeatures';
import { useNewFeature } from '@/lib/useNewFeature';
import {
  cancelFriendChallenge,
  cancelFriendRequest,
  challengeFriend,
  createFriendGroup,
  declineFriendChallenge,
  deleteFriendGroup,
  dismissFriendSuggestion,
  inviteFriendGroup,
  joinFriendChallenge,
  registerContest,
  removeFriend,
  respondFriendRequest,
  sendFriendRequest,
  updateFriendGroup,
  type FriendGroup,
  type FriendProfile,
  type FriendSuggestion,
  type PendingChallenge,
} from '@/lib/api';
import { useFriendSuggestions } from '@/hooks/useFriendSuggestions';
import { useFriendsSocial } from '@/hooks/useFriendsSocial';
import { useConfirm } from '@/components/ConfirmPopover';
import { publicProfileHref } from '@/lib/publicProfile';
import { formatRelativeTime } from '@/lib/notifications';
import { FriendGroups } from './FriendGroups';
import { FriendInvites } from './FriendInvites';
import { EmailInviteDialog } from './EmailInviteDialog';
import { FriendLinkDialog } from './FriendLinkDialog';
import { FriendList } from './FriendList';
import { FriendSuggestions } from './FriendSuggestions';
import { FriendSearchField } from './search';
import { AddFriendIcon, CheckIcon, InviteTableIcon, LinkIcon, MailIcon, XIcon } from './icons';

type SocialTab = 'pending' | 'friends' | 'groups';

function parseSocialTab(raw: string | null | undefined): SocialTab | null {
  if (raw === 'pending' || raw === 'friends' || raw === 'groups') return raw;
  return null;
}

function tabFromLocation(): SocialTab | null {
  if (typeof window === 'undefined') return null;
  return parseSocialTab(new URLSearchParams(window.location.search).get('tab'));
}

/** Friends, groups, and challenges for the lobby and the profile tab. */
export function FriendsPanel({
  disabled,
  onNavigateTable,
  onNavigateContest,
  onNavigateLudo,
  onNavigateSnakes,
  onNavigateMemory,
  onNavigateCourtpiece,
  variant = 'page',
  onFriendCountChange,
  imageSrc,
  imageAlt,
}: {
  disabled: boolean;
  onNavigateTable: (tableId: string, inviteCode: string) => void;
  onNavigateContest?: (contestId: string) => void;
  onNavigateLudo?: (ludoId: string, inviteCode: string) => void;
  onNavigateSnakes?: (snakesId: string, inviteCode: string) => void;
  onNavigateMemory?: (memoryId: string, inviteCode: string) => void;
  onNavigateCourtpiece?: (courtpieceId: string, inviteCode: string) => void;
  /** Page uses lobby split+art; embedded is a single column for profile tab. */
  variant?: 'page' | 'embedded';
  onFriendCountChange?: (count: number) => void;
  imageSrc?: string;
  imageAlt?: string;
}) {
  const confirm = useConfirm();
  const {
    userId,
    sessionToken,
    refreshSocial,
    friends,
    groups,
    incoming,
    outgoing,
    challenges,
    outgoingChallenges,
    setChallenges,
    searchQuery,
    setSearchQuery,
    searchResults,
    setSearchResults,
    searchLookedUp,
    busy,
    setBusy,
    error,
    setError,
    loadError,
    setLoadError,
    auth,
    friendIds,
    flash,
    refresh,
  } = useFriendsSocial({ disabled, onFriendCountChange });
  const { suggestions, removeSuggestion } = useFriendSuggestions({ disabled });
  const [inviteDialog, setInviteDialog] = useState<'link' | 'email' | null>(null);
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [inviteMenu, setInviteMenu] = useState(false);
  const inviteTriggerRef = useRef<HTMLButtonElement>(null);
  const linkInviteNew = useNewFeature('friends-link-invite');
  const closeInviteDialog = useCallback(() => setInviteDialog(null), []);

  const incomingPendingCount = incoming.length + challenges.length;
  const sentPendingCount = outgoing.length + outgoingChallenges.length;
  const [socialTab, setSocialTab] = useState<SocialTab>(() => {
    const fromUrl = tabFromLocation();
    if (fromUrl) return fromUrl;
    return incomingPendingCount > 0 ? 'pending' : 'friends';
  });
  const didAutoSelectPending = useRef(false);

  useEffect(() => {
    const fromUrl = tabFromLocation();
    if (fromUrl) {
      setSocialTab(fromUrl);
      return;
    }
    if (!didAutoSelectPending.current && incomingPendingCount > 0) {
      didAutoSelectPending.current = true;
      setSocialTab('pending');
    }
  }, [incomingPendingCount]);

  const [newGroupName, setNewGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editMembers, setEditMembers] = useState<Set<string>>(new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  function toggleMember(id: string) {
    setSelectedMembers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 8) next.add(id);
      return next;
    });
  }

  function toggleEditMember(id: string) {
    setEditMembers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 8) next.add(id);
      return next;
    });
  }

  function closeMemberEditor() {
    setEditingGroupId(null);
    setEditMembers(new Set());
  }

  function openManageMembers(group: FriendGroup) {
    if (editingGroupId === group.id) {
      closeMemberEditor();
      return;
    }
    setShowCreateGroup(false);
    setConfirmDeleteId(null);
    setError(null);
    setEditingGroupId(group.id);
    setEditMembers(
      new Set(
        group.members
          .filter((m) => m.userId !== group.ownerUserId && friendIds.has(m.userId))
          .map((m) => m.userId),
      ),
    );
  }

  async function onSaveGroupMembers(groupId: string) {
    setBusy(`edit-${groupId}`);
    setError(null);
    try {
      const memberUserIds = [...editMembers].filter((id) => friendIds.has(id));
      await updateFriendGroup(groupId, { memberUserIds }, auth());
      closeMemberEditor();
      flash('Group updated');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update group');
    } finally {
      setBusy(null);
    }
  }

  async function onAddFriend(targetUserId: string) {
    setBusy(targetUserId);
    setError(null);
    try {
      await sendFriendRequest(targetUserId, auth());
      setSearchQuery('');
      setSearchResults([]);
      removeSuggestion(targetUserId);
      flash('Friend request sent');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add friend');
    } finally {
      setBusy(null);
    }
  }

  async function onDismissSuggestion(suggestion: FriendSuggestion) {
    setBusy(`dismiss-${suggestion.userId}`);
    setError(null);
    try {
      await dismissFriendSuggestion(suggestion.userId, auth());
      removeSuggestion(suggestion.userId);
      flash('Suggestion hidden');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not hide suggestion');
    } finally {
      setBusy(null);
    }
  }

  async function onRespond(requestId: string, accept: boolean) {
    setBusy(requestId);
    setError(null);
    try {
      await respondFriendRequest(requestId, accept, auth());
      flash(accept ? 'Friend added' : 'Request declined');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed');
    } finally {
      setBusy(null);
    }
  }

  async function onChallenge(friendUserId: string) {
    setBusy(`challenge-${friendUserId}`);
    setError(null);
    try {
      const result = await challengeFriend(friendUserId, auth());
      onNavigateTable(result.tableId, result.inviteCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Challenge failed');
    } finally {
      setBusy(null);
    }
  }

  async function onRemoveFriend(friend: FriendProfile) {
    if (disabled || !sessionToken) return;
    const ok = await confirm({
      title: `Remove ${friend.name}?`,
      description: 'They will leave your friends list. You can add them again later.',
      confirmLabel: 'Remove',
      cancelLabel: 'Cancel',
      tone: 'danger',
    });
    if (!ok) return;
    setBusy(`remove-${friend.userId}`);
    setError(null);
    try {
      await removeFriend(friend.userId, auth());
      flash(`Removed ${friend.name}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove friend');
    } finally {
      setBusy(null);
    }
  }

  async function onJoinChallenge(challenge: PendingChallenge) {
    setBusy(`join-${challenge.id}`);
    setError(null);
    try {
      await joinFriendChallenge(challenge.id, auth());
      void refreshSocial();
      const isContest = challenge.kind === 'contest' || Boolean(challenge.contestId);
      const isLudo = challenge.kind === 'ludo' || Boolean(challenge.ludoId);
      const isSnakes = challenge.kind === 'snakes' || Boolean(challenge.snakesId);
      const isMemory = challenge.kind === 'memory' || Boolean(challenge.memoryId);
      const isCourtpiece = challenge.kind === 'courtpiece' || Boolean(challenge.courtpieceId);
      if (isContest && challenge.contestId) {
        try {
          await registerContest(challenge.contestId, auth());
        } catch {
          /* already registered or full — still open lobby */
        }
        if (onNavigateContest) onNavigateContest(challenge.contestId);
        else window.location.href = `/contest/${challenge.contestId}`;
      } else if (isLudo && challenge.ludoId) {
        if (onNavigateLudo) onNavigateLudo(challenge.ludoId, challenge.inviteCode);
        else window.location.href = `/ludo/${challenge.ludoId}?invite=${challenge.inviteCode}`;
      } else if (isSnakes && challenge.snakesId) {
        if (onNavigateSnakes) onNavigateSnakes(challenge.snakesId, challenge.inviteCode);
        else window.location.href = `/snakes/${challenge.snakesId}?invite=${challenge.inviteCode}`;
      } else if (isMemory && challenge.memoryId) {
        if (onNavigateMemory) onNavigateMemory(challenge.memoryId, challenge.inviteCode);
        else window.location.href = `/memory/${challenge.memoryId}?invite=${challenge.inviteCode}`;
      } else if (isCourtpiece && challenge.courtpieceId) {
        if (onNavigateCourtpiece) {
          onNavigateCourtpiece(challenge.courtpieceId, challenge.inviteCode);
        } else {
          window.location.href = `/court-piece/${challenge.courtpieceId}?invite=${challenge.inviteCode}`;
        }
      } else if (challenge.tableId) {
        onNavigateTable(challenge.tableId, challenge.inviteCode);
      } else {
        setError('Invite is no longer valid');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to join challenge');
    } finally {
      setBusy(null);
    }
  }

  async function onDeclineChallenge(challengeId: string) {
    setBusy(`decline-${challengeId}`);
    setError(null);
    try {
      await declineFriendChallenge(challengeId, auth());
      setChallenges((list) => list.filter((c) => c.id !== challengeId));
      flash('Invite declined');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not decline invite');
    } finally {
      setBusy(null);
    }
  }

  async function onCancelRequest(requestId: string) {
    setBusy(`cancel-req-${requestId}`);
    setError(null);
    try {
      await cancelFriendRequest(requestId, auth());
      flash('Request cancelled');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel request');
    } finally {
      setBusy(null);
    }
  }

  async function onCancelChallenge(challengeId: string) {
    setBusy(`cancel-ch-${challengeId}`);
    setError(null);
    try {
      await cancelFriendChallenge(challengeId, auth());
      flash('Invite cancelled');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel invite');
    } finally {
      setBusy(null);
    }
  }

  async function onCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newGroupName.trim()) {
      setError('Give your group a name');
      return;
    }
    setBusy('create-group');
    setError(null);
    try {
      await createFriendGroup(
        { name: newGroupName.trim(), memberUserIds: [...selectedMembers] },
        auth(),
      );
      setNewGroupName('');
      setSelectedMembers(new Set());
      setShowCreateGroup(false);
      flash('Group created');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create group');
    } finally {
      setBusy(null);
    }
  }

  async function onInviteGroup(groupId: string) {
    setBusy(`invite-${groupId}`);
    setError(null);
    try {
      const result = await inviteFriendGroup(groupId, auth());
      onNavigateTable(result.tableId, result.inviteCode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not start table';
      setError(
        /invite friends/i.test(msg)
          ? 'Some people left your friends list. Open Manage and update the group.'
          : msg,
      );
    } finally {
      setBusy(null);
    }
  }

  async function onDeleteGroup(groupId: string) {
    setBusy(`delete-${groupId}`);
    setError(null);
    try {
      await deleteFriendGroup(groupId, auth());
      setConfirmDeleteId(null);
      if (editingGroupId === groupId) closeMemberEditor();
      flash('Group deleted');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete group');
    } finally {
      setBusy(null);
    }
  }

  const addable = searchResults.filter((u) => !friendIds.has(u.userId));
  const pendingTotal = incoming.length + outgoing.length + challenges.length + outgoingChallenges.length;
  const showRail = variant === "page";

  function openInvite(kind: "link" | "email") {
    if (kind === "link") markFeatureSeen("friends-link-invite");
    setInviteMenu(false);
    setInviteDialog(kind);
  }

  function addLookedUp() {
    if (addable.length === 1) void onAddFriend(addable[0].userId);
  }

  const inviteActions = userId ? (
    <>
      <div className="hidden gap-2.5 sm:flex">
        <Button
          type="button"
          variant="chrome"
          disabled={disabled}
          onClick={() => openInvite("link")}
          className="h-10 rounded-xl border-line bg-panel px-4 text-sm font-semibold text-primary shadow-elev-sm hover:bg-raised"
        >
          <LinkIcon /> Copy friend link
        </Button>
        <Button
          type="button"
          variant="chrome"
          disabled={disabled}
          onClick={() => openInvite("email")}
          className="h-10 rounded-xl border-line bg-panel px-4 text-sm font-semibold text-primary shadow-elev-sm hover:bg-raised"
        >
          <MailIcon /> Invite by email
        </Button>
      </div>
      <div className="relative sm:hidden">
        <Button
          ref={inviteTriggerRef}
          type="button"
          variant="chrome"
          disabled={disabled}
          onClick={() => setInviteMenu((open) => !open)}
        >
          <AddFriendIcon /> Invite
        </Button>
        <AnchoredMenu
          open={inviteMenu}
          onClose={() => setInviteMenu(false)}
          anchorRef={inviteTriggerRef}
          align="end"
          className="w-52 rounded-xl border border-line bg-panel p-1 shadow-elev-sm"
        >
          <Button variant="unstyled" type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-primary hover:bg-raised" onClick={() => openInvite("link")}>
            <LinkIcon /> Copy friend link
          </Button>
          <Button variant="unstyled" type="button" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-semibold text-primary hover:bg-raised" onClick={() => openInvite("email")}>
            <MailIcon /> Invite by email
          </Button>
        </AnchoredMenu>
      </div>
      <FriendLinkDialog open={inviteDialog === "link"} onClose={closeInviteDialog} />
      <EmailInviteDialog open={inviteDialog === "email"} onClose={closeInviteDialog} />
    </>
  ) : null;

  const errorAlert =
    error || loadError ? (
      <div role="alert" className="flex items-start justify-between gap-2 rounded-xl border border-danger/25 bg-danger/10 px-3 py-2 text-sm text-danger">
        <p className="min-w-0 flex-1 leading-snug">{error ?? loadError}</p>
        <Button variant="unstyled"
          type="button"
          className="shrink-0 text-xs font-semibold opacity-70 hover:opacity-100"
          onClick={() => {
            setError(null);
            setLoadError(null);
          }}
        >
          Dismiss
        </Button>
      </div>
    ) : null;

  const tabs: { id: SocialTab; label: string; count: number; alert: boolean }[] = [
    { id: "friends", label: "Friends", count: friends.length, alert: false },
    {
      id: "pending",
      label: "Pending",
      count: incomingPendingCount > 0 ? incomingPendingCount : sentPendingCount,
      alert: incomingPendingCount > 0,
    },
    { id: "groups", label: "Groups", count: groups.length, alert: false },
  ];

  const workspace = (
    <section className="flex min-w-0 flex-col gap-4 rounded-[20px] border border-line bg-panel p-4 shadow-elev-sm sm:p-6">
      {variant === "embedded" ? inviteActions : null}
      {errorAlert}
      <div className="flex flex-col gap-2">
        <div className="flex gap-2.5">
          <FriendSearchField
            value={searchQuery}
            onChange={setSearchQuery}
            label="Find a friend"
            placeholder="Find by username"
            maxLength={32}
            disabled={disabled}
            className="min-w-0 flex-1"
          />
          <Button type="button" variant="ink" disabled={disabled || addable.length !== 1 || busy === addable[0]?.userId} onClick={addLookedUp} className="hidden shrink-0 rounded-xl px-5 sm:inline-flex">
            <AddFriendIcon /> Add friend
          </Button>
          <Button type="button" variant="ink" disabled={disabled || addable.length !== 1 || busy === addable[0]?.userId} onClick={addLookedUp} aria-label="Add friend" className="inline-flex shrink-0 rounded-xl px-3 sm:hidden">
            <AddFriendIcon />
          </Button>
        </div>
        <p className="text-xs text-caption">Usernames are exact — try the full name.</p>
      </div>

      {searchResults.length > 0 ? (
        <ul className="divide-y divide-line rounded-xl border border-line">
          {searchResults.map((u) => {
            const handle = u.username ?? u.name;
            return (
              <li key={u.userId} className="flex items-center gap-3 px-3 py-2.5">
                <Link href={publicProfileHref(handle)} className="shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sidebar/40" title={`View ${handle}`}>
                  <PlayerAvatar userId={u.userId} avatarId={u.avatarId} avatarUrl={u.avatarUrl} size={36} title={handle} />
                </Link>
                <Link href={publicProfileHref(handle)} className="min-w-0 flex-1 truncate text-sm font-semibold text-primary hover:underline">
                  {handle}
                </Link>
                {friendIds.has(u.userId) ? (
                  <span className="shrink-0 text-xs font-semibold text-positive">Friends</span>
                ) : (
                  <Button type="button" variant="ghost" size="sm" disabled={disabled || busy === u.userId} onClick={() => void onAddFriend(u.userId)}>
                    <AddFriendIcon className="h-3.5 w-3.5" />
                    Add friend
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}

      {searchLookedUp && searchQuery.trim() && searchResults.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-3 py-3 text-sm text-muted">
          No user named <span className="font-semibold text-primary">{searchQuery.trim()}</span>
        </p>
      ) : null}

      {userId && !searchQuery.trim() ? (
        <FriendSuggestions
          suggestions={suggestions}
          busy={busy}
          disabled={disabled}
          onAdd={(id) => void onAddFriend(id)}
          onDismiss={(s) => void onDismissSuggestion(s)}
        />
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line">
        <Tabs
          label="Friends, pending, and groups"
          variant="underline"
          idPrefix="social-tab"
          selected={socialTab}
          disabled={disabled}
          onSelect={setSocialTab}
          className="min-w-0 border-b-0"
          options={tabs.map((tab) => ({
            id: tab.id,
            label: tab.label,
            panelId: `social-panel-${tab.id}`,
            badge:
              tab.count > 0 ? (
                <span
                  className={cn(
                    "ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold",
                    tab.alert ? "bg-danger text-on-chrome [--on-chrome:255_255_255]" : "bg-brand-soft text-primary",
                  )}
                >
                  {tab.count}
                </span>
              ) : undefined,
          }))}
        />
        {socialTab === "friends" ? (
          <Button variant="unstyled"
            type="button"
            role="switch"
            aria-checked={onlineOnly}
            onClick={() => setOnlineOnly((on) => !on)}
            className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-primary"
          >
            <span className={cn("relative h-5 w-9 rounded-full", onlineOnly ? "bg-sidebar" : "border border-line bg-raised")}>
              <span className={cn("absolute top-0.5 h-4 w-4 rounded-full bg-panel shadow-elev-sm", onlineOnly ? "right-0.5" : "left-0.5")} />
            </span>
            Online only
          </Button>
        ) : null}
      </div>

      {socialTab === "pending" ? (
        <div role="tabpanel" id="social-panel-pending" aria-labelledby="social-tab-pending">
          <FriendInvites
            incoming={incoming}
            challenges={challenges}
            outgoing={outgoing}
            outgoingChallenges={outgoingChallenges}
            busy={busy}
            disabled={disabled}
            onRespond={(id, accept) => void onRespond(id, accept)}
            onJoinChallenge={(c) => void onJoinChallenge(c)}
            onDeclineChallenge={(id) => void onDeclineChallenge(id)}
            onCancelRequest={(id) => void onCancelRequest(id)}
            onCancelChallenge={(id) => void onCancelChallenge(id)}
          />
        </div>
      ) : null}

      {socialTab === "groups" ? (
        <FriendGroups
          groups={groups}
          friends={friends}
          friendIds={friendIds}
          userId={userId}
          busy={busy}
          disabled={disabled}
          showCreateGroup={showCreateGroup}
          newGroupName={newGroupName}
          selectedMembers={selectedMembers}
          editingGroupId={editingGroupId}
          editMembers={editMembers}
          confirmDeleteId={confirmDeleteId}
          onToggleCreate={() => {
            closeMemberEditor();
            setConfirmDeleteId(null);
            setShowCreateGroup((v) => !v);
          }}
          onCreateGroup={(e) => void onCreateGroup(e)}
          onNewGroupName={setNewGroupName}
          onToggleMember={toggleMember}
          onInviteGroup={(id) => void onInviteGroup(id)}
          onOpenManage={openManageMembers}
          onCloseEditor={closeMemberEditor}
          onToggleEditMember={toggleEditMember}
          onSaveMembers={(id) => void onSaveGroupMembers(id)}
          onConfirmDelete={setConfirmDeleteId}
          onCancelDelete={() => setConfirmDeleteId(null)}
          onDeleteGroup={(id) => void onDeleteGroup(id)}
        />
      ) : null}

      {socialTab === "friends" ? (
        <div role="tabpanel" id="social-panel-friends" aria-labelledby="social-tab-friends">
          <FriendList
            friends={friends}
            busy={busy}
            disabled={disabled}
            onlineOnly={onlineOnly}
            onRemoveFriend={(f) => void onRemoveFriend(f)}
            onChallenge={(id) => void onChallenge(id)}
          />
        </div>
      ) : null}
    </section>
  );

  const rail = showRail ? (
    <aside className="hidden w-full flex-col gap-4 lg:flex lg:w-[340px] lg:shrink-0">
      <section className="rounded-[20px] border border-line bg-panel p-5 shadow-elev-sm">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-primary">Pending · {pendingTotal}</h2>
          <Button
            variant="unstyled"
            type="button"
            className="text-sm font-semibold text-sidebar underline underline-offset-2 hover:opacity-80"
            onClick={() => setSocialTab("pending")}
          >
            View all
          </Button>
        </div>
        {pendingTotal === 0 ? (
          <p className="py-2 text-xs text-muted">No pending friend requests or table invites.</p>
        ) : (
          <ul className="divide-y divide-line">
            {incoming.slice(0, 4).map((req) => (
              <li key={req.id} className="flex items-center gap-2.5 py-3 first:pt-1.5 last:pb-0.5">
                <PlayerAvatar userId={req.from.userId} avatarId={req.from.avatarId} avatarUrl={req.from.avatarUrl} size={36} title={req.from.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-primary">{req.from.name}</p>
                  <p className="text-xs text-muted">Wants to be friends</p>
                </div>
                <Button type="button" variant="ink" size="icon" aria-label={`Accept ${req.from.name}`} disabled={disabled || busy === req.id} onClick={() => void onRespond(req.id, true)}>
                  <CheckIcon />
                </Button>
                <Button type="button" size="icon" variant="chrome" aria-label={`Decline ${req.from.name}`} disabled={disabled || busy === req.id} onClick={() => void onRespond(req.id, false)} className="rounded-xl border-line bg-panel text-primary hover:bg-raised">
                  <XIcon />
                </Button>
              </li>
            ))}
            {challenges.slice(0, Math.max(0, 4 - incoming.length)).map((challenge) => (
              <li key={challenge.id} className="flex items-center gap-2.5 py-3 first:pt-1.5 last:pb-0.5">
                <PlayerAvatar userId={challenge.challenger.userId} avatarId={challenge.challenger.avatarId} avatarUrl={challenge.challenger.avatarUrl} size={36} title={challenge.challenger.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-primary">{challenge.challenger.name}</p>
                  <p className="text-xs text-muted">{challenge.groupName ? challenge.groupName : "Invited you to play"}</p>
                </div>
                <Button type="button" variant="ink" size="sm" disabled={disabled || busy === `join-${challenge.id}`} onClick={() => void onJoinChallenge(challenge)} className="rounded-xl">
                  Join
                </Button>
              </li>
            ))}
            {outgoingChallenges.slice(0, Math.max(0, 4 - incoming.length - challenges.length - outgoing.length)).map((challenge) => (
              <li key={challenge.id} className="flex items-center gap-2.5 py-3 first:pt-1.5 last:pb-0.5">
                <PlayerAvatar userId={challenge.challenged.userId} avatarId={challenge.challenged.avatarId} avatarUrl={challenge.challenged.avatarUrl} size={36} title={challenge.challenged.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-primary">{challenge.challenged.name}</p>
                  <p className="text-xs text-muted">
                    {challenge.createdAt ? `Sent ${formatRelativeTime(new Date(challenge.createdAt).toISOString())} · invite` : "Invite sent"}
                  </p>
                </div>
                <Button
                  variant="unstyled"
                  type="button"
                  disabled={disabled || busy === `cancel-ch-${challenge.id}`}
                  onClick={() => void onCancelChallenge(challenge.id)}
                  className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-primary hover:bg-raised disabled:opacity-40"
                >
                  Cancel
                </Button>
              </li>
            ))}
            {outgoing.slice(0, Math.max(0, 4 - incoming.length - challenges.length)).map((req) => (
              <li key={req.id} className="flex items-center gap-2.5 py-3 first:pt-1.5 last:pb-0.5">
                <PlayerAvatar userId={req.to.userId} avatarId={req.to.avatarId} avatarUrl={req.to.avatarUrl} size={36} title={req.to.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-primary">{req.to.name}</p>
                  <p className="text-xs text-muted">
                    {req.createdAt ? `Sent ${formatRelativeTime(new Date(req.createdAt).toISOString())} · outgoing` : "Request sent"}
                  </p>
                </div>
                <Button
                  variant="unstyled"
                  type="button"
                  disabled={disabled || busy === `cancel-req-${req.id}`}
                  onClick={() => void onCancelRequest(req.id)}
                  className="shrink-0 rounded-lg px-2 py-1 text-sm font-semibold text-primary hover:bg-raised disabled:opacity-40"
                >
                  Cancel
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="rounded-[20px] border border-line bg-panel p-5 shadow-elev-sm">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-primary">Groups · {groups.length}</h2>
          <Button variant="unstyled"
            type="button"
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline disabled:opacity-40"
            disabled={disabled || friends.length === 0}
            onClick={() => {
              setSocialTab("groups");
              setShowCreateGroup(true);
            }}
          >
            + New
          </Button>
        </div>
        {groups.length === 0 ? (
          <p className="py-2 text-xs text-muted">Create a group to invite your crew in one tap.</p>
        ) : (
          <ul className="divide-y divide-line">
            {groups.map((group) => (
              <li key={group.id}>
                <Button variant="unstyled" type="button" className="flex w-full items-center gap-3 py-3 text-left first:pt-1.5 last:pb-0.5 hover:opacity-80" onClick={() => setSocialTab("groups")}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
                    <InviteTableIcon />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-primary">{group.name}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {group.members.length} member{group.members.length === 1 ? "" : "s"}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  ) : null;

  if (!userId) {
    return (
      <div className="flex flex-col gap-5">
        {variant === "page" ? (
          <LobbyPageHead
            hero={{ tone: 'blush', height: 300 }}
            className="lobby-art-bleed"
            eyebrow="Your crew"
            title="Friends"
            subtitle="Play, challenge and keep tabs on your crew."
            artSrc="/art/art-friends.webp"
            artAlt="Friends around the table"
          />
        ) : null}
        <section className="flex flex-col gap-5 rounded-[20px] border border-line bg-panel p-5 shadow-elev-sm sm:flex-row sm:items-center sm:p-8">
          {imageSrc ? (
            <img src={resolvePublicImage(imageSrc)} alt={imageAlt || "Friends at a table"} className="h-40 w-full rounded-2xl object-cover sm:h-44 sm:w-56" />
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wide text-caption">Free account</p>
            <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Poker is better with your people</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Create a free account to add friends, see when they are online, and challenge them to a table. Play money only.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button href={authHref("sign-up", "/friends")}>Join free</Button>
              <Button href={authHref("sign-in", "/friends")} variant="chrome">Sign in</Button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {variant === "page" ? (
        <LobbyPageHead
          hero={{ tone: 'blush', height: 300 }}
          className="lobby-art-bleed"
          eyebrow="Your crew"
          title="Friends"
          subtitle="Play, challenge, and keep tabs on your crew."
          artSrc="/art/art-friends.webp"
          artAlt="Friends around the table"
          aside={<div className="flex flex-wrap gap-2">{inviteActions}</div>}
        />
      ) : null}
      <div className={cn("flex flex-col items-start gap-5", showRail && "lg:flex-row")}>
        <div className="min-w-0 w-full flex-1">{workspace}</div>
        {rail}
      </div>
    </div>
  );
}
