'use client';
import { Button } from '@/components/ui';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { Tabs, TextField } from '@/components/ui';
import {
  listDmConversations,
  type DmConversation,
  type PendingChallenge,
} from '@/lib/api';
import { useDms } from '@/lib/dmsStore';
import { joinIncomingChallenge } from '@/lib/socialInvites';
import { useSession } from '@/lib/store';

type InboxFilter = 'all' | 'unread' | 'invites';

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

export function MessagesInbox({
  disabled,
  activePeerUserId = null,
  embedded = false,
}: {
  disabled: boolean;
  activePeerUserId?: string | null;
  embedded?: boolean;
}) {
  const router = useRouter();
  const sessionToken = useSession((s) => s.sessionToken);
  const pendingChallenges = useSession((s) => s.social?.pendingChallenges ?? EMPTY_CHALLENGES);
  const applySocial = useSession((s) => s.applySocial);
  const conversations = useDms((s) => s.conversations);
  const setConversations = useDms((s) => s.setConversations);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<InboxFilter>('all');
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

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + c.unreadCount, 0),
    [conversations],
  );

  const q = query.trim().toLowerCase();

  const filteredInvites = useMemo(() => {
    if (filter === 'unread') return [];
    if (!q) return pendingChallenges;
    return pendingChallenges.filter((c) => {
      const name = (c.challenger.username ?? c.challenger.name).toLowerCase();
      const title = challengeTitle(c).toLowerCase();
      return name.includes(q) || title.includes(q);
    });
  }, [pendingChallenges, filter, q]);

  const filteredConversations = useMemo(() => {
    if (filter === 'invites') return [];
    return conversations.filter((c) => {
      if (filter === 'unread' && c.unreadCount === 0) return false;
      if (!q) return true;
      const handle = (c.peer.username ?? c.peer.name).toLowerCase();
      const name = c.peer.name.toLowerCase();
      const preview = (c.lastMessageText ?? '').toLowerCase();
      return handle.includes(q) || name.includes(q) || preview.includes(q);
    });
  }, [conversations, filter, q]);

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
      <div className="rounded-2xl border border-dashed border-line bg-panel px-4 py-10 text-center">
        <p className="text-sm font-semibold text-primary">Sign in to message friends</p>
      </div>
    );
  }

  return (
    <div
      className={
        embedded
          ? 'flex h-full min-h-0 w-full flex-col bg-panel'
          : 'flex h-full min-h-[32rem] w-full flex-col overflow-hidden rounded-[24px] border border-line bg-page shadow-elev-sm'
      }
    >
      {/* Mobile aubergine; desktop cream title row (3-pane split). */}
      <header
        className={
          embedded
            ? 'flex shrink-0 items-center justify-between gap-3 border-b border-line bg-panel px-4 py-4 lg:px-5'
            : 'lobby-appbar flex shrink-0 items-center justify-between gap-3 bg-chrome px-4 py-3.5 text-on-chrome'
        }
      >
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/friends"
            className={
              embedded
                ? 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-primary transition hover:brightness-95 lg:hidden'
                : 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-on-chrome transition hover:bg-white/15'
            }
            aria-label="Back to friends"
          >
            <ShellIcon name="chevron-left" size={20} />
          </Link>
          <div className="min-w-0">
            <h1
              className={
                embedded
                  ? 'truncate font-display text-2xl font-bold leading-tight text-primary'
                  : 'truncate text-lg font-bold leading-tight text-on-chrome'
              }
            >
              Messages
            </h1>
            <p
              className={
                embedded
                  ? 'text-xs font-semibold text-muted'
                  : 'text-xs font-semibold text-brass'
              }
            >
              {totalUnread > 0 ? `${totalUnread} unread` : 'All caught up'}
            </p>
          </div>
        </div>
        <Link
          href="/messages/new"
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brass text-accent-ink shadow-sm transition hover:brightness-105 active:scale-95"
          aria-label="New message"
        >
          <svg
            width="20"
            height="20"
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
        </Link>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4">
        {/* Search bar */}
        <label className="relative flex items-center">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="pointer-events-none absolute left-3.5 text-muted"
            aria-hidden
          >
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
          <TextField
            variant="unstyled"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search messages or players..."
            className="h-11 w-full rounded-2xl border border-line bg-panel pl-10 pr-4 text-sm text-primary outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-sidebar/40"
          />
        </label>

        {/* Filter pills */}
        <Tabs
          label="Filter messages"
          variant="pill"
          idPrefix="messages-filter"
          selected={filter}
          onSelect={setFilter}
          options={[
            { id: 'all', label: 'All' },
            { id: 'unread', label: totalUnread > 0 ? `Unread (${totalUnread})` : 'Unread' },
            {
              id: 'invites',
              label:
                pendingChallenges.length > 0
                  ? `Table invites (${pendingChallenges.length})`
                  : 'Table invites',
            },
          ]}
        />

        {/* Pinned Table Invite Banner(s) */}
        {filteredInvites.length > 0 ? (
          <div className="flex flex-col gap-2.5">
            {filteredInvites.map((invite) => {
              const hostHandle = invite.challenger.username ?? invite.challenger.name;
              const age = formatCompactTime(invite.createdAt);
              const busy = joiningId === invite.id;
              return (
                <div
                  key={invite.id}
                  className="flex items-center gap-3 rounded-2xl bg-chrome px-3.5 py-3 text-on-chrome shadow-elev-sm"
                >
                  <span className="relative shrink-0">
                    <PlayerAvatar
                      userId={invite.challenger.userId}
                      avatarId={invite.challenger.avatarId}
                      avatarUrl={invite.challenger.avatarUrl}
                      size={44}
                      title={invite.challenger.name}
                    />
                    {invite.challenger.online ? (
                      <span
                        className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-chrome bg-positive"
                        aria-hidden
                      />
                    ) : null}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-brass">
                      TABLE INVITE{age ? ` · ${age}` : ''}
                    </p>
                    <p className="truncate text-[15px] font-bold text-on-chrome">
                      {challengeTitle(invite)}
                    </p>
                    <p className="truncate text-xs text-on-chrome/75">
                      {hostHandle} · Open seat
                    </p>
                  </div>
                  <Button variant="unstyled"
                    type="button"
                    disabled={busy}
                    onClick={() => void handleJoinChallenge(invite)}
                    className="shrink-0 rounded-xl bg-brass px-4 py-2 text-sm font-bold text-accent-ink shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-60"
                  >
                    {busy ? '…' : 'Join'}
                  </Button>
                </div>
              );
            })}
          </div>
        ) : null}

        {error ? <p className="px-1 text-xs font-medium text-danger">{error}</p> : null}

        {/* Conversations list */}
        {loading ? (
          <div className="rounded-2xl border border-line bg-panel px-4 py-8 text-center text-sm text-muted">
            Loading conversations…
          </div>
        ) : filter === 'invites' ? (
          filteredInvites.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-panel px-4 py-10 text-center">
              <p className="text-sm font-semibold text-primary">No table invites</p>
              <p className="mx-auto mt-1 max-w-xs text-xs text-muted">
                When friends invite you to a table, they&apos;ll appear right here.
              </p>
            </div>
          ) : null
        ) : filteredConversations.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-panel px-4 py-10 text-center">
            <p className="text-sm font-semibold text-primary">
              {q
                ? 'No matching conversations'
                : filter === 'unread'
                  ? 'No unread messages'
                  : 'No messages yet'}
            </p>
            <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-muted">
              {q
                ? 'Try a different name or keyword.'
                : 'Start a private chat with one of your friends.'}
            </p>
            {!q && filter === 'all' ? (
              <Link
                href="/messages/new"
                className="mt-4 inline-flex items-center justify-center rounded-xl bg-brass px-4 py-2 text-sm font-bold text-accent-ink shadow-sm transition hover:brightness-105"
              >
                New message
              </Link>
            ) : null}
          </div>
        ) : (
          <ul className="overflow-hidden rounded-2xl border border-line bg-panel divide-y divide-line">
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

function FilterPill({
  active,
  onClick,
  label,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
}) {
  return (
    <Button variant="unstyled"
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${
        active
          ? 'bg-chrome text-on-chrome shadow-sm'
          : 'border border-line bg-panel text-primary hover:bg-raised'
      }`}
    >
      {label}
    </Button>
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
      <Link
        href={`/messages/${encodeURIComponent(peer.userId)}`}
        className={`flex items-center gap-3 px-3.5 py-3 outline-none transition ${
          active
            ? 'bg-brand-soft/80'
            : 'hover:bg-raised/60 focus-visible:bg-raised/60'
        }`}
      >
        <span className="relative shrink-0">
          <PlayerAvatar
            userId={peer.userId}
            avatarId={peer.avatarId}
            avatarUrl={peer.avatarUrl}
            size={44}
            title={peer.name}
          />
          {peer.online ? (
            <span
              className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-panel bg-positive"
              aria-hidden
            />
          ) : null}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className="truncate text-[15px] font-bold text-primary">
              {handle}
            </span>
            {when ? (
              <span
                className={`shrink-0 text-xs ${
                  unread ? 'font-bold text-[#9a6b00]' : 'text-muted'
                }`}
              >
                {when}
              </span>
            ) : null}
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            <span
              className={`truncate text-xs ${
                unread ? 'font-medium text-primary' : 'text-muted'
              }`}
            >
              {preview || 'No messages yet'}
            </span>
            {unread ? (
              <span
                className="badge-nav-unread"
                aria-label={`${conversation.unreadCount} unread`}
              >
                {conversation.unreadCount > 99 ? '99+' : conversation.unreadCount}
              </span>
            ) : null}
          </span>
        </span>
      </Link>
    </li>
  );
}
