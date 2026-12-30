'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AccountHeader } from '@/features/account/AccountHeader';
import { PageSkeleton } from '@/components/skeleton';
import { LobbyPageShell } from '@/components/LobbyPageShell';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ProfileSubNav, type ProfileSubNavTab } from '@/components/ProfileSubNav';
import { Button } from '@/components/ui/Button';
import {
  fetchMe,
  fetchPrivacy,
  fetchWeeklyRank,
  listBlocks,
  unblockPlayer,
  updatePrivacy,
  type BlockedPlayer,
  type MeProfile,
  type PrivacySettings,
} from '@/lib/api';
import { useLobbySession } from '@/lib/useLobbySession';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { cn } from '@/lib/cn';

const VISIBILITY = [
  { id: 'everyone', label: 'Everyone' },
  { id: 'friends', label: 'Friends' },
  { id: 'only_me', label: 'Only me' },
] as const;

export default function ProfilePrivacyPage() {
  const router = useRouter();
  const { authReady, signedIn, sessionToken } = useLobbySession();
  const [profile, setProfile] = useState<MeProfile | null>(null);
  const [weeklyRank, setWeeklyRank] = useState<number | null>(null);
  const [privacy, setPrivacy] = useState<PrivacySettings | null>(null);
  const [blocks, setBlocks] = useState<BlockedPlayer[]>([]);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);

  useEffect(() => {
    if (!sessionToken) return;
    void Promise.all([
      fetchPrivacy(sessionToken),
      listBlocks(sessionToken),
      fetchMe(sessionToken, { silent: true }),
      fetchWeeklyRank(sessionToken).catch(() => null),
    ])
      .then(([next, blocked, me, rank]) => {
        setPrivacy(next);
        setBlocks(blocked.players ?? []);
        setProfile(me);
        setWeeklyRank(rank?.rank ?? null);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load privacy'));
  }, [sessionToken]);

  async function patch(body: Partial<PrivacySettings>) {
    if (!sessionToken || !privacy) return;
    try {
      const next = await updatePrivacy(sessionToken, body);
      setPrivacy(next);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not update privacy');
    }
  }

  if (!authReady) return <PageSkeleton variant="form" label="Loading…" />;

  const joined =
    profile?.createdAt != null
      ? new Date(profile.createdAt).toLocaleDateString(undefined, {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
        })
      : null;

  const selectTab = (next: ProfileSubNavTab) => {
    router.push(next === 'overview' ? '/profile' : `/profile?tab=${next}`);
  };

  return (
    <LobbyPageShell signedIn={signedIn} requireAuth>
      {profile ? (
        <div className="mb-5">
          <AccountHeader
            profile={profile}
            joined={joined}
            friendCount={profile.friendCount ?? 0}
            weeklyRank={weeklyRank}
            tab="account"
            title="Privacy & blocked players"
            onEdit={() => router.push('/profile/edit')}
            onFriends={() => router.push('/profile?tab=friends')}
            onWallet={(currency) => router.push(`/profile?tab=wallet&currency=${currency}`)}
            tabs={<ProfileSubNav selected="account" onSelect={selectTab} onDark />}
          />
        </div>
      ) : null}
      {error && !privacy ? (
        <p className="mb-4 text-sm text-muted">Could not load privacy.</p>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
          <h2 className="font-display text-lg font-bold text-primary">Who can…</h2>
          {privacy ? (
            <>
              <p className="mt-4 text-xs font-bold uppercase tracking-wide text-muted">See my profile</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {VISIBILITY.map((item) => (
                  <Button
                    variant={privacy.profileVisibility === item.id ? 'filterSelected' : 'filter'}
                    key={item.id}
                    type="button"
                    onClick={() => void patch({ profileVisibility: item.id })}
                    className="h-auto px-3 py-1.5"
                  >
                    {item.label}
                  </Button>
                ))}
              </div>
              <Row
                label="Send me table invites"
                value={privacy.tableInvitesFrom === 'friends' ? 'Friends' : 'Everyone'}
                onClick={() => void patch({ tableInvitesFrom: privacy.tableInvitesFrom === 'friends' ? 'everyone' : 'friends' })}
              />
              <Row
                label="Challenge me heads-up"
                value={privacy.challengesFrom === 'friends' ? 'Friends' : 'Everyone'}
                onClick={() => void patch({ challengesFrom: privacy.challengesFrom === 'friends' ? 'everyone' : 'friends' })}
              />
              <Toggle label="Show my online status" on={privacy.showOnlineStatus} onClick={() => void patch({ showOnlineStatus: !privacy.showOnlineStatus })} />
              <Toggle label="Show me in friend suggestions" on={privacy.allowFriendSuggestions} onClick={() => void patch({ allowFriendSuggestions: !privacy.allowFriendSuggestions })} />
              <Toggle
                label="Show my hands in Tables together"
                hint="Friends can open shared hands in Analysis."
                on={privacy.shareHandsWithFriends}
                onClick={() => void patch({ shareHandsWithFriends: !privacy.shareHandsWithFriends })}
              />
            </>
          ) : (
            <p className="mt-4 text-sm text-muted">Loading settings…</p>
          )}
        </section>
        <section className="rounded-[24px] border border-line bg-white p-5 shadow-elev-sm">
          <h2 className="font-display text-lg font-bold text-primary">Blocked players</h2>
          <ul className="mt-4 flex flex-col gap-3">
            {blocks.length === 0 ? <li className="text-sm text-muted">No blocked players.</li> : null}
            {blocks.map((player) => (
              <li key={player.userId} className="flex items-center gap-3">
                <PlayerAvatar avatarId={player.avatarId} avatarUrl={player.avatarUrl} userId={player.userId} size="md" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold text-primary">{player.name}</span>
                  <span className="block text-xs text-muted">{player.reason || 'Blocked'}</span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    if (!sessionToken) return;
                    void unblockPlayer(sessionToken, player.userId)
                      .then(() =>
                        setBlocks((prev) => prev.filter((row) => row.userId !== player.userId)),
                      )
                      .catch((err: unknown) =>
                        setError(err instanceof Error ? err.message : 'Could not unblock player'),
                      );
                  }}
                >
                  Unblock
                </Button>
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted">
            Blocked players can&apos;t message, invite or challenge you, and won&apos;t be seated at your private tables.
          </p>
        </section>
      </div>
    </LobbyPageShell>
  );
}

function Row({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <Button variant="settingRow" type="button" onClick={onClick}>
      <span className="text-sm font-semibold text-primary">{label}</span>
      <span className="rounded-full bg-brand-soft px-2.5 py-1 text-xs font-semibold text-primary">{value}</span>
    </Button>
  );
}

function Toggle({
  label,
  hint,
  on,
  onClick,
}: {
  label: string;
  hint?: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <Button variant="settingRow" type="button" onClick={onClick}>
      <span>
        <span className="block text-sm font-semibold text-primary">{label}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
      <span className={cn('relative h-6 w-11 rounded-full', on ? 'bg-positive' : 'bg-line-strong/40')}>
        <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-white', on ? 'left-5' : 'left-0.5')} />
      </span>
    </Button>
  );
}
