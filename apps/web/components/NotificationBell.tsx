'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { NotificationDto, NotificationPreferences } from '@poker/protocol';
import { PlayerAvatar } from '@/components/PlayerAvatar';
import { PageSkeleton } from '@/components/skeleton';
import { ShellIcon } from '@/components/ShellIcon';
import { Button, CheckboxField } from '@/components/ui';
import { respondCrewInvite, respondFriendRequest } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatRelativeTime, useNotifications } from '@/lib/notifications';
import { BRAVE_PUSH_HINT, disablePush, enablePush, isBraveBrowser, readPushStatus } from '@/lib/push';
import { useSession } from '@/lib/store';
import { toast } from '@/lib/toast';

const CATEGORY_DOT: Record<NotificationDto['category'], string> = {
  social: 'bg-sidebar',
  game: 'bg-brass',
  // patina (not mushroom/rose-200): visible on the light Classic card and the dark Glass card.
  system: 'bg-patina',
};

const CLEAR_WIDTH = 88;
const CLEAR_OPEN_PX = 40;
const CLEAR_AXIS_LOCK_PX = 8;

function NotificationRow({
  n,
  sessionToken,
  revealed,
  onReveal,
  onNavigate,
}: {
  n: NotificationDto;
  sessionToken: string;
  revealed: boolean;
  onReveal: (id: string | null) => void;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const markRead = useNotifications((s) => s.markRead);
  const remove = useNotifications((s) => s.remove);
  const [offsetX, setOffsetX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const gesture = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origin: number;
    axis: 'undecided' | 'h' | 'v';
  } | null>(null);
  const offsetRef = useRef(0);
  const suppressClick = useRef(false);
  offsetRef.current = offsetX;

  useEffect(() => {
    if (dragging) return;
    setOffsetX(revealed ? -CLEAR_WIDTH : 0);
  }, [revealed, dragging]);

  function clearNotification() {
    onReveal(null);
    setOffsetX(0);
    void remove(n.id, sessionToken);
  }

  function openRow() {
    if (suppressClick.current) {
      suppressClick.current = false;
      return;
    }
    if (revealed || offsetRef.current < 0) {
      onReveal(null);
      setOffsetX(0);
      return;
    }
    void markRead(n.id, sessionToken);
    onNavigate?.();
    if (n.href) router.push(n.href);
  }

  function onPointerDown(e: ReactPointerEvent<HTMLLIElement>) {
    if (e.pointerType === 'mouse') return;
    if (e.pointerType === 'pen' && e.button !== 0) return;
    gesture.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origin: offsetRef.current,
      axis: 'undecided',
    };
  }

  function onPointerMove(e: ReactPointerEvent<HTMLLIElement>) {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.axis === 'undecided') {
      if (Math.abs(dx) < CLEAR_AXIS_LOCK_PX && Math.abs(dy) < CLEAR_AXIS_LOCK_PX) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        g.axis = 'v';
        gesture.current = null;
        return;
      }
      g.axis = 'h';
      suppressClick.current = true;
      setDragging(true);
      e.currentTarget.setPointerCapture?.(e.pointerId);
    }
    if (g.axis !== 'h') return;
    const next = Math.min(0, Math.max(-CLEAR_WIDTH, g.origin + dx));
    setOffsetX(next);
  }

  function endGesture(e: ReactPointerEvent<HTMLLIElement>) {
    const g = gesture.current;
    if (!g || g.pointerId !== e.pointerId) return;
    gesture.current = null;
    if (g.axis !== 'h') return;
    setDragging(false);
    const open = offsetRef.current <= -CLEAR_OPEN_PX;
    setOffsetX(open ? -CLEAR_WIDTH : 0);
    onReveal(open ? n.id : null);
  }

  return (
    <li
      className="relative overflow-hidden"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endGesture}
      onPointerCancel={(e) => {
        if (gesture.current?.pointerId !== e.pointerId) return;
        gesture.current = null;
        setDragging(false);
        setOffsetX(revealed ? -CLEAR_WIDTH : 0);
      }}
    >
      <Button variant="danger"
        type="button"
        tabIndex={revealed ? 0 : -1}
        aria-hidden={!revealed}
        aria-label={`Clear notification: ${n.title}`}
        className="absolute inset-y-0 right-0 rounded-none"
        style={{ width: CLEAR_WIDTH }}
        onClick={clearNotification}
      >
        Clear
      </Button>
      <div
        className="group relative z-[1] flex gap-2.5 bg-page px-3 py-2.5"
        style={{
          // Page fill + unread tint stays opaque so Clear does not show through.
          backgroundImage: n.readAt
            ? undefined
            : 'linear-gradient(rgb(var(--brand-soft) / 0.4), rgb(var(--brand-soft) / 0.4))',
          transform: `translateX(${offsetX}px)`,
          transition: dragging ? 'none' : 'transform 180ms ease-out',
          touchAction: 'pan-y',
        }}
      >
        <Button variant="row" type="button" className="min-w-0 flex-1 px-2" onClick={openRow}>
          <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', CATEGORY_DOT[n.category])} aria-hidden />
          <span className="block truncate text-sm font-semibold leading-snug text-primary">{n.title}</span>
          <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-muted">{n.body}</span>
          <span className="mt-0.5 block text-[11px] text-muted">{formatRelativeTime(n.createdAt)}</span>
        </Button>
        <Button variant="iconGhost"
          type="button"
          aria-label={`Clear notification: ${n.title}`}
          className="hidden shrink-0 sm:inline-flex sm:items-center sm:justify-center sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
          onClick={clearNotification}
        >
          ×
        </Button>
      </div>
    </li>
  );
}

function inboxTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diff = Math.max(0, Date.now() - then);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'now';
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return new Date(iso).toLocaleDateString(undefined, { weekday: 'short' });
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

function inboxActionLabel(n: NotificationDto): string | null {
  if (n.type === 'friend_request' || n.type === 'crew_invite') return 'Accept';
  if (!n.href) return null;
  if (n.type === 'table_invite' || n.type === 'challenge_invite') return 'Join';
  if (n.type === 'challenge_accepted') return 'Play';
  if (n.type.startsWith('contest_')) return 'View';
  if (n.type === 'analysis_ready') return 'Review';
  return 'View';
}

function InboxNotificationCard({ n, sessionToken }: { n: NotificationDto; sessionToken: string }) {
  const router = useRouter();
  const markRead = useNotifications((s) => s.markRead);
  const remove = useNotifications((s) => s.remove);
  const [busy, setBusy] = useState(false);
  const unread = !n.readAt;
  const action = inboxActionLabel(n);

  async function open() {
    void markRead(n.id, sessionToken);
    if (n.href) router.push(n.href);
  }

  async function runAction() {
    if (busy) return;
    setBusy(true);
    try {
      void markRead(n.id, sessionToken);
      if (n.type === 'friend_request' && typeof n.payload.requestId === 'string') {
        await respondFriendRequest(n.payload.requestId, true, { sessionToken, silent: true });
        toast.success('Friend added');
      } else if (n.type === 'crew_invite' && typeof n.payload.inviteId === 'string') {
        await respondCrewInvite(n.payload.inviteId, true, { sessionToken, silent: true });
        toast.success('Joined crew');
      } else if (n.href) {
        router.push(n.href);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not complete that action');
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="flex items-center gap-3 rounded-[20px] border border-line bg-white px-3.5 py-3 shadow-soft">
      <Button type="button" variant="row" onClick={() => void open()} className="min-w-0 flex-1">
        <span className="relative shrink-0">
          {n.actorUserId ? (
            <PlayerAvatar userId={n.actorUserId} size={44} title={n.title} />
          ) : (
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-chrome text-on-chrome">
              <ShellIcon name={n.category === 'game' ? 'trophy' : n.category === 'social' ? 'friends' : 'bell'} size={18} />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-snug text-primary">{n.title}</span>
          {n.body && n.body !== n.title ? (
            <span className="mt-0.5 block text-sm leading-snug text-muted">{n.body}</span>
          ) : null}
          <span className="mt-0.5 block text-xs text-muted">{inboxTime(n.createdAt)}</span>
        </span>
      </Button>
      {action ? (
        <Button type="button" variant={unread ? 'gold' : 'ghost'} size="sm" disabled={busy} onClick={() => void runAction()}>
          {busy ? '…' : action}
        </Button>
      ) : null}
      {unread ? <span className="h-2 w-2 shrink-0 rounded-full bg-brass" aria-label="Unread" /> : null}
      <Button
        variant="iconGhost"
        type="button"
        aria-label={`Clear notification: ${n.title}`}
        className="hidden shrink-0 sm:inline-flex sm:items-center sm:justify-center"
        onClick={() => void remove(n.id, sessionToken)}
      >
        ×
      </Button>
    </li>
  );
}

export function NotificationList({
  onNavigate,
  compact = false,
  layout = 'panel',
}: {
  onNavigate?: () => void;
  compact?: boolean;
  layout?: 'panel' | 'page';
}) {
  const sessionToken = useSession((s) => s.sessionToken);
  const items = useNotifications((s) => s.items);
  const loading = useNotifications((s) => s.loading);
  const nextCursor = useNotifications((s) => s.nextCursor);
  const fetchMore = useNotifications((s) => s.fetchMore);
  const [revealedId, setRevealedId] = useState<string | null>(null);

  if (!sessionToken) {
    return <p className="px-4 py-8 text-center text-sm text-muted">Sign in to see notifications.</p>;
  }
  if (loading && items.length === 0) {
    return <PageSkeleton variant="rows" label="Loading notifications…" />;
  }
  if (items.length === 0) {
    return (
      <div className="px-4 py-8 text-center">
        <p className="text-sm font-semibold text-primary">You&apos;re all caught up</p>
        <p className="mt-1 text-xs text-muted">
          Friend invites, contest results and account updates will appear here.
        </p>
      </div>
    );
  }

  if (layout === 'page') {
    const fresh = items.filter((n) => !n.readAt);
    const earlier = items.filter((n) => n.readAt);
    return (
      <div className="flex flex-col gap-5">
        {fresh.length > 0 ? (
          <section>
            <ul className="flex flex-col gap-2.5">
              {fresh.map((n) => (
                <InboxNotificationCard key={n.id} n={n} sessionToken={sessionToken} />
              ))}
            </ul>
          </section>
        ) : null}
        {earlier.length > 0 ? (
          <section>
            <p className="mb-2 px-0.5 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">Earlier</p>
            <ul className="flex flex-col gap-2.5">
              {earlier.map((n) => (
                <InboxNotificationCard key={n.id} n={n} sessionToken={sessionToken} />
              ))}
            </ul>
          </section>
        ) : null}
        {nextCursor ? (
          <Button variant="ghost" size="sm" className="w-full" disabled={loading} onClick={() => void fetchMore(sessionToken)}>
            {loading ? 'Loading…' : 'Load more'}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <ul className="divide-y divide-line/60">
        {items.map((n) => (
          <NotificationRow
            key={n.id}
            n={n}
            sessionToken={sessionToken}
            revealed={revealedId === n.id}
            onReveal={setRevealedId}
            onNavigate={onNavigate}
          />
        ))}
      </ul>
      {!compact && nextCursor ? (
        <div className="p-3">
          <Button variant="ghost" size="sm" className="w-full" disabled={loading} onClick={() => void fetchMore(sessionToken)}>
            {loading ? 'Loading…' : 'Load more'}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function PrefToggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className={`flex items-center gap-3 py-2 ${disabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'}`}>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-primary">{label}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
      <CheckboxField
        inputClassName="h-5 w-5 shrink-0 accent-[#5b21b6]"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

function InboxSwitch({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <span className="text-sm font-semibold text-primary">{label}</span>
      <Button
        type="button"
        variant={checked ? 'switchOn' : 'switch'}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span
          className={cn(
            'absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-soft transition',
            checked ? 'left-5' : 'left-0.5',
          )}
        />
      </Button>
    </div>
  );
}

export function NotificationSettings({ variant = 'detailed' }: { variant?: 'detailed' | 'inbox' } = {}) {
  const sessionToken = useSession((s) => s.sessionToken);
  const preferences = useNotifications((s) => s.preferences);
  const savePreferences = useNotifications((s) => s.savePreferences);
  const loadPreferences = useNotifications((s) => s.loadPreferences);
  const pushState = useNotifications((s) => s.pushState);
  const pushMessage = useNotifications((s) => s.pushMessage);
  const setPushStatus = useNotifications((s) => s.setPushStatus);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (sessionToken) void loadPreferences(sessionToken);
    void readPushStatus().then(({ state, message }) => setPushStatus(state, message));
  }, [sessionToken, loadPreferences, setPushStatus]);

  if (!sessionToken) return null;

  const save = (patch: Partial<NotificationPreferences>) => void savePreferences(patch, sessionToken);

  const onPushToggle = async (on: boolean) => {
    setBusy(true);
    try {
      const next = on ? await enablePush(sessionToken) : await disablePush(sessionToken);
      setPushStatus(next.state, next.message);
    } finally {
      setBusy(false);
    }
  };

  const pushHint =
    pushMessage ??
    (pushState === 'unsupported'
      ? 'Not supported in this browser'
      : pushState === 'denied'
        ? 'Blocked in browser settings'
        : isBraveBrowser() && pushState !== 'subscribed'
          ? 'Brave needs Google push messaging turned on in privacy settings'
          : 'Browser notifications for this device');
  const pushBlocked = busy || pushState === 'unsupported' || pushState === 'denied';

  if (variant === 'inbox') {
    const socialOn = preferences.social.inApp;
    const gameOn = preferences.game.inApp;
    const setSocial = (v: boolean) => save({ social: { inApp: v, push: v } });
    const setGame = (v: boolean) => save({ game: { ...preferences.game, inApp: v, push: v } });
    return (
      <div>
        <InboxSwitch label="Table invites" checked={socialOn} onChange={setSocial} />
        <InboxSwitch label="Contest reminders" checked={gameOn} onChange={setGame} />
        <InboxSwitch label="Friend requests" checked={socialOn} onChange={setSocial} />
        <InboxSwitch label="Challenges" checked={socialOn} onChange={setSocial} />
        <InboxSwitch label="Messages" checked={socialOn} onChange={setSocial} />
        <InboxSwitch
          label="Push on this device"
          checked={pushState === 'subscribed'}
          disabled={pushBlocked}
          onChange={(v) => void onPushToggle(v)}
        />
        {pushMessage ? <p className="pb-2 text-xs text-muted">{pushMessage}</p> : null}
        {!pushMessage && isBraveBrowser() && pushState !== 'subscribed' && pushState !== 'denied' ? (
          <p className="pb-2 text-xs text-muted">{BRAVE_PUSH_HINT}</p>
        ) : null}
        {busy ? <p className="pb-2 text-xs text-muted">Working…</p> : null}
      </div>
    );
  }

  return (
    <div className="divide-y divide-line/60 px-3">
      <div>
        <PrefToggle label="Social" hint="Friend requests and game invites — in app" checked={preferences.social.inApp} onChange={(v) => save({ social: { ...preferences.social, inApp: v } })} />
        <PrefToggle label="Social push" hint="Browser notification on this device" checked={preferences.social.push} onChange={(v) => save({ social: { ...preferences.social, push: v } })} />
      </div>
      <div>
        <PrefToggle label="Game" hint="Contests and wallet credits — in app" checked={preferences.game.inApp} onChange={(v) => save({ game: { ...preferences.game, inApp: v } })} />
        <PrefToggle label="Game push" checked={preferences.game.push} onChange={(v) => save({ game: { ...preferences.game, push: v } })} />
        <PrefToggle label="Your-turn push" hint="Only when no Pokr tab is open; off by default" checked={preferences.game.yourTurn} onChange={(v) => save({ game: { ...preferences.game, yourTurn: v } })} />
      </div>
      <div>
        <PrefToggle label="System" hint="Announcements and account security — in app" checked={preferences.system.inApp} onChange={(v) => save({ system: { ...preferences.system, inApp: v } })} />
        <PrefToggle label="System push" checked={preferences.system.push} onChange={(v) => save({ system: { ...preferences.system, push: v } })} />
      </div>
      <div className="py-3">
        <PrefToggle
          label="Push on this device"
          hint={
            pushState === 'subscribed'
              ? 'Browser notifications for this device'
              : pushMessage ?? pushHint
          }
          checked={pushState === 'subscribed'}
          disabled={pushBlocked}
          onChange={(v) => void onPushToggle(v)}
        />
        {busy ? <p className="text-xs text-muted">Working…</p> : null}
      </div>
    </div>
  );
}

/** Bell + dropdown panel (desktop) / bottom-anchored panel (mobile). Mounted in sidebar + app bar. */
export function NotificationBell({
  tone = 'dark',
  panelAlign = 'right',
}: {
  tone?: 'dark' | 'light';
  /** Sidebar (248px) must open the panel rightward into main; app bar opens leftward from the right edge. */
  panelAlign?: 'left' | 'right';
}) {
  const sessionToken = useSession((s) => s.sessionToken);
  const unreadCount = useNotifications((s) => s.unreadCount);
  const markAllRead = useNotifications((s) => s.markAllRead);
  const fetchInitial = useNotifications((s) => s.fetchInitial);
  const [open, setOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      // Confirm dialog is portaled; keep the bell panel open while deciding.
      if (target?.closest?.('[role="alertdialog"]')) return;
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (document.querySelector('[role="alertdialog"]')) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!sessionToken) return null;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <Button
        variant={tone === 'dark' ? 'iconOnChrome' : 'iconGhost'}
        type="button"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          setShowSettings(false);
          if (!open) void fetchInitial(sessionToken);
        }}
        className="relative h-11 w-11"
      >
        <ShellIcon name="bell" size={22} />
        {unreadCount > 0 ? (
          <span className="badge-notify absolute -right-0.5 -top-0.5 ring-2 ring-white" aria-hidden>
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </Button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notifications"
          className={cn(
            'notify-card fixed inset-x-3 top-16 z-[70] max-h-[75dvh] overflow-y-auto overscroll-contain rounded-2xl border border-sidebar/18 shadow-[0_18px_48px_rgb(29_4_50/0.32)] backdrop-blur-xl sm:absolute sm:inset-x-auto sm:top-full sm:mt-2 sm:w-[22rem]',
            panelAlign === 'left' ? 'sm:left-0' : 'sm:right-0',
          )}
        >
          <div className="flex items-center gap-2 border-b border-line/60 px-3 py-2.5">
            <p className="flex-1 text-sm font-display font-bold text-primary">
              {showSettings ? 'Notification settings' : 'Notifications'}
            </p>
            {showSettings ? (
              <Button variant="text" type="button" onClick={() => setShowSettings(false)}>
                Back
              </Button>
            ) : (
              <>
                {unreadCount > 0 ? (
                  <Button variant="text" type="button" onClick={() => void markAllRead(sessionToken)}>
                    Mark all read
                  </Button>
                ) : null}
                <Button variant="iconOnChrome"
                  type="button"
                  aria-label="Notification settings"
                  onClick={() => setShowSettings(true)}
                >
                  <ShellIcon name="palette" size={16} />
                </Button>
              </>
            )}
          </div>
          {showSettings ? (
            <NotificationSettings />
          ) : (
            <>
              <NotificationList compact onNavigate={() => setOpen(false)} />
              <div className="border-t border-line/60 p-2">
                <Button
                  href="/notifications"
                  variant="menu"
                  className="justify-center text-xs"
                  onClick={() => setOpen(false)}
                >
                  See all notifications
                </Button>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
