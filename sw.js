/* Service Worker: Programmdateien zwischenspeichern, damit die Seite offline startet. Daten (stats.fm, Cover) werden nie hier gecacht. */
const V = 'kk-shell-v13';
const SHELL = ['./', 'index.html', 'app.css', 'theme.js', 'app.js', 'site.js', 'config.js', 'atlas.js', 'pipeline.js', 'worker.js', 'viewer.js', 'viewer.css', 'viewer.html', 'how.html', 'about.html', 'gallery.html', 'friends.html', 'profile.html', 'impressum.html', 'datenschutz.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'fonts/newsreader-display.woff2', 'fonts/newsreader-italic.woff2', 'img/hero-map.webp', 'img/hero-map-sm.webp', 'img/detail-map.webp', 'og-image.jpg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL).catch(() => { })).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.indexOf('/demo/') >= 0) return;           // fremde Hosts (API, Cover) laufen am Service Worker vorbei
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request);
    const net = fetch(e.request).then(r => { if (r && r.ok) c.put(e.request, r.clone()); return r; });
    // Netz zuerst (max. 4 s), damit nach einem Update sofort der neue Stand erscheint; ohne Netz oder bei Zeitueberschreitung der Zwischenspeicher
    return hit ? Promise.race([net, new Promise((_, rej) => setTimeout(rej, 4000))]).catch(() => hit) : net;
  }));
});
