'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { NotificationDto, NotificationPreferences } from '@poker/protocol';
import { ShellIcon } from '@/components/ShellIcon';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/cn';
import { formatRelativeTime, useNotifications } from '@/lib/notifications';
import { disablePush, enablePush, getPushState } from '@/lib/push';
import { useSession } from '@/lib/store';

const CATEGORY_DOT: Record<NotificationDto['category'], string> = {
  social: 'bg-sidebar',
  game: 'bg-brass',
  // patina (not mushroom/rose-200): visible on the light Classic card and the dark Glass card.
  system: 'bg-patina',
};

export function NotificationList({
  onNavigate,
  compact = false,
}: {
  onNavigate?: () => void;
  compact?: boolean;
}) {
  const router = useRouter();
  const sessionToken = useSession((s) => s.sessionToken);
  const items = useNotifications((s) => s.items);
  const loading = useNotifications((s) => s.loading);
  const nextCursor = useNotifications((s) => s.nextCursor);
  const markRead = useNotifications((s) => s.markRead);
  const remove = useNotifications((s) => s.remove);
  const fetchMore = useNotifications((s) => s.fetchMore);

  if (!sessionToken) {
    return <p className="px-4 py-8 text-center text-sm text-muted">Sign in to see notifications.</p>;
  }
  if (items.length === 0) {
    return (
      <div className="px-4 py-8 text-center">
        <p className="text-sm font-semibold text-primary">You&apos;re all caught up</p>
        <p className="mt-1 text-xs text-muted">
          {loading ? 'Loading…' : 'Friend invites, contest results and account updates will appear here.'}
        </p>
      </div>
    );
  }

  return (
    <div>
      <ul className="divide-y divide-line/60">
        {items.map((n) => (
          <li key={n.id} className={cn('group flex gap-2.5 px-3 py-2.5', !n.readAt && 'bg-brand-soft/40')}>
            <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', CATEGORY_DOT[n.category])} aria-hidden />
            <button
              type="button"
              className="min-w-0 flex-1 text-left"
              onClick={() => {
                void markRead(n.id, sessionToken);
                onNavigate?.();
                if (n.href) router.push(n.href);
              }}
            >
              <span className="block truncate text-sm font-semibold leading-snug text-primary">{n.title}</span>
              <span className="mt-0.5 line-clamp-2 block text-[13px] leading-snug text-muted">{n.body}</span>
              <span className="mt-0.5 block text-[11px] text-muted">{formatRelativeTime(n.createdAt)}</span>
            </button>
            <button
              type="button"
              aria-label={`Delete notification: ${n.title}`}
              className="h-7 w-7 shrink-0 rounded-full text-muted opacity-0 transition hover:bg-white/70 hover:text-sidebar group-hover:opacity-100 focus:opacity-100"
              onClick={() => void remove(n.id, sessionToken)}
            >
              ×
            </button>
          </li>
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
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 py-2">
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-primary">{label}</span>
        {hint ? <span className="block text-xs text-muted">{hint}</span> : null}
      </span>
      <input
        type="checkbox"
        className="h-5 w-5 shrink-0 accent-[#5b21b6]"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
    </label>
  );
}

export function NotificationSettings() {
  const sessionToken = useSession((s) => s.sessionToken);
  const preferences = useNotifications((s) => s.preferences);
  const savePreferences = useNotifications((s) => s.savePreferences);
  const loadPreferences = useNotifications((s) => s.loadPreferences);
  const pushState = useNotifications((s) => s.pushState);
  const setPushState = useNotifications((s) => s.setPushState);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (sessionToken) void loadPreferences(sessionToken);
    void getPushState().then(setPushState);
  }, [sessionToken, loadPreferences, setPushState]);

  if (!sessionToken) return null;

  const save = (patch: Partial<NotificationPreferences>) => void savePreferences(patch, sessionToken);

  const onPushToggle = async (on: boolean) => {
    setBusy(true);
    try {
      setPushState(on ? await enablePush(sessionToken) : await disablePush(sessionToken));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="divide-y divide-line/60 px-3">
      <div>
        <PrefToggle label="Social" hint="Friend requests and game invites — in app" checked={preferences.social.inApp} onChange={(v) => save({ social: { ...preferences.social, inApp: v } })} />
        <PrefToggle label="Social push" hint="Browser notification when the tab is closed" checked={preferences.social.push} onChange={(v) => save({ social: { ...preferences.social, push: v } })} />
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
            pushState === 'unsupported'
              ? 'Not supported in this browser'
              : pushState === 'denied'
                ? 'Blocked in browser settings'
                : 'Browser notifications for this device'
          }
          checked={pushState === 'subscribed'}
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
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open ]);

  if (!sessionToken) return null;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : 'Notifications'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setOpen((v) => !v);
          setShowSettings(false);
          if (!open) void fetchInitial(sessionToken);
        }}
        className={cn(
          'relative flex h-11 w-11 items-center justify-center rounded-xl transition',
          tone === 'dark' ? 'text-on-chrome hover:bg-on-chrome/10' : 'text-primary hover:bg-brand-soft',
        )}
      >
        <ShellIcon name="bell" size={22} />
        {unreadCount > 0 ? (
          <span className="badge-notify absolute -right-0.5 -top-0.5 ring-2 ring-white" aria-hidden>
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : null}
      </button>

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
              <button type="button" className="text-xs font-semibold text-sidebar underline underline-offset-2" onClick={() => setShowSettings(false)}>
                Back
              </button>
            ) : (
              <>
                {unreadCount > 0 ? (
                  <button type="button" className="text-xs font-semibold text-sidebar underline underline-offset-2" onClick={() => void markAllRead(sessionToken)}>
                    Mark all read
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label="Notification settings"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition hover:bg-white/70 hover:text-sidebar"
                  onClick={() => setShowSettings(true)}
                >
                  <ShellIcon name="palette" size={16} />
                </button>
              </>
            )}
          </div>
          {showSettings ? (
            <NotificationSettings />
          ) : (
            <>
              <NotificationList compact onNavigate={() => setOpen(false)} />
              <div className="border-t border-line/60 p-2">
                <Link
                  href="/notifications"
                  className="block rounded-lg px-2 py-1.5 text-center text-xs font-semibold text-sidebar transition hover:bg-brand-soft"
                  onClick={() => setOpen(false)}
                >
                  See all notifications
                </Link>
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
