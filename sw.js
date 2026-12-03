const CACHE = 'timesheet-app-v21';
const CORE = [
  './', './index.html', './styles.css', './db.js', './calculations.js', './tax-table.js',
  './weekly-tax-table-2026-27.csv', './tax-table-loader.js', './supabase-sync.js', './app.js', './app-summary.js',
  './this-week-layout.js', './last-week-editor.js', './tab-navigation.js', './day-clear.js', './manifest.webmanifest'
];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE)));
  self.skipWaiting();
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('timesheet-app-') && key !== CACHE).map(key => caches.delete(key))
  )));
  self.clients.claim();
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const isAppShell = url.origin === self.location.origin &&
    (url.pathname.endsWith('/index.html') || url.pathname.endsWith('/app-summary.js') ||
      url.pathname.endsWith('/this-week-layout.js') || url.pathname.endsWith('/last-week-editor.js') ||
      url.pathname.endsWith('/supabase-sync.js') || url.pathname.endsWith('/tax-table.js'));
  if (isAppShell) {
    event.respondWith(fetch(event.request).then(response => {
      if (response.ok) caches.open(CACHE).then(cache => cache.put(event.request, response.clone()));
      return response;
    }).catch(() => caches.match(event.request).then(cached => cached || caches.match('./index.html'))));
    return;
  }
  event.respondWith(caches.match(event.request).then(cached => cached || fetch(event.request).then(response => {
    if (response.ok && url.origin === self.location.origin) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(event.request, copy));
    }
    return response;
  }).catch(() => caches.match('./index.html'))));
});
