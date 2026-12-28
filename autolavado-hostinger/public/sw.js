self.addEventListener('push', e => { const d = e.data.json(); e.waitUntil(self.registration.showNotification(d.titulo, { body: d.texto })); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(clients.openWindow('/admin.html')); });
