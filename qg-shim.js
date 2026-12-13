/* Le QG — couche qui remplace l'environnement Claude (window.claude) + profils
   Données : Supabase (table qg_docs, temps réel)
   Google Agenda / Gmail / Drive : API Google, jeton via la fonction Supabase « google » */
(function(){
const CFG = window.QG_CONFIG;
const sb = supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth:{ persistSession:true, autoRefreshToken:true } });
window.QG_SB = sb;

/* ---------- connexion : « Qui es-tu ? » ---------- */
let sessionReady;
const ready = new Promise(r => sessionReady = r);
const lsGet = (k, d) => { try{ const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; }catch(e){ return d; } };
const lsSet = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const escH = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
function loginScreen(){
  if(document.getElementById('qgLogin')) return;
  const d = document.createElement('div'); d.id = 'qgLogin';
  const profs = lsGet('qg.profiles', []);
  d.innerHTML = '<div class="qgl-box"><h1>Le QG</h1><p>Qui es-tu ?</p><div class="qgl-profs">'
    + profs.map((p, i) => '<button class="qgl-prof" data-i="' + i + '"><span>' + escH((p.name || '?')[0].toUpperCase()) + '</span>' + escH(p.name || p.email) + '</button>').join('')
    + '<button class="qgl-prof qgl-new" id="qglNew"><span>+</span>Nouveau profil</button></div>'
    + '<div id="qglForm" hidden><p id="qglWho"></p><input id="qglMail" type="email" placeholder="ton@mail.fr" autocomplete="email"><button id="qglGo" class="qgl-main">Recevoir le lien de connexion</button></div>'
    + '<p id="qglMsg"></p></div>';
  document.body.appendChild(d);
  const form = d.querySelector('#qglForm'), inp = d.querySelector('#qglMail'), go = d.querySelector('#qglGo'), msg = d.querySelector('#qglMsg'), who = d.querySelector('#qglWho');
  const send = async email => {
    if(!email) return; go.disabled = true; msg.textContent = 'Envoi…';
    const { error } = await sb.auth.signInWithOtp({ email, options:{ emailRedirectTo: location.origin + location.pathname, shouldCreateUser: true } });
    go.disabled = false;
    msg.textContent = error ? 'Erreur : ' + error.message : 'C\'est envoyé à ' + email + '. Ouvre le lien du mail sur cet appareil.';
  };
  d.querySelectorAll('.qgl-prof[data-i]').forEach(bt => bt.onclick = () => { const p = profs[+bt.dataset.i]; form.hidden = false; who.textContent = 'Salut ' + (p.name || '') + ' !'; inp.value = p.email; send(p.email); });
  d.querySelector('#qglNew').onclick = () => { form.hidden = false; who.textContent = 'Ton adresse mail (elle sert juste à te connecter) :'; inp.value = ''; msg.textContent = ''; inp.focus(); };
  go.onclick = () => send(inp.value.trim());
  inp.onkeydown = e => { if(e.key === 'Enter') go.click(); };
  if(!profs.length) d.querySelector('#qglNew').click();
}
sb.auth.getSession().then(({ data }) => {
  if(data.session){ sessionReady(data.session); return; }
  if(document.body) loginScreen(); else addEventListener('DOMContentLoaded', loginScreen);
});
sb.auth.onAuthStateChange((ev, s) => {
  if(s){ const l = document.getElementById('qgLogin'); if(l) l.remove(); sessionReady(s); }
});
const uid = async () => (await ready).user.id;

/* ---------- base de données (imite db de Claude) ---------- */
const store = {};            // path -> data
let loadP = null, subOnce = false;
const listeners = new Set(); // {kind:'coll'|'doc', key, cb}
const err = (code, message) => Object.assign(new Error(message || code), { code });

