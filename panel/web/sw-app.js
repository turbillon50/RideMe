/* Service worker de la APP DE USUARIOS del negocio de ejemplo.
   Recibe los avisos que manda el panel y reporta cuando se abren.
   OJO: esta app NUNCA liga al panel (Ley del Panel §3 punto 13). */

self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (evento) => {
  let d = {};
  try {
    d = evento.data ? evento.data.json() : {};
  } catch (_) {
    d = { titulo: 'Aviso', cuerpo: evento.data ? evento.data.text() : '' };
  }

  const opciones = {
    body: d.cuerpo || '',
    icon: '/icons/icono-192.png',
    badge: '/icons/icono-192.png',
    image: d.imagen || undefined,
    data: { id: d.id || null, liga: d.liga || '/' },
    tag: d.id || undefined,
    renotify: false,
  };

  evento.waitUntil(
    self.registration.showNotification(d.titulo || 'Aviso', opciones)
  );
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const datos = evento.notification.data || {};

  evento.waitUntil(
    (async () => {
      // el panel cuenta cuántos se abrieron
      if (datos.id) {
        try {
          await fetch('/api/push/abierto?id=' + encodeURIComponent(datos.id), {
            method: 'GET',
            keepalive: true,
          });
        } catch (_) {
          /* si no hay red, el conteo se pierde: no se finge */
        }
      }
      const liga = datos.liga || '/';
      const abiertas = await self.clients.matchAll({
        type: 'window',
        includeUncontrolled: true,
      });
      for (const c of abiertas) {
        if ('focus' in c) {
          c.navigate(liga).catch(() => {});
          return c.focus();
        }
      }
      return self.clients.openWindow(liga);
    })()
  );
});
