'use client';
import { Button } from '@/components/ui';
import { TextField } from '@/components/ui';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PageSkeleton } from '@/components/skeleton';
import { ShellIcon } from '@/components/ShellIcon';
import { challengeFriend, listFriends, type FriendProfile } from '@/lib/api';
import { socialSnapshotFromList } from '@/lib/socialInvites';
import { useSession } from '@/lib/store';
import { useToastOnMessage } from '@/lib/useToastOnMessage';

const EMPTY_FRIENDS: FriendProfile[] = [];

export function NewMessageView({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const sessionToken = useSession((s) => s.sessionToken);
  const friends = useSession((s) => s.social?.friends ?? EMPTY_FRIENDS);
  const applySocial = useSession((s) => s.applySocial);

  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(friends.length === 0);
  const [inviting, setInviting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);

  useEffect(() => {
    if (!sessionToken || disabled) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    void listFriends({ sessionToken, silent: true })
      .then((data) => {
        if (cancelled) return;
        applySocial(socialSnapshotFromList(data));
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken, disabled, applySocial]);

  const sortedFriends = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...friends]
      .filter((f) => {
        if (!q) return true;
        const handle = (f.username ?? '').toLowerCase();
        return handle.includes(q) || f.name.toLowerCase().includes(q);
      })
      .sort((a, b) => Number(Boolean(b.online)) - Number(Boolean(a.online)));
  }, [friends, query]);

  const selectedFriend: FriendProfile | null = useMemo(
    () => friends.find((f) => f.userId === selectedId) ?? null,
    [friends, selectedId],
  );

  function toggleFriend(userId: string) {
    setSelectedId((prev) => (prev === userId ? null : userId));
  }

  function handleStartChat() {
    if (!selectedFriend) return;
    router.push(`/messages/${encodeURIComponent(selectedFriend.userId)}`);
  }

  async function handleSendTableInvite() {
    if (!sessionToken || inviting) return;
    if (!selectedFriend) {
      router.push('/host');
      return;
    }
    setInviting(true);
    setError(null);
    try {
      const res = await challengeFriend(selectedFriend.userId, { sessionToken, silent: true });
      router.push(`/table/${res.tableId}?invite=${encodeURIComponent(res.inviteCode)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create table invite');
      setInviting(false);
    }
  }

  if (disabled) {
    return (
      <div className="rounded-[20px] border-2 border-dashed border-line bg-[rgb(var(--lobby-card))] px-4 py-10 text-center">
        <p className="text-sm font-semibold text-primary">Sign in to start a chat</p>
      </div>
    );
  }

  return (
    <div className="messages-workspace flex h-full min-h-0 w-full flex-col overflow-hidden bg-white">
      <header className="flex shrink-0 items-center gap-3 border-b-2 border-line px-4 py-3.5">
        <Button
          href="/messages"
          variant="ghost"
          size="icon"
          className="h-10 w-10"
          aria-label="Back to messages"
        >
          <ShellIcon name="chevron-left" size={20} />
        </Button>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Compose</p>
          <h2 className="truncate font-display text-xl font-bold text-primary">Pick a friend</h2>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-4 py-4">
        <TextField
          variant="form"
          label="To"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search players"
          autoComplete="off"
        />

        {selectedFriend ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full border-2 border-line bg-[rgb(var(--lobby-card))] py-1 pl-1.5 pr-2.5 text-xs font-semibold text-primary shadow-soft">
              <PlayerAvatar
                userId={selectedFriend.userId}
                avatarId={selectedFriend.avatarId}
                avatarUrl={selectedFriend.avatarUrl}
                size={24}
                title={selectedFriend.name}
              />
              <span>{selectedFriend.username ?? selectedFriend.name}</span>
              <Button
                variant="iconGhost"
                type="button"
                onClick={() => setSelectedId(null)}
                className="h-4 w-4"
                aria-label={`Remove ${selectedFriend.username ?? selectedFriend.name}`}
              >
                <ShellIcon name="close" size={11} />
              </Button>
            </span>
          </div>
        ) : null}

        <div className="overflow-hidden rounded-[20px] border-2 border-sidebar/15 bg-[rgb(var(--lobby-card))]">
          <Button
            variant="row"
            type="button"
            disabled={inviting}
            onClick={() => void handleSendTableInvite()}
            className="w-full px-3.5 py-3"
          >
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-line bg-brass text-[rgb(var(--accent-ink))] shadow-soft">
              <ShellIcon name="play" size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-primary">
                {inviting ? 'Creating table invite…' : 'Send a table invite'}
              </span>
              <span className="block text-xs text-muted">Share a seat at one of your tables</span>
            </span>
            <ShellIcon name="chevron-right" size={18} className="shrink-0 text-muted" />
          </Button>
        </div>


        <div className="flex items-center justify-between px-0.5 pt-1">
          <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Friends</h3>
          {selectedFriend ? <span className="text-xs font-medium text-muted">1 selected</span> : null}
        </div>

        {loading ? (
          <PageSkeleton variant="rows" label="Loading friends…" />
        ) : sortedFriends.length === 0 ? (
          <div className="rounded-[18px] border-2 border-dashed border-line bg-[rgb(var(--lobby-card))] px-4 py-8 text-center">
            <p className="text-sm font-semibold text-primary">
              {query.trim() ? 'No friends match your search' : 'No friends yet'}
            </p>
            <Button href="/friends" variant="textBrass" className="mt-3 text-xs">
              Find friends
            </Button>
          </div>
        ) : (
          <ul className="flex flex-col gap-2">
            {sortedFriends.map((friend) => {
              const handle = friend.username ?? friend.name;
              const selected = selectedId === friend.userId;
              return (
                <li key={friend.userId}>
                  <Button
                    variant={selected ? 'choiceCardSelected' : 'choiceCard'}
                    type="button"
                    onClick={() => toggleFriend(friend.userId)}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
                    aria-pressed={selected}
                  >
                    <span className="relative shrink-0">
                      <PlayerAvatar
                        userId={friend.userId}
                        avatarId={friend.avatarId}
                        avatarUrl={friend.avatarUrl}
                        size={42}
                        title={friend.name}
                      />
                      {friend.online ? (
                        <span
                          className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-positive"
                          aria-hidden
                        />
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold text-primary">{handle}</span>
                      <span className="block truncate text-xs text-muted">
                        {friend.playing?.tableId
                          ? `At ${friend.playing.name}`
                          : friend.online
                            ? 'In lobby'
                            : friend.online === false
                              ? 'Offline'
                              : ''}
                      </span>
                    </span>
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${
                        selected
                          ? 'border-sidebar bg-sidebar text-on-chrome'
                          : 'border-line-strong bg-transparent'
                      }`}
                      aria-hidden
                    >
                      {selected ? <ShellIcon name="check" size={14} /> : null}
                    </span>
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="border-t-2 border-line bg-white p-3.5">
        <Button
          type="button"
          variant="gold"
          disabled={!selectedFriend}
          onClick={handleStartChat}
          className="h-12 w-full"
        >
          {selectedFriend ? 'Start chat' : 'Select a friend'}
        </Button>
      </div>
    </div>
  );
}
