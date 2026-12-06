'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { Button } from '@/components/ui/Button';
import { ShellIcon } from '@/components/ShellIcon';
import { DM_TEXT_MAX } from '@poker/protocol';
import { fetchDmThread, markDmRead, sendDm, type DmMessage } from '@/lib/api';
import { useDms } from '@/lib/dmsStore';
import { publicProfileHref } from '@/lib/publicProfile';
import { useSession } from '@/lib/store';

export function MessageThread({
  peerUserId,
  disabled,
}: {
  peerUserId: string;
  disabled: boolean;
}) {
  const sessionToken = useSession((s) => s.sessionToken);
  const myUserId = useSession((s) => s.userId);
  const messages = useDms((s) => s.threads[peerUserId] ?? []);
  const setThread = useDms((s) => s.setThread);
  const prependThread = useDms((s) => s.prependThread);
  const applyConversation = useDms((s) => s.applyConversation);
  const applyMessage = useDms((s) => s.applyMessage);
  const conversations = useDms((s) => s.conversations);
  const conversation = conversations.find((c) => c.peer.userId === peerUserId) ?? null;

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextBefore, setNextBefore] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [peer, setPeer] = useState(conversation?.peer ?? null);
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const stickToBottom = useRef(true);

  useEffect(() => {
    if (!sessionToken || disabled) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void fetchDmThread(peerUserId, { sessionToken, silent: true })
      .then(async (res) => {
        if (cancelled) return;
        setPeer(res.conversation.peer);
        applyConversation(res.conversation);
        setThread(peerUserId, res.messages);
        setNextBefore(res.nextBefore);
        await markDmRead(peerUserId, { sessionToken, silent: true }).then((r) => {
          if (!cancelled) applyConversation(r.conversation);
        }).catch(() => undefined);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Failed to load conversation');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken, disabled, peerUserId, setThread, applyConversation]);

  useEffect(() => {
    if (!stickToBottom.current) return;
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, loading]);

  async function loadOlder() {
    if (!sessionToken || !nextBefore || loadingMore) return;
    setLoadingMore(true);
    stickToBottom.current = false;
    try {
      const res = await fetchDmThread(peerUserId, {
        sessionToken,
        before: nextBefore,
        silent: true,
      });
      prependThread(peerUserId, res.messages);
      setNextBefore(res.nextBefore);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load older messages');
    } finally {
      setLoadingMore(false);
    }
  }

  async function submit() {
    const text = draft.trim();
    if (!text || !sessionToken || sending || disabled) return;
    setSending(true);
    setError(null);
    try {
      const res = await sendDm(peerUserId, text, { sessionToken, silent: true });
      applyMessage(res.message, res.conversation);
      setPeer(res.conversation.peer);
      setDraft('');
      stickToBottom.current = true;
      queueMicrotask(() => inputRef.current?.focus());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send');
    } finally {
      setSending(false);
    }
  }

  const handle = peer?.username ?? peer?.name ?? 'Friend';

  if (disabled) {
    return (
      <div className="rounded-2xl border border-dashed border-line px-4 py-10 text-center">
        <p className="text-sm font-semibold text-primary">Sign in to message friends</p>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-[28rem] flex-col rounded-[20px] border border-line bg-panel shadow-elev-sm">
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Link
          href="/messages"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-line text-primary hover:bg-raised"
          aria-label="Back to messages"
        >
          <ShellIcon name="chevron-right" size={18} className="rotate-180" />
        </Link>
        {peer ? (
          <Link
            href={publicProfileHref(handle)}
            className="flex min-w-0 flex-1 items-center gap-3 outline-none focus-visible:underline"
          >
            <PlayerAvatar
              userId={peer.userId}
              avatarId={peer.avatarId}
              avatarUrl={peer.avatarUrl}
              size={40}
              title={peer.name}
            />
            <span className="min-w-0">
              <span className="block truncate text-[15px] font-semibold text-primary">{handle}</span>
              {peer.online != null ? (
                <span className={`block text-xs ${peer.online ? 'font-semibold text-positive' : 'text-muted'}`}>
                  {peer.online ? 'Online' : 'Offline'}
                </span>
              ) : null}
            </span>
          </Link>
        ) : (
          <span className="text-sm font-semibold text-primary">Messages</span>
        )}
      </header>

      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
        }}
      >
        {nextBefore ? (
          <div className="mb-3 flex justify-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void loadOlder()}
              className="rounded-full px-3 py-1 text-xs font-semibold text-brass hover:underline disabled:opacity-50"
            >
              {loadingMore ? 'Loading…' : 'Load older'}
            </button>
          </div>
        ) : null}

        {loading ? (
          <p className="py-8 text-center text-sm text-muted">Loading…</p>
        ) : messages.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">Say hi — this chat is just between you two.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} mine={m.senderId === myUserId} />
            ))}
          </ul>
        )}
      </div>

      {error ? <p className="px-4 pb-2 text-xs text-danger">{error}</p> : null}

      <form
        className="flex items-center gap-2 border-t border-line px-3 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <input
          ref={inputRef}
          type="text"
          value={draft}
          maxLength={DM_TEXT_MAX}
          disabled={sending}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Message…"
          className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-raised px-3 text-sm text-primary outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-sidebar/40"
          aria-label="Message"
        />
        <Button type="submit" disabled={sending || !draft.trim()} className="shrink-0">
          {sending ? '…' : 'Send'}
        </Button>
      </form>
    </div>
  );
}

function MessageBubble({ message, mine }: { message: DmMessage; mine: boolean }) {
  const time = new Date(message.createdAt);
  const stamp = Number.isNaN(time.getTime())
    ? ''
    : time.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

  return (
    <li className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div
        className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
          mine ? 'bg-sidebar text-on-chrome [--on-chrome:255_255_255]' : 'bg-raised text-primary'
        }`}
      >
        <p className="whitespace-pre-wrap break-words">{message.text}</p>
        {stamp ? (
          <p className={`mt-1 text-[10px] ${mine ? 'text-on-chrome/70' : 'text-muted'}`}>{stamp}</p>
        ) : null}
      </div>
    </li>
  );
}
