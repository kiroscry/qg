/* Le QG : notifications du téléphone (aucune mise en cache) */
const CACHE = 'qg-v2';
const SHELL = ['./', './index.html', './app.js', './qg-shim.js', './manifest.json', './icon.png', './icon.png?2', './icon-v2.png', './icon-v2-plein.png', './apple-touch-icon.png', 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js'];
let deadUntil = 0;
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {}))))); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if(r.method !== 'GET') return;
  // appli installée : le manifeste porte le nom choisi par la personne (index.html met ?nom=…)
  if(u.origin === self.location.origin && u.pathname.endsWith('/manifest.json') && u.searchParams.get('nom')){
    const nom = u.searchParams.get('nom').slice(0, 30), base = u.origin + u.pathname;
    e.respondWith(fetch(base).catch(() => caches.match(base)).then(x => x.json()).then(m => new Response(JSON.stringify(Object.assign(m, { name: nom, short_name: nom })), { headers: { 'Content-Type': 'application/manifest+json' } })));
    return;
  }
  const own = u.origin === self.location.origin, cdn = u.hostname === 'cdn.jsdelivr.net';
  if(u.searchParams.has('chk')) return; // vérification de version : toujours en direct
  if(!own && !cdn) return; // Supabase, Google : toujours en direct
  // réseau d'abord (pour avoir la dernière version), cache si pas de réseau
  const local = () => caches.match(r).then(m => m || caches.match(u.origin + u.pathname)).then(m => m || (r.mode === 'navigate' ? caches.match('./index.html') : undefined));
  // la page elle-même : jamais une copie gardée par le navigateur ou par le site, sinon on reste sur l'ancienne version
  const page = own && r.mode === 'navigate' && /\/(index\.html)?$/.test(u.pathname);
  const net = (page ? fetch(u.origin + u.pathname + '?chk=' + Date.now(), { cache: 'no-store' }) : fetch(r)).then(res => { if(res && res.ok){ const cp = res.clone(), cp2 = own && u.search ? res.clone() : null; caches.open(CACHE).then(c => { c.put(r, cp); if(cp2) c.put(u.origin + u.pathname, cp2); }); } return res; });
  // réseau mort mais « connecté » (wifi de train) : au bout de 5 s on ouvre la copie locale
  // (jamais un ancien app.js à la place du nouveau : pour un fichier numéroté, seulement la copie exacte)
  // une fois le réseau reconnu mort, les fichiers suivants n'attendent plus
  net.then(() => { deadUntil = 0; }, () => {});
  const slow = new Promise(res => setTimeout(() => (u.searchParams.has('v') ? caches.match(r) : local()).then(m => { if(m){ deadUntil = Date.now() + 60000; res(m); } }), Date.now() < deadUntil ? 300 : 5000));
  e.respondWith(Promise.race([net, slow]).catch(() => local().then(m => m || Response.error())));
});
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim()).then(() => { refreshOld(); }))); // sans l'attendre : le rechargement a besoin que l'activation soit finie
// une fenêtre restée ouverte sur une version d'avant ne répond pas : on la recharge
async function refreshOld(){
  const L = (await self.clients.matchAll({ type: 'window' })).filter(c => /\/(index\.html)?$/.test(new URL(c.url).pathname));
  await Promise.all(L.map(c => new Promise(ok => { const ch = new MessageChannel(), t = setTimeout(() => ok(false), 2500); ch.port1.onmessage = () => { clearTimeout(t); ok(true); }; c.postMessage({ qgPing: 1 }, [ch.port2]); })
    .then(ok => ok || c.navigate(c.url)).catch(() => {})));
}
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
