/* Pokr service worker: Web Push display + click routing. No offline caching. */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let data = {};
      try {
        data = event.data ? event.data.json() : {};
      } catch {
        data = { title: 'Pokr', body: event.data ? event.data.text() : '' };
      }
      const title = data.title || 'Pokr';
      const href = typeof data.href === 'string' && data.href.startsWith('/') ? data.href : '/notifications';

      // Suppress the OS notification when a Pokr tab is already visible/focused —
      // the in-app bell + panel already shows it live over the socket.
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const visible = windows.some((c) => c.visibilityState === 'visible' || c.focused);
      if (visible) return;

      await self.registration.showNotification(title, {
        body: data.body || '',
        icon: '/icon-192.png',
        badge: '/icon-192.png',
        tag: data.notificationId || data.type || 'pokr',
        data: { href, notificationId: data.notificationId || null },
      });
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const href =
    (event.notification.data && event.notification.data.href) || '/notifications';
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of windows) {
        try {
          await client.focus();
          if ('navigate' in client) await client.navigate(href);
          return;
        } catch {
          /* try next client */
        }
      }
      await self.clients.openWindow(href);
    })(),
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  // Browser rotated the subscription: re-subscribe with the same key and let the
  // app re-POST it on next load (we have no session token inside the SW).
  event.waitUntil(
    (async () => {
      try {
        const appKey = event.oldSubscription && event.oldSubscription.options.applicationServerKey;
        if (appKey) {
          await self.registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: appKey,
          });
        }
      } catch {
        /* app will resubscribe on next visit */
      }
    })(),
  );
});
