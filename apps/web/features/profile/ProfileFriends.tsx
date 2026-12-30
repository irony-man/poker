'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { fetchPublicUserFriends, type PublicFriend } from '@/lib/api';
import { publicProfileHref } from '@/lib/publicProfile';

function friendStatus(friend: PublicFriend): string | null {
  if (friend.playing?.isPrivate) return 'At a table';
  if (friend.playing?.name) return `At ${friend.playing.name}`;
  if (friend.playing?.tableId) return 'At a table';
  if (friend.online === true) return 'In lobby';
  if (friend.online === false) return 'Offline';
  return null;
}

export function ProfileFriends({
  username,
  friendCount,
  sessionToken,
}: {
  username: string;
  friendCount: number;
  sessionToken?: string | null;
}) {
  const [friends, setFriends] = useState<PublicFriend[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setFriends(null);
    setError(null);
    void fetchPublicUserFriends(username, sessionToken)
      .then((data) => {
        if (!cancelled) setFriends(data.friends);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setFriends([]);
          setError(err instanceof Error ? err.message : 'Could not load friends');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [username, sessionToken]);

  return (
    <section className="surface-card p-4 sm:p-5">
      <h2 className="font-display text-xl font-bold text-primary">
        Friends{friends ? ` (${friends.length})` : ''}
      </h2>
      {error ? <p className="mt-3 text-sm text-danger">{error}</p> : null}
      {friends == null ? (
        <p className="mt-3 text-sm text-muted">Loading friends…</p>
      ) : friends.length === 0 && !error ? (
        <p className="mt-3 text-sm text-muted">
          {friendCount > 0 ? 'No friends to show.' : `${username} has no friends yet.`}
        </p>
      ) : (
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          {friends.map((friend) => {
            const handle = friend.username || friend.name;
            const status = friendStatus(friend);
            const tableId = friend.playing && !friend.playing.isPrivate ? friend.playing.tableId : null;
            return (
              <li
                key={friend.userId}
                className="flex items-center gap-3 rounded-[20px] border border-line bg-lobby-card px-3.5 py-3 shadow-soft"
              >
                <Link
                  href={publicProfileHref(handle)}
                  className="relative shrink-0 rounded-full outline-none focus-visible:ring-2 focus-visible:ring-sidebar/40"
                  title={`View ${handle}`}
                >
                  <PlayerAvatar
                    userId={friend.userId}
                    avatarId={friend.avatarId}
                    avatarUrl={friend.avatarUrl}
                    size={52}
                    title={friend.name}
                  />
                  {friend.online != null ? (
                    <span
                      className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-lobby-card ${friend.online ? 'bg-positive' : 'bg-caption'}`}
                      title={friend.online ? 'Online' : 'Offline'}
                      aria-hidden
                    />
                  ) : null}
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    href={publicProfileHref(handle)}
                    className="block truncate text-[15px] font-bold text-primary hover:underline"
                  >
                    {friend.name}
                  </Link>
                  <p className="truncate text-xs text-muted">@{handle}</p>
                  {status ? <p className="truncate text-xs text-muted">{status}</p> : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {tableId ? (
                    <Button href={`/table/${tableId}`} variant="gold" size="sm">
                      Join
                    </Button>
                  ) : null}
                  <Button href={publicProfileHref(handle)} variant="ghost" size="sm">
                    Profile
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
