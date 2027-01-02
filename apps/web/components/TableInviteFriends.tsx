'use client';

import { useMemo, useState } from 'react';
import { FriendInvitePicker } from '@/components/FriendInvitePicker';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { cancelFriendChallenge, inviteTableFriends, resendFriendChallenge } from '@/lib/api';
import { useSession } from '@/lib/store';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { Modal } from '@/components/ui/Modal';

export const MAX_TABLE_SEATS = 9;

/** Pending invites the host sent for this table (live via social_sync). */
export function PendingTableInvites({ tableId }: { tableId: string }) {
  const sessionToken = useSession((s) => s.sessionToken);
  const outgoing = useSession((s) => s.social?.outgoingChallenges);
  const pending = useMemo(
    () => (outgoing ?? []).filter((c) => c.tableId === tableId),
    [outgoing, tableId],
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  if (pending.length === 0) return null;

  const run = async (id: string, action: 'cancel' | 'resend') => {
    if (!sessionToken || busyId) return;
    setBusyId(id);
    try {
      if (action === 'cancel') {
        await cancelFriendChallenge(id, { sessionToken, silent: true });
      } else {
        await resendFriendChallenge(id, { sessionToken, silent: true });
      }
    } catch {
      /* social_sync keeps the current list */
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div>
      <p className="hud-label">Invited · waiting to join</p>
      <ul className="mt-1.5 flex flex-col gap-2">
        {pending.map((c) => (
          <li
            key={c.id}
            className="flex items-center gap-1.5 rounded-full border border-sidebar/10 bg-page/50 py-0.5 pl-0.5 pr-2.5 text-xs text-primary"
          >
            <PlayerAvatar
              userId={c.challenged.userId}
              avatarId={c.challenged.avatarId}
              avatarUrl={c.challenged.avatarUrl}
              size={22}
            />
            <span className="min-w-0 flex-1 truncate">{c.challenged.name}</span>
            {typeof c.seat === 'number' ? (
              <span className="tabular-nums text-muted">Seat {c.seat + 1}</span>
            ) : null}
            <Button
              type="button"
              variant="text"
              size="sm"
              disabled={busyId === c.id}
              onClick={() => void run(c.id, 'resend')}
            >
              Resend
            </Button>
            <Button
              type="button"
              variant="textDanger"
              size="sm"
              disabled={busyId === c.id}
              onClick={() => void run(c.id, 'cancel')}
            >
              Cancel
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Friend picker + Invite button for a hosted table (lobby and in-game). */
export function TableInviteFriends({
  tableId,
  seatedUserIds,
  seatedCount,
  help,
  pickerTitle = 'Invite friends',
  previewLimit,
}: {
  tableId: string;
  /** Humans already at the table — hidden from the picker. */
  seatedUserIds: string[];
  seatedCount: number;
  help?: string;
  /** Empty string hides the picker's own heading (the lobby card already has one). */
  pickerTitle?: string;
  previewLimit?: number;
}) {
  const sessionToken = useSession((s) => s.sessionToken);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);
  useToastOnMessage(notice, 'success');
  const openSlots = Math.max(0, MAX_TABLE_SEATS - seatedCount);

  const invite = async () => {
    if (!sessionToken || selected.length === 0) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await inviteTableFriends(tableId, selected, { sessionToken, silent: true });
      const n = res.inviteCount;
      setNotice(`Invited ${n} friend${n === 1 ? '' : 's'}`);
      setSelected([]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invite failed');
    } finally {
      setBusy(false);
    }
  };

  if (openSlots === 0) {
    return (
      <p className="field-help">Table is full ({MAX_TABLE_SEATS} players) — no more invites.</p>
    );
  }

  return (
    <div className="space-y-2.5">
      <FriendInvitePicker
        sessionToken={sessionToken}
        selectedIds={selected}
        onChange={(ids) => {
          setSelected(ids);
          setNotice(null);
        }}
        disabled={busy}
        maxSelect={openSlots}
        excludeUserIds={seatedUserIds}
        title={pickerTitle || undefined}
        previewLimit={previewLimit}
        showSelectOnline={false}
        help={
          pickerTitle
            ? (help ?? `Up to ${openSlots} more · seats are added for invited friends (max ${MAX_TABLE_SEATS}).`)
            : ""
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        {!pickerTitle && help ? (
          <p className="field-help m-0 flex-1">{help}</p>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="ink"
          disabled={busy || selected.length === 0}
          onClick={() => void invite()}
        >
          {busy ? 'Inviting…' : selected.length > 0 ? `Invite ${selected.length}` : 'Invite'}
        </Button>
      </div>
    </div>
  );
}

/** In-game sheet for the host to invite more friends mid-session. */
export function TableInviteSheet({
  open,
  onClose,
  tableId,
  seatedUserIds,
  seatedCount,
  inLobby = false,
}: {
  open: boolean;
  onClose: () => void;
  tableId: string;
  seatedUserIds: string[];
  seatedCount: number;
  inLobby?: boolean;
}) {
  if (!open) return null;
  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="table-invite-title"
      size="md"
      bare
      overlayClassName="lobby-paper bg-overlay/55 backdrop-blur-[3px]"
      panelClassName="surface-modal"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-sidebar/10 px-4 py-3">
        <h2 id="table-invite-title" className="font-display text-lg font-bold text-sidebar">
          Invite friends
        </h2>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-3">
        <p className="text-xs text-muted">
          {inLobby
            ? `Invited friends get a reserved seat you can cancel (max ${MAX_TABLE_SEATS}).`
            : `Seats are added for invited friends (max ${MAX_TABLE_SEATS}). During a hand, new seats open when the hand ends.`}
        </p>
        <PendingTableInvites tableId={tableId} />
        <TableInviteFriends
          tableId={tableId}
          seatedUserIds={seatedUserIds}
          seatedCount={seatedCount}
        />
      </div>
    </Modal>
  );
}
