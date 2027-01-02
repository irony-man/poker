'use client';

import Link from 'next/link';
import { useState } from 'react';
import { LobbyFeatured } from '@/components/LobbyFeatured';
import { Button } from '@/components/ui';
import { authHref } from '@/lib/authRedirect';
import {
  cancelCrewInvite,
  createFriendGroup,
  deleteFriendGroup,
  inviteCrewMember,
  inviteFriendGroup,
  leaveFriendGroup,
  respondCrewInvite,
  updateFriendGroup,
  type FriendGroup,
} from '@/lib/api';
import { useFriendsSocial } from '@/hooks/useFriendsSocial';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { useActiveCrewTables } from '@/lib/useActiveCrewTables';
import { FriendGroups } from './FriendGroups';

/** Crews: saved friend groups with invite / accept / decline. */
export function CrewPanel({
  disabled,
  onNavigateTable,
}: {
  disabled: boolean;
  onNavigateTable: (tableId: string, inviteCode: string) => void;
}) {
  const {
    userId,
    refreshSocial,
    friends,
    groups,
    incomingCrewInvites,
    busy,
    setBusy,
    error,
    setError,
    loadError,
    auth,
    friendIds,
    flash,
    refresh,
  } = useFriendsSocial({ disabled });
  useToastOnMessage(error ?? loadError);

  const [newGroupName, setNewGroupName] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<Set<string>>(new Set());
  const { tables: liveTables, refresh: refreshLiveTables } = useActiveCrewTables();
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [invitingGroupId, setInvitingGroupId] = useState<string | null>(null);
  const [inviteMembers, setInviteMembers] = useState<Set<string>>(new Set());
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmLeaveId, setConfirmLeaveId] = useState<string | null>(null);

  function toggleMember(id: string) {
    setSelectedMembers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < 8) next.add(id);
      return next;
    });
  }

  function toggleInviteMember(id: string) {
    const group = groups.find((g) => g.id === invitingGroupId);
    const pending = group?.pendingInvites?.length ?? 0;
    const friendsInCrew = group
      ? group.members.filter((m) => m.userId !== group.ownerUserId).length
      : 0;
    const cap = Math.max(0, 8 - friendsInCrew - pending);
    setInviteMembers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else if (next.size < cap) next.add(id);
      return next;
    });
  }

  function closeInvite() {
    setInvitingGroupId(null);
    setInviteMembers(new Set());
  }

  async function onCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    if (!newGroupName.trim()) {
      setError('Give your crew a name');
      return;
    }
    setBusy('create-group');
    setError(null);
    try {
      await createFriendGroup(
        { name: newGroupName.trim(), memberUserIds: [...selectedMembers] },
        auth(),
      );
      const invited = selectedMembers.size;
      setNewGroupName('');
      setSelectedMembers(new Set());
      setShowCreateGroup(false);
      flash(invited > 0 ? 'Crew created. Invites sent.' : 'Crew created');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create crew');
    } finally {
      setBusy(null);
    }
  }

  async function onInviteGroup(groupId: string) {
    setBusy(`invite-${groupId}`);
    setError(null);
    try {
      const result = await inviteFriendGroup(groupId, auth());
      await refreshLiveTables();
      onNavigateTable(result.tableId, result.inviteCode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not start table';
      setError(
        /invite friends/i.test(msg)
          ? 'Some people left your friends list. Invite them again if you want them in the crew.'
          : msg,
      );
    } finally {
      setBusy(null);
    }
  }

  async function onSendInvites(groupId: string) {
    setBusy(`crew-send-${groupId}`);
    setError(null);
    try {
      for (const targetUserId of inviteMembers) {
        await inviteCrewMember(groupId, targetUserId, auth());
      }
      closeInvite();
      flash(inviteMembers.size === 1 ? 'Invite sent' : 'Invites sent');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send invite');
    } finally {
      setBusy(null);
    }
  }

  async function onCancelInvite(inviteId: string) {
    setBusy(`crew-cancel-${inviteId}`);
    setError(null);
    try {
      await cancelCrewInvite(inviteId, auth());
      flash('Invite cancelled');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel invite');
    } finally {
      setBusy(null);
    }
  }

  async function onRemoveMember(group: FriendGroup, memberUserId: string) {
    setBusy(`remove-member-${group.id}-${memberUserId}`);
    setError(null);
    try {
      const memberUserIds = group.members
        .filter((m) => m.userId !== group.ownerUserId && m.userId !== memberUserId)
        .map((m) => m.userId);
      await updateFriendGroup(group.id, { memberUserIds }, auth());
      flash('Member removed');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove member');
    } finally {
      setBusy(null);
    }
  }

  async function onRespondInvite(inviteId: string, accept: boolean) {
    setBusy(`crew-invite-${inviteId}`);
    setError(null);
    try {
      await respondCrewInvite(inviteId, accept, auth());
      flash(accept ? 'Joined crew' : 'Invite declined');
      await refresh();
      void refreshSocial();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not respond to invite');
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
      if (invitingGroupId === groupId) closeInvite();
      flash('Crew deleted');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete crew');
    } finally {
      setBusy(null);
    }
  }

  async function onLeaveGroup(groupId: string) {
    setBusy(`leave-${groupId}`);
    setError(null);
    try {
      await leaveFriendGroup(groupId, auth());
      setConfirmLeaveId(null);
      flash('Left crew');
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not leave crew');
    } finally {
      setBusy(null);
    }
  }

  if (!userId) {
    return (
      <div className="flex flex-col gap-5">
        <LobbyFeatured
          heading="Your crews"
          subtitle="Save the friends you play with, invite them to a crew, and seat everyone in one tap."
          artSrc="/art/art-friends.webp"
          artAlt="Friends at a table"
        />
        <section className="surface-card-lg flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">Free account</p>
            <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">Crews need a free account</h2>
            <p className="mt-2 text-sm leading-6 text-muted">
              Sign in to create a crew, invite friends, and start a table together. Play money only.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button href={authHref('sign-up', '/crew')} variant="gold">Join free</Button>
              <Button href={authHref('sign-in', '/crew')} variant="ghost">Sign in</Button>
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <LobbyFeatured
        heading="Your crews"
        subtitle={`${groups.length} ${groups.length === 1 ? 'crew' : 'crews'}${
          incomingCrewInvites.length > 0
            ? ` · ${incomingCrewInvites.length} invite${incomingCrewInvites.length === 1 ? '' : 's'}`
            : ''
        }`}
        artSrc="/art/art-friends.webp"
        artAlt="Friends at a table"
      >
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="gold"
            disabled={disabled}
            onClick={() => {
              closeInvite();
              setConfirmDeleteId(null);
              setError(null);
              setShowCreateGroup(true);
            }}
          >
            New crew
          </Button>
          <Button href="/friends" variant="ghost">
            Friends
          </Button>
        </div>
      </LobbyFeatured>

      <FriendGroups
        groups={groups}
        friends={friends}
        friendIds={friendIds}
        userId={userId}
        busy={busy}
        disabled={disabled}
        incomingInvites={incomingCrewInvites}
        liveTables={liveTables}
        showCreateGroup={showCreateGroup}
        newGroupName={newGroupName}
        selectedMembers={selectedMembers}
        invitingGroupId={invitingGroupId}
        inviteMembers={inviteMembers}
        confirmDeleteId={confirmDeleteId}
        confirmLeaveId={confirmLeaveId}
        onOpenCreate={() => {
          closeInvite();
          setConfirmDeleteId(null);
          setError(null);
          setShowCreateGroup(true);
        }}
        onCloseCreate={() => setShowCreateGroup(false)}
        onCreateGroup={(e) => void onCreateGroup(e)}
        onNewGroupName={setNewGroupName}
        onToggleMember={toggleMember}
        onInviteGroup={(id) => void onInviteGroup(id)}
        onOpenInvite={(group) => {
          setShowCreateGroup(false);
          setConfirmDeleteId(null);
          setError(null);
          setInvitingGroupId(group.id);
          setInviteMembers(new Set());
        }}
        onCloseInvite={closeInvite}
        onToggleInviteMember={toggleInviteMember}
        onSendInvites={(id) => void onSendInvites(id)}
        onCancelInvite={(id) => void onCancelInvite(id)}
        onRemoveMember={(group, memberUserId) => void onRemoveMember(group, memberUserId)}
        onRespondInvite={(id, accept) => void onRespondInvite(id, accept)}
        onConfirmDelete={setConfirmDeleteId}
        onCancelDelete={() => setConfirmDeleteId(null)}
        onDeleteGroup={(id) => void onDeleteGroup(id)}
        onConfirmLeave={setConfirmLeaveId}
        onCancelLeave={() => setConfirmLeaveId(null)}
        onLeaveGroup={(id) => void onLeaveGroup(id)}
      />
      <p className="text-xs text-muted">
        Looking for people? <Link href="/friends" className="font-semibold text-primary hover:underline">Open Friends</Link>
      </p>
    </div>
  );
}
