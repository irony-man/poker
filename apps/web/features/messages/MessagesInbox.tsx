'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { listDmConversations, type DmConversation } from '@/lib/api';
import { useDms } from '@/lib/dmsStore';
import { formatRelativeTime } from '@/lib/notifications';
import { useSession } from '@/lib/store';

export function MessagesInbox({ disabled }: { disabled: boolean }) {
  const sessionToken = useSession((s) => s.sessionToken);
  const conversations = useDms((s) => s.conversations);
  const setConversations = useDms((s) => s.setConversations);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  if (disabled) {
    return (
      <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center">
        <p className="text-sm font-semibold text-primary">Sign in to message friends</p>
      </div>
    );
  }

  if (loading) {
    return <p className="px-1 py-6 text-sm text-muted">Loading conversations…</p>;
  }

  if (error) {
    return <p className="px-1 py-6 text-sm text-danger">{error}</p>;
  }

  if (conversations.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center">
        <p className="text-sm font-semibold text-primary">No messages yet</p>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
          Open a friend&apos;s profile or your friends list and tap Message to start a conversation.
        </p>
        <Link href="/friends" className="mt-4 inline-block text-sm font-semibold text-brass hover:underline">
          Go to friends
        </Link>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-line">
      {conversations.map((c) => (
        <ConversationRow key={c.id} conversation={c} />
      ))}
    </ul>
  );
}

function ConversationRow({ conversation }: { conversation: DmConversation }) {
  const peer = conversation.peer;
  const handle = peer.username ?? peer.name;
  const preview = conversation.lastMessageText ?? '';
  const when = conversation.lastMessageAt
    ? formatRelativeTime(conversation.lastMessageAt)
    : null;
  const unread = conversation.unreadCount > 0;

  return (
    <li>
      <Link
        href={`/messages/${encodeURIComponent(peer.userId)}`}
        className="flex items-center gap-3 py-3 outline-none hover:bg-raised/60 focus-visible:bg-raised/60"
      >
        <span className="relative shrink-0">
          <PlayerAvatar
            userId={peer.userId}
            avatarId={peer.avatarId}
            avatarUrl={peer.avatarUrl}
            size={44}
            title={peer.name}
          />
          {peer.online != null ? (
            <span
              className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-panel ${peer.online ? 'bg-positive' : 'bg-caption'}`}
              aria-hidden
            />
          ) : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span className={`truncate text-[15px] ${unread ? 'font-bold text-primary' : 'font-semibold text-primary'}`}>
              {handle}
            </span>
            {when ? <span className="shrink-0 text-xs text-muted">{when}</span> : null}
          </span>
          <span className={`mt-0.5 block truncate text-xs ${unread ? 'font-semibold text-primary' : 'text-muted'}`}>
            {preview || 'No messages yet'}
          </span>
        </span>
        {unread ? (
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-brass" aria-label="Unread" />
        ) : null}
      </Link>
    </li>
  );
}
