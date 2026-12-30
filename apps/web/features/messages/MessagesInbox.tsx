'use client';
import { Button } from '@/components/ui';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PageSkeleton } from '@/components/skeleton';
import { TextField } from '@/components/ui';
import {
  listDmConversations,
  type DmConversation,
  type FriendProfile,
  type PendingChallenge,
} from '@/lib/api';
import { useDms } from '@/lib/dmsStore';
import { joinIncomingChallenge } from '@/lib/socialInvites';
import { useSession } from '@/lib/store';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { usePageHeading } from '@/lib/usePageHeading';

function formatCompactTime(isoOrMs: string | number | null | undefined): string {
  if (!isoOrMs) return '';
  const ts = typeof isoOrMs === 'number' ? isoOrMs : new Date(isoOrMs).getTime();
  if (Number.isNaN(ts)) return '';
  const diffMs = Math.max(0, Date.now() - ts);
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'Yesterday';
  const d = new Date(ts);
  if (days < 7) {
    return d.toLocaleDateString(undefined, { weekday: 'short' });
  }
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function challengeTitle(c: PendingChallenge): string {
  if (c.groupName) return c.groupName;
  switch (c.kind) {
    case 'contest':
      return 'Contest Invite';
    case 'ludo':
      return 'Ludo Table';
    case 'snakes':
      return 'Snakes & Ladders';
    case 'memory':
      return 'Memory Match';
    case 'courtpiece':
      return 'Court Piece';
    default:
      return "Hold'em Table";
  }
}

const EMPTY_CHALLENGES: PendingChallenge[] = [];
const EMPTY_FRIENDS: FriendProfile[] = [];

export function MessagesInbox({
  disabled,
  activePeerUserId = null,
  embedded = false,
}: {
  disabled: boolean;
  activePeerUserId?: string | null;
  embedded?: boolean;
}) {
  const pageHeading = usePageHeading('messages');
  const router = useRouter();
  const sessionToken = useSession((s) => s.sessionToken);
  const pendingChallenges = useSession((s) => s.social?.pendingChallenges ?? EMPTY_CHALLENGES);
  const friends = useSession((s) => s.social?.friends ?? EMPTY_FRIENDS);
  const applySocial = useSession((s) => s.applySocial);
  const conversations = useDms((s) => s.conversations);
  const setConversations = useDms((s) => s.setConversations);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useToastOnMessage(error);
  const [query, setQuery] = useState('');
  const [joiningId, setJoiningId] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionToken || disabled) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void listDmConversations({ sessionToken, silent: true })
      .then((res) => {
        if (cancelled) return;
        setConversations(res.conversations);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load messages');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken, disabled, setConversations]);

  const q = query.trim().toLowerCase();

  const atTableNow = useMemo(
    () => friends.filter((f) => Boolean(f.playing?.tableId)),
    [friends],
  );

  const filteredInvites = useMemo(() => {
    if (!q) return pendingChallenges;
    return pendingChallenges.filter((c) => {
      const name = (c.challenger.username ?? c.challenger.name).toLowerCase();
      const title = challengeTitle(c).toLowerCase();
      return name.includes(q) || title.includes(q);
    });
  }, [pendingChallenges, q]);

  const filteredConversations = useMemo(() => {
    return conversations.filter((c) => {
      if (!q) return true;
      const handle = (c.peer.username ?? c.peer.name).toLowerCase();
      const name = c.peer.name.toLowerCase();
      const preview = (c.lastMessageText ?? '').toLowerCase();
      return handle.includes(q) || name.includes(q) || preview.includes(q);
    });
  }, [conversations, q]);

  async function handleJoinChallenge(challenge: PendingChallenge) {
    if (!sessionToken || joiningId) return;
    setJoiningId(challenge.id);
    try {
      await joinIncomingChallenge(challenge, sessionToken, applySocial, router);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join table');
    } finally {
      setJoiningId(null);
    }
  }

  if (disabled) {
    return (
      <div className="rounded-[20px] border-2 border-dashed border-line bg-[rgb(var(--lobby-card))] px-4 py-10 text-center">
        <p className="text-sm font-semibold text-primary">Sign in to message friends</p>
      </div>
    );
  }

  return (
    <div
      className={
        embedded
          ? 'messages-pane flex h-full min-h-0 w-full flex-col bg-white'
          : 'flex h-full min-h-0 w-full flex-col overflow-hidden rounded-[24px] border border-line bg-white shadow-soft'
      }
    >
      <header className="flex shrink-0 items-center justify-between gap-3 border-b-2 border-line px-4 py-3.5 lg:px-5">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.08em] text-muted">Inbox</p>
          <h2 className="truncate font-display text-xl font-bold leading-tight text-primary lg:text-2xl">
            {pageHeading.heading}
          </h2>
        </div>
        <Button
          href="/messages/new"
          variant="ghost"
          size="icon"
          className="h-11 w-11"
          aria-label="New message"
        >
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
          >
            <path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
            <path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z" />
          </svg>
        </Button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 lg:px-5">
        <TextField
          variant="form"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search players"
          autoComplete="off"
          aria-label="Search players"
        />

        {atTableNow.length > 0 ? (
          <section className="rounded-[20px] border-2 border-sidebar/15 bg-[rgb(var(--lobby-card))] p-3.5">
            <p className="px-0.5 pb-2.5 text-[11px] font-bold uppercase tracking-[0.14em] text-brass-dim">
              At a table now
            </p>
            <div className="flex gap-3 overflow-x-auto pb-0.5">
              {atTableNow.map((friend) => {
                const handle = friend.username ?? friend.name;
                const tableId = friend.playing?.tableId;
                if (!tableId) return null;
                return (
                  <Link
                    key={friend.userId}
                    href={`/table/${tableId}`}
                    className="flex w-[4.5rem] shrink-0 flex-col items-center gap-1.5"
                  >
                    <span className="relative rounded-full border-2 border-line bg-white p-[2px] shadow-soft">
                      <PlayerAvatar
                        userId={friend.userId}
                        avatarId={friend.avatarId}
                        avatarUrl={friend.avatarUrl}
                        size={52}
                        title={friend.name}
                      />
                      {friend.online ? (
                        <span
                          className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-positive"
                          aria-hidden
                        />
                      ) : null}
                    </span>
                    <span className="w-full truncate text-center text-[11px] font-semibold text-primary">
                      {handle}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null}

        {filteredInvites.length > 0 ? (
          <div className="flex flex-col gap-2.5">
            {filteredInvites.map((invite) => {
              const hostHandle = invite.challenger.username ?? invite.challenger.name;
              const age = formatCompactTime(invite.createdAt);
              const busy = joiningId === invite.id;
              return (
                <div
                  key={invite.id}
                  className="flex items-center gap-3 rounded-[18px] border-2 border-line bg-chrome px-3.5 py-3 text-on-chrome shadow-soft"
                >
                  <PlayerAvatar
                    userId={invite.challenger.userId}
                    avatarId={invite.challenger.avatarId}
                    avatarUrl={invite.challenger.avatarUrl}
                    size={44}
                    title={invite.challenger.name}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-brass">
                      Table invite{age ? ` · ${age}` : ''}
                    </p>
                    <p className="truncate text-[15px] font-bold text-on-chrome">
                      {challengeTitle(invite)}
                    </p>
                    <p className="truncate text-xs text-on-chrome/75">{hostHandle}</p>
                  </div>
                  <Button
                    variant="gold"
                    type="button"
                    disabled={busy}
                    onClick={() => void handleJoinChallenge(invite)}
                    className="shrink-0"
                    size="sm"
                  >
                    {busy ? '…' : 'Join'}
                  </Button>
                </div>
              );
            })}
          </div>
        ) : null}


        {loading ? (
          <PageSkeleton variant="rows" label="Loading conversations…" />
        ) : error && conversations.length === 0 ? (
          <div className="rounded-[18px] border-2 border-dashed border-line bg-[rgb(var(--lobby-card))] px-4 py-10 text-center">
            <p className="text-sm font-semibold text-primary">Could not load messages</p>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted">
              Try again in a moment.
            </p>
          </div>
        ) : filteredConversations.length === 0 ? (
          <div className="rounded-[18px] border-2 border-dashed border-line bg-[rgb(var(--lobby-card))] px-4 py-10 text-center">
            <p className="text-sm font-semibold text-primary">
              {q ? 'No matching conversations' : 'No messages yet'}
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted">
              {q ? 'Try a different name or keyword.' : 'Start a private chat with one of your friends.'}
            </p>
            {!q ? (
              <Button
                href="/messages/new"
                variant="gold"
                className="mt-4 px-4"
              >
                New message
              </Button>
            ) : null}
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {filteredConversations.map((c) => (
              <ConversationRow
                key={c.id}
                conversation={c}
                active={activePeerUserId === c.peer.userId}
              />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ConversationRow({
  conversation,
  active = false,
}: {
  conversation: DmConversation;
  active?: boolean;
}) {
  const peer = conversation.peer;
  const handle = peer.username ?? peer.name;
  const preview = conversation.lastMessageText ?? '';
  const when = formatCompactTime(conversation.lastMessageAt);
  const unread = conversation.unreadCount > 0;

  return (
    <li>
      <Button
        href={`/messages/${encodeURIComponent(peer.userId)}`}
        variant={active ? 'choiceCardSelected' : 'choiceCard'}
        className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
      >
        <span className="relative shrink-0">
          <PlayerAvatar
            userId={peer.userId}
            avatarId={peer.avatarId}
            avatarUrl={peer.avatarUrl}
            size={48}
            title={peer.name}
          />
          {peer.online ? (
            <span
              className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-white bg-positive"
              aria-hidden
            />
          ) : null}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-[15px] font-bold text-primary">{handle}</span>
            {when ? <span className="shrink-0 text-xs text-muted">{when}</span> : null}
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span className={`truncate text-sm ${unread ? 'font-medium text-primary' : 'text-muted'}`}>
              {preview || 'No messages yet'}
            </span>
            {unread ? (
              <span className="badge-nav-unread" aria-label={`${conversation.unreadCount} unread`}>
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </span>
            ) : null}
          </span>
        </span>
      </Button>
    </li>
  );
}
