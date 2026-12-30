'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button, Tabs } from '@/components/ui';
import { resolvePublicImage } from '@/lib/assets';
import { authHref } from '@/lib/authRedirect';
import { cn } from '@/lib/cn';
import { markFeatureSeen } from '@/lib/newFeatures';
import { SITE_HOST } from '@/lib/site';
import { toast } from '@/lib/toast';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { usePageHeading } from '@/lib/usePageHeading';
import {
  cancelFriendChallenge,
  cancelFriendRequest,
  challengeFriend,
  createFriendGroup,
  declineFriendChallenge,
  deleteFriendGroup,
  dismissFriendSuggestion,
  getFriendLink,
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
import { FriendGroups } from './FriendGroups';
import { FriendInvites } from './FriendInvites';
import { EmailInviteDialog } from './EmailInviteDialog';
import { FriendLinkDialog } from './FriendLinkDialog';
import { FriendList } from './FriendList';
import { GiftWhuffiesDialog } from '@/features/profile/GiftWhuffiesDialog';
import { FriendSuggestions } from './FriendSuggestions';
import { FriendSearchField } from './search';
import { MemberAvatarStack } from './rows';
import { AddFriendIcon, LinkIcon, MailIcon } from './icons';

type SocialTab = 'pending' | 'friends' | 'groups' | 'suggestions';

function parseSocialTab(raw: string | null | undefined): SocialTab | null {
  if (raw === 'pending' || raw === 'requests') return 'pending';
  if (raw === 'friends' || raw === 'groups' || raw === 'suggestions') return raw;
  return null;
}

function tabFromLocation(): SocialTab | null {
  if (typeof window === 'undefined') return null;
  return parseSocialTab(new URLSearchParams(window.location.search).get('tab'));
}

function displayFriendLink(url: string, code: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname}`;
  } catch {
    return `${SITE_HOST}/f/${code}`;
  }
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
  const pageHeading = usePageHeading('friends');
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
    auth,
    friendIds,
    flash,
    refresh,
  } = useFriendsSocial({ disabled, onFriendCountChange });
  const { suggestions, removeSuggestion } = useFriendSuggestions({ disabled });
  const [inviteDialog, setInviteDialog] = useState<'link' | 'email' | null>(null);
  const [giftFriend, setGiftFriend] = useState<FriendProfile | null>(null);
  const [onlineOnly, setOnlineOnly] = useState(false);
  const closeInviteDialog = useCallback(() => setInviteDialog(null), []);
  const [inviteLink, setInviteLink] = useState<{ code: string; url: string } | null>(null);
  const [copied, setCopied] = useState(false);
  useToastOnMessage(error ?? loadError);

  const incomingPendingCount = incoming.length + challenges.length;
  const [socialTab, setSocialTab] = useState<SocialTab>(() => tabFromLocation() ?? 'friends');

  useEffect(() => {
    const fromUrl = tabFromLocation();
    if (fromUrl) setSocialTab(fromUrl);
  }, []);

  const [newGroupName, setNewGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [editMembers, setEditMembers] = useState<Set<string>>(new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionToken || disabled) {
      setInviteLink(null);
      return;
    }
    let cancelled = false;
    void getFriendLink({ sessionToken, silent: true })
      .then((data) => {
        if (!cancelled) setInviteLink({ code: data.code, url: data.url });
      })
      .catch(() => {
        if (!cancelled) setInviteLink(null);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken, disabled]);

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

  async function copyInviteLink() {
    if (!inviteLink) return;
    markFeatureSeen('friends-link-invite');
    try {
      await navigator.clipboard.writeText(inviteLink.url);
      setCopied(true);
      toast.success('Link copied');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy. Open the link dialog and copy it manually.');
      setInviteDialog('link');
    }
  }

  const addable = searchResults.filter((u) => !friendIds.has(u.userId));
  const onlineCount = friends.filter((f) => f.online === true).length;
  const showRail = variant === 'page';

  function openInvite(kind: 'link' | 'email') {
    if (kind === 'link') markFeatureSeen('friends-link-invite');
    setInviteDialog(kind);
  }

  function addLookedUp() {
    if (addable.length === 1) void onAddFriend(addable[0].userId);
  }

  const inviteActions = userId ? (
    <>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          onClick={() => openInvite('email')}
          className="h-10 px-4"
        >
          <MailIcon /> Invite by email
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          onClick={() => openInvite('link')}
          className="h-10 px-4 lg:hidden"
        >
          <LinkIcon /> Friend link
        </Button>
      </div>
      <FriendLinkDialog open={inviteDialog === 'link'} onClose={closeInviteDialog} />
      <EmailInviteDialog open={inviteDialog === 'email'} onClose={closeInviteDialog} />
    </>
  ) : null;

  const tabs: { id: SocialTab; label: string; count: number }[] = [
    { id: 'friends', label: 'Friends', count: friends.length },
    { id: 'pending', label: 'Requests', count: incomingPendingCount },
    { id: 'groups', label: 'Groups', count: groups.length },
    { id: 'suggestions', label: 'Suggestions', count: suggestions.length },
  ];

  const searchBlock = (
    <div className="flex flex-col gap-2">
      <div className="flex gap-2.5">
        <FriendSearchField
          value={searchQuery}
          onChange={setSearchQuery}
          label="Search by username"
          placeholder="Search by username"
          maxLength={32}
          disabled={disabled}
          className="min-w-0 flex-1"
        />
        <Button
          type="button"
          variant="gold"
          disabled={disabled || addable.length !== 1 || busy === addable[0]?.userId}
          onClick={addLookedUp}
          className="hidden shrink-0 px-5 sm:inline-flex"
        >
          Add friend
        </Button>
        <Button
          type="button"
          variant="gold"
          disabled={disabled || addable.length !== 1 || busy === addable[0]?.userId}
          onClick={addLookedUp}
          aria-label="Add friend"
          className="inline-flex shrink-0 px-4 sm:hidden"
        >
          Add
        </Button>
      </div>
      <p className="text-xs text-muted">Usernames are exact — try the full name.</p>
    </div>
  );

  const inviteLinkRow =
    inviteLink && userId ? (
      <div className="flex items-center gap-3 rounded-2xl border border-dashed border-brass/70 bg-lobby-card px-4 py-3">
        <p className="min-w-0 flex-1 truncate text-sm text-primary">
          <span className="font-semibold">Your invite link</span>
          <span className="ml-2 text-muted">{displayFriendLink(inviteLink.url, inviteLink.code)}</span>
        </p>
        <Button type="button" variant="textBrass" onClick={() => void copyInviteLink()} className="shrink-0">
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    ) : null;

  const workspace = (
    <section className="flex min-w-0 flex-col gap-4">
      {variant === 'embedded' ? inviteActions : null}
      {variant === 'embedded' ? searchBlock : null}
      {variant === 'embedded' ? inviteLinkRow : null}

      {searchResults.length > 0 ? (
        <ul className="surface-list">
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
                  <Button type="button" variant="gold" size="sm" disabled={disabled || busy === u.userId} onClick={() => void onAddFriend(u.userId)}>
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
        <p className="surface-empty px-3 py-3 text-sm text-muted">
          No user named <span className="font-semibold text-primary">{searchQuery.trim()}</span>
        </p>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-sidebar/10">
        <Tabs
          label="Friends, requests, groups, and suggestions"
          variant="underline"
          idPrefix="social-tab"
          selected={socialTab}
          onSelect={(tab) => {
            setSocialTab(tab);
            if (tab !== 'groups') setShowCreateGroup(false);
          }}
          disabled={disabled}
          className="-mb-px border-t-0"
          options={tabs.map((tab) => ({
            id: tab.id,
            label: tab.label,
            panelId: `social-panel-${tab.id}`,
            badge:
              tab.count > 0 ? (
                <span className="text-xs font-semibold text-caption">{tab.count}</span>
              ) : null,
          }))}
        />
        {socialTab === 'friends' ? (
          <Button
            variant="row"
            type="button"
            role="switch"
            aria-checked={onlineOnly}
            onClick={() => setOnlineOnly((on) => !on)}
            className="mb-2 gap-2 px-0"
          >
            <span className={cn('relative h-5 w-9 rounded-full', onlineOnly ? 'bg-positive' : 'border border-line bg-raised')}>
              <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow-soft', onlineOnly ? 'right-0.5' : 'left-0.5')} />
            </span>
            Online only
          </Button>
        ) : null}
      </div>

      {socialTab === 'pending' ? (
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

      {socialTab === 'groups' ? (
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
          onOpenCreate={() => {
            closeMemberEditor();
            setConfirmDeleteId(null);
            setError(null);
            setShowCreateGroup(true);
          }}
          onCloseCreate={() => setShowCreateGroup(false)}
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

      {socialTab === 'suggestions' ? (
        <div role="tabpanel" id="social-panel-suggestions" aria-labelledby="social-tab-suggestions">
          {suggestions.length === 0 ? (
            <div className="surface-empty-lg">
              <p className="text-sm font-semibold text-primary">No suggestions right now</p>
              <p className="mt-1 text-xs text-muted">People you may know will show up here.</p>
            </div>
          ) : (
            <FriendSuggestions
              suggestions={suggestions}
              busy={busy}
              disabled={disabled}
              onAdd={(id) => void onAddFriend(id)}
              onDismiss={(s) => void onDismissSuggestion(s)}
            />
          )}
        </div>
      ) : null}

      {socialTab === 'friends' ? (
        <div role="tabpanel" id="social-panel-friends" aria-labelledby="social-tab-friends">
          <FriendList
            friends={friends}
            busy={busy}
            disabled={disabled}
            onlineOnly={onlineOnly}
            onRemoveFriend={(f) => void onRemoveFriend(f)}
            onChallenge={(id) => void onChallenge(id)}
            onGift={(f) => setGiftFriend(f)}
          />
        </div>
      ) : null}

      {variant === 'page' ? <div className="lg:hidden">{inviteLinkRow}</div> : null}
    </section>
  );

  const rail = showRail ? (
    <aside className="hidden w-full flex-col gap-4 lg:flex lg:w-[320px] lg:shrink-0">
      <section className="surface-card">
        <h2 className="font-display text-base font-bold text-primary">Requests</h2>
        {incoming.length === 0 && challenges.length === 0 ? (
          <p className="py-3 text-xs text-muted">No pending friend requests.</p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {incoming.map((req) => (
              <li key={req.id} className="flex items-center gap-2.5 py-3">
                <PlayerAvatar userId={req.from.userId} avatarId={req.from.avatarId} avatarUrl={req.from.avatarUrl} size={36} title={req.from.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-primary">{req.from.name}</p>
                  <p className="text-xs text-muted">Wants to be friends</p>
                </div>
                <Button type="button" variant="gold" size="sm" disabled={disabled || busy === req.id} onClick={() => void onRespond(req.id, true)}>
                  Accept
                </Button>
              </li>
            ))}
            {challenges.map((challenge) => (
              <li key={challenge.id} className="flex items-center gap-2.5 py-3">
                <PlayerAvatar userId={challenge.challenger.userId} avatarId={challenge.challenger.avatarId} avatarUrl={challenge.challenger.avatarUrl} size={36} title={challenge.challenger.name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-primary">{challenge.challenger.name}</p>
                  <p className="text-xs text-muted">{challenge.groupName ? challenge.groupName : 'Invited you to play'}</p>
                </div>
                <Button type="button" variant="gold" size="sm" disabled={disabled || busy === `join-${challenge.id}`} onClick={() => void onJoinChallenge(challenge)}>
                  Join
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="surface-card">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-primary">Groups</h2>
          <Button
            variant="text"
            type="button"
            disabled={disabled || friends.length === 0}
            onClick={() => {
              closeMemberEditor();
              setConfirmDeleteId(null);
              setError(null);
              setSocialTab('groups');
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
              <li key={group.id} className="flex items-center gap-3 py-3">
                <MemberAvatarStack members={group.members} selfUserId={userId} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-primary">{group.name}</p>
                  <p className="text-xs text-muted">
                    {group.members.length} {group.members.length === 1 ? 'person' : 'people'}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="textBrass"
                  disabled={disabled || busy === `invite-${group.id}`}
                  onClick={() => void onInviteGroup(group.id)}
                  className="shrink-0"
                >
                  {busy === `invite-${group.id}` ? 'Opening…' : 'Invite'}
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
        {variant === 'page' ? (
          <LobbyFeatured
            heading={pageHeading.heading}
            subtitle={pageHeading.subtitle}
            artSrc="/art/art-friends.webp"
            artAlt="Friends at a table"
          />
        ) : null}
        <section className="surface-card-lg flex flex-col gap-5 sm:flex-row sm:items-center">
          {imageSrc ? (
            <img src={resolvePublicImage(imageSrc)} alt={imageAlt || 'Friends at a table'} className="h-40 w-full rounded-2xl object-cover sm:h-44 sm:w-56" />
          ) : null}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">Free account</p>
            <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Poker is better with your people</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Create a free account to add friends, see when they are online, and challenge them to a table. Play money only.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button href={authHref('sign-up', '/friends')} variant="gold">Join free</Button>
              <Button href={authHref('sign-in', '/friends')} variant="ghost">Sign in</Button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {variant === 'page' ? (
        <LobbyFeatured
          heading={pageHeading.heading}
          subtitle={`${friends.length} ${friends.length === 1 ? 'friend' : 'friends'} · ${onlineCount} online now`}
          artSrc="/art/art-friends.webp"
          artAlt="Friends at a table"
        >
          <div className="flex flex-col gap-3">
            {searchBlock}
            <div className="hidden lg:block">{inviteLinkRow}</div>
            {inviteActions}
          </div>
        </LobbyFeatured>
      ) : null}
      <div className={cn('flex flex-col items-start gap-5', showRail && 'lg:flex-row')}>
        <div className="min-w-0 w-full flex-1">{workspace}</div>
        {rail}
      </div>
      {giftFriend && sessionToken ? (
        <GiftWhuffiesDialog
          open
          username={giftFriend.username ?? giftFriend.name}
          sessionToken={sessionToken}
          onClose={() => setGiftFriend(null)}
          onSent={() => setGiftFriend(null)}
        />
      ) : null}
    </div>
  );
}
