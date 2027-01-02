'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { Typography } from '@/components/ui/Typography';
import {
  listFriends,
  resolveInvite,
  type PendingChallenge,
} from '@/lib/api';
import { joinIncomingChallenge, socialSnapshotFromList } from '@/lib/socialInvites';
import { useSession } from '@/lib/store';

type InvitePreview = {
  name: string;
  meta: string;
};

const EMPTY_CHALLENGES: PendingChallenge[] = [];

function isTableInvite(challenge: PendingChallenge): boolean {
  return !challenge.kind || challenge.kind === 'table';
}

function challengeKindLabel(challenge: PendingChallenge): string {
  if (challenge.groupName) return challenge.groupName;
  switch (challenge.kind) {
    case 'contest':
      return 'Contest invite';
    case 'ludo':
      return 'Ludo table';
    case 'snakes':
      return 'Snakes & Ladders';
    case 'memory':
      return 'Memory Match';
    case 'courtpiece':
      return 'Court Piece';
    default:
      return 'Table invite';
  }
}

export function InvitedTables({
  sessionToken,
  ensureSession,
  onError,
  disabled,
  title = 'Invited tables',
  tablesOnly = true,
}: {
  sessionToken: string | null;
  ensureSession: () => Promise<{ sessionToken: string }>;
  onError?: (message: string | null) => void;
  disabled?: boolean;
  title?: string;
  tablesOnly?: boolean;
}) {
  const router = useRouter();
  const socialLoaded = useSession((s) => s.socialLoaded);
  const applySocial = useSession((s) => s.applySocial);
  const pendingChallenges = useSession((s) => s.social?.pendingChallenges ?? EMPTY_CHALLENGES);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [invitePreviews, setInvitePreviews] = useState<Record<string, InvitePreview>>({});

  const invites = tablesOnly ? pendingChallenges.filter(isTableInvite) : pendingChallenges;

  useEffect(() => {
    if (!sessionToken || socialLoaded) return;
    let cancelled = false;
    void listFriends({ sessionToken, silent: true })
      .then((data) => {
        if (!cancelled) applySocial(socialSnapshotFromList(data));
      })
      .catch(() => {
        /* social_sync remains source of truth */
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken, socialLoaded, applySocial]);

  useEffect(() => {
    const tableInvites = invites.filter((c) => isTableInvite(c) && /^\d{4,8}$/.test(c.inviteCode));
    if (tableInvites.length === 0) return;
    let cancelled = false;
    void Promise.all(
      tableInvites.map(async (challenge) => {
        try {
          const table = await resolveInvite(challenge.inviteCode);
          return [
            challenge.id,
            {
              name: table.name,
              meta: `${table.name} · code ${table.inviteCode} · ${table.config.smallBlind}/${table.config.bigBlind} · ${table.config.maxSeats} seats`,
            },
          ] as const;
        } catch {
          return [
            challenge.id,
            {
              name: challengeKindLabel(challenge),
              meta: `code ${challenge.inviteCode}`,
            },
          ] as const;
        }
      }),
    ).then((rows) => {
      if (cancelled) return;
      setInvitePreviews(Object.fromEntries(rows));
    });
    return () => {
      cancelled = true;
    };
  }, [pendingChallenges, tablesOnly]);

  async function joinChallenge(challenge: PendingChallenge) {
    if (joiningId) return;
    setJoiningId(challenge.id);
    onError?.(null);
    try {
      const session = await ensureSession();
      await joinIncomingChallenge(challenge, session.sessionToken, applySocial, router);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Could not join table');
    } finally {
      setJoiningId(null);
    }
  }

  return (
    <section className="host-card rounded-[24px] p-4 sm:p-5">
      <Typography as="h2" variant="heading" color="primary">
        {title}
      </Typography>
      {invites.length === 0 ? (
        <Typography as="p" variant="body" color="muted" className="mt-3">
          {sessionToken
            ? tablesOnly
              ? 'No table invites right now. When a friend invites you, it will show up here.'
              : 'No table invites right now. When a friend sends one, it will show up here.'
            : 'Sign in to see table invites from friends.'}
        </Typography>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {invites.map((challenge) => {
            const previewRow = invitePreviews[challenge.id];
            const hostName = challenge.challenger.username ?? challenge.challenger.name;
            return (
              <li key={challenge.id} className="flex items-center gap-3">
                <PlayerAvatar
                  userId={challenge.challenger.userId}
                  avatarId={challenge.challenger.avatarId}
                  avatarUrl={challenge.challenger.avatarUrl}
                  size={40}
                  title={hostName}
                />
                <div className="min-w-0 flex-1">
                  <Typography as="p" variant="body" color="primary" className="truncate font-semibold">
                    {hostName} invited you
                  </Typography>
                  <Typography as="p" variant="caption" color="muted" className="truncate">
                    {previewRow?.meta ??
                      `${challengeKindLabel(challenge)}${challenge.inviteCode ? ` · code ${challenge.inviteCode}` : ''}`}
                  </Typography>
                </div>
                <Button
                  variant="gold"
                  size="sm"
                  type="button"
                  disabled={disabled || joiningId === challenge.id}
                  onClick={() => void joinChallenge(challenge)}
                  className="min-h-9 shrink-0 px-3"
                >
                  {joiningId === challenge.id ? '…' : 'Join'}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
