// Nur für Meldungen aufs Handy. Speichert nichts zwischen und greift nicht in das Laden der Seite ein.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { /* leere Meldung */ }
  e.waitUntil(self.registration.showNotification(d.title || 'DK Visuals CRM', { body: d.body || '', tag: 'anfrage', renotify: true, icon: 'icon.png?v=2' }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l[0] ? l[0].focus() : self.clients.openWindow('./')));
});
