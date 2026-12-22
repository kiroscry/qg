/* Le QG : notifications du téléphone (aucune mise en cache) */
const CACHE = 'qg-v2';
const SHELL = ['./', './index.html', './app.js', './qg-shim.js', './manifest.json', './icon.png', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js'];
let deadUntil = 0;
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if(r.method !== 'GET') return;
  const own = u.origin === self.location.origin, cdn = u.hostname === 'cdn.jsdelivr.net';
  if(!own && !cdn) return; // Supabase, Google : toujours en direct
  // réseau d'abord (pour avoir la dernière version), cache si pas de réseau
  const local = () => caches.match(r).then(m => m || caches.match(u.origin + u.pathname)).then(m => m || (r.mode === 'navigate' ? caches.match('./index.html') : undefined));
  const net = fetch(r).then(res => { if(res && res.ok){ const cp = res.clone(), cp2 = own && u.search ? res.clone() : null; caches.open(CACHE).then(c => { c.put(r, cp); if(cp2) c.put(u.origin + u.pathname, cp2); }); } return res; });
  // réseau mort mais « connecté » (wifi de train) : au bout de 5 s on ouvre la copie locale
  // une fois le réseau reconnu mort, les fichiers suivants n'attendent plus
  net.then(() => { deadUntil = 0; }, () => {});
  const slow = new Promise(res => setTimeout(() => local().then(m => { if(m){ deadUntil = Date.now() + 60000; res(m); } }), Date.now() < deadUntil ? 300 : 5000));
  e.respondWith(Promise.race([net, slow]).catch(() => local().then(m => m || Response.error())));
});
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: 'Le QG', body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Le QG', {
    body: d.body || '', icon: 'icon.png', badge: 'icon.png', tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || './' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) { c.postMessage({ url }); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