async function loadAll(){
  await ready;
  const rows = []; let from = 0;
  for(;;){
    const { data, error } = await sb.from('qg_docs').select('path,data').range(from, from + 999);
    if(error) throw err('unavailable', error.message);
    rows.push(...data); if(data.length < 1000) break; from += 1000;
  }
  rows.forEach(r => store[r.path] = r.data);
  sb.channel('qg_docs').on('postgres_changes', { event:'*', schema:'public', table:'qg_docs' }, p => {
    if(p.eventType === 'DELETE'){ const path = p.old && p.old.path; if(path && path in store){ delete store[path]; emit(path); } }
    else { const r = p.new; if(!r) return; if(JSON.stringify(store[r.path]) === JSON.stringify(r.data)) return; store[r.path] = r.data; emit(r.path); }
  }).subscribe(st => { if(st !== 'SUBSCRIBED') return; if(subOnce) resync(); subOnce = true; });
}
/* après une coupure : relit tout pour ne rien rater */
async function resync(){
  const { data, error } = await sb.from('qg_docs').select('path,data'); if(error || !data) return;
  const seen = new Set();
  data.forEach(r => { seen.add(r.path); if(JSON.stringify(store[r.path]) !== JSON.stringify(r.data)){ store[r.path] = r.data; emit(r.path); } });
  Object.keys(store).forEach(p => { if(!seen.has(p)){ delete store[p]; emit(p); } });
}
const collOf = p => p.slice(0, p.lastIndexOf('/'));
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
function collSnap(name){
  const docs = Object.keys(store).filter(p => collOf(p) === name).map(p => ({ id: p.slice(name.length + 1), data: () => clone(store[p]) }));
  return { docs, size: docs.length, empty: !docs.length, metadata:{ fromCache:false } };
}
function docSnap(path){ const ex = path in store; return { id: path.split('/').pop(), exists: ex, data: () => ex ? clone(store[path]) : undefined, metadata:{ fromCache:false } }; }
let emitT = null; const pend = new Set();
function emit(path){ pend.add(path); if(emitT) return; emitT = setTimeout(() => { emitT = null; const ps = [...pend]; pend.clear();
  listeners.forEach(l => { const hit = l.kind === 'doc' ? ps.includes(l.key) : ps.some(p => collOf(p) === l.key); if(hit){ try{ l.cb(l.kind === 'doc' ? docSnap(l.key) : collSnap(l.key)); }catch(e){ console.error(e); } } }); }, 0); }
function sub(kind, key, cb, onErr){
  const l = { kind, key, cb }; listeners.add(l);
  (loadP = loadP || loadAll()).then(() => { if(listeners.has(l)) cb(kind === 'doc' ? docSnap(key) : collSnap(key)); })
    .catch(e => { loadP = null; onErr && onErr(e.code ? e : err('unavailable', e.message)); });
  return () => listeners.delete(l);
}
async function setDoc(path, data){
  const owner = await uid();
  const { error } = await sb.from('qg_docs').upsert({ owner, path, coll: collOf(path), data, updated_at: new Date().toISOString() });
  if(error) throw err(/fetch|network/i.test(error.message) ? 'unavailable' : 'internal', error.message);
  store[path] = clone(data); emit(path);
}
async function delDoc(path){
  const { error } = await sb.from('qg_docs').delete().eq('path', path);
  if(error) throw err('unavailable', error.message);
  if(path in store){ delete store[path]; emit(path); }
}
const db = {
  collection: name => ({ onSnapshot: (cb, onErr) => sub('coll', name, cb, onErr) }),
  doc: path => ({
    onSnapshot: (cb, onErr) => sub('doc', path, cb, onErr),
    set: data => setDoc(path, data),
    delete: () => delDoc(path),
    get: async () => { await (loadP = loadP || loadAll()); return docSnap(path); }
  })
};

