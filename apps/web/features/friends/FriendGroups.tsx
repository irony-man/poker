import { useRef, useState } from "react";
import { PlayerAvatar } from "@/components/PlayerAvatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { TextField } from "@/components/ui/TextField";
import type { ActiveCrewTable, FriendGroup, FriendProfile, IncomingCrewInvite } from "@/lib/api";
import { InviteTableIcon, PlusIcon, XIcon } from "./icons";
import { FriendToggleRow, MemberAvatarStack } from "./rows";
import {
  FriendSearchField,
  NoFriendMatches,
  matchesFriendQuery,
  normalizeQuery,
} from "./search";

const MAX_MEMBERS = 8;
const MAX_NAME = 40;

function friendCountLabel(n: number): string {
  return `${n} friend${n === 1 ? "" : "s"}`;
}

function CloseButton({
  label,
  onClick,
}: {
  label: string;
  onClick: () => void;
}) {
  return (
    <Button variant="iconGhost"
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="shrink-0"
    >
      <XIcon className="h-4 w-4" />
    </Button>
  );
}

function MemberPicker({
  label,
  hint,
  friends,
  selected,
  disabled,
  maxSelect = MAX_MEMBERS,
  onToggle,
}: {
  label: string;
  hint?: string;
  friends: FriendProfile[];
  selected: Set<string>;
  disabled: boolean;
  maxSelect?: number;
  onToggle: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const atCap = selected.size >= maxSelect;
  const q = normalizeQuery(query);
  const visible = q ? friends.filter((f) => matchesFriendQuery(f, q)) : friends;
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="hud-label">{label}</span>
        <span
          className={`text-[11px] font-semibold tabular-nums ${atCap ? "text-danger" : "text-muted"}`}
          aria-live="polite"
        >
          {selected.size} of {maxSelect} selected
        </span>
      </div>
      {hint ? <p className="-mt-1 text-xs text-muted">{hint}</p> : null}
      {friends.length > 0 ? (
        <FriendSearchField value={query} onChange={setQuery} />
      ) : null}
      {visible.length === 0 && q ? (
        <NoFriendMatches query={query} onClear={() => setQuery("")} />
      ) : null}
      <ul className="max-h-56 space-y-1.5 overflow-y-auto pr-0.5">
        {visible.map((f) => {
          const isOn = selected.has(f.userId);
          return (
            <li key={f.userId}>
              <FriendToggleRow
                friend={f}
                selected={isOn}
                disabled={disabled || (!isOn && atCap)}
                showOnline
                onToggle={() => onToggle(f.userId)}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function FriendGroups({
  groups,
  friends,
  friendIds,
  userId,
  busy,
  disabled,
  incomingInvites,
  liveTables = [],
  showCreateGroup,
  newGroupName,
  selectedMembers,
  invitingGroupId,
  inviteMembers,
  confirmDeleteId,
  confirmLeaveId,
  onOpenCreate,
  onCloseCreate,
  onCreateGroup,
  onNewGroupName,
  onToggleMember,
  onInviteGroup,
  onOpenInvite,
  onCloseInvite,
  onToggleInviteMember,
  onSendInvites,
  onCancelInvite,
  onRemoveMember,
  onRespondInvite,
  onConfirmDelete,
  onCancelDelete,
  onDeleteGroup,
  onConfirmLeave,
  onCancelLeave,
  onLeaveGroup,
}: {
  groups: FriendGroup[];
  friends: FriendProfile[];
  friendIds: Set<string>;
  userId: string | null;
  busy: string | null;
  disabled: boolean;
  incomingInvites: IncomingCrewInvite[];
  liveTables?: ActiveCrewTable[];
  showCreateGroup: boolean;
  newGroupName: string;
  selectedMembers: Set<string>;
  invitingGroupId: string | null;
  inviteMembers: Set<string>;
  confirmDeleteId: string | null;
  confirmLeaveId: string | null;
  onOpenCreate: () => void;
  onCloseCreate: () => void;
  onCreateGroup: (e: React.FormEvent) => void;
  onNewGroupName: (value: string) => void;
  onToggleMember: (id: string) => void;
  onInviteGroup: (groupId: string) => void;
  onOpenInvite: (group: FriendGroup) => void;
  onCloseInvite: () => void;
  onToggleInviteMember: (id: string) => void;
  onSendInvites: (groupId: string) => void;
  onCancelInvite: (inviteId: string) => void;
  onRemoveMember: (group: FriendGroup, memberUserId: string) => void;
  onRespondInvite: (inviteId: string, accept: boolean) => void;
  onConfirmDelete: (groupId: string) => void;
  onCancelDelete: () => void;
  onDeleteGroup: (groupId: string) => void;
  onConfirmLeave: (groupId: string) => void;
  onCancelLeave: () => void;
  onLeaveGroup: (groupId: string) => void;
}) {
  const [groupQuery, setGroupQuery] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  const gq = normalizeQuery(groupQuery);
  const visibleGroups = gq
    ? groups.filter(
        (g) =>
          g.id === invitingGroupId ||
          normalizeQuery(g.name).includes(gq) ||
          g.members.some(
            (m) => m.userId !== userId && matchesFriendQuery(m, gq),
          ),
      )
    : groups;

  function playableMembers(g: FriendGroup): FriendProfile[] {
    return g.members.filter(
      (m) => m.userId !== userId && friendIds.has(m.userId),
    );
  }

  function memberNames(g: FriendGroup): string {
    const owner = g.members.find((m) => m.userId === g.ownerUserId);
    const rest = g.members.filter((m) => m.userId !== g.ownerUserId);
    return [owner, ...rest]
      .filter((m): m is FriendProfile => Boolean(m))
      .map((m) => {
        if (m.userId === userId) return "You";
        return m.userId === g.ownerUserId ? `${m.name} (host)` : m.name;
      })
      .join(", ");
  }

  function inviteSlotsLeft(g: FriendGroup): number {
    const pending = g.pendingInvites?.length ?? 0;
    const friendsInCrew = g.members.filter((m) => m.userId !== g.ownerUserId).length;
    return Math.max(0, MAX_MEMBERS - friendsInCrew - pending);
  }

  function inviteCandidates(g: FriendGroup): FriendProfile[] {
    const taken = new Set([
      ...g.members.map((m) => m.userId),
      ...(g.pendingInvites ?? []).map((invite) => invite.to.userId),
    ]);
    return friends.filter((f) => !taken.has(f.userId));
  }

  const noFriends = friends.length === 0;
  const trimmedName = newGroupName.trim();
  const createBusy = busy === "create-group";

  const createForm = (
    <form
      onSubmit={onCreateGroup}
      className="flex flex-col gap-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id="new-group-title" className="font-heading-sub">
            New crew
          </h3>
          <p id="new-group-desc" className="mt-0.5 text-xs text-muted">
            Name the crew, then invite friends. They join after they accept.
          </p>
        </div>
        <CloseButton label="Cancel new crew" onClick={onCloseCreate} />
      </div>

      <TextField
        ref={nameRef}
        variant="hud"
        label="Crew name"
        value={newGroupName}
        onChange={(e) => onNewGroupName(e.target.value)}
        placeholder="e.g. Friday night"
        maxLength={MAX_NAME}
        required
        autoComplete="off"
      />

      <MemberPicker
        label="Friends to invite"
        hint="You're always in the crew. Invites need an accept."
        friends={friends}
        selected={selectedMembers}
        disabled={disabled}
        onToggle={onToggleMember}
      />

      <div className="flex flex-col gap-3 border-t border-sidebar/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted">
          {!trimmedName
            ? "Give your crew a name to continue."
            : selectedMembers.size === 0
              ? "Just you for now. You can invite friends later."
              : `You + ${friendCountLabel(selectedMembers.size)} invited`}
        </p>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={onCloseCreate}
            className="flex-1 sm:flex-none"
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={disabled || createBusy || !trimmedName}
            className="flex-1 disabled:shadow-none sm:flex-none"
          >
            {createBusy ? "Creating…" : "Create crew"}
          </Button>
        </div>
      </div>
    </form>
  );

  return (
    <section className="mt-3 flex min-w-0 flex-col gap-3">
      <Modal
        open={showCreateGroup}
        onClose={onCloseCreate}
        labelledBy="new-group-title"
        describedBy="new-group-desc"
        size="lg"
        initialFocusRef={nameRef}
        overlayClassName="lobby-paper bg-overlay/55 backdrop-blur-[3px]"
        panelClassName="surface-modal"
        contentClassName="p-4 sm:p-5"
      >
        {createForm}
      </Modal>

      {incomingInvites.length > 0 ? (
        <section className="surface-card">
          <h2 className="font-display text-base font-bold text-primary">Crew invites</h2>
          <ul className="mt-2 divide-y divide-line">
            {incomingInvites.map((invite) => {
              const actionBusy = busy === `crew-invite-${invite.id}`;
              return (
                <li key={invite.id} className="flex flex-wrap items-center gap-3 py-3">
                  <PlayerAvatar
                    userId={invite.from.userId}
                    avatarId={invite.from.avatarId}
                    avatarUrl={invite.from.avatarUrl}
                    size={36}
                    title={invite.from.name}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-primary">{invite.groupName}</p>
                    <p className="text-xs text-muted">{invite.from.name} invited you</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="gold"
                      size="sm"
                      disabled={disabled || actionBusy}
                      onClick={() => onRespondInvite(invite.id, true)}
                    >
                      Accept
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={disabled || actionBusy}
                      onClick={() => onRespondInvite(invite.id, false)}
                    >
                      Decline
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {groups.length > 0 ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-muted">
            {groups.length} crew{groups.length === 1 ? "" : "s"}
          </p>
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={onOpenCreate}
            className="inline-flex items-center gap-1.5"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            New crew
          </Button>
        </div>
      ) : null}

      {groups.length > 0 ? (
        <FriendSearchField
          value={groupQuery}
          onChange={setGroupQuery}
          placeholder="Search crews or members"
        />
      ) : null}

      {groups.length > 0 && visibleGroups.length === 0 ? (
        <NoFriendMatches
          query={groupQuery}
          noun="crews"
          onClear={() => setGroupQuery("")}
        />
      ) : null}

      {groups.length === 0 && incomingInvites.length === 0 ? (
        <div className="surface-empty-lg">
          <p className="text-sm font-medium text-primary">No crews yet</p>
          <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted">
            Make a crew of friends, invite them to join, then start a private
            table for everyone in one tap.
          </p>
          <Button
            size="sm"
            disabled={disabled}
            onClick={onOpenCreate}
            className="mt-4 inline-flex items-center gap-1.5"
          >
            <PlusIcon className="h-3.5 w-3.5" />
            Create your first crew
          </Button>
          {noFriends ? (
            <p className="mt-3 text-xs font-medium text-sidebar">
              Add a friend first if you want to invite people.
            </p>
          ) : null}
        </div>
      ) : null}

      {visibleGroups.length > 0 ? (
        <ul className="space-y-3">
          {visibleGroups.map((g) => {
            const inviting = invitingGroupId === g.id;
            const playable = playableMembers(g);
            const starting = busy === `invite-${g.id}`;
            const live = liveTables.find((table) => table.groupId === g.id);
            const sending = busy === `crew-send-${g.id}`;
            const deleting = busy === `delete-${g.id}`;
            const leaving = busy === `leave-${g.id}`;
            const pending = g.pendingInvites ?? [];
            const slotsLeft = inviteSlotsLeft(g);
            const candidates = inviteCandidates(g);

            if (inviting) {
              return (
                <li
                  key={g.id}
                  className="flex flex-col gap-4 rounded-2xl border border-line bg-raised p-4 shadow-elev-sm sm:p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-heading-sub truncate">{g.name}</h3>
                      <p className="mt-0.5 text-xs text-muted">
                        Invite friends to this crew. They join after they accept.
                      </p>
                    </div>
                    <CloseButton label="Close invite" onClick={onCloseInvite} />
                  </div>

                  {candidates.length === 0 ? (
                    <p className="text-sm text-muted">
                      {friends.length === 0
                        ? "Add a friend before inviting anyone."
                        : "Every friend is already in this crew or has a pending invite."}
                    </p>
                  ) : (
                    <MemberPicker
                      label="Friends to invite"
                      hint={`${slotsLeft} seat${slotsLeft === 1 ? "" : "s"} left in this crew.`}
                      friends={candidates}
                      selected={inviteMembers}
                      disabled={disabled || slotsLeft === 0}
                      maxSelect={slotsLeft}
                      onToggle={onToggleInviteMember}
                    />
                  )}

                  <div className="flex flex-col gap-3 border-t border-sidebar/10 pt-4 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-muted">
                      {inviteMembers.size === 0
                        ? "Select friends to send invites."
                        : `${friendCountLabel(inviteMembers.size)} selected`}
                    </p>
                    <div className="flex gap-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={onCloseInvite}
                        className="flex-1 sm:flex-none"
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        disabled={disabled || sending || inviteMembers.size === 0}
                        onClick={() => onSendInvites(g.id)}
                        className="flex-1 disabled:shadow-none sm:flex-none"
                      >
                        {sending ? "Sending…" : "Send invites"}
                      </Button>
                    </div>
                  </div>
                </li>
              );
            }

            return (
              <li
                key={g.id}
                className="rounded-2xl border border-line bg-raised p-4"
              >
                <div className="flex items-center gap-3">
                  <MemberAvatarStack members={g.members} selfUserId={userId} />
                  <div className="min-w-0 flex-1">
                    <h3 className="font-heading-sub truncate">{g.name}</h3>
                    <p
                      className="mt-0.5 truncate text-xs text-muted"
                      title={memberNames(g)}
                    >
                      {memberNames(g)}
                    </p>
                    {live ? (
                      <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-positive">
                        <span className="crew-live-dot" aria-hidden />
                        Live · {live.seatedCount}/{live.maxSeats} seated
                      </p>
                    ) : null}
                  </div>
                  <Button
                    size="sm"
                    disabled={disabled || starting}
                    onClick={() => onInviteGroup(g.id)}
                    aria-label={
                      live
                        ? `Join the live table for ${g.name}`
                        : `Start a table with ${g.name}`
                    }
                    title={
                      live
                        ? "Join this crew table — members can sit while it is running"
                        : "Open a crew table that stays up until the last player leaves"
                    }
                    className="inline-flex shrink-0 items-center gap-1.5 disabled:shadow-none"
                  >
                    <InviteTableIcon className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {starting ? "Opening…" : live ? "Join table" : "Start table"}
                    </span>
                  </Button>
                </div>

                {g.isOwner && pending.length > 0 ? (
                  <ul className="mt-3 space-y-1.5">
                    {pending.map((invite) => (
                      <li
                        key={invite.id}
                        className="flex items-center gap-2 rounded-xl border border-dashed border-sidebar/20 px-3 py-2"
                      >
                        <PlayerAvatar
                          userId={invite.to.userId}
                          avatarId={invite.to.avatarId}
                          avatarUrl={invite.to.avatarUrl}
                          size={24}
                          title={invite.to.name}
                        />
                        <span className="min-w-0 flex-1 truncate text-xs text-primary">
                          {invite.to.name}
                          <span className="text-muted"> · invite pending</span>
                        </span>
                        <Button
                          variant="text"
                          type="button"
                          disabled={disabled || busy === `crew-cancel-${invite.id}`}
                          onClick={() => onCancelInvite(invite.id)}
                        >
                          Cancel
                        </Button>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {g.isOwner && g.members.length > 1 ? (
                  <ul className="mt-3 divide-y divide-line">
                    {g.members
                      .filter((m) => m.userId !== g.ownerUserId)
                      .map((m) => (
                        <li key={m.userId} className="flex items-center gap-2 py-2">
                          <PlayerAvatar
                            userId={m.userId}
                            avatarId={m.avatarId}
                            avatarUrl={m.avatarUrl}
                            size={24}
                            title={m.name}
                          />
                          <span className="min-w-0 flex-1 truncate text-xs font-medium text-primary">
                            {m.name}
                          </span>
                          <Button
                            variant="textDanger"
                            type="button"
                            disabled={disabled || busy === `remove-member-${g.id}-${m.userId}`}
                            onClick={() => onRemoveMember(g, m.userId)}
                          >
                            Remove
                          </Button>
                        </li>
                      ))}
                  </ul>
                ) : null}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-sidebar/10 pt-3 text-xs">
                  <span className="text-muted">
                    {g.members.length} member{g.members.length === 1 ? "" : "s"}
                    {g.isOwner ? "" : " · shared with you"}
                    {pending.length > 0 ? ` · ${pending.length} pending` : ""}
                    {playable.length === 0 ? " · invite friends to play" : ""}
                  </span>

                  {g.isOwner ? (
                    confirmDeleteId === g.id ? (
                      <span className="flex items-center gap-2" role="alert">
                        <span className="text-muted">Delete this crew?</span>
                        <Button
                          variant="textDanger"
                          type="button"
                          disabled={disabled || deleting}
                          onClick={() => onDeleteGroup(g.id)}
                        >
                          {deleting ? "Deleting…" : "Delete"}
                        </Button>
                        <Button
                          variant="text"
                          type="button"
                          onClick={onCancelDelete}
                        >
                          Keep
                        </Button>
                      </span>
                    ) : (
                      <span className="flex items-center gap-1">
                        <Button
                          variant="text"
                          type="button"
                          disabled={disabled || slotsLeft === 0}
                          onClick={() => onOpenInvite(g)}
                        >
                          Invite
                        </Button>
                        <Button
                          variant="textDanger"
                          type="button"
                          disabled={disabled}
                          onClick={() => onConfirmDelete(g.id)}
                        >
                          Delete
                        </Button>
                      </span>
                    )
                  ) : confirmLeaveId === g.id ? (
                    <span className="flex items-center gap-2" role="alert">
                      <span className="text-muted">Leave this crew?</span>
                      <Button
                        variant="textDanger"
                        type="button"
                        disabled={disabled || leaving}
                        onClick={() => onLeaveGroup(g.id)}
                      >
                        {leaving ? "Leaving…" : "Leave"}
                      </Button>
                      <Button
                        variant="text"
                        type="button"
                        onClick={onCancelLeave}
                      >
                        Stay
                      </Button>
                    </span>
                  ) : (
                    <Button
                      variant="text"
                      type="button"
                      disabled={disabled}
                      onClick={() => onConfirmLeave(g.id)}
                    >
                      Leave
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
