/* Löffele Service Worker: App-Shell und Fotos offline, immer zuerst Netz (damit Updates sofort ankommen). */
const CACHE = 'loeffele-v2';
const SHELL = ['/', '/app.css', '/app.js', '/vendor/qrcode.js', '/manifest.webmanifest', '/icons/icon.svg', '/apple-touch-icon.png', '/icons/icon-192.png', '/icons/icon-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/photo/')) {  // Fotos ändern sich nie: aus dem Cache
    e.respondWith(caches.open(CACHE + '-photos').then(async c => (await c.match(e.request)) || fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; })));
    return;
  }
  if (url.pathname.startsWith('/api/') || url.pathname === '/healthz') return;
  const key = e.request.mode === 'navigate' ? '/' : e.request;
  e.respondWith(fetch(e.request).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)); }
    return res;
  }).catch(() => caches.match(key).then(r => r || caches.match('/'))));
});
