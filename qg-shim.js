/* Le QG — couche qui remplace l'environnement Claude (window.claude) + profils
   Données : Supabase (table qg_docs, temps réel)
   Google Agenda / Gmail / Drive : API Google, jeton via la fonction Supabase « google » */
(function(){
const CFG = window.QG_CONFIG;
const sb = supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth:{ persistSession:true, autoRefreshToken:true } });
window.QG_SB = sb;

/* ---------- écran d'accueil : profils + classement, puis connexion par mot de passe ---------- */
let sessionReady, curSession = null, entered = false;
const ready = new Promise(r => sessionReady = r);
const lsGet = (k, d) => { try{ const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; }catch(e){ return d; } };
const lsSet = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const escH = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const DIVS0 = [['Bronze','🥉'],['Argent','🥈'],['Or','🥇'],['Saphir','💠'],['Rubis','♦️'],['Émeraude','💚'],['Améthyste','🔮'],['Diamant','💎']];
const fhA = s => { const m = Math.round((s || 0) / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
function monA(){ const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function enter(s){ if(entered) return; entered = true; try{ sessionStorage.setItem('qg.entered', '1'); }catch(e){} const l = document.getElementById('qgLogin'); if(l) l.remove(); sessionReady(s); }
async function landing(){
  if(document.getElementById('qgLogin')) return;
  const d = document.createElement('div'); d.id = 'qgLogin'; document.body.appendChild(d);
  let rows = [];
  try{ const r = await sb.from('qg_league').select('owner,name,division,week,secs,avatar'); rows = r.data || []; }catch(e){}
  const local = lsGet('qg.profiles', []), w = monA(), me = curSession && curSession.user;
  const people = rows.map(r => ({ owner: r.owner, name: r.name, email: (local.find(p => p.owner === r.owner || p.name === r.name) || {}).email || '' }));
  local.forEach(p => { if(!people.some(x => x.owner && x.owner === p.owner) && !people.some(x => !x.owner && x.email === p.email)) people.push({ owner: p.owner || '', name: p.name, email: p.email }); });
  if(me) people.sort((a, b) => (b.owner === me.id) - (a.owner === me.id));
  const rank = rows.map(r => ({ ...r, s: r.week === w ? r.secs : 0 })).sort((a, b) => b.division - a.division || b.s - a.s);
  const byDiv = {}; rank.forEach(r => (byDiv[r.division] = byDiv[r.division] || []).push(r));
  d.innerHTML = '<div class="qgl-box qgl-wide"><h1>Le QG</h1><p>Qui es-tu ?</p><div class="qgl-profs">'
    + people.map((p, i) => '<button class="qgl-prof' + (me && p.owner === me.id ? ' qgl-me' : '') + '" data-i="' + i + '"><span>' + (((rows.find(r => r.owner === p.owner) || {}).avatar) ? escH(rows.find(r => r.owner === p.owner).avatar) : escH((p.name || '?')[0].toUpperCase())) + '</span>' + escH(p.name || p.email) + (me && p.owner === me.id ? '<em>▶ Entrer</em>' : '') + '</button>').join('')
    + '<button class="qgl-prof qgl-new" id="qglNew"><span>+</span>Nouveau profil</button></div>'
    + '<div id="qglForm" hidden></div>'
    + (rank.length ? '<div class="qgl-rank"><h3>🏆 Classement de la semaine</h3>' + '<div class="qgl-podwrap">' + podium(rank.slice().sort((a, b) => b.s - a.s), me && me.id) + '</div>' + Object.keys(byDiv).sort((a, b) => b - a).map(k => '<div class="qgl-div">' + DIVS0[k][1] + ' ' + DIVS0[k][0] + '</div>' + byDiv[k].map((r, i) => '<div class="qgl-rr' + (me && r.owner === me.id ? ' me' : '') + '"><b>' + (i + 1) + '</b><span>' + escH(r.name) + '</span><em>' + fhA(r.s) + '</em></div>').join('')).join('') + '</div>' : '')
    + '</div>';
  if(/iPhone|iPad|iPod|Android/.test(navigator.userAgent) && !isStandalone()){ const ib = document.createElement('button'); ib.className = 'qgl-inst'; ib.innerHTML = '📲 <b>Installe le QG comme une appli</b><span>Voir comment (30 s) ›</span>'; ib.onclick = () => installGuide(); d.querySelector('.qgl-box').prepend(ib); }
  const form = d.querySelector('#qglForm');
  const showForm = (p, isNew) => {
    form.hidden = false;
    form.innerHTML = '<p class="qgl-who">' + (isNew ? '✨ Crée ton profil en 30 secondes' : 'Salut ' + escH(p.name) + ' 👋') + '</p>'
      + '<label class="qgl-lab">' + (isNew ? '1. Ton adresse mail' : 'Ton adresse mail') + '</label><input id="qglMail" type="email" placeholder="exemple@gmail.com" autocomplete="email" value="' + escH(p && p.email || '') + '">'
      + '<label class="qgl-lab">' + (isNew ? '2. Invente un mot de passe' : 'Ton mot de passe') + '</label><div class="qgl-pw"><input id="qglPw" type="password" placeholder="' + (isNew ? '6 caractères minimum' : 'Mot de passe') + '" autocomplete="' + (isNew ? 'new-password' : 'current-password') + '"><button type="button" id="qglEye" aria-label="Voir le mot de passe">👁</button></div>'
      + (isNew ? '<p class="qgl-tip">Retiens-le : il te servira pour ouvrir ton QG sur ton téléphone et ton ordi.</p>' : '')
      + '<button id="qglGo" class="qgl-main">' + (isNew ? 'Créer mon profil' : 'Se connecter') + '</button>'
      + (isNew ? '' : '<button id="qglCode" class="qgl-link">Pas de mot de passe ou oublié ? Recevoir un lien par mail</button>')
      + '<div id="qglCodeBox" hidden><input id="qglCodeIn" inputmode="numeric" autocomplete="one-time-code" placeholder="Code reçu par mail"><button id="qglCodeGo" class="qgl-main">Valider le code</button></div>'
      + '<p id="qglMsg"></p>';
    const $f = s => form.querySelector(s), msg = t => { $f('#qglMsg').textContent = t; };
    const mail = () => $f('#qglMail').value.trim().toLowerCase();
    if(!p || !p.email) setTimeout(() => $f('#qglMail').focus(), 30); else setTimeout(() => $f('#qglPw').focus(), 30);
    $f('#qglGo').onclick = async () => {
      const email = mail(), password = $f('#qglPw').value; if(!email || !password) return msg('Mets ton mail et ton mot de passe');
      $f('#qglGo').disabled = true; msg('…');
      if(curSession && curSession.user.email !== email){ await sb.auth.signOut(); curSession = null; }
      const r = isNew ? await sb.auth.signUp({ email, password }) : await sb.auth.signInWithPassword({ email, password });
      $f('#qglGo').disabled = false;
      if(r.error){ const m = r.error.message || ''; return msg(/not confirmed/i.test(m) ? 'Confirme d\'abord ton mail : clique sur le lien reçu à l\'inscription.' : /invalid login/i.test(m) ? 'Mail ou mot de passe incorrect. Pas encore de mot de passe ? Demande un lien par mail juste en dessous.' : /already registered/i.test(m) ? 'Ce mail a déjà un profil : clique sur ton profil pour te connecter.' : /at least/i.test(m) ? 'Mot de passe trop court (6 caractères minimum)' : 'Erreur : ' + m); }
      if(!r.data.session){ if(r.data.user) lsSet('qg.pwset.' + r.data.user.id, true); return msg('📩 Dernière étape : ouvre le mail de confirmation et clique sur le lien. Ensuite, reviens ici et connecte-toi avec ton mot de passe (sur iPhone, Mac…).'); }
      lsSet('qg.pwset.' + r.data.session.user.id, true); curSession = r.data.session; enter(r.data.session);
    };
    $f('#qglPw').onkeydown = e => { if(e.key === 'Enter') $f('#qglGo').click(); };
    $f('#qglEye').onclick = () => { const i = $f('#qglPw'); i.type = i.type === 'password' ? 'text' : 'password'; };
    if($f('#qglCode')) $f('#qglCode').onclick = async () => {
      const email = mail(); if(!email) return msg('Mets ton mail');
      msg('Envoi…');
      const { error } = await sb.auth.signInWithOtp({ email, options:{ shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
      if(error) return msg(/rate limit/i.test(error.message) ? 'Trop de mails envoyés, réessaie dans un moment (limite du service de mail).' : 'Erreur : ' + error.message);
      msg('📩 Lien envoyé à ' + email + '. Ouvre-le : il te connecte (dans Safari sur iPhone), puis le QG te fait choisir un mot de passe. Ensuite tu te connectes partout avec ce mot de passe.');
    };
    $f('#qglCodeGo').onclick = async () => {
      const token = $f('#qglCodeIn').value.replace(/\s/g, ''); if(!token) return;
      const { data, error } = await sb.auth.verifyOtp({ email: mail(), token, type: 'email' });
      if(error) return msg('Code incorrect ou expiré');
      curSession = data.session; enter(data.session);
    };
  };
  d.querySelectorAll('.qgl-prof[data-i]').forEach(bt => bt.onclick = () => {
    const p = people[+bt.dataset.i];
    if(me && p.owner === me.id){ enter(curSession); return; }
    d.querySelectorAll('.qgl-prof').forEach(x => x.classList.toggle('on', x === bt)); showForm(p, false);
  });
  d.querySelector('#qglNew').onclick = () => { d.querySelectorAll('.qgl-prof').forEach(x => x.classList.remove('on')); d.querySelector('#qglNew').classList.add('on'); showForm(null, true); };
  if(!people.length) d.querySelector('#qglNew').click();
}
sb.auth.getSession().then(({ data }) => {
  curSession = data.session;
  let again = false; try{ again = sessionStorage.getItem('qg.entered') === '1'; }catch(e){}
  if(curSession && again){ enter(curSession); return; }
  if(document.body) landing(); else addEventListener('DOMContentLoaded', landing);
});
sb.auth.onAuthStateChange((ev, s) => {
  if(s) curSession = s;
  if(ev === 'SIGNED_IN' && s && /type=magiclink|access_token/.test(location.hash + location.search)) enter(s); // retour par le lien du mail
});
/* mot de passe : pour ceux qui se connectaient par lien */
window.QG_setPassword = (fromCode) => {
  const d = document.createElement('div'); d.id = 'qgPw';
  d.innerHTML = '<div class="qgl-box"><h1>🔑 Mot de passe</h1><p>' + (fromCode ? 'Choisis un mot de passe : la prochaine fois tu te connectes sans mail.' : 'Choisis ton mot de passe pour te connecter partout (iPhone, Mac…).') + '</p><input id="qpw1" type="password" autocomplete="new-password" placeholder="Nouveau mot de passe (6 caractères min.)"><input id="qpw2" type="password" autocomplete="new-password" placeholder="Encore une fois"><button class="qgl-main" id="qpwGo">Enregistrer</button><button class="qgl-link" id="qpwX">Plus tard</button><p id="qpwMsg"></p></div>';
  document.body.appendChild(d);
  const $p = s => d.querySelector(s);
  $p('#qpwX').onclick = () => d.remove();
  $p('#qpwGo').onclick = async () => { const a = $p('#qpw1').value, b = $p('#qpw2').value; if(a.length < 6) return $p('#qpwMsg').textContent = '6 caractères minimum'; if(a !== b) return $p('#qpwMsg').textContent = 'Les deux ne sont pas pareils';
    const { error } = await sb.auth.updateUser({ password: a }); if(error) return $p('#qpwMsg').textContent = 'Erreur : ' + error.message; d.remove(); try{ lsSet('qg.pwset.' + (await uid()), true); }catch(e){} try{ QG_toast('🔑 Mot de passe enregistré'); }catch(e){} };
};
const uid = async () => (await ready).user.id;

/* ---------- base de données (imite db de Claude) ---------- */
const store = {};            // path -> data
let loadP = null, subOnce = false;
const listeners = new Set(); // {kind:'coll'|'doc', key, cb}
const err = (code, message) => Object.assign(new Error(message || code), { code });

let chanOn = false;
async function loadAll(){
  await ready;
  for(let t = 0; ; t++){
    try{
      const rows = []; let from = 0;
      for(;;){
        const { data, error } = await sb.from('qg_docs').select('path,data').range(from, from + 999);
        if(error) throw error;
        rows.push(...data); if(data.length < 1000) break; from += 1000;
      }
      rows.forEach(r => store[r.path] = r.data);
      break;
    }catch(e){ if(t >= 6) throw err('unavailable', e.message); await new Promise(r => setTimeout(r, 800 * (t + 1))); }
  }
  if(!chanOn){ chanOn = true;
    sb.channel('qg_docs_' + Math.random().toString(36).slice(2)).on('postgres_changes', { event:'*', schema:'public', table:'qg_docs' }, p => {
      if(p.eventType === 'DELETE'){ const path = p.old && p.old.path; if(path && path in store){ delete store[path]; emit(path); } }
      else { const r = p.new; if(!r) return; if(JSON.stringify(store[r.path]) === JSON.stringify(r.data)) return; store[r.path] = r.data; emit(r.path); }
    }).subscribe(st => { if(st !== 'SUBSCRIBED') return; if(subOnce) resync(); subOnce = true; });
  }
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
  if(error){ console.warn('QG écriture', path, error); window.QG_lastErr = error.message; throw err(/fetch|network|load failed|timeout/i.test(error.message || '') || !error.code ? 'unavailable' : 'invalid_argument', error.message); }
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
/* calendrier Apple / Outlook / autre : lien ICS public, lu par le serveur puis déplié ici */
const unescI = v => v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
function icsDate(v, k){ const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(v.trim()); if(!m) return null;
  if(!m[4]) return new Date(+m[1], m[2] - 1, +m[3]);
  return m[7] ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))) : new Date(+m[1], m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)); }
const locISO = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':00';
const ymdI = d => locISO(d).slice(0, 10);
function icsEvents(txt, from, to){
  const lines = txt.replace(/\r?\n[ \t]/g, '').split(/\r?\n/), evs = []; let cur = null;
  for(const l of lines){
    if(l === 'BEGIN:VEVENT'){ cur = { ex: [] }; continue; } if(l === 'END:VEVENT'){ if(cur && cur.start) evs.push(cur); cur = null; continue; } if(!cur) continue;
    const i = l.indexOf(':'); if(i < 0) continue; const k = l.slice(0, i), v = l.slice(i + 1), n = k.split(';')[0];
    if(n === 'SUMMARY') cur.summary = unescI(v); else if(n === 'LOCATION') cur.location = unescI(v); else if(n === 'DESCRIPTION') cur.description = unescI(v);
    else if(n === 'DTSTART'){ cur.start = icsDate(v, k); cur.allDay = /^\d{8}$/.test(v.trim()); } else if(n === 'DTEND') cur.end = icsDate(v, k);
    else if(n === 'RRULE') cur.rrule = v; else if(n === 'EXDATE') v.split(',').forEach(x => { const d = icsDate(x, k); if(d) cur.ex.push(+d); });
    else if(n === 'UID') cur.uid = v; else if(n === 'STATUS') cur.status = v.toLowerCase(); else if(n === 'RECURRENCE-ID') cur.rid = icsDate(v, k);
  }
  const over = new Set(evs.filter(e => e.rid).map(e => e.uid + '|' + (+e.rid))), out = [];
  const push = (e, st) => { const dur = (e.end ? e.end - e.start : (e.allDay ? 864e5 : 36e5)), en = new Date(+st + dur); if(en < from || st > to) return;
    out.push({ id: (e.uid || 'e') + '_' + (+st), summary: e.summary || '', location: e.location || '', description: e.description || '', status: e.status === 'cancelled' ? 'cancelled' : 'confirmed',
      start: e.allDay ? { date: ymdI(st) } : { dateTime: locISO(st) }, end: e.allDay ? { date: ymdI(en) } : { dateTime: locISO(en) } }); };
  const DAYS = { SU:0, MO:1, TU:2, WE:3, TH:4, FR:5, SA:6 };
  for(const e of evs){
    if(!e.rrule){ push(e, e.start); continue; }
    const R = Object.fromEntries(e.rrule.split(';').map(x => x.split('='))), iv = +(R.INTERVAL || 1), until = R.UNTIL ? icsDate(R.UNTIL) : null, count = R.COUNT ? +R.COUNT : 1e9;
    const by = R.BYDAY ? R.BYDAY.split(',').map(x => DAYS[x.slice(-2)]).filter(x => x != null) : null;
    let n = 0, guard = 0; const ok = d => !e.ex.includes(+d) && !over.has(e.uid + '|' + (+d));
    const emit = d => { if(until && d > until) return false; if(++n > count) return false; if(d > to) return false; if(ok(d)) push(e, d); return true; };
    if(R.FREQ === 'WEEKLY'){
      const ws = new Date(e.start); ws.setDate(ws.getDate() - ws.getDay());
      for(let w = 0; guard++ < 800; w += iv){ let stop = false;
        for(const dw of (by || [e.start.getDay()]).slice().sort()){ const d = new Date(ws); d.setDate(ws.getDate() + w * 7 + dw); d.setHours(e.start.getHours(), e.start.getMinutes(), e.start.getSeconds()); if(d < e.start) continue; if(!emit(d)){ stop = true; break; } }
        if(stop) break; }
    } else {
      for(let j = 0; guard++ < 1500; j++){ const d = new Date(e.start);
        if(R.FREQ === 'DAILY') d.setDate(d.getDate() + j * iv); else if(R.FREQ === 'MONTHLY') d.setMonth(d.getMonth() + j * iv); else if(R.FREQ === 'YEARLY') d.setFullYear(d.getFullYear() + j * iv); else { emit(d); break; }
        if(!emit(d)) break; }
    }
  }
  return out.sort((a, b) => (a.start.dateTime || a.start.date).localeCompare(b.start.dateTime || b.start.date));
}
TOOLS['ICS'] = { list_events: async i => {
  const r = await lgFn({ action:'ics', url: i.url }); const from = new Date(i.startTime + 'T00:00:00'), to = new Date(+from + (i.days || 15) * 864e5);
  return { events: icsEvents(r.text || '', from, to) }; } };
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
  const cal = p.cal || ((p.modules || {}).google ? 'google' : 'none');
  return { name: p.name, raw: p, avatar: p.avatar || '', cal, ics: cal === 'ics' ? (p.ics || '') : '', style: p.style || null, modules: { ville: (p.modules || {}).ville !== false, google: cal === 'google', notes: false, trajets: false },
    cols: [{ id:'inbox', name:'À trier', c:'#9AA0B5' }].concat(cats.map(c => ({ id:c.id, name:c.name, c:c.c }))),
    subjects: cats.map(c => c.id), study: work.map(c => c.id), kw,
    groups: [['all','Tout'], ['w', KIND_L[p.kind] || '📚 Mes domaines', work.map(c => c.id)], ['vie','🏠 Perso & vie', ['inbox'].concat(life.map(c => c.id))]] };
}
const AVATARS = ['😎','🦊','🐼','🐯','🦁','🐸','🐙','🦄','🐻','🐨','🐧','🦉','🌸','⚡','🔥','🌙','🍀','🎧','🎨','⚽','🏀','🎸','🚀','👑'];
const ACC_OPTS = [['violet','Violet','#9087FF'],['rose','Rose','#F2789F'],['ocean','Océan','#5AB1F2'],['menthe','Menthe','#45CFA2'],['sunset','Soleil','#F59768'],['mono','Sobre','#D4D1E6']];
const BG_OPTS = [['galaxie','Galaxie','linear-gradient(135deg,#1b1640,#3a2a78 55%,#0f1030)'],['aurore','Aurore','linear-gradient(135deg,#0f2a3a,#1f6f6a 50%,#4b2a7a)'],['sunset','Coucher de soleil','linear-gradient(135deg,#3a1a40,#c2557a 55%,#f0a060)'],['ocean','Océan','linear-gradient(135deg,#0a1f3a,#145a8a 55%,#1f8fb0)'],['nuit','Nuit douce','linear-gradient(135deg,#14141f,#2a2a40)'],['foret','Forêt','linear-gradient(135deg,#0f2418,#1f5a3a 55%,#3a6a2a)']];
function onboarding(prev, done, only){
  const st = prev ? JSON.parse(JSON.stringify(prev)) : { name:'', kind:'', cats:[], modules:{ ville:true }, goal:'', avatar:'', style:{ accent:'violet', bg:'galaxie' }, cal:'', ics:'' };
  st.style = st.style || { accent:'violet', bg:'galaxie' }; st.modules = st.modules || {};
  if(!st.cal) st.cal = prev ? (st.modules.google ? 'google' : 'none') : '';
  let sel = new Set((st.cats || []).filter(c => c.work).map(c => c.name)), life = new Set(prev ? (st.cats || []).filter(c => !c.work).map(c => c.name) : ['Perso','Admin']);
  const extra = { w: [...sel].filter(n => !Object.values(SUGG).flat().includes(n)), l: [...life].filter(n => !LIFE.includes(n)) };
  const ORDER = only ? [only] : (prev ? ['name','kind','work','life','style','cal','extras'] : ['hello','name','kind','work','life','style','cal','extras','done']);
  let si = 0;
  const d = document.createElement('div'); d.id = 'qgOnb'; document.body.appendChild(d);
  const chips = (list, set, key) => '<div class="qo-chips">' + list.map(n => '<button class="qo-c' + (set.has(n) ? ' on' : '') + '" data-' + key + '="' + escH(n) + '">' + (set.has(n) ? '✓ ' : '') + escH(n) + '</button>').join('') + '</div>';
  const card = (key, val, ic, t, sub, on) => '<button class="qo-card' + (on ? ' on' : '') + '" data-' + key + '="' + val + '"><span class="qo-ic">' + ic + '</span><span><b>' + t + '</b><small>' + sub + '</small></span></button>';
  const S = {
    hello: () => '<div class="qo-big">👋</div><h2>Bienvenue sur le QG !</h2><p>Ton espace pour t\'organiser et bosser, rien qu\'à toi.</p><ul class="qo-list"><li>✅ Tes tâches et ta journée au même endroit</li><li>⏱️ Un chrono pour voir combien tu bosses vraiment</li><li>🏆 Une ligue avec tes potes pour te motiver</li></ul><p class="qo-hint">On le règle ensemble en 2 minutes. Tu pourras tout changer après.</p>',
    name: () => '<h2>Comment tu t\'appelles ?</h2><p>C\'est ce que verront les autres dans le classement.</p><input id="qoName" placeholder="Ton prénom" value="' + escH(st.name) + '" autocomplete="given-name"><p class="qo-sub">Choisis ton avatar</p><div class="qo-av">' + AVATARS.map(a => '<button class="' + (st.avatar === a ? 'on' : '') + '" data-av="' + a + '">' + a + '</button>').join('') + '</div>',
    kind: () => '<h2>Tu fais quoi en ce moment' + (st.name ? ', ' + escH(st.name) : '') + ' ?</h2><p>Touche la case qui te correspond.</p><div class="qo-cards">'
      + card('k','etudes','🎓','Études sup','Fac, école, BTS, prépa…', st.kind === 'etudes') + card('k','lycee','🏫','Lycée','Seconde, première, terminale', st.kind === 'lycee')
      + card('k','travail','💼','Je travaille','Boulot, alternance, freelance', st.kind === 'travail') + card('k','autre','🌱','Autre','Projet perso, recherche d\'emploi…', st.kind === 'autre') + '</div>',
    work: () => '<h2>' + ({ travail:'Sur quoi tu bosses ?', autre:'Tes projets', lycee:'Tes matières', etudes:'Tes matières' }[st.kind] || 'Tes domaines') + '</h2><p>Touche toutes celles qui te concernent. Le temps passé dessus comptera dans la ligue.</p>'
      + chips(SUGG[st.kind || 'autre'].concat(extra.w), sel, 'w') + '<div class="qo-add"><input id="qoAddW" placeholder="Il en manque une ? Écris-la ici"><button id="qoAddWb">+ Ajouter</button></div><p class="qo-count">' + sel.size + ' choisie' + (sel.size > 1 ? 's' : '') + '</p>',
    life: () => '<h2>Et le reste de ta vie ?</h2><p>Pour ranger les tâches qui ne sont pas du travail (elles ne comptent pas dans la ligue).</p>' + chips(LIFE.concat(extra.l), life, 'l') + '<div class="qo-add"><input id="qoAddL" placeholder="Autre (ex. Musique)"><button id="qoAddLb">+ Ajouter</button></div>',
    style: () => '<h2>Ton style 🎨</h2><p>Choisis ta couleur et ton fond. L\'aperçu change en direct.</p>'
      + '<div class="qo-prev" style="background:' + (BG_OPTS.find(b => b[0] === st.style.bg) || BG_OPTS[0])[2] + ';--a:' + (ACC_OPTS.find(a => a[0] === st.style.accent) || ACC_OPTS[0])[2] + '"><div class="qo-prev-h">' + (st.avatar || '🙂') + ' Le QG de ' + escH(st.name || 'toi') + '</div><div class="qo-prev-b">▶ Lancer le chrono</div><div class="qo-prev-t"><i></i>Réviser 45 min ce soir</div></div>'
      + '<p class="qo-sub">Couleur</p><div class="qo-sw">' + ACC_OPTS.map(([k, n, c]) => '<button class="' + (st.style.accent === k ? 'on' : '') + '" data-acc="' + k + '" title="' + n + '"><i style="background:' + c + '"></i><span>' + n + '</span></button>').join('') + '</div>'
      + '<p class="qo-sub">Fond</p><div class="qo-sw qo-bg">' + BG_OPTS.map(([k, n, g]) => '<button class="' + (st.style.bg === k ? 'on' : '') + '" data-bg="' + k + '"><i style="background:' + g + '"></i><span>' + n + '</span></button>').join('') + '</div>',
    cal: () => '<h2>Ton agenda 📅</h2><p>Pour voir tes cours et tes rendez-vous dans ton QG.</p><div class="qo-cards">'
      + card('cal','google','📆','Google Agenda','Tu le relies en 1 clic dans ton QG', st.cal === 'google')
      + card('cal','ics','🍎','Calendrier Apple (iPhone)','On le relie avec un lien, je te montre', st.cal === 'ics')
      + card('cal','none','🗓️','Pas d\'agenda','J\'utilise l\'agenda du QG', st.cal === 'none') + '</div>'
      + (st.cal === 'ics' ? '<div class="qo-steps"><b>Sur ton iPhone :</b><ol><li>Ouvre l\'appli <b>Calendrier</b>, touche <b>Calendriers</b> en bas.</li><li>Touche le <b>ⓘ</b> à côté de ton calendrier.</li><li>Active <b>Calendrier public</b>, puis <b>Partager le lien</b> → <b>Copier</b>.</li><li>Colle le lien ici :</li></ol><input id="qoIcs" placeholder="webcal://p…icloud.com/…" value="' + escH(st.ics) + '"><small>Pas le temps ? Laisse vide, tu pourras le faire plus tard depuis l\'onglet Agenda.</small></div>' : '')
      + (st.cal === 'google' ? '<div class="qo-steps"><b>C\'est noté.</b> Une fois dans ton QG, touche le bouton bleu <b>🔌 Connecter Google</b> et accepte. Si Google affiche « appli non validée », touche <b>Paramètres avancés</b> puis <b>Continuer</b> : c\'est normal, c\'est le QG.</div>' : ''),
    extras: () => '<h2>Les bonus</h2><p>Active ce qui te motive.</p><label class="qo-t"><input type="checkbox" id="qoVille"' + (st.modules.ville !== false ? ' checked' : '') + '><span><b>🏙️ La ville</b><br>Ta tour grandit quand tu bosses, tu gagnes des coffres avec des objets à poser. Un petit jeu pour te motiver.</span></label>'
      + '<p class="qo-sub">Un objectif en ce moment ? (facultatif)</p><input id="qoGoal" placeholder="Ex. avoir mon bac, finir mon mémoire…" value="' + escH(st.goal) + '">',
    done: () => '<div class="qo-big">' + (st.avatar || '🎉') + '</div><h2>C\'est prêt, ' + escH(st.name) + ' !</h2><ul class="qo-list"><li>📚 ' + sel.size + ' matière' + (sel.size > 1 ? 's' : '') + ' : ' + escH([...sel].slice(0, 4).join(', ')) + (sel.size > 4 ? '…' : '') + '</li><li>🎨 ' + (ACC_OPTS.find(a => a[0] === st.style.accent) || ACC_OPTS[0])[1] + ' sur fond ' + (BG_OPTS.find(b => b[0] === st.style.bg) || BG_OPTS[0])[1] + '</li><li>📅 ' + ({ google:'Google Agenda', ics:'Calendrier Apple', none:'Agenda du QG' }[st.cal] || 'Agenda du QG') + '</li></ul><p class="qo-hint">Dans ton QG, une petite liste « Premiers pas » te guide pour la suite.</p>'
  };
  const collect = () => {
    const $q = x => d.querySelector(x);
    if($q('#qoName')) st.name = $q('#qoName').value.trim().slice(0, 24);
    if($q('#qoIcs')) st.ics = $q('#qoIcs').value.trim();
    if($q('#qoGoal')) st.goal = $q('#qoGoal').value.trim().slice(0, 120);
    if($q('#qoVille')) st.modules.ville = $q('#qoVille').checked;
  };
  const finish = () => {
    const used = new Set(), old = {}; (prev && prev.cats || []).forEach(c => { old[c.name] = c; used.add(c.id); });
    let pi = (prev ? (prev.cats || []).length : 0); const mk = (n, work) => old[n] ? { ...old[n], work } : { id: slug(n, used), name: n, c: PAL[(pi++) % PAL.length], work };
    st.cats = [...sel].map(n => mk(n, true)).concat([...life].filter(n => !sel.has(n)).map(n => mk(n, false)));
    st.modules.google = st.cal === 'google'; if(st.cal !== 'ics') st.ics = st.ics || '';
    st.v = 2; st.updated = Date.now();
    return Promise.resolve(done(st)).then(() => d.remove());
  };
  const draw = () => {
    const k = ORDER[si], last = si === ORDER.length - 1;
    d.innerHTML = '<div class="qo-box">' + (ORDER.length > 1 ? '<div class="qo-top"><span>Étape ' + (si + 1) + ' sur ' + ORDER.length + '</span><div class="qo-bar"><i style="width:' + Math.round((si + 1) / ORDER.length * 100) + '%"></i></div></div>' : '')
      + '<div class="qo-body">' + S[k]() + '</div><p class="qo-err" id="qoErr"></p>'
      + '<div class="qo-nav">' + (si ? '<button class="qo-back" id="qoBack">← Retour</button>' : (prev ? '<button class="qo-back" id="qoCancel">Annuler</button>' : '<span></span>'))
      + '<button class="qo-next" id="qoNext">' + (k === 'hello' ? 'C\'est parti →' : last ? (prev ? 'Enregistrer' : 'Entrer dans mon QG ✨') : 'Suivant →') + '</button></div></div>';
    const $q = x => d.querySelector(x), err = t => { $q('#qoErr').textContent = t; };
    d.querySelectorAll('[data-av]').forEach(b => b.onclick = () => { collect(); st.avatar = b.dataset.av; draw(); });
    d.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { st.kind = b.dataset.k; si++; draw(); });
    d.querySelectorAll('[data-cal]').forEach(b => b.onclick = () => { collect(); st.cal = b.dataset.cal; draw(); });
    d.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => { st.style.accent = b.dataset.acc; draw(); });
    d.querySelectorAll('[data-bg]').forEach(b => b.onclick = () => { st.style.bg = b.dataset.bg; draw(); });
    d.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const n = b.dataset.w; sel.has(n) ? sel.delete(n) : sel.add(n); draw(); });
    d.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { const n = b.dataset.l; life.has(n) ? life.delete(n) : life.add(n); draw(); });
    const addF = (inpS, btnS, set, key) => { const i = $q(inpS), bt = $q(btnS); if(!i) return; const f = () => { const v = i.value.trim().slice(0, 24); if(!v) return; set.add(v); if(!extra[key].includes(v)) extra[key].push(v); draw(); setTimeout(() => { const j = d.querySelector(inpS); if(j) j.focus(); }, 20); }; bt.onclick = f; i.onkeydown = e => { if(e.key === 'Enter') f(); }; };
    addF('#qoAddW', '#qoAddWb', sel, 'w'); addF('#qoAddL', '#qoAddLb', life, 'l');
    if($q('#qoBack')) $q('#qoBack').onclick = () => { collect(); si--; draw(); };
    if($q('#qoCancel')) $q('#qoCancel').onclick = () => d.remove();
    $q('#qoNext').onclick = () => {
      collect();
      if(k === 'name' && !st.name) return err('Écris ton prénom 🙂');
      if(k === 'name' && !st.avatar) st.avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
      if(k === 'kind' && !st.kind) return err('Touche une des 4 cases');
      if(k === 'work' && !sel.size) return err('Choisis au moins une case (ou écris la tienne)');
      if(k === 'cal' && !st.cal) return err('Choisis une des 3 options');
      if(last){ $q('#qoNext').disabled = true; $q('#qoNext').textContent = '…'; finish().catch(e => { $q('#qoNext').disabled = false; $q('#qoNext').textContent = 'Réessayer'; err('Pas enregistré : ' + (e.message || e)); }); return; }
      si++; draw(); d.scrollTop = 0;
    };
    const f = d.querySelector('#qoName'); if(f && !f.value) setTimeout(() => f.focus(), 30);
    if(f) f.onkeydown = e => { if(e.key === 'Enter') $q('#qoNext').click(); };
  };
  draw();
}
const saveProfile = np => setDoc('meta/profile', np).then(() => { try{ sessionStorage.setItem('qg.entered', '1'); }catch(e){} location.reload(); });
window.QG_calSetup = () => { if(window.QG_P) onboarding(QG_P.raw, saveProfile, 'cal'); };
let deferredInstall = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function installGuide(){
  if(document.getElementById('qgInst')) return;
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua), crios = /CriOS/.test(ua);
  const d = document.createElement('div'); d.id = 'qgInst';
  const phone = inner => '<div class="ig-phone">' + inner + '</div>';
  const SL = ios ? [
    ['Touche le bouton <b>Partager</b>', crios ? 'Dans Chrome, il est en haut à droite, dans la barre d\'adresse.' : 'C\'est le carré avec une flèche, en bas de Safari.',
      phone('<div class="ig-page"><div class="ig-line"></div><div class="ig-line s"></div><div class="ig-line"></div></div><div class="ig-bar"><span>‹</span><span>›</span><span class="ig-hl">⬆︎</span><span>📖</span><span>⧉</span></div>')],
    ['Touche <b>Sur l\'écran d\'accueil</b>', 'Si tu ne le vois pas, fais défiler la liste vers le bas.',
      phone('<div class="ig-sheet"><div class="ig-row">Copier <span>⧉</span></div><div class="ig-row">Ajouter aux favoris <span>☆</span></div><div class="ig-row ig-hl">Sur l\'écran d\'accueil <span>⊞</span></div><div class="ig-row">Imprimer <span>🖨</span></div></div>')],
    ['Touche <b>Ajouter</b>', 'En haut à droite. Le nom « Le QG » est déjà rempli.',
      phone('<div class="ig-top"><span>Annuler</span><b>Écran d\'accueil</b><span class="ig-hl">Ajouter</span></div><div class="ig-app"><span class="ig-ico">QG</span><span>Le QG</span></div>')],
    ['Ouvre le QG <b>depuis l\'icône</b>', 'Connecte-toi avec ton mot de passe. C\'est fait : le QG marche comme une appli, avec les notifs.',
      phone('<div class="ig-home">' + ['📷','💬','🗺️','🎵','⚙️','📅','🌤️'].map(x => '<span>' + x + '</span>').join('') + '<span class="ig-hl ig-ico">QG</span></div>')]
  ] : [
    ['Touche le menu <b>⋮</b>', 'En haut à droite de Chrome.', phone('<div class="ig-top"><span>🔒 kiroscry.github.io</span><span class="ig-hl">⋮</span></div><div class="ig-page"><div class="ig-line"></div><div class="ig-line s"></div></div>')],
    ['Touche <b>Installer l\'application</b>', 'Ou « Ajouter à l\'écran d\'accueil ».', phone('<div class="ig-sheet"><div class="ig-row">Nouvel onglet</div><div class="ig-row">Favoris</div><div class="ig-row ig-hl">Installer l\'application <span>⊞</span></div><div class="ig-row">Partager</div></div>')],
    ['Touche <b>Installer</b>', 'Le QG arrive sur ton écran d\'accueil.', phone('<div class="ig-app"><span class="ig-ico">QG</span><span>Le QG</span></div><div class="ig-top"><span>Annuler</span><span class="ig-hl">Installer</span></div>')],
    ['Ouvre le QG <b>depuis l\'icône</b>', 'Connecte-toi avec ton mot de passe. C\'est fait !', phone('<div class="ig-home">' + ['📷','💬','🗺️','🎵','⚙️','📅','🌤️'].map(x => '<span>' + x + '</span>').join('') + '<span class="ig-hl ig-ico">QG</span></div>')]
  ];
  let i = 0;
  const draw = () => {
    const [t, sub, ill] = SL[i];
    d.innerHTML = '<div class="ig-box"><button class="ig-x" aria-label="Fermer">✕</button><div class="ig-k">📲 Mettre le QG sur ton téléphone</div>'
      + (android && deferredInstall && i === 0 ? '<button class="qgl-main ig-one">Installer en 1 clic</button><p class="ig-or">ou à la main :</p>' : '')
      + '<div class="ig-ill">' + ill + '</div><div class="ig-n">Étape ' + (i + 1) + ' sur ' + SL.length + '</div><h2>' + t + '</h2><p>' + sub + '</p>'
      + '<div class="ig-dots">' + SL.map((_, k) => '<i class="' + (k === i ? 'on' : '') + '"></i>').join('') + '</div>'
      + '<div class="ig-nav">' + (i ? '<button class="ig-b">← Retour</button>' : '<span></span>') + '<button class="qgl-main ig-f">' + (i === SL.length - 1 ? 'J\'ai compris ✓' : 'Suivant →') + '</button></div></div>';
    d.querySelector('.ig-x').onclick = close;
    if(d.querySelector('.ig-b')) d.querySelector('.ig-b').onclick = () => { i--; draw(); };
    d.querySelector('.ig-f').onclick = () => { if(i === SL.length - 1) close(); else { i++; draw(); } };
    if(d.querySelector('.ig-one')) d.querySelector('.ig-one').onclick = async () => { deferredInstall.prompt(); try{ await deferredInstall.userChoice; }catch(e){} deferredInstall = null; close(); };
  };
  const close = () => { d.remove(); if(window.QG_P) setTimeout(() => qgTour(false, guideFirst), 300); };
  document.body.appendChild(d); draw();
}
window.QG_installGuide = installGuide;
/* liste « Premiers pas » pour les nouveaux profils */
function firstSteps(P){
  const K = 'qg.fs.done';
  if(lsGet(K, false)) return;
  const el = document.createElement('div'); el.id = 'qgFs'; document.body.appendChild(el);
  let open = !lsGet('qg.fs.min', innerWidth < 760);
  const isIOS2 = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone2 = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const items = () => [
    ['task', '✍️', 'Ajoute ta première tâche', Object.keys(store).some(p => p.startsWith('tasks/')), () => { document.dispatchEvent(new KeyboardEvent('keydown', { key:'n', bubbles:true })); }],
    ['chrono', '⏱️', 'Lance le chrono sur une matière', !!(window.QG_weekWork && (QG_weekWork() || {}).tot > 0) || lsGet('qg.fs.chrono', false), () => { location.hash = '#jour'; }],
    ['cal', '📅', P.cal === 'google' ? 'Connecte Google Agenda' : P.cal === 'ics' ? 'Relie ton calendrier Apple' : 'Agenda : celui du QG', P.cal === 'none' || (P.cal === 'ics' && !!P.ics) || (P.cal === 'google' && !!gTok), () => { if(P.cal === 'google') window.QG_connectGoogle(); else window.QG_calSetup(); }],
    ['install', '📲', 'Installe le QG sur ton téléphone', !isIOS2 || !!standalone2, installGuide],
    ['notif', '🔔', 'Active les notifs de la ligue', 'Notification' in window && Notification.permission === 'granted', () => lgOpen()]
  ];
  const draw = () => {
    const L = items(), n = L.filter(x => x[3]).length;
    if(n === L.length){ lsSet(K, true); el.remove(); try{ QG_toast('🎉 Premiers pas terminés !'); }catch(e){} return; }
    el.className = open ? 'open' : '';
    el.innerHTML = '<button class="fs-h" id="fsH"><b>🚀 Premiers pas</b><span>' + n + '/' + L.length + '</span><i>' + (open ? '▾' : '▸') + '</i></button>'
      + (open ? '<div class="fs-l">' + L.map(([k, ic, t, ok]) => '<button class="fs-i' + (ok ? ' ok' : '') + '" data-fs="' + k + '"><span>' + (ok ? '✅' : ic) + '</span>' + t + '</button>').join('') + '<button class="fs-x" id="fsX">Masquer pour toujours</button></div>' : '');
    el.querySelector('#fsH').onclick = () => { open = !open; lsSet('qg.fs.min', !open); draw(); };
    if(el.querySelector('#fsX')) el.querySelector('#fsX').onclick = () => { lsSet(K, true); el.remove(); };
    el.querySelectorAll('[data-fs]').forEach(b => b.onclick = () => { const it = items().find(x => x[0] === b.dataset.fs); if(it && !it[3]) it[4](); });
  };
  draw(); setInterval(() => { if(document.body.contains(el)) draw(); }, 5000);
}
/* premières actions guidées : tâche, échéance, chrono (chaque étape peut être passée) */
function coach(stepTxt, text, sub, actLabel, onAct, onSkip, pos){
  let c = document.getElementById('qgCoach'); if(c) c.remove();
  c = document.createElement('div'); c.id = 'qgCoach';
  c.innerHTML = '<span class="co-s">' + stepTxt + '</span><p>' + text + '</p>' + (sub ? '<small>' + sub + '</small>' : '') + '<div><button class="co-skip">Passer</button>' + (actLabel ? '<button class="co-go">' + actLabel + '</button>' : '<span></span>') + '</div>';
  c.style.top = pos === 'top' ? 'calc(10px + env(safe-area-inset-top,0px))' : 'auto'; c.style.bottom = pos === 'top' ? 'auto' : 'calc(96px + env(safe-area-inset-bottom,0px))';
  document.body.appendChild(c);
  c.querySelector('.co-skip').onclick = () => { c.remove(); onSkip && onSkip(); };
  if(actLabel) c.querySelector('.co-go').onclick = () => onAct && onAct();
  return c;
}
function guideFirst(){
  const K = 'qg.guide'; let st = lsGet(K, 0); if(st >= 3) return;
  const count = pre => Object.keys(store).filter(p => p.startsWith(pre)).length;
  const watch = (test, next) => { const iv = setInterval(() => { if(test()){ clearInterval(iv); const c = document.getElementById('qgCoach'); if(c) c.remove(); next(); } }, 700); return iv; };
  let iv = null;
  const go = n => { if(iv){ clearInterval(iv); iv = null; } st = n; lsSet(K, n); run(); };
  const clickTab = re => setTimeout(() => { const b = [...document.querySelectorAll('.cp button, [class*=cp] button')].find(x => re.test(x.textContent || '')); if(b) b.click(); }, 250);
  function run(){
    if(st === 0){
      const n0 = count('tasks/');
      coach('Étape 1 sur 3', '✍️ Ajoute ta première tâche', 'Une chose à faire bientôt. Ex. « Réviser le chapitre 2 demain 45min »', 'Écrire ma tâche', () => { window.QG_openComposer && QG_openComposer(); setTimeout(() => { const c = document.getElementById('qgCoach'); if(c){ c.style.top = 'calc(10px + env(safe-area-inset-top,0px))'; c.style.bottom = 'auto'; c.querySelector('p').textContent = '✍️ Écris ta tâche, puis touche « Ajouter »'; c.classList.add('mini'); const g = c.querySelector('.co-go'); if(g) g.remove(); } }, 200); }, () => go(1));
      iv = watch(() => count('tasks/') > n0, () => { try{ QG_toast('✅ Première tâche ajoutée !'); }catch(e){} go(1); });
    } else if(st === 1){
      const n0 = count('deadlines/');
      coach('Étape 2 sur 3', '🎯 Ajoute ta prochaine échéance', 'Un contrôle, un rendu, un exam… avec sa date. Le QG te prévient avant.', 'Ajouter une échéance', () => { window.QG_openComposer && QG_openComposer(); clickTab(/Échéance/); setTimeout(() => { const c = document.getElementById('qgCoach'); if(c){ c.style.top = 'calc(10px + env(safe-area-inset-top,0px))'; c.style.bottom = 'auto'; c.querySelector('p').textContent = '🎯 Écris le nom, choisis la date, puis « Enregistrer »'; c.classList.add('mini'); const g = c.querySelector('.co-go'); if(g) g.remove(); } }, 300); }, () => go(2));
      iv = watch(() => count('deadlines/') > n0, () => { try{ QG_toast('✅ Échéance ajoutée !'); }catch(e){} go(2); });
    } else if(st === 2){
      coach('Étape 3 sur 3', '⏱️ Lance le chrono', 'Touche une de tes matières dans « Lancer le chrono » : le temps compte pour la ligue.', 'Montre-moi', () => { location.hash = '#jour'; setTimeout(() => { const el = [...document.querySelectorAll('h1,h2,h3,b,strong,div')].find(e => /^Lancer le chrono$/.test((e.textContent || '').trim())); if(el) el.scrollIntoView({ block:'center' }); }, 300); }, () => go(3));
      iv = watch(() => { const W = window.QG_weekWork && QG_weekWork(); return W && W.running; }, () => { lsSet('qg.fs.chrono', true); try{ QG_toast('🔥 C\'est parti ! Ton QG est prêt.'); }catch(e){} go(3); });
    }
  }
  run();
}
window.QG_guide = () => { lsSet('qg.guide', 0); guideFirst(); };
/* visite guidée : une zone à la fois, une phrase courte */
function qgTour(force, onEnd){
  if(document.getElementById('qgTour')) return;
  if(!force && lsGet('qg.tour', false)){ onEnd && onEnd(); return; }
  lsSet('qg.tour', true);
  const vis = e => { if(!e) return false; const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight * 1.5 && getComputedStyle(e).visibility !== 'hidden'; };
  const byText = (sel, re) => [...document.querySelectorAll(sel)].find(e => re.test((e.textContent || '').trim()) && vis(e));
  const up = (e, sel) => e && (e.closest(sel) || e);
  const STEPS = [
    [() => byText('button', /^\+?\s*Nouvelle tâche/) || document.getElementById('mAdd'), '✍️ Une chose à faire ? Ajoute-la ici.'],
    [() => up(byText('h1,h2,h3,b,strong,div', /^Lancer le chrono$/), '.clay,section,.card,[class*=card]'), '⏱️ Touche une matière : le chrono démarre. Tu bosses, il compte.'],
    [() => up(byText('b,strong,div,span', /^Bossé aujourd'hui$/), 'section,div'), '📊 Ici, tout ce que tu as bossé aujourd\'hui.'],
    [() => up(byText('b,strong,h3,div,span', /^Au programme$/), '.clay,section,[class*=card]'), '📋 Tes tâches du jour. ▶ sur une tâche = chrono sur cette tâche.'],
    [() => up(byText('b,strong,h3,div,span', /^Ma journée$/), '.clay,section,[class*=card]'), '🕒 Glisse une tâche sur une heure pour planifier ta journée.'],
    [() => document.querySelector('#spTabs button[data-sp="taches"]') || byText('button', /Tâches$/), '🗂️ Toutes tes tâches, rangées par matière.'],
    [() => byText('button,a', /^Agenda$/) || byText('button', /Agenda/), '📅 Ton agenda, comme Google Agenda.'],
    [() => document.querySelector('#spTabs button[data-sp="stats"]'), '📈 Tes heures de la semaine.'],
    [() => document.getElementById('qgLgBtn'), '🏆 La ligue : ton rang contre les autres. Plus tu bosses, plus tu montes.'],
    [() => byText('button,a', /Toutes les actions/) || document.getElementById('mMore'), '☰ Tout le reste est ici : réglages, couleurs, agenda, profil…']
  ];
  let i = -1;
  const ov = document.createElement('div'); ov.id = 'qgTour'; ov.innerHTML = '<div class="tr-hole"></div><div class="tr-tip"><p></p><div><button class="tr-skip">Passer</button><button class="tr-next">Suivant →</button></div></div>'; document.body.appendChild(ov);
  const hole = ov.querySelector('.tr-hole'), tip = ov.querySelector('.tr-tip');
  const end = () => { ov.remove(); onEnd && setTimeout(onEnd, 400); };
  const next = () => {
    let el = null; do { i++; if(i >= STEPS.length) return end(); try{ el = STEPS[i][0](); }catch(e){ el = null; } } while(!vis(el));
    el.scrollIntoView({ block:'center', behavior:'auto' });
    setTimeout(() => {
      const r = el.getBoundingClientRect(), pad = 6;
      Object.assign(hole.style, { left: (r.left - pad) + 'px', top: (r.top - pad) + 'px', width: (r.width + pad * 2) + 'px', height: (r.height + pad * 2) + 'px' });
      tip.querySelector('p').textContent = STEPS[i][1];
      const left = STEPS.slice(i + 1).some(s => { try{ return vis(s[0]()); }catch(e){ return false; } });
      tip.querySelector('.tr-next').textContent = left ? 'Suivant →' : 'C\'est parti ✨';
      const tw = Math.min(320, innerWidth - 24), below = r.bottom + 150 < innerHeight;
      Object.assign(tip.style, { width: tw + 'px', left: Math.max(12, Math.min(innerWidth - tw - 12, r.left + r.width / 2 - tw / 2)) + 'px', top: below ? (r.bottom + 14) + 'px' : Math.max(12, r.top - 14 - tip.offsetHeight) + 'px' });
    }, 260);
  };
  tip.querySelector('.tr-next').onclick = next; tip.querySelector('.tr-skip').onclick = end;
  next();
}
window.QG_tour = () => qgTour(true);
/* bandeau dans l'onglet Agenda pour relier son agenda */
function calBanner(P){
  if(!P || P.cal === 'google' || (P.cal === 'ics' && P.ics)) return;
  const put = () => { const box = document.getElementById('edtBox'); if(!box || box.parentElement.querySelector('.qg-calbar')) return;
    const b = document.createElement('div'); b.className = 'qg-calbar'; b.innerHTML = '📅 <span>Vois tes cours et rendez-vous ici : relie <b>Google Agenda</b> ou ton <b>calendrier Apple</b>.</span><button>Relier</button>';
    b.querySelector('button').onclick = () => window.QG_calSetup(); box.before(b); };
  new MutationObserver(() => put()).observe(document.body, { childList:true, subtree:true });
}
function rememberProfile(name, email, owner){
  const L = lsGet('qg.profiles', []).filter(p => p.email !== email); L.unshift({ name, email, owner }); lsSet('qg.profiles', L.slice(0, 8));
}
function startApp(p, session){
  const P = p ? derive(p) : null; window.QG_P = P;
  const name = P ? P.name : 'Louis';
  if(P){ // chaque profil a ses propres réglages sur l'appareil (Louis garde les siens)
    const pre = 'u:' + session.user.id + ':', keep = k => /^qg\.(profiles|lgwork|pwset\.|lgprev\.|mail)/.test(k) || k.startsWith('u:');
    const sp = Storage.prototype, g = sp.getItem, st0 = sp.setItem, rm = sp.removeItem;
    sp.getItem = function(k){ return this === localStorage && !keep(String(k)) ? g.call(this, pre + k) : g.call(this, k); };
    sp.setItem = function(k, v){ return this === localStorage && !keep(String(k)) ? st0.call(this, pre + k, v) : st0.call(this, k, v); };
    sp.removeItem = function(k){ return this === localStorage && !keep(String(k)) ? rm.call(this, pre + k) : rm.call(this, k); };
    if(P.style){ let pr = {}; try{ pr = JSON.parse(localStorage.getItem('qg.prefs') || '{}') || {}; }catch(e){} pr.accent = P.style.accent || pr.accent; pr.bg = P.style.bg || pr.bg; localStorage.setItem('qg.prefs', JSON.stringify(pr)); }
  }
  rememberProfile(name, session.user.email, session.user.id);
  document.title = 'Le QG de ' + name;
  const b = document.body; if(P){ b.classList.add('qgp'); if(!P.modules.ville) b.classList.add('qgp-noville'); if(!P.modules.notes) b.classList.add('qgp-nonotes'); }
  window.QG_EXTRA_ACTIONS = window.QG_EXTRA_ACTIONS || [];
  if(P){ QG_EXTRA_ACTIONS.push(['Réglages','👤','Mon profil (matières, options)', () => onboarding(P.raw, saveProfile)]);
    QG_EXTRA_ACTIONS.push(['Réglages','🎨','Couleur et fond', () => onboarding(P.raw, saveProfile, 'style')]);
    QG_EXTRA_ACTIONS.push(['Réglages','📅','Mon agenda (Google, Apple)', () => window.QG_calSetup()]);
    QG_EXTRA_ACTIONS.push(['Réglages','📲','Installer sur mon téléphone', () => installGuide()]); }
  QG_EXTRA_ACTIONS.push(['Réglages','🔁','Changer de profil', () => { try{ sessionStorage.removeItem('qg.entered'); }catch(e){} location.reload(); }]);
  QG_EXTRA_ACTIONS.push(['Réglages','🔑','Mon mot de passe', () => window.QG_setPassword(false)]);
  if(P && !P.modules.google) gNeedAuth = false;
  lgStart(name);
  QG_EXTRA_ACTIONS.push(['Réglages','🧭','Visite guidée', () => qgTour(true)]);
  QG_EXTRA_ACTIONS.push(['Réglages','🎓','Refaire les premiers pas guidés', () => window.QG_guide()]);
  if(P){ setTimeout(() => { if(!document.getElementById('qgInst') && !document.getElementById('qgPw')) qgTour(false, guideFirst); firstSteps(P); calBanner(P); }, 3000); }
  if(!lsGet('qg.pwset.' + session.user.id, false)){ lsSet('qg.pwset.' + session.user.id, 'asked'); setTimeout(() => window.QG_setPassword(true), 5000); }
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
/* ---------- LA LIGUE : classement de tout le site, saison = semaine, divisions façon Duolingo ---------- */
const DIVS = [['Bronze','🥉','#c98a4b'],['Argent','🥈','#a9b4c2'],['Or','🥇','#f2b632'],['Saphir','💠','#3d7bfd'],['Rubis','♦️','#e0306a'],['Émeraude','💚','#25b86a'],['Améthyste','🔮','#9b59d0'],['Diamant','💎','#45c8f0']];
const LG = { rows: [], me: null, last: null, open: false, myName: 'Louis', started: false };
const fhL = s => { const m = Math.round((s || 0) / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
const ymdL = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function curMon(){ const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return ymdL(d); }
async function lgFn(body){ const { data, error } = await sb.functions.invoke('league', { body }); if(error){ let j = null; try{ j = await error.context.json(); }catch(e){} throw Object.assign(new Error((j && (j.message || j.code)) || error.message), { code: j && j.code }); } return data; }
const lgToast = m => { if(window.QG_toast) QG_toast(m); else console.log(m); };
function myDivRows(){ const me = LG.me; if(!me) return []; const w = curMon();
  return LG.rows.filter(r => r.division === me.division).map(r => ({ ...r, s: r.week === w ? r.secs : 0 })).sort((a, b) => b.s - a.s || a.name.localeCompare(b.name)); }
async function lgLoad(){ const { data } = await sb.from('qg_league').select('*'); if(data){ LG.rows = data; const u = await uid(); LG.me = data.find(r => r.owner === u) || LG.me; } }
async function lgSync(){
  const W = window.QG_weekWork && QG_weekWork(); if(!W) return;
  const u = await uid(), secs = W.tot, week = W.mon;
  const before = myDivRows(), mineBefore = LG.last;
  if(!LG.me || LG.me.secs !== secs || LG.me.week !== week || LG.me.name !== LG.myName || (LG.me.avatar || null) !== ((window.QG_P && QG_P.avatar) || LG.avatar || null)){
    const { error } = await sb.from('qg_league').upsert({ owner: u, name: LG.myName, week, secs, avatar: (window.QG_P && QG_P.avatar) || LG.avatar || null });
    if(error) console.warn('ligue', error.message);
  }
  await lgLoad();
  if(LG.me && mineBefore != null && secs > mineBefore){
    before.filter(o => o.owner !== u && o.s >= mineBefore && o.s < secs && o.s > 0).slice(0, 3).forEach(o => lgFn({ action:'notify', kind:'overtake', to:o.owner }).catch(() => {}));
  }
  if(W.running && secs > (mineBefore || 0)){ const k = 'qg.lgwork'; if(Date.now() - (lsGet(k, 0) || 0) > 6 * 3600e3){ lsSet(k, Date.now()); lgFn({ action:'notify', kind:'working' }).catch(() => {}); } }
  LG.last = secs; lgBtn(); if(LG.open) lgDraw();
}
function lgBtn(){
  let b = document.getElementById('qgLgBtn');
  if(!b){ b = document.createElement('button'); b.id = 'qgLgBtn'; b.onclick = () => lgOpen(); document.body.appendChild(b); }
  const me = LG.me; if(!me){ b.textContent = '🏆 Ligue'; return; }
  const L = myDivRows(), r = L.findIndex(x => x.owner === me.owner) + 1, D = DIVS[me.division] || DIVS[0];
  b.innerHTML = D[1] + ' <b>' + (r || '–') + '<sup>' + (r === 1 ? 'er' : 'e') + '</sup></b><small>' + D[0] + '</small>';
  b.style.setProperty('--lg', D[2]);
  try{ lgCard(); }catch(e){}
}
function seasonLeft(){ const d = new Date(), end = new Date(d); end.setDate(d.getDate() + (7 - (d.getDay() + 6) % 7)); end.setHours(0, 0, 0, 0); const ms = end - d, h = Math.floor(ms / 3600e3); return h >= 24 ? Math.floor(h / 24) + ' j ' + (h % 24) + ' h' : h + ' h ' + Math.floor(ms % 3600e3 / 60e3) + ' min'; }
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function pushState(){ if(!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return isIOS && !standalone ? 'ios' : 'no'; return Notification.permission; }
const avOf = r => r.avatar ? '<span class="lg-emo">' + escH(r.avatar) + '</span>' : escH((r.name || '?')[0].toUpperCase());
let lgTab = 'div';
function podium(L, meId){
  const P3 = [L[1], L[0], L[2]], cls = ['p2','p1','p3'], med = ['🥈','🥇','🥉'];
  return '<div class="lg-pod">' + P3.map((r, i) => r ? '<div class="lg-pc ' + cls[i] + (r.owner === meId ? ' me' : '') + '"><div class="lg-pav">' + avOf(r) + '<i>' + med[i] + '</i></div><b>' + escH(r.name) + '</b><span>' + fhL(r.s) + '</span><div class="lg-step">' + (i === 1 ? 1 : i === 0 ? 2 : 3) + '</div></div>' : '<div class="lg-pc ' + cls[i] + ' empty"><div class="lg-step"></div></div>').join('') + '</div>';
}
function lgDraw(){
  const m = document.getElementById('qgLg'); if(!m) return;
  const me = LG.me, D = me ? DIVS[me.division] || DIVS[0] : DIVS[0], w = curMon();
  const L = lgTab === 'all' ? LG.rows.map(r => ({ ...r, s: r.week === w ? r.secs : 0 })).sort((a, b) => b.s - a.s || b.division - a.division) : myDivRows();
  const n = L.length, inDiv = lgTab !== 'all';
  const up = inDiv && me && me.division < DIVS.length - 1 && n >= 2 ? Math.max(1, Math.floor(n * 0.3)) : 0, down = inDiv && me && me.division > 0 && n >= 3 ? Math.max(1, Math.floor(n * 0.3)) : 0;
  const pv = me && me.prev, showPrev = pv && pv.week && !lsGet('qg.lgprev.' + pv.week, false);
  const ps = pushState(), myI = me ? L.findIndex(r => r.owner === me.owner) : -1;
  const gap = myI > 0 ? '⚔️ Encore <b>' + fhL(L[myI - 1].s - L[myI].s + 60) + '</b> pour passer devant <b>' + escH(L[myI - 1].name) + '</b>' : myI === 0 && n > 1 ? '👑 Tu es devant ! <b>' + escH(L[1].name) + '</b> est à ' + fhL(L[0].s - L[1].s) : '';
  m.querySelector('.lg-box').innerHTML =
    '<button class="lg-x" id="lgX">✕</button>'
    + '<div class="lg-head" style="--lg:' + D[2] + '"><div class="lg-badge">' + D[1] + '</div><h2>Ligue ' + D[0] + '</h2><p>⏳ Fin de la saison dans <b>' + seasonLeft() + '</b></p></div>'
    + '<div class="lg-tabs"><button class="' + (inDiv ? 'on' : '') + '" data-tab="div">Ma division</button><button class="' + (!inDiv ? 'on' : '') + '" data-tab="all">Tout le monde</button></div>'
    + (showPrev ? '<div class="lg-prev">' + (pv.to > pv.from ? '🎉 Tu es monté' : pv.to < pv.from ? '📉 Tu es descendu' : '🏁 Tu es resté') + ' en <b>' + DIVS[pv.to][0] + '</b>' + (pv.rank ? ' (' + pv.rank + 'e sur ' + pv.n + ', ' + fhL(pv.secs) + ')' : '') + ' la semaine dernière. <button id="lgPrevOk">OK</button></div>' : '')
    + (n ? podium(L, me && me.owner) : '')
    + (gap ? '<div class="lg-gap">' + gap + '</div>' : '')
    + '<div class="lg-list">' + (n ? L.map((r, i) => {
        const zone = i < up ? 'up' : (i >= n - down ? 'down' : ''), mine = me && r.owner === me.owner;
        return (i === 0 && up ? '<div class="lg-line up">▲ Montent en ' + (DIVS[me.division + 1] || D)[0] + ' lundi</div>' : '') + (i === up && up ? '<div class="lg-line"></div>' : '') + (i === n - down && down ? '<div class="lg-line down">▼ Redescendent en ' + (DIVS[me.division - 1] || D)[0] + '</div>' : '')
          + '<div class="lg-row ' + zone + (mine ? ' me' : '') + '"><span class="lg-r">' + (i + 1) + '</span><span class="lg-av">' + avOf(r) + '</span><span class="lg-n">' + escH(r.name) + (mine ? ' (toi)' : '') + (inDiv ? '' : ' <small>' + (DIVS[r.division] || DIVS[0])[1] + '</small>') + '</span><span class="lg-h">' + fhL(r.s) + '</span>'
          + (mine ? '<span class="lg-poke"></span>' : '<button class="lg-poke" data-poke="' + r.owner + '" title="Le secouer">👊</button>') + '</div>';
      }).join('') : '<p class="lg-empty">Lance ton chrono pour entrer dans la ligue.</p>') + '</div>'
    + '<div class="lg-notif">' + (ps === 'granted' ? '🔔 Notifs activées sur cet appareil. <button id="lgTest">Tester</button>'
        : ps === 'ios' ? '🔔 Pour les notifs sur iPhone : touche <b>Partager</b> puis <b>Sur l\'écran d\'accueil</b>, ouvre le QG depuis l\'icône, puis reviens ici.'
        : ps === 'no' ? 'Ce navigateur ne gère pas les notifs.'
        : ps === 'denied' ? '🔕 Notifs bloquées : autorise-les dans les réglages du navigateur pour ce site.'
        : '<button id="lgPush" class="lg-main">🔔 Activer les notifs sur cet appareil</button><small>Tu sais quand on te dépasse, quand on te secoue et quand tu montes.</small>') + '</div>'
    + '<p class="lg-rules">Seul le temps de <b>chrono</b> sur tes matières compte (hors pauses). Chaque lundi, les 30 % du haut montent de division, ceux du bas descendent. 👊 = secouer quelqu\'un (notif).</p>';
  const $m = s => m.querySelector(s);
  $m('#lgX').onclick = lgClose;
  m.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { lgTab = b.dataset.tab; lgDraw(); });
  if($m('#lgPrevOk')) $m('#lgPrevOk').onclick = () => { lsSet('qg.lgprev.' + pv.week, true); lgDraw(); };
  m.querySelectorAll('[data-poke]').forEach(b => b.onclick = async () => { b.disabled = true; try{ const r = await lgFn({ action:'notify', kind:'nudge', to: b.dataset.poke }); lgToast(r.sent ? '👊 Secoué !' : '👊 Envoyé (il ou elle n\'a pas encore activé les notifs)'); }catch(e){ lgToast(e.code === 'too_soon' ? 'Déjà secoué il y a moins d\'une heure' : 'Pas envoyé'); } });
  if($m('#lgPush')) $m('#lgPush').onclick = lgEnablePush;
  if($m('#lgTest')) $m('#lgTest').onclick = () => lgFn({ action:'test' }).then(r => lgToast(r.sent ? 'Notif envoyée 📲' : 'Aucun appareil abonné')).catch(() => lgToast('Pas envoyé'));
}
/* carte « Duel » en haut de la page Aujourd'hui */
function lgCard(){
  const pane = document.getElementById('todayPane'); if(!pane || !LG.me) return;
  let c = document.getElementById('qgDuel');
  if(!c){ c = document.createElement('button'); c.id = 'qgDuel'; c.onclick = () => lgOpen();
    const h = [...pane.querySelectorAll('h1,h2,h3,b,strong,div')].find(e => /^Lancer le chrono$/.test((e.textContent || '').trim()));
    let card = h; while(card && card.parentElement && card.parentElement !== pane) card = card.parentElement;
    if(card && card.parentElement === pane) pane.insertBefore(c, card); else pane.insertBefore(c, pane.firstElementChild ? pane.firstElementChild.nextSibling : null); }
  const me = LG.me, D = DIVS[me.division] || DIVS[0], L = myDivRows(), i = L.findIndex(r => r.owner === me.owner), top = L.slice(0, 3);
  const line = L.length < 2 ? 'Invite tes potes : plus on est, plus c\'est drôle 😈' : i > 0 ? '⚔️ <b>' + fhL(L[i - 1].s - L[i].s + 60) + '</b> pour passer devant <b>' + escH(L[i - 1].name) + '</b>' : '👑 Tu mènes ! <b>' + escH(L[1].name) + '</b> à ' + fhL(L[0].s - L[1].s);
  const sig = JSON.stringify([me.division, L.map(r => [r.owner, Math.round(r.s / 60), r.avatar])]);
  if(c.dataset.sig === sig) return; c.dataset.sig = sig;
  c.style.setProperty('--lg', D[2]);
  c.innerHTML = '<div class="dl-l"><span class="dl-div">' + D[1] + ' Ligue ' + D[0] + '</span><span class="dl-rank">' + (i + 1) + '<sup>' + (i === 0 ? 'er' : 'e') + '</sup><small>/' + L.length + '</small></span></div>'
    + '<div class="dl-m"><div class="dl-pod">' + top.map((r, k) => '<span class="dl-a' + (r.owner === me.owner ? ' me' : '') + '" title="' + escH(r.name) + '">' + avOf(r) + '<i>' + ['🥇','🥈','🥉'][k] + '</i></span>').join('') + '</div><div class="dl-t">' + line + '</div></div><span class="dl-go">›</span>';
}
function lgOpen(){ let m = document.getElementById('qgLg'); if(!m){ m = document.createElement('div'); m.id = 'qgLg'; m.innerHTML = '<div class="lg-box"></div>'; m.onclick = e => { if(e.target === m) lgClose(); }; document.body.appendChild(m); } LG.open = true; lgDraw(); lgLoad().then(() => { lgBtn(); lgDraw(); }); }
function lgClose(){ LG.open = false; const m = document.getElementById('qgLg'); if(m) m.remove(); }
const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); };
async function lgEnablePush(){
  let perm;
  try{ perm = await Notification.requestPermission(); }catch(e){ perm = 'denied'; }
  if(perm !== 'granted'){ lgToast('Notifs refusées'); lgDraw(); return; }
  try{
    const reg = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
    const { key } = await lgFn({ action:'vapid' });
    let sub = await reg.pushManager.getSubscription();
    if(!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
    const { error } = await sb.from('qg_push').upsert({ endpoint: sub.endpoint, sub: sub.toJSON() }); if(error) throw error;
    lgToast('🔔 Notifs activées'); lgFn({ action:'test' }).catch(() => {});
  }catch(e){ lgToast('Notifs : ' + (e.message || e)); }
  lgDraw();
}
function lgStart(name){
  if(LG.started) return; LG.started = true; LG.myName = name;
  try{ if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {}); }catch(e){}
  window.QG_EXTRA_ACTIONS = window.QG_EXTRA_ACTIONS || []; QG_EXTRA_ACTIONS.push(['Stats','🏆','La ligue', () => lgOpen()]);
  lgBtn();
  lgFn({ action:'tick' }).catch(() => {});
  sb.channel('qg_league').on('postgres_changes', { event:'*', schema:'public', table:'qg_league' }, p => {
    const r = p.new; if(!r || !r.owner) return;
    const before = myDivRows(), meI = LG.me ? before.findIndex(x => x.owner === LG.me.owner) : -1;
    const i = LG.rows.findIndex(x => x.owner === r.owner); if(i >= 0) LG.rows[i] = r; else LG.rows.push(r);
    if(LG.me && r.owner !== LG.me.owner){ const after = myDivRows(), meJ = after.findIndex(x => x.owner === LG.me.owner), oI = before.findIndex(x => x.owner === r.owner), oJ = after.findIndex(x => x.owner === r.owner);
      if(meI >= 0 && meJ > meI && oI > meI && oJ < meJ) lgToast('⚡ ' + r.name + ' vient de te dépasser ! Lance ton chrono 🔥'); }
    if(LG.me && r.owner === LG.me.owner) LG.me = r; lgBtn(); if(LG.open) lgDraw();
  }).subscribe();
  new MutationObserver(() => { if(LG.me && !document.getElementById('qgDuel')) try{ lgCard(); }catch(e){} }).observe(document.body, { childList:true, subtree:true });
  const go = () => lgSync().catch(e => console.warn('ligue', e));
  setTimeout(go, 4000); setInterval(go, 60000);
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
  onboarding(null, p => setDoc('meta/profile', p).then(() => { startApp(p, session); if(/iPhone|iPad|iPod/.test(navigator.userAgent) && !(matchMedia('(display-mode: standalone)').matches || navigator.standalone)) setTimeout(installGuide, 1800); }));
})();
})();