/* ---------- Google : jeton directement dans le navigateur (pas de secret) ---------- */
const GK = 'qg.gtok';
let gTok = null, gExp = 0, gNeedAuth = false, gClient = null, gWaiters = [], gLastAuto = 0;
try{ const t = JSON.parse(localStorage.getItem(GK) || 'null'); if(t && t.exp > Date.now()){ gTok = t.tok; gExp = t.exp; } }catch(e){}
const everConnected = () => { try{ return localStorage.getItem('qg.gok') === '1'; }catch(e){ return false; } };
const SCOPES = 'https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/drive.metadata.readonly';
function client(){
  if(gClient) return gClient;
  if(!window.google || !google.accounts || !google.accounts.oauth2) return null;
  gClient = google.accounts.oauth2.initTokenClient({ client_id: CFG.googleClientId, scope: SCOPES,
    callback: r => {
      const ws = gWaiters; gWaiters = [];
      if(r.error || !r.access_token){ ws.forEach(w => w.rej(err('needs_reauth', r.error))); return; }
      gTok = r.access_token; gExp = Date.now() + (+r.expires_in || 3600) * 1000;
      try{ localStorage.setItem(GK, JSON.stringify({ tok: gTok, exp: gExp })); localStorage.setItem('qg.gok', '1'); }catch(e){}
      gNeedAuth = false; showPill(); ws.forEach(w => w.res(gTok)); mcp.invalidate();
    },
    error_callback: e => { const ws = gWaiters; gWaiters = []; ws.forEach(w => w.rej(err('needs_reauth', e && e.type))); } });
  return gClient;
}
/* doit être appelé pendant un clic (sinon la fenêtre Google est bloquée) */
function connectGoogle(silent){
  return new Promise((res, rej) => { const c = client(); if(!c){ rej(err('upstream_error', 'Google pas chargé')); return; }
    gWaiters.push({ res, rej }); c.requestAccessToken({ prompt: silent && everConnected() ? '' : 'consent' }); });
}
async function token(){
  if(gTok && Date.now() < gExp - 30e3) return gTok;
  gNeedAuth = true; showPill(); throw err('needs_reauth', 'Google à reconnecter');
}
/* renouvelle le jeton tout seul au premier clic quand il arrive à expiration (une petite fenêtre s'ouvre et se ferme) */
document.addEventListener('click', e => {
  if(!everConnected() || (e.target.closest && e.target.closest('#qgGPill'))) return;
  if(gTok && Date.now() < gExp - 10 * 60e3) return;
  if(Date.now() - gLastAuto < 5 * 60e3) return; gLastAuto = Date.now();
  connectGoogle(true).catch(() => {});
}, true);
window.QG_connectGoogle = () => connectGoogle(false).then(() => toastQ('✅ Google connecté')).catch(e => toastQ('Connexion Google : ' + (e.message || e.code)));
function toastQ(t){ try{ if(typeof toast === 'function') return toast(t); }catch(e){} console.log(t); }
function showPill(){
  let p = document.getElementById('qgGPill');
  if(window.QG_P && !QG_P.modules.google) gNeedAuth = false;
  if(!gNeedAuth){ if(p) p.remove(); return; }
  if(p || !document.body) return;
  p = document.createElement('button'); p.id = 'qgGPill'; p.textContent = everConnected() ? '🔌 Reconnecter Google (1 clic)' : '🔌 Connecter Google (Agenda, Gmail, Drive)';
  p.onclick = () => window.QG_connectGoogle(); document.body.appendChild(p);
}
async function gfetch(url, opt = {}){
  let t; try{ t = await token(); }catch(e){ throw e.code ? e : err('upstream_error', e.message); }
  let r;
  try{ r = await fetch(url, { ...opt, headers:{ Authorization:'Bearer ' + t, 'Content-Type':'application/json', ...(opt.headers || {}) } }); }
  catch(e){ throw Object.assign(err('upstream_error', e.message), { retryable:true }); }
  if(r.status === 401){ gTok = null; gExp = 0; gNeedAuth = true; showPill(); throw err('needs_reauth', 'jeton expiré'); }
  if(r.status === 204) return {};
  const j = await r.json().catch(() => ({}));
  if(!r.ok){ const code = (r.status === 404 || r.status === 410 || r.status === 400) ? 'tool_error' : r.status === 403 ? 'needs_reauth' : 'upstream_error';
    throw Object.assign(err(code, (j.error && j.error.message) || ('HTTP ' + r.status)), { retryable: r.status >= 500 || r.status === 429 }); }
  return j;
}
const TZ = 'Europe/Paris';
const rfc = s => { if(!s) return s; if(/[zZ]|[+-]\d\d:\d\d$/.test(s)) return s; return new Date(s).toISOString(); };
const enc = encodeURIComponent;
const CAL = 'https://www.googleapis.com/calendar/v3/calendars/';
function evBody(i, partial){
  const b = {};
  if(i.summary !== undefined) b.summary = i.summary;
  if(i.description !== undefined) b.description = i.description;
  if(i.location !== undefined) b.location = i.location;
  if(i.colorId !== undefined) b.colorId = String(i.colorId);
  if(i.startTime){ b.start = i.allDay ? { date: i.startTime.slice(0,10) } : { dateTime: i.startTime, timeZone: TZ }; }
  if(i.endTime){ b.end = i.allDay ? { date: i.endTime.slice(0,10) } : { dateTime: i.endTime, timeZone: TZ }; }
  if(i.overrideReminders !== undefined) b.reminders = { useDefault:false, overrides: i.overrideReminders };
  if(i.recurrenceData) b.recurrence = i.recurrenceData;
  if(!partial && !b.reminders) b.reminders = { useDefault:true };
  return b;
}
const hdr = (m, n) => ((m.payload && m.payload.headers) || []).find(h => h.name.toLowerCase() === n.toLowerCase())?.value || '';
const TOOLS = {
  'Google Calendar': {
    list_events: async i => { const q = new URLSearchParams({ timeMin: rfc(i.startTime), timeMax: rfc(i.endTime), singleEvents:'true', orderBy:'startTime', maxResults: String(i.pageSize || 250), timeZone: TZ });
      const j = await gfetch(CAL + enc(i.calendarId || 'primary') + '/events?' + q); return { events: j.items || [] }; },
    create_event: async i => gfetch(CAL + enc(i.calendarId || 'primary') + '/events?sendUpdates=none', { method:'POST', body: JSON.stringify(evBody(i, false)) }),
    update_event: async i => gfetch(CAL + enc(i.calendarId || 'primary') + '/events/' + enc(i.eventId) + '?sendUpdates=none', { method:'PATCH', body: JSON.stringify(evBody(i, true)) }),
    delete_event: async i => gfetch(CAL + enc(i.calendarId || 'primary') + '/events/' + enc(i.eventId) + '?sendUpdates=none', { method:'DELETE' })
  },
  'Gmail': {
    search_threads: async i => {
      const G = 'https://gmail.googleapis.com/gmail/v1/users/me/threads';
      const j = await gfetch(G + '?' + new URLSearchParams({ q: i.query || '', maxResults: String(i.pageSize || 15) }));
      const threads = await Promise.all((j.threads || []).map(async t => {
        const d = await gfetch(G + '/' + t.id + '?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date');
        const ms = (d.messages || []).map(m => ({ id: m.id, subject: hdr(m, 'Subject'), sender: hdr(m, 'From'), snippet: m.snippet || '', labelIds: m.labelIds || [], date: hdr(m, 'Date'), internalDate: m.internalDate }));
        return { id: t.id, messageCount: ms.length, viewUrl: 'https://mail.google.com/mail/u/0/#all/' + t.id, messages: ms.slice(-1).concat(ms.slice(0, -1)) };
      }));
      return { threads };
    }
  },
  'Google Drive': {
    search_files: async i => {
      const q = new URLSearchParams({ q: i.query || '', pageSize: String(i.pageSize || 50), fields: 'files(id,name,modifiedTime,viewedByMeTime,parents,webViewLink)', orderBy: 'modifiedTime desc' });
      const j = await gfetch('https://www.googleapis.com/drive/v3/files?' + q);
      return { files: (j.files || []).map(f => ({ id: f.id, title: f.name, viewUrl: f.webViewLink, modifiedTime: f.modifiedTime, viewedByMeTime: f.viewedByMeTime, parentId: (f.parents || [])[0] })) };
    }
  }
};
async function callTool(server, tool, input){
  const f = TOOLS[server] && TOOLS[server][tool]; if(!f) throw err('not_in_manifest');
  const payload = await f(input || {}); return { payload };
}
const watchers = new Set();
const mcp = {
  callTool,
  watchTool(server, tool, input, cb, opt = {}){
    const w = { server, tool, run: async () => { try{ const r = await callTool(server, tool, input); if(watchers.has(w)) cb({ type:'data', result:{ payload: r.payload, cache:{ storedAt: Date.now() } } }); }
      catch(e){ if(watchers.has(w)) cb({ type:'error', error:{ code: e.code || 'upstream_error', message: e.message, retryable: !!e.retryable } }); } } };
    watchers.add(w); w.run(); w.iv = setInterval(w.run, opt.refetchInterval || 600000);
    return () => { clearInterval(w.iv); watchers.delete(w); };
  },
  invalidate(server, tool){ watchers.forEach(w => { if((!server || w.server === server) && (!tool || w.tool === tool)) w.run(); }); return Promise.resolve(); }
};
const perms = {
  state: async () => ({ 'mcp:Google Calendar':'granted', 'mcp:Gmail':'granted', 'mcp:Google Drive':'granted' }),
  request: async names => Object.fromEntries(names.map(n => [n, 'granted'])),
  manage: () => window.QG_connectGoogle()
};

