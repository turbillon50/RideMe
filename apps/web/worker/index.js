// Se integra al service worker de next-pwa. Avisos push de RideMe.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (e) { d = { title: 'RideMe', body: event.data && event.data.text() }; }
  event.waitUntil(self.registration.showNotification(d.title || 'RideMe', {
    body: d.body || '',
    icon: '/brand/icon-192.png',
    badge: '/brand/icon-192.png',
    tag: d.tag || undefined,
    renotify: !!d.tag,
    vibrate: d.vibrate || [60, 80, 60],
    data: { url: d.url || '/' },
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil((async () => {
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) { await c.navigate(url).catch(() => {}); return c.focus(); } }
    return clients.openWindow(url);
  })());
});
