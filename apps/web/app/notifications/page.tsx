'use client';

import { useEffect } from 'react';
import { LobbyFeatured } from '@/components/LobbyFeatured';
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
    <div className="flex flex-col gap-6">
      <LobbyFeatured
        heading="Notifications"
        subtitle={unreadCount > 0 ? `${unreadCount} new` : 'You are caught up'}
        artSrc="/art/art-settings.webp"
        artAlt="Notification settings"
      >
        {sessionToken ? (
          <Button
            variant="ghost"
            onClick={() => void markAllRead(sessionToken)}
            disabled={unreadCount === 0}
            className="h-11 px-4"
          >
            Mark all read
          </Button>
        ) : null}
      </LobbyFeatured>
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(16rem,0.85fr)] lg:items-start">
      <div className="min-w-0">
        <section aria-label="Notification history">
          <NotificationList layout="page" />
        </section>

        {sessionToken ? (
          <section className="mt-8 rounded-[20px] border border-line bg-white p-5 shadow-soft lg:hidden" aria-label="Notification settings">
            <h2 className="font-display text-lg font-bold text-primary">Notify me about</h2>
            <div className="mt-1 divide-y divide-line">
              <NotificationSettings variant="inbox" />
            </div>
          </section>
        ) : null}
      </div>

      <aside className="hidden flex-col gap-4 lg:flex">
        {sessionToken ? (
          <section className="rounded-[20px] border border-line bg-white p-5 shadow-soft" aria-label="Notification settings">
            <h2 className="font-display text-lg font-bold text-primary">Notify me about</h2>
            <div className="mt-1 divide-y divide-line">
              <NotificationSettings variant="inbox" />
            </div>
          </section>
        ) : null}
      </aside>
    </div>
    </div>
  );
}
