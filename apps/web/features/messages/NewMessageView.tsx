'use client';
import { Button } from '@/components/ui';

import { TextField } from '@/components/ui';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { challengeFriend, listFriends, type FriendProfile } from '@/lib/api';
import { socialSnapshotFromList } from '@/lib/socialInvites';
import { useSession } from '@/lib/store';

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
      router.push('/play');
      return;
    }
    setInviting(true);
    setError(null);
    try {
      const res = await challengeFriend(selectedFriend.userId, { sessionToken });
      router.push(`/table/${res.tableId}?invite=${encodeURIComponent(res.inviteCode)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create table invite');
      setInviting(false);
    }
  }

  if (disabled) {
    return (
      <div className="rounded-2xl border border-dashed border-line bg-panel px-4 py-10 text-center">
        <p className="text-sm font-semibold text-primary">Sign in to start a chat</p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex h-full min-h-[32rem] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border border-line bg-page shadow-elev-sm">
      {/* Aubergine header */}
      <header className="lobby-appbar flex items-center gap-3 bg-chrome px-4 py-3.5 text-on-chrome">
        <Link
          href="/messages"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-on-chrome transition hover:bg-white/15"
          aria-label="Back to messages"
        >
          <ShellIcon name="chevron-left" size={20} />
        </Link>
        <h1 className="truncate text-lg font-bold text-on-chrome">New message</h1>
      </header>

      {/* Scrollable body */}
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4">
        {/* To: search input */}
        <label className="relative flex items-center rounded-2xl border border-line bg-panel px-3.5">
          <span className="mr-2 shrink-0 text-sm font-semibold text-muted">To:</span>
          <TextField
            variant="unstyled"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search friends or @handle..."
            className="h-11 min-w-0 flex-1 bg-transparent pr-8 text-sm text-primary outline-none placeholder:text-muted"
          />
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pointer-events-none absolute right-3.5 text-muted"
            aria-hidden
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </label>

        {/* Selected friend chip */}
        {selectedFriend ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-2 rounded-full bg-chrome py-1 pl-1.5 pr-2.5 text-xs font-semibold text-on-chrome">
              <PlayerAvatar
                userId={selectedFriend.userId}
                avatarId={selectedFriend.avatarId}
                avatarUrl={selectedFriend.avatarUrl}
                size={24}
                title={selectedFriend.name}
              />
              <span>{selectedFriend.username ?? selectedFriend.name}</span>
              <Button variant="unstyled"
                type="button"
                onClick={() => setSelectedId(null)}
                className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/15 text-on-chrome hover:bg-white/25"
                aria-label={`Remove ${selectedFriend.username ?? selectedFriend.name}`}
              >
                <ShellIcon name="close" size={11} />
              </Button>
            </span>
          </div>
        ) : null}

        {/* Quick actions card */}
        <div className="overflow-hidden rounded-2xl border border-line bg-panel divide-y divide-line">
          <Link
            href="/friends"
            className="flex items-center gap-3 px-3.5 py-3 transition hover:bg-raised/60"
          >
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary">
              <ShellIcon name="friends" size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-primary">
                Create a group chat
              </span>
              <span className="block text-xs text-muted">Up to 8 friends</span>
            </span>
            <ShellIcon name="chevron-right" size={18} className="shrink-0 text-muted" />
          </Link>

          <Button variant="unstyled"
            type="button"
            disabled={inviting}
            onClick={() => void handleSendTableInvite()}
            className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition hover:bg-raised/60 disabled:opacity-60"
          >
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brass text-accent-ink">
              <ShellIcon name="play" size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-primary">
                {inviting ? 'Creating table invite…' : 'Send a table invite'}
              </span>
              <span className="block text-xs text-muted">
                Share a seat at one of your tables
              </span>
            </span>
            <ShellIcon name="chevron-right" size={18} className="shrink-0 text-muted" />
          </Button>
        </div>

        {error ? <p className="px-1 text-xs font-medium text-danger">{error}</p> : null}

        {/* Suggested friends */}
        <div className="flex items-center justify-between px-0.5 pt-1">
          <h2 className="text-sm font-bold text-primary">Suggested friends</h2>
          {selectedFriend ? (
            <span className="text-xs font-medium text-muted">1 selected</span>
          ) : null}
        </div>

        {loading ? (
          <div className="rounded-2xl border border-line bg-panel px-4 py-8 text-center text-sm text-muted">
            Loading friends…
          </div>
        ) : sortedFriends.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-panel px-4 py-8 text-center">
            <p className="text-sm font-semibold text-primary">
              {query.trim() ? 'No friends match your search' : 'No friends yet'}
            </p>
            <Link
              href="/friends"
              className="mt-3 inline-block text-xs font-semibold text-brass hover:underline"
            >
              Find friends
            </Link>
          </div>
        ) : (
          <ul className="overflow-hidden rounded-2xl border border-line bg-panel divide-y divide-line">
            {sortedFriends.map((friend) => {
              const handle = friend.username ?? friend.name;
              const selected = selectedId === friend.userId;
              return (
                <li key={friend.userId}>
                  <Button variant="unstyled"
                    type="button"
                    onClick={() => toggleFriend(friend.userId)}
                    className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition hover:bg-raised/60"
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
                          className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-panel bg-positive"
                          aria-hidden
                        />
                      ) : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-bold text-primary">
                        {handle}
                      </span>
                      <span className="block truncate text-xs text-muted">
                        {friend.online ? 'Online' : 'Offline'}
                      </span>
                    </span>
                    <span
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${
                        selected
                          ? 'border-chrome bg-chrome text-on-chrome'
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

      {/* Sticky bottom CTA */}
      <div className="border-t border-line bg-panel p-3.5">
        <Button variant="unstyled"
          type="button"
          disabled={!selectedFriend}
          onClick={handleStartChat}
          className="h-12 w-full rounded-2xl bg-brass text-sm font-bold text-accent-ink shadow-sm transition hover:brightness-105 active:scale-[0.99] disabled:opacity-50"
        >
          {selectedFriend ? 'Start chat (1)' : 'Start chat'}
        </Button>
      </div>
    </div>
  );
}
