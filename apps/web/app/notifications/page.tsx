'use client';

import { useEffect } from 'react';
import { LobbyPageHead } from '@/components/LobbyPageArt';
import { NotificationList, NotificationSettings } from '@/components/NotificationBell';
import { Button } from '@/components/ui/Button';
import { useNotifications } from '@/lib/notifications';
import { useSession } from '@/lib/store';

export default function NotificationsPage() {
  const sessionToken = useSession((s) => s.sessionToken);
  const unreadCount = useNotifications((s) => s.unreadCount);
  const fetchInitial = useNotifications((s) => s.fetchInitial);
  const markAllRead = useNotifications((s) => s.markAllRead);

  useEffect(() => {
    if (sessionToken) void fetchInitial(sessionToken);
  }, [sessionToken, fetchInitial]);

  return (
    <div className="mx-auto w-full max-w-2xl">
      <LobbyPageHead
        hero={{ tone: 'blush', height: 260 }}
        className="lobby-art-bleed mb-4"
        eyebrow="Activity"
        title="Notifications"
        subtitle="Friend invites, contest updates, wallet credits and account security — newest first."
        artSrc="/art/art-settings.webp"
        artAlt="Settings and notifications"
        aside={
          sessionToken && unreadCount > 0 ? (
            <Button variant="ghost" size="sm" onClick={() => void markAllRead(sessionToken)}>
              Mark all read
            </Button>
          ) : null
        }
      />

      <section className="glass-sheet mt-5 overflow-hidden rounded-2xl" aria-label="Notification history">
        <NotificationList />
      </section>

      {sessionToken ? (
        <section className="glass-sheet mt-5 rounded-2xl py-2" aria-label="Notification settings">
          <h2 className="px-3 pt-2 font-display text-base font-bold text-primary">Settings</h2>
          <NotificationSettings />
        </section>
      ) : null}
    </div>
  );
}
