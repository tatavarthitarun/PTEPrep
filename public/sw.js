// Minimal shell cache. Navigation: network first, fall back to cached index. Static assets: stale-while-revalidate.
const CACHE = 'pte-shell-v1';
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', '/manifest.webmanifest', '/icon-192.png']))); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // Firebase, YouTube, fonts: network only
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((r) => { caches.open(CACHE).then((c) => c.put('/', r.clone())); return r; }).catch(() => caches.match('/')));
    return;
  }
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req);
    const net = fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});

// ---- Rahul reminders (FCM web push) ----
// The server sends data-only messages: {title, body, url}. We show them here (no firebase SDK needed in the worker).
// FCM wraps the data as {data:{...}}; unwrap defensively.
self.addEventListener('push', (e) => {
  let p = {};
  try { const j = e.data ? e.data.json() : {}; p = j.data || j.notification || j; } catch { /* not JSON */ }
  const title = p.title || 'Rahul sent you a message';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (wins.some((w) => w.visibilityState === 'visible' && w.focused)) return; // she's already in the app
    await self.registration.showNotification(title, {
      body: p.body || '',
      icon: '/img/arjun/arjun-avatar.jpg',
      badge: '/icon-192.png',
      tag: 'arjun-reminder',
      data: { url: p.url || '#/home' },
    });
  })());
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const hash = (e.notification.data && e.notification.data.url) || '#/home';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins[0];
    if (w) { await w.focus(); if ('navigate' in w) await w.navigate('/' + hash).catch(() => {}); return; }
    await self.clients.openWindow('/' + hash);
  })());
});
