/* Offline-Betrieb: App und Daten aus dem Cache, Kartenkacheln werden beim Ansehen zwischengespeichert */
const APP = 'gelbesaecke-app-v13', KACHELN = 'gelbesaecke-kacheln-v1';
const DATEIEN = ['./', 'index.html', 'app.css', 'app.js', 'stand.js', 'vorjahr.js', 'ladung.js', 'strecken.js', 'drehen.js', 'chat.js', 'standort.js', 'chef.js', 'anleitung.html', 'bilder/karte.jpg', 'bilder/haus.jpg', 'bilder/start.jpg', 'bilder/liste.jpg', 'config.js', 'daten.json', 'lib/leaflet.js', 'lib/leaflet.css', 'icon.svg', 'manifest.webmanifest'];
self.addEventListener('install', e => e.waitUntil(caches.open(APP).then(c => c.addAll(DATEIEN)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== APP && k !== KACHELN).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.hostname === 'tile.openstreetmap.org') { // Kachel: Cache zuerst
    e.respondWith(caches.open(KACHELN).then(c => c.match(e.request).then(r => r || fetch(e.request).then(n => { if (n.ok) c.put(e.request, n.clone()); return n; }))));
    return;
  }
  if (url.origin !== location.origin) return;
  // App-Dateien: Netz zuerst (immer aktuell), sonst Cache
  e.respondWith(fetch(e.request).then(n => { if (n.ok) caches.open(APP).then(c => c.put(e.request, n.clone())); return n; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
