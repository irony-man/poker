'use client';
import { Button } from '@/components/ui';
import { TextField } from '@/components/ui';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PageSkeleton } from '@/components/skeleton';
import { ShellIcon } from '@/components/ShellIcon';
import { DM_TEXT_MAX } from '@poker/protocol';
import {
  challengeFriend,
  fetchDmThread,
  fetchTablesTogether,
  markDmRead,
  sendDm,
  type DmMessage,
  type PendingChallenge,
} from '@/lib/api';
import { useDms } from '@/lib/dmsStore';
import { useToastOnMessage } from '@/lib/useToastOnMessage';
import { publicProfileHref } from '@/lib/publicProfile';
import { joinIncomingChallenge } from '@/lib/socialInvites';
import { useSession } from '@/lib/store';
import { parseSharedHandLink, SharedHandCard, TableInviteCard } from './messageCards';

function formatDayPill(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const today = new Date();
  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();
  if (sameDay(d, today)) return 'Today';
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (sameDay(d, yesterday)) return 'Yesterday';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function formatMessageTime(isoOrMs: string | number): string {
  const d = new Date(isoOrMs);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function formatAge(ms: number): string {
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60_000));
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return `${h}h`;
  return `${Math.floor(h / 24)}d`;
}

const EMPTY_CHALLENGES: PendingChallenge[] = [];
const EMPTY_MESSAGES: DmMessage[] = [];

