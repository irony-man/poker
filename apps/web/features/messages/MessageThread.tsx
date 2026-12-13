'use client';
import { Button } from '@/components/ui';

import { TextField } from '@/components/ui';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { ShellIcon } from '@/components/ShellIcon';
import { DM_TEXT_MAX } from '@poker/protocol';
import {
  challengeFriend,
  fetchDmThread,
  markDmRead,
  sendDm,
  type DmMessage,
  type PendingChallenge,
} from '@/lib/api';
import { useDms } from '@/lib/dmsStore';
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
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [peer, setPeer] = useState(conversation?.peer ?? null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [plusOpen, setPlusOpen] = useState(false);
  const [inviting, setInviting] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);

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
      const res = await challengeFriend(peerUserId, { sessionToken });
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
          ? 'flex h-full min-h-0 w-full flex-col bg-page'
          : 'flex h-full min-h-[32rem] w-full flex-col overflow-hidden rounded-[24px] border border-line bg-page shadow-elev-sm'
      }
    >
      {/* Mobile: aubergine header. Desktop embedded: cream bar (prototype split view). */}
      <header
        className={
          embedded
            ? 'relative flex shrink-0 items-center gap-3 border-b border-line bg-panel px-4 py-3 text-primary lg:px-6'
            : 'lobby-appbar relative flex shrink-0 items-center gap-3 bg-chrome px-4 py-3 text-on-chrome'
        }
      >
        <Link
          href="/messages"
          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
            embedded
              ? 'bg-brand-soft text-primary hover:brightness-95 lg:hidden'
              : 'bg-white/10 text-on-chrome hover:bg-white/15'
          }`}
          aria-label="Back to messages"
        >
          <ShellIcon name="chevron-left" size={20} />
        </Link>

        {peer ? (
          <Link
            href={publicProfileHref(handle)}
            className="flex min-w-0 flex-1 items-center gap-3 outline-none focus-visible:underline"
          >
            <span className="relative shrink-0">
              <PlayerAvatar
                userId={peer.userId}
                avatarId={peer.avatarId}
                avatarUrl={peer.avatarUrl}
                size={40}
                title={peer.name}
              />
              {peer.online ? (
                <span
                  className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 bg-positive ${
                    embedded ? 'border-panel' : 'border-chrome'
                  }`}
                  aria-hidden
                />
              ) : null}
            </span>
            <span className="min-w-0">
              <span
                className={`block truncate font-display text-[15px] font-bold lg:text-[19px] ${
                  embedded ? 'text-primary' : 'text-on-chrome'
                }`}
              >
                {handle}
              </span>
              {peer.online != null ? (
                <span
                  className={`block truncate text-xs font-semibold ${
                    peer.online
                      ? embedded
                        ? 'text-positive'
                        : 'text-brass'
                      : embedded
                        ? 'text-muted'
                        : 'text-on-chrome/70'
                  }`}
                >
                  {peer.online ? 'Online' : 'Offline'}
                </span>
              ) : null}
            </span>
          </Link>
        ) : (
          <span className={`flex-1 text-sm font-bold ${embedded ? 'text-primary' : 'text-on-chrome'}`}>
            Messages
          </span>
        )}

        <div className="relative">
          <Button variant="unstyled"
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
              embedded
                ? 'bg-brand-soft text-primary hover:brightness-95'
                : 'bg-white/10 text-on-chrome hover:bg-white/15'
            }`}
            aria-label="Conversation options"
            aria-expanded={menuOpen}
          >
            <ShellIcon name="more" size={20} />
          </Button>

          {menuOpen ? (
            <div className="absolute right-0 top-12 z-20 w-48 overflow-hidden rounded-2xl border border-line bg-panel py-1 text-primary shadow-elev-md">
              {peer ? (
                <Link
                  href={publicProfileHref(handle)}
                  onClick={() => setMenuOpen(false)}
                  className="flex items-center gap-2.5 px-3.5 py-2.5 text-sm font-semibold hover:bg-raised"
                >
                  <ShellIcon name="user" size={16} />
                  View profile
                </Link>
              ) : null}
              <Button variant="unstyled"
                type="button"
                disabled={inviting}
                onClick={() => void handleSendInvite()}
                className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-semibold hover:bg-raised disabled:opacity-50"
              >
                <ShellIcon name="play" size={16} />
                {inviting ? 'Creating table…' : 'Send table invite'}
              </Button>
            </div>
          ) : null}
        </div>
      </header>

      {/* Message scroller */}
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
            <Button variant="unstyled"
              type="button"
              disabled={loadingMore}
              onClick={() => void loadOlder()}
              className="rounded-full bg-panel/80 px-3.5 py-1 text-xs font-semibold text-primary shadow-soft hover:bg-panel disabled:opacity-50"
            >
              {loadingMore ? 'Loading…' : 'Load older'}
            </Button>
          </div>
        ) : null}

        {loading ? (
          <p className="py-8 text-center text-sm text-muted">Loading…</p>
        ) : messages.length === 0 && peerInvites.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">
            Say hi — this chat is just between you two.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {messages.map((m, idx) => {
              const dayLabel = formatDayPill(m.createdAt);
              const prevDayLabel =
                idx > 0 ? formatDayPill(messages[idx - 1].createdAt) : null;
              const showDay = dayLabel && dayLabel !== prevDayLabel;
              return (
                <Fragment key={m.id}>
                  {showDay ? (
                    <li className="my-1 flex justify-center">
                      <span className="rounded-full bg-black/10 px-3 py-1 text-[11px] font-semibold text-muted">
                        {dayLabel}
                      </span>
                    </li>
                  ) : null}
                  <MessageBubble message={m} mine={m.senderId === myUserId} />
                </Fragment>
              );
            })}

            {peerInvites.map((invite) => (
              <li key={invite.id} className="flex flex-col items-start gap-1">
                <TableInviteCard
                  title={invite.groupName ?? "Hold'em Table"}
                  meta="Open seat · Tap below to join"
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
                <span className="px-1 text-[11px] text-muted">
                  {formatMessageTime(invite.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error ? <p className="px-4 pb-2 text-xs font-medium text-danger">{error}</p> : null}

      {/* Bottom composer bar */}
      <div className="relative border-t border-line bg-panel px-3 py-2.5">
        {plusOpen ? (
          <div className="absolute bottom-16 left-3 z-20 w-52 overflow-hidden rounded-2xl border border-line bg-panel py-1 text-primary shadow-elev-md">
            <Button variant="unstyled"
              type="button"
              disabled={inviting}
              onClick={() => void handleSendInvite()}
              className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-sm font-semibold hover:bg-raised disabled:opacity-50"
            >
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-brass text-accent-ink">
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
          <Button variant="unstyled"
            type="button"
            onClick={() => setPlusOpen((o) => !o)}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-soft text-primary transition hover:brightness-95"
            aria-label="More message actions"
            aria-expanded={plusOpen}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
          </Button>

          <TextField
            variant="unstyled"
            ref={inputRef}
            type="text"
            value={draft}
            maxLength={DM_TEXT_MAX}
            disabled={sending}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={`Message ${handle}...`}
            className="h-10 min-w-0 flex-1 rounded-full border border-line bg-raised px-4 text-sm text-primary outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-sidebar/40"
            aria-label={`Message ${handle}`}
          />

          <Button variant="unstyled"
            type="submit"
            disabled={sending || !draft.trim()}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brass text-accent-ink shadow-sm transition hover:brightness-105 active:scale-95 disabled:opacity-50"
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
          className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed shadow-soft ${
            mine
              ? 'rounded-br-md bg-chrome text-on-chrome'
              : 'rounded-bl-md border border-line bg-panel text-primary'
          }`}
        >
          <p className="whitespace-pre-wrap break-words">{message.text}</p>
        </div>
      )}
      {stamp ? <span className="px-1 text-[11px] text-muted">{stamp}</span> : null}
    </li>
  );
}
