/* Service Worker for Web Push notifications */
self.addEventListener('push', (event) => {
  if (!event.data) return;
  let data;
  try {
    data = event.data.json();
  } catch {
    data = { title: 'New message', body: event.data.text() };
  }

  event.waitUntil(
    self.registration.showNotification(data.title ?? 'New message', {
      body: data.body ?? '',
      icon: '/favicon.svg',
      badge: '/favicon.svg',
      tag: data.messageId ?? 'camd',
      data: { messageId: data.messageId, recipientId: data.recipientId },
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (const client of windowClients) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          return client.focus();
        }
      }
      return clients.openWindow(url);
    })
  );

  // Post message back to track delivery
  if (event.notification.data?.messageId) {
    clients.matchAll({ type: 'window' }).then((wcs) => {
      for (const wc of wcs) {
        wc.postMessage({
          type: 'push:clicked',
          messageId: event.notification.data.messageId,
          recipientId: event.notification.data.recipientId,
        });
      }
    });
  }
});