export function MessageThread({
  peerUserId,
  disabled,
  embedded = false,
}: {
  peerUserId: string;
  disabled: boolean;
  embedded?: boolean;
}) {
  const router = useRouter();
  const sessionToken = useSession((s) => s.sessionToken);
  const myUserId = useSession((s) => s.userId);
  const pendingChallenges = useSession((s) => s.social?.pendingChallenges ?? EMPTY_CHALLENGES);
  const applySocial = useSession((s) => s.applySocial);

  const messages = useDms((s) => s.threads[peerUserId] ?? EMPTY_MESSAGES);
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
  useToastOnMessage(error);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [peer, setPeer] = useState(conversation?.peer ?? null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [handsTogether, setHandsTogether] = useState<number | null>(null);

  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const stickToBottom = useRef(true);

  const peerInvites = useMemo(
    () => pendingChallenges.filter((c) => c.challenger.userId === peerUserId),
    [pendingChallenges, peerUserId],
  );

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
        await markDmRead(peerUserId, { sessionToken, silent: true })
          .then((r) => {
            if (!cancelled) applyConversation(r.conversation);
          })
          .catch(() => undefined);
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
    const username = peer?.username;
    if (!sessionToken || !username) {
      setHandsTogether(null);
      return;
    }
    let cancelled = false;
    void fetchTablesTogether(username, sessionToken, { limit: 1 }, { silent: true })
      .then((data) => {
        if (cancelled) return;
        const hands = data.summary?.sharedHands ?? data.matchHands ?? data.stats?.hands;
        setHandsTogether(typeof hands === 'number' && hands > 0 ? hands : null);
      })
      .catch(() => {
        if (!cancelled) setHandsTogether(null);
      });
    return () => {
      cancelled = true;
    };
  }, [sessionToken, peer?.username]);

  useEffect(() => {
    if (!stickToBottom.current) return;
    const el = scroller.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [messages.length, peerInvites.length, loading]);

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

  async function handleSendInvite() {
    if (!sessionToken || inviting) return;
    setInviting(true);
    setMenuOpen(false);
    setPlusOpen(false);
    setError(null);
    try {
      const res = await challengeFriend(peerUserId, { sessionToken, silent: true });
      router.push(`/table/${res.tableId}?invite=${encodeURIComponent(res.inviteCode)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send table invite');
      setInviting(false);
    }
  }

  async function handleJoinInvite(invite: PendingChallenge) {
    if (!sessionToken || joiningId) return;
    setJoiningId(invite.id);
    try {
      await joinIncomingChallenge(invite, sessionToken, applySocial, router);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join table');
    } finally {
      setJoiningId(null);
    }
  }

  const handle = peer?.username ?? peer?.name ?? 'Friend';
  const statusBits: string[] = [];
  if (peer?.online === true) statusBits.push('Online');
  else if (peer?.online === false) statusBits.push('Offline');
  if (handsTogether != null) statusBits.push(`${handsTogether} hands together`);
  const statusLine = statusBits.join(' · ');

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
          ? 'flex h-full min-h-0 w-full flex-col bg-transparent'
          : 'flex h-full min-h-0 w-full flex-col overflow-hidden rounded-[24px] border border-line bg-white shadow-soft'
      }
    >
      <header className="relative shrink-0 border-b-2 border-line bg-white px-4 py-3 lg:px-6 lg:py-4">
        <div className="flex items-start gap-3 lg:items-center">
          <Button
            href="/messages"
            variant="ghost"
            size="icon"
            className="mt-1 h-10 w-10 lg:hidden"
            aria-label="Back to messages"
          >
            <ShellIcon name="chevron-left" size={20} />
          </Button>

          {peer ? (
            <Link
              href={publicProfileHref(handle)}
              className="flex min-w-0 flex-1 items-center gap-3 outline-none focus-visible:underline lg:gap-4"
            >
              <span className="relative shrink-0 rounded-full border-2 border-line bg-white p-1 shadow-soft">
                <PlayerAvatar
                  userId={peer.userId}
                  avatarId={peer.avatarId}
                  avatarUrl={peer.avatarUrl}
                  size={64}
                  title={peer.name}
                />
                {peer.online ? (
                  <span
                    className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full border-2 border-white bg-positive"
                    aria-hidden
                  />
                ) : null}
              </span>
              <span className="min-w-0">
                <span className="block truncate font-display text-2xl font-bold leading-tight text-primary lg:text-[28px]">
                  {handle}
                </span>
                {statusLine ? (
                  <span className="mt-0.5 block truncate text-sm font-medium text-muted">{statusLine}</span>
                ) : null}
              </span>
            </Link>
          ) : (
            <span className="flex-1 text-sm font-bold text-primary">Messages</span>
          )}

          <div className="hidden shrink-0 items-center gap-2 lg:flex">
            <Button
              type="button"
              variant="gold"
              disabled={inviting}
              onClick={() => void handleSendInvite()}
              className="h-11"
            >
              {inviting ? 'Opening…' : 'Invite to table'}
            </Button>
            {peer ? (
              <Button href={publicProfileHref(handle)} variant="ghost" className="h-11">
                View profile
              </Button>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center gap-2 lg:hidden">
            <Button
              type="button"
              variant="gold"
              size="sm"
              disabled={inviting}
              onClick={() => void handleSendInvite()}
              className="min-h-10"
            >
              {inviting ? '…' : 'Invite to table'}
            </Button>
            <Button
              variant="iconGhost"
              type="button"
              onClick={() => setMenuOpen((o) => !o)}
              className="h-10 w-10"
              aria-label="Conversation options"
              aria-expanded={menuOpen}
            >
              <ShellIcon name="more" size={20} />
            </Button>
          </div>
        </div>

        {menuOpen ? (
          <div className="absolute right-4 top-[4.75rem] z-20 w-48 overflow-hidden rounded-2xl border-2 border-line bg-white py-1 text-primary shadow-float lg:hidden">
            {peer ? (
              <Button
                href={publicProfileHref(handle)}
                variant="menu"
                onClick={() => setMenuOpen(false)}
                className="gap-2.5"
              >
                <ShellIcon name="user" size={16} />
                View profile
              </Button>
            ) : null}
            <Button
              variant="menu"
              type="button"
              disabled={inviting}
              onClick={() => void handleSendInvite()}
              className="gap-2.5"
            >
              <ShellIcon name="play" size={16} />
              {inviting ? 'Creating table…' : 'Send table invite'}
            </Button>
          </div>
        ) : null}
      </header>

      <div
        ref={scroller}
        className="min-h-0 flex-1 overflow-y-auto px-4 py-4 lg:px-6"
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
        }}
      >
        {nextBefore ? (
          <div className="mb-3 flex justify-center">
            <Button
              variant="filter"
              type="button"
              disabled={loadingMore}
              onClick={() => void loadOlder()}
              className="h-auto px-3.5 py-1 text-xs"
            >
              {loadingMore ? 'Loading…' : 'Load older'}
            </Button>
          </div>
        ) : null}

        {loading ? (
          <PageSkeleton variant="rows" label="Loading…" className="py-2" />
        ) : messages.length === 0 && peerInvites.length === 0 ? (
          <div className="mx-auto my-8 max-w-sm rounded-[20px] border-2 border-dashed border-line bg-white/70 px-4 py-8 text-center">
            <p className="text-sm font-semibold text-primary">Say hi</p>
            <p className="mt-1 text-sm text-muted">This chat is just between you two.</p>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {messages.map((m, idx) => {
              const dayLabel = formatDayPill(m.createdAt);
              const prevDayLabel = idx > 0 ? formatDayPill(messages[idx - 1].createdAt) : null;
              const showDay = dayLabel && dayLabel !== prevDayLabel;
              return (
                <Fragment key={m.id}>
                  {showDay ? (
                    <li className="my-1 flex justify-center">
                      <span className="rounded-full border-2 border-line bg-white px-3 py-1 text-[11px] font-semibold text-muted shadow-soft">
                        {dayLabel}
                      </span>
                    </li>
                  ) : null}
                  <MessageBubble message={m} mine={m.senderId === myUserId} />
                </Fragment>
              );
            })}

            {peerInvites.map((invite) => (
              <li key={invite.id} className="flex flex-col items-end gap-1">
                <TableInviteCard
                  title={invite.groupName ?? "Hold'em Table"}
                  meta="Open seat · Tap Join to sit"
                  ageLabel={formatAge(invite.createdAt)}
                  joining={joiningId === invite.id}
                  onJoin={() => void handleJoinInvite(invite)}
                  avatars={[
                    {
                      userId: invite.challenger.userId,
                      avatarId: invite.challenger.avatarId,
                      avatarUrl: invite.challenger.avatarUrl,
                      name: invite.challenger.name,
                    },
                  ]}
                />
                <span className="px-1 text-[11px] text-muted">{formatMessageTime(invite.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>


      <div className="relative border-t-2 border-line bg-white px-3 py-3 lg:px-5">
        {plusOpen ? (
          <div className="absolute bottom-16 left-3 z-20 w-52 overflow-hidden rounded-2xl border-2 border-line bg-white py-1 text-primary shadow-float">
            <Button
              variant="menu"
              type="button"
              disabled={inviting}
              onClick={() => void handleSendInvite()}
              className="gap-2.5"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border-2 border-line bg-brass text-[rgb(var(--accent-ink))]">
                <ShellIcon name="play" size={14} />
              </span>
              {inviting ? 'Creating table…' : 'Send table invite'}
            </Button>
          </div>
        ) : null}

        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Button
            variant="iconGhost"
            type="button"
            onClick={() => setPlusOpen((o) => !o)}
            className="h-11 w-11 rounded-full lg:hidden"
            aria-label="More message actions"
            aria-expanded={plusOpen}
          >
            <ShellIcon name="plus" size={20} />
          </Button>

          <TextField
            variant="form"
            ref={inputRef}
            type="text"
            value={draft}
            maxLength={DM_TEXT_MAX}
            disabled={sending}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message ${handle}…`}
            className="min-w-0 flex-1"
            aria-label={`Message ${handle}`}
          />

          <Button
            variant="gold"
            type="submit"
            disabled={sending || !draft.trim()}
            className="hidden h-12 min-w-[5.5rem] lg:inline-flex"
          >
            Send
          </Button>
          <Button
            variant="gold"
            type="submit"
            disabled={sending || !draft.trim()}
            className="h-11 w-11 min-h-11 shrink-0 rounded-full p-0 lg:hidden"
            aria-label="Send message"
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M22 2 11 13" />
              <path d="m22 2-7 20-4-9-9-4 20-7z" />
            </svg>
          </Button>
        </form>
      </div>
    </div>
  );
}

function MessageBubble({ message, mine }: { message: DmMessage; mine: boolean }) {
  const stamp = formatMessageTime(message.createdAt);
  const shared = parseSharedHandLink(message.text);

  return (
    <li className={`flex flex-col gap-1 ${mine ? 'items-end' : 'items-start'}`}>
      {shared ? (
        <SharedHandCard href={shared.href} label={shared.label} mine={mine} />
      ) : (
        <div
          className={`max-w-[82%] rounded-[18px] border-2 border-line px-4 py-2.5 text-sm leading-relaxed shadow-soft ${
            mine
              ? 'rounded-br-md bg-chrome text-on-chrome'
              : 'rounded-bl-md bg-white text-primary'
          }`}
        >
          <p className="whitespace-pre-wrap break-words">{message.text}</p>
        </div>
      )}
      {stamp ? <span className="px-1 text-[11px] text-muted">{stamp}</span> : null}
    </li>
  );
}