/* ---------- fichiers (annales) : Supabase Storage ---------- */
const assets = {
  async list(){ return { usage:{ bytes:0, files:0, maxBytes: 9e8, maxFiles: 5000 } }; },
  async upload(file){ const u = await uid(); const id = crypto.randomUUID().replace(/-/g, '');
    const { error } = await sb.storage.from('annales').upload(u + '/' + id + '.pdf', file, { contentType:'application/pdf' });
    if(error) throw err('upstream_error', error.message); return { id }; }
};
async function openBlob(id){
  const w = window.open('', '_blank');
  const u = await uid(); const { data, error } = await sb.storage.from('annales').createSignedUrl(u + '/' + id + '.pdf', 3600);
  if(error || !data){ if(w) w.close(); toastQ('Fichier introuvable'); return; }
  if(w) w.location = data.signedUrl; else location.href = data.signedUrl;
}
document.addEventListener('click', e => { const a = e.target.closest && e.target.closest('a[href*="/_blob/"]'); if(!a) return;
  e.preventDefault(); openBlob(a.getAttribute('href').split('/_blob/')[1].split(/[?#]/)[0]); }, true);

/* ---------- point d'entrée attendu par le QG ---------- */
window.claude = {
  use: async name => {
    if(name === 'db'){ await ready; return db; }
    if(name === 'mcp'){ await ready; return mcp; }
    if(name === 'permissions') return perms;
    if(name === 'assets'){ await ready; return assets; }
    return null; // « sample » (réponse de Claude en direct) : la demande est juste enregistrée
  }
};
window.QG_logout = () => sb.auth.signOut().then(() => location.reload());

/* ---------- profils : chacun son QG ---------- */
const PAL = ['#4FB3E8','#FF8A65','#F6B44C','#7F8CFF','#B48CF2','#4FC9A8','#22B07A','#D9A066','#7DBE5A','#6FA8FF','#E07BB5','#5E9BEA','#F28C9C','#38B8B5','#E8BE3A','#FF6B6B'];
const normS = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
const RESERVED = ['inbox','all','vie','w'];
function slug(name, used){ let b = normS(name).replace(/[^a-z0-9]+/g, '').slice(0, 14) || 'cat'; if(RESERVED.includes(b)) b += '1'; let id = b, n = 2; while(used.has(id)) id = b + (n++); used.add(id); return id; }
const SUGG = {
  etudes: ['Maths','Économie','Droit','Gestion','Informatique','Anglais','Langues','Histoire','Sciences','Lettres','Psycho','Mémoire'],
  lycee:  ['Maths','Français','Philo','Histoire-géo','Anglais','Espagnol','SVT','Physique-chimie','SES','Spécialité','Bac'],
  travail:['Projets','Clients','Réunions','Mails','Formation','Compta','Prospection'],
  autre:  ['Projet perso','Recherche d\'emploi','Apprendre un truc','Lecture','Création','Bénévolat']
};
const LIFE = ['Perso','Admin','Sport','Courses','Maison','Santé','Sorties','Famille'];
const KIND_L = { etudes:'📚 Cours', lycee:'📚 Cours', travail:'💼 Boulot', autre:'🎯 Mes projets' };
function derive(p){
  const cats = p.cats || [], work = cats.filter(c => c.work), life = cats.filter(c => !c.work);
  const kw = {}; cats.forEach(c => { kw[c.id] = [normS(c.name)].concat(normS(c.name).split(/[^a-z0-9]+/).filter(w => w.length > 3)); });
  return { name: p.name, raw: p, modules: { ville: !!(p.modules || {}).ville, google: !!(p.modules || {}).google, notes: false, trajets: false },
    cols: [{ id:'inbox', name:'À trier', c:'#9AA0B5' }].concat(cats.map(c => ({ id:c.id, name:c.name, c:c.c }))),
    subjects: cats.map(c => c.id), study: work.map(c => c.id), kw,
    groups: [['all','Tout'], ['w', KIND_L[p.kind] || '📚 Mes domaines', work.map(c => c.id)], ['vie','🏠 Perso & vie', ['inbox'].concat(life.map(c => c.id))]] };
}
function onboarding(prev, done){
  const st = prev ? JSON.parse(JSON.stringify(prev)) : { name:'', kind:'', cats:[], modules:{ ville:true, google:false }, goal:'' };
  let step = 0, sel = new Set((st.cats || []).filter(c => c.work).map(c => c.name)), life = new Set(prev ? (st.cats || []).filter(c => !c.work).map(c => c.name) : ['Perso','Admin']);
  const extra = { w: [...sel].filter(n => !Object.values(SUGG).flat().includes(n)), l: [...life].filter(n => !LIFE.includes(n)) };
  const d = document.createElement('div'); d.id = 'qgOnb'; document.body.appendChild(d);
  const chips = (list, set, key) => '<div class="qo-chips">' + list.map(n => '<button class="qo-c' + (set.has(n) ? ' on' : '') + '" data-' + key + '="' + escH(n) + '">' + escH(n) + '</button>').join('') + '</div>';
  const STEPS = [
    () => '<h2>Bienvenue 👋</h2><p>On va monter ton QG en 1 minute. Comment tu t\'appelles ?</p><input id="qoName" placeholder="Ton prénom" value="' + escH(st.name) + '">',
    () => '<h2>Tu fais quoi en ce moment, ' + escH(st.name) + ' ?</h2><p>Ça sert juste à te proposer les bonnes cases.</p>' + chips(['Études sup','Lycée','Je travaille','Autre'], new Set([{ etudes:'Études sup', lycee:'Lycée', travail:'Je travaille', autre:'Autre' }[st.kind]]), 'k'),
    () => '<h2>' + ({ travail:'Tes domaines de boulot', autre:'Tes projets', lycee:'Tes matières', etudes:'Tes matières' }[st.kind] || 'Tes domaines') + '</h2><p>Ce sur quoi tu bosses : ça compte dans ton temps de travail. Ajoute les tiens si besoin.</p>'
      + chips(SUGG[st.kind || 'autre'].concat(extra.w), sel, 'w') + '<div class="qo-add"><input id="qoAddW" placeholder="Autre (ex. Compta, Guitare…)"><button id="qoAddWb">Ajouter</button></div>',
    () => '<h2>Le reste de ta vie</h2><p>Pour ranger les tâches qui ne sont pas du travail.</p>' + chips(LIFE.concat(extra.l), life, 'l') + '<div class="qo-add"><input id="qoAddL" placeholder="Autre"><button id="qoAddLb">Ajouter</button></div>',
    () => '<h2>Options</h2><p>Tu pourras changer ça plus tard dans « Mon profil ».</p>'
      + '<label class="qo-t"><input type="checkbox" id="qoVille"' + (st.modules.ville ? ' checked' : '') + '><span><b>🏙️ La ville</b><br>Ta tour grandit quand tu bosses (un petit jeu de motivation).</span></label>'
      + '<label class="qo-t"><input type="checkbox" id="qoGoogle"' + (st.modules.google ? ' checked' : '') + '><span><b>📅 Google Agenda, Gmail, Drive</b><br>Voir ton agenda et tes mails dans le QG. Demande d\'abord à Louis de t\'ajouter.</span></label>'
      + '<p style="margin-top:14px">Un objectif en ce moment ? (facultatif)</p><input id="qoGoal" placeholder="Ex. avoir mon bac, finir mon mémoire…" value="' + escH(st.goal) + '">'
  ];
  const draw = () => {
    d.innerHTML = '<div class="qo-box"><div class="qo-dots">' + STEPS.map((_, i) => '<i class="' + (i <= step ? 'on' : '') + '"></i>').join('') + '</div><div class="qo-body">' + STEPS[step]() + '</div><p class="qo-err" id="qoErr"></p>'
      + '<div class="qo-nav">' + (step ? '<button class="qo-back" id="qoBack">← Retour</button>' : '<span></span>') + '<button class="qo-next" id="qoNext">' + (step === STEPS.length - 1 ? (prev ? 'Enregistrer' : 'Créer mon QG ✨') : 'Suivant →') + '</button></div></div>';
    const $q = s => d.querySelector(s), err = t => { $q('#qoErr').textContent = t; };
    d.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { st.kind = { 'Études sup':'etudes', 'Lycée':'lycee', 'Je travaille':'travail', 'Autre':'autre' }[b.dataset.k]; step++; draw(); });
    d.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const n = b.dataset.w; sel.has(n) ? sel.delete(n) : sel.add(n); b.classList.toggle('on'); });
    d.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { const n = b.dataset.l; life.has(n) ? life.delete(n) : life.add(n); b.classList.toggle('on'); });
    const addF = (inpS, btnS, set, key) => { const i = $q(inpS), bt = $q(btnS); if(!i) return; const f = () => { const v = i.value.trim().slice(0, 24); if(!v) return; set.add(v); if(!extra[key].includes(v)) extra[key].push(v); draw(); }; bt.onclick = f; i.onkeydown = e => { if(e.key === 'Enter') f(); }; };
    addF('#qoAddW', '#qoAddWb', sel, 'w'); addF('#qoAddL', '#qoAddLb', life, 'l');
    if($q('#qoBack')) $q('#qoBack').onclick = () => { step--; draw(); };
    $q('#qoNext').onclick = () => {
      if(step === 0){ st.name = ($q('#qoName').value || '').trim().slice(0, 24); if(!st.name) return err('Mets ton prénom 🙂'); }
      if(step === 1 && !st.kind) return err('Choisis une case');
      if(step === 2 && !sel.size) return err('Choisis au moins un domaine');
      if(step === STEPS.length - 1){
        st.modules = { ville: $q('#qoVille').checked, google: $q('#qoGoogle').checked }; st.goal = ($q('#qoGoal').value || '').trim().slice(0, 120);
        const used = new Set(), old = {}; (prev && prev.cats || []).forEach(c => { old[c.name] = c; used.add(c.id); });
        let pi = 0; const mk = (n, work) => old[n] ? { ...old[n], work } : { id: slug(n, used), name: n, c: PAL[(pi++ + (prev ? (prev.cats || []).length : 0)) % PAL.length], work };
        st.cats = [...sel].map(n => mk(n, true)).concat([...life].filter(n => !sel.has(n)).map(n => mk(n, false)));
        st.v = 1; st.updated = Date.now();
        $q('#qoNext').disabled = true; $q('#qoNext').textContent = '…';
        Promise.resolve(done(st)).then(() => d.remove()).catch(e => { $q('#qoNext').disabled = false; $q('#qoNext').textContent = 'Réessayer'; err('Pas enregistré : ' + (e.message || e)); });
        return;
      }
      step++; draw();
    };
    const f = d.querySelector('input:not([type=checkbox])'); if(f && step !== 4) setTimeout(() => f.focus(), 30);
    d.querySelectorAll('input:not([type=checkbox])').forEach(i => { if(!i.id.startsWith('qoAdd')) i.onkeydown = e => { if(e.key === 'Enter') $q('#qoNext').click(); }; });
  };
  draw();
}
function rememberProfile(name, email){
  const L = lsGet('qg.profiles', []).filter(p => p.email !== email); L.unshift({ name, email }); lsSet('qg.profiles', L.slice(0, 8));
}
function startApp(p, session){
  const P = p ? derive(p) : null; window.QG_P = P;
  const name = P ? P.name : 'Louis';
  rememberProfile(name, session.user.email);
  document.title = 'Le QG de ' + name;
  const b = document.body; if(P){ b.classList.add('qgp'); if(!P.modules.ville) b.classList.add('qgp-noville'); if(!P.modules.notes) b.classList.add('qgp-nonotes'); }
  window.QG_EXTRA_ACTIONS = window.QG_EXTRA_ACTIONS || [];
  if(P) QG_EXTRA_ACTIONS.push(['Réglages','👤','Mon profil (matières, options)', () => onboarding(P.raw, np => setDoc('meta/profile', np).then(() => location.reload()))]);
  QG_EXTRA_ACTIONS.push(['Réglages','🔁','Changer de profil', () => window.QG_logout()]);
  if(P && !P.modules.google) gNeedAuth = false;
  const sc = document.createElement('script'); sc.src = 'app.js?v=' + (CFG.v || 1); document.body.appendChild(sc);
  if(P){
    const sel = ['.seg button[data-pane="toeic"]','.seg button[data-pane="avenir"]','div.pane[data-pane="toeic"]','div.pane[data-pane="avenir"]','#v8Toeic']
      .concat(P.modules.notes ? [] : ['.seg button[data-pane="notes"]','div.pane[data-pane="notes"]','.st-top .seg'])
      .concat(P.modules.ville ? [] : ['#spTabs button[data-sp="ville"]','button[data-go="towerSky"]']).join(',');
    let t = null; const hide = () => { t = null; document.querySelectorAll(sel).forEach(e => { if(e.style.getPropertyValue('display') !== 'none') e.style.setProperty('display', 'none', 'important'); }); };
    new MutationObserver(() => { if(!t) t = setTimeout(hide, 120); }).observe(document.body, { childList:true, subtree:true });
    hide();
  }
}
(async () => {
  const session = await ready;
  const domReady = new Promise(r => document.body ? r() : addEventListener('DOMContentLoaded', r));
  let prof = null, count = 0, tries = 0;
  for(;;){
    try{
      const r1 = await sb.from('qg_docs').select('data').eq('path', 'meta/profile').maybeSingle(); if(r1.error) throw r1.error; prof = r1.data && r1.data.data;
      if(!prof){ const r2 = await sb.from('qg_docs').select('path', { count:'exact', head:true }); if(r2.error) throw r2.error; count = r2.count || 0; }
      break;
    }catch(e){ if(++tries > 4){ await domReady; document.body.insertAdjacentHTML('beforeend', '<div id="qgLogin"><div class="qgl-box"><h1>Le QG</h1><p>Pas de connexion au serveur. Recharge la page.</p></div></div>'); return; } await new Promise(r => setTimeout(r, 1500 * tries)); }
  }
  await domReady;
  if(prof){ startApp(prof, session); return; }
  if(count > 0){ startApp(null, session); return; }
  onboarding(null, p => setDoc('meta/profile', p).then(() => startApp(p, session)));
})();
})();
