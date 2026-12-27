/* Le QG — couche qui remplace l'environnement Claude (window.claude) + profils
   Données : Supabase (table qg_docs, temps réel)
   Google Agenda / Gmail / Drive : API Google, jeton via la fonction Supabase « google » */
(function(){
const CFG = window.QG_CONFIG;
// réseau qui ne répond plus (tunnel, wifi de train) : on abandonne au bout de 15 s au lieu d'attendre des minutes, puis on réessaie
const netFetch = (u, o) => { if(!/\/(rest|auth)\/v1\//.test(String((u && u.url) || u)) || (o && o.signal)) return fetch(u, o); const c = new AbortController(), t = setTimeout(() => c.abort(), 15000); return fetch(u, { ...o, signal: c.signal }).finally(() => clearTimeout(t)); };
const sb = supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth:{ persistSession:true, autoRefreshToken:true }, global:{ fetch: netFetch } });
window.QG_SB = sb;
/* nom du QG sur cet appareil : clé commune à tous les profils, lue par index.html avant le reste */
{ const LS = localStorage, sp = Storage.prototype, g = sp.getItem, st = sp.setItem, rm = sp.removeItem;
  window.QG_nom = { get: () => { try{ return g.call(LS, 'qg.nom') || ''; }catch(e){ return ''; } },
    set: n => { try{ n ? st.call(LS, 'qg.nom', n) : rm.call(LS, 'qg.nom'); }catch(e){}
      const l = document.querySelector('link[rel=manifest]'), m = document.querySelector('meta[name=apple-mobile-web-app-title]'), u = 'manifest.json' + (n ? '?nom=' + encodeURIComponent(n) : '');
      if(l && l.getAttribute('href') !== u) l.setAttribute('href', u); if(m) m.content = n || 'Le QG'; document.title = n || 'Le QG'; } }; }
try{ if('serviceWorker' in navigator){ navigator.serviceWorker.addEventListener('message', e => { if(e.data && e.data.qgPing && e.ports[0]) e.ports[0].postMessage('ok'); }); navigator.serviceWorker.startMessages(); navigator.serviceWorker.register('sw.js').catch(() => {}); } }catch(e){}

/* ---------- mise à jour automatique : une fenêtre jamais fermée ne reste pas sur une vieille version ----------
   On recharge quand la fenêtre est cachée ou au moment où on y revient, jamais pendant un chrono, une saisie ou une fenêtre ouverte. */
let upNew = 0, upAt = Date.now();
const upFree = () => { const r = window.QG_run && window.QG_run(), a = document.activeElement, m = document.getElementById('modalRoot');
  return !(r && r.st === 'run') && !(m && m.innerHTML) && !(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.value) && !document.querySelector('#voRec,#qgRace,#qgCity'); };
/* le site peut encore servir l'ancienne page quelques minutes après une publication : on ne recharge que si la nouvelle arrive vraiment, et on réessaie tant qu'on est en retard */
let upBusy = false;
const upTry = async () => { if(!upNew || upBusy || !navigator.onLine || !upFree()) return; upBusy = true;
  try{ if(Date.now() - (+sessionStorage.getItem('qg.upAt') || 0) < 5 * 60000) return;
    const t = await (await fetch('./', { cache:'reload' })).text(), v = +(t.match(/"v": *(\d+)/) || [])[1]; if(!(v >= upNew) || !upFree()) return;
    sessionStorage.setItem('qg.upAt', String(Date.now())); location.reload(); }catch(e){} finally{ upBusy = false; } };
async function upCheck(){ if(!navigator.onLine || Date.now() - upAt < 10 * 60000) return; upAt = Date.now();
  try{ const t = await (await fetch('index.html?chk=' + upAt, { cache:'no-store' })).text(), v = +(t.match(/"v": *(\d+)/) || [])[1]; if(v > (CFG.v || 0)) upNew = v; }catch(e){} }
document.addEventListener('visibilitychange', () => { if(document.hidden) return setTimeout(() => { if(document.hidden) upTry(); }, 3000); upTry(); upCheck().then(upTry); });
// fenêtre cachée, ou posée sur l'accueil : rien à perdre, on se met à jour
setInterval(() => upCheck().then(() => { if(document.hidden || document.getElementById('qgHub')) upTry(); }), 60000);

/* ---------- écran d'accueil : profils + classement, puis connexion par mot de passe ---------- */
let sessionReady, curSession = null, entered = false;
const ready = new Promise(r => sessionReady = r);
const lsGet = (k, d) => { try{ const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; }catch(e){ return d; } };
try{ if(location.hash.indexOf('#moodle=') === 0){ sessionStorage.setItem('qg.mdIn', decodeURIComponent(location.hash.slice(8))); history.replaceState(null, '', location.pathname + location.search); } }catch(e){}
const lsSet = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const escH = x => String(x == null ? '' : x).replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
const DIVS0 = [['Bronze','🥉'],['Argent','🥈'],['Or','🥇'],['Saphir','💠'],['Rubis','♦️'],['Émeraude','💚'],['Améthyste','🔮'],['Diamant','💎']];
const fhA = s => { const m = Math.round((s || 0) / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
function monA(){ const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function enter(s){ if(entered) return; entered = true; try{ sessionStorage.setItem('qg.entered', '1'); }catch(e){} const l = document.getElementById('qgLogin'); if(l) l.remove(); sessionReady(s); }
const QG_GATE0={on:true,c:"--bg: #1c1d2e; --rail: rgba(22,23,37,0.8096); --s1: #232435; --s2: #2a2b3b; --s3: #333443; --s4: #3d3e4c; --v8-glass: rgba(35,36,53,0.88); --line: rgba(164,165,171,0.16); --line2: rgba(164,165,171,0.25); --line3: rgba(164,165,171,0.36); --ink2: #cacbce; --ink3: #afb0b5; --ink4: #898a92; --qh: 237; --qs: 0.97; --accent: #FFA45C; --v8-a: #FFA45C; --accent-ink: #0B1420; --qt-top: #17233F;  --qt-x: 78%; --qt-d: #FFC27A; --qt-b: #C2553A; --glow: transparent; --qt-img: url(\"data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 1600 1000%22 width=%221600%22 height=%221000%22 preserveAspectRatio=%22xMidYMax slice%22%3E%3Cdefs%3E%3ClinearGradient id=%22s%22 x2=%220%22 y2=%221%22%3E%3Cstop stop-color=%22%2317233F%22/%3E%3Cstop offset=%221%22 stop-color=%22%23af4d34%22/%3E%3C/linearGradient%3E%3CradialGradient id=%22h%22%3E%3Cstop stop-color=%22%23FFC27A%22 stop-opacity=%220.7%22/%3E%3Cstop offset=%22.5%22 stop-color=%22%23FFC27A%22 stop-opacity=%220.2%22/%3E%3Cstop offset=%221%22 stop-color=%22%23FFC27A%22 stop-opacity=%220%22/%3E%3C/radialGradient%3E%3ClinearGradient id=%22b0%22 x2=%220%22 y2=%221%22%3E%3Cstop stop-color=%22%23c77049%22 stop-opacity=%220%22/%3E%3Cstop offset=%221%22 stop-color=%22%23c77049%22 stop-opacity=%220.3%22/%3E%3C/linearGradient%3E%3ClinearGradient id=%22b1%22 x2=%220%22 y2=%221%22%3E%3Cstop stop-color=%22%23c77049%22 stop-opacity=%220%22/%3E%3Cstop offset=%221%22 stop-color=%22%23c77049%22 stop-opacity=%220.2%22/%3E%3C/linearGradient%3E%3ClinearGradient id=%22b2%22 x2=%220%22 y2=%221%22%3E%3Cstop stop-color=%22%23c77049%22 stop-opacity=%220%22/%3E%3Cstop offset=%221%22 stop-color=%22%23c77049%22 stop-opacity=%220.1%22/%3E%3C/linearGradient%3E%3ClinearGradient id=%22b3%22 x2=%220%22 y2=%221%22%3E%3Cstop stop-color=%22%23c77049%22 stop-opacity=%220%22/%3E%3Cstop offset=%221%22 stop-color=%22%23c77049%22 stop-opacity=%220.1%22/%3E%3C/linearGradient%3E%3ClinearGradient id=%22b4%22 x2=%220%22 y2=%221%22%3E%3Cstop stop-color=%22%23c77049%22 stop-opacity=%220%22/%3E%3Cstop offset=%221%22 stop-color=%22%23c77049%22 stop-opacity=%220.0%22/%3E%3C/linearGradient%3E%3ClinearGradient id=%22b5%22 x2=%220%22 y2=%221%22%3E%3Cstop stop-color=%22%23c77049%22 stop-opacity=%220%22/%3E%3Cstop offset=%221%22 stop-color=%22%23c77049%22 stop-opacity=%220.0%22/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width=%221600%22 height=%221000%22 fill=%22url(%23s)%22/%3E%3Cellipse cx=%221088%22 cy=%22500%22 rx=%22576%22 ry=%22512%22 fill=%22url(%23h)%22/%3E%3Ccircle cx=%221088%22 cy=%22460%22 r=%2262%22 fill=%22%23ffe4c3%22 opacity=%22.6%22/%3E%3Cpath d=%22M0 1000L0 623.9L20 610.9L40 590.7L60 582L80 568L100 558.9L120 540.6L140 532.1L160 527.7L180 513.9L200 511.9L220 508.5L240 500.4L260 499.6L280 496.3L300 495.2L320 492.4L340 497.2L360 505L380 500.5L400 505.1L420 515.6L440 509.8L460 494.6L480 485.5L500 483.7L520 472.7L540 469.9L560 465.1L580 464L600 461.4L620 463.2L640 455.4L660 458.3L680 464.9L700 465.6L720 481.8L740 484.9L760 494.9L780 505.7L800 517L820 522.9L840 534.8L860 536.6L880 541L900 535.7L920 536.5L940 537.8L960 531.8L980 532.5L1000 536.9L1020 544.5L1040 546.1L1060 553.1L1080 556.9L1100 567.8L1120 575.3L1140 570.4L1160 570.1L1180 572L1200 568.4L1220 570.5L1240 567.8L1260 572.9L1280 567.5L1300 556.7L1320 538.3L1340 533.2L1360 522.8L1380 511.8L1400 504.1L1420 496.4L1440 486.8L1460 481.7L1480 474.4L1500 469.7L1520 473.1L1540 469.8L1560 470.6L1580 473.5L1600 479.5L1600 1000z%22 fill=%22%23ca754c%22/%3E%3Crect y=%22530%22 width=%221600%22 height=%22130%22 fill=%22url(%23b0)%22/%3E%3Cpath d=%22M0 1000L0 593L20 593.6L40 589.2L60 585.9L80 578.6L100 580.8L120 583.6L140 579.4L160 585.6L180 589.8L200 596.2L220 596L240 607.5L260 618.8L280 628.1L300 645.3L320 654.2L340 675.1L360 686.4L380 693.5L400 676.2L420 661.7L440 645.8L460 629.4L480 623.6L500 606.1L520 598.2L540 587.5L560 586.9L580 577L600 577.6L620 572.2L640 569.1L660 570.3L680 579.8L700 576.3L720 579.3L740 583.7L760 587.5L780 582.6L800 568L820 564L840 553.5L860 549.2L880 547.9L900 550.6L920 549L940 555.4L960 558.9L980 563.2L1000 562.3L1020 573.7L1040 588.9L1060 595.2L1080 605.9L1100 622L1120 635.5L1140 635.1L1160 637.6L1180 640.9L1200 641.4L1220 641.6L1240 643L1260 641L1280 648L1300 650.4L1320 638.5L1340 630.9L1360 625.6L1380 624.8L1400 620.9L1420 624L1440 621.3L1460 619L1480 625.8L1500 622.5L1520 610.4L1540 596L1560 587.3L1580 579.9L1600 565.2L1600 1000z%22 fill=%22%23a25e42%22/%3E%3Crect y=%22605%22 width=%221600%22 height=%22130%22 fill=%22url(%23b1)%22/%3E%3Cpath d=%22M0 1000L0 703.4L20 696.7L40 686.4L60 677.6L80 661.7L100 649.8L120 644.9L140 640.1L160 637.5L180 635.6L200 634.1L220 635.1L240 637.9L260 640.6L280 649.4L300 656.1L320 666.5L340 678.6L360 674.3L380 673.6L400 670.1L420 669.3L440 668.5L460 670.5L480 681.2L500 680.2L520 692.1L540 697.5L560 706.8L580 724.7L600 733.4L620 751.1L640 751.1L660 752L680 745.9L700 728.7L720 717L740 704L760 686.6L780 678L800 664.6L820 659.4L840 652.2L860 648.5L880 641.3L900 646.7L920 644.5L940 652L960 653.4L980 661.5L1000 669L1020 670.9L1040 658.9L1060 654.8L1080 652.7L1100 641.7L1120 648.2L1140 643.8L1160 642.4L1180 650.5L1200 653L1220 665.7L1240 671.2L1260 682.2L1280 700L1300 709.7L1320 726.6L1340 743.4L1360 745L1380 749.7L1400 745.4L1420 740.8L1440 722.5L1460 713.8L1480 705.6L1500 689.9L1520 689.3L1540 677.6L1560 679.3L1580 676L1600 670.7L1600 1000z%22 fill=%22%237b493b%22/%3E%3Crect y=%22680%22 width=%221600%22 height=%22130%22 fill=%22url(%23b2)%22/%3E%3Cpath d=%22M0 1000L0 793.7L20 796.5L40 801.3L60 798.8L80 804L100 800.5L120 811.3L140 800.3L160 796.4L180 785.9L200 782.1L220 771.5L240 773L260 775.3L280 774.4L300 778L320 768L340 758.6L360 748.6L380 734.3L400 729.2L420 722L440 713.8L460 715.6L480 720.2L500 722.9L520 720.4L540 735.5L560 743.2L580 754.4L600 761.7L620 771.2L640 768.5L660 766.7L680 774.3L700 774.2L720 771.6L740 780.7L760 788.6L780 793.6L800 802.4L820 808.5L840 806.6L860 803.1L880 805.3L900 801.2L920 802.9L940 784.2L960 771.5L980 760.6L1000 750.3L1020 737.4L1040 725.8L1060 725.8L1080 721.7L1100 724L1120 719.8L1140 729.6L1160 733.5L1180 737.2L1200 746L1220 760.6L1240 754.6L1260 747.6L1280 745.4L1300 748.4L1320 749L1340 749.6L1360 757.9L1380 761.2L1400 774.9L1420 782.5L1440 797.9L1460 806.4L1480 824.2L1500 836.3L1520 830.9L1540 820.6L1560 804L1580 788.9L1600 775.2L1600 1000z%22 fill=%22%23563734%22/%3E%3Crect y=%22755%22 width=%221600%22 height=%22130%22 fill=%22url(%23b3)%22/%3E%3Cpath d=%22M0 1000L0 834.6L20 838.2L40 829.2L60 818.6L80 814.6L100 811.9L120 811.7L140 811.7L160 818.5L180 821.8L200 828L220 842L240 857.5L260 869.5L280 889.3L300 895.2L320 896.5L340 899.7L360 888.7L380 879.1L400 865.5L420 856.6L440 847.4L460 841.4L480 836.8L500 840.3L520 837.7L540 838.2L560 841.3L580 836.9L600 823.5L620 820.4L640 809.2L660 807.4L680 806.1L700 802.7L720 805.2L740 814.7L760 818.6L780 832.6L800 843.2L820 858L840 874.1L860 875.5L880 876.6L900 872L920 879.7L940 881.3L960 884.7L980 871.7L1000 868.1L1020 861.7L1040 861.3L1060 858.2L1080 856.4L1100 855.5L1120 854.2L1140 839.5L1160 829.8L1180 823L1200 814.3L1220 809L1240 806.6L1260 804.3L1280 802.4L1300 805.7L1320 817.5L1340 825.9L1360 839.3L1380 850.4L1400 855L1420 854.9L1440 854.2L1460 857.5L1480 856.9L1500 863.8L1520 871.8L1540 879L1560 885.5L1580 881.7L1600 876.5L1600 1000z%22 fill=%22%23322730%22/%3E%3Crect y=%22830.0%22 width=%221600%22 height=%22130%22 fill=%22url(%23b4)%22/%3E%3Cpath d=%22M0 1000L0 986.2L20 976.6L40 960.3L60 944.7L80 934.4L100 919.5L120 911.7L140 904.5L160 903.6L180 900.3L200 901.8L220 903.5L240 912.1L260 918.5L280 915.9L300 907.8L320 907.6L340 904.4L360 907.2L380 908.7L400 913.2L420 919.1L440 929.8L460 940.9L480 956.7L500 973.7L520 990.6L540 981.9L560 967L580 952.7L600 936.5L620 926.1L640 916.5L660 914.8L680 907.9L700 903.3L720 906.7L740 912.1L760 914.3L780 920.7L800 913.7L820 901.5L840 899.3L860 899.5L880 894.9L900 902L920 909.6L940 917.5L960 926.8L980 941.6L1000 953.7L1020 967.2L1040 976.5L1060 979.9L1080 969.4L1100 960.4L1120 946.4L1140 933.5L1160 923.6L1180 918.7L1200 917.2L1220 917.1L1240 915.9L1260 915.9L1280 920.6L1300 918.8L1320 908.3L1340 900.5L1360 893.3L1380 889.8L1400 891.7L1420 897.4L1440 904.2L1460 912.9L1480 922.8L1500 938.4L1520 950.3L1540 964.8L1560 965.6L1580 965.2L1600 966.6L1600 1000z%22 fill=%22%2310192c%22/%3E%3C/svg%3E\");"};
function gate0(){ const H=document.documentElement, g=lsGet('qg.gate',null)||QG_GATE0; if(g.c&&!H.classList.contains('qt-on')&&!H.style.getPropertyValue('--accent')){ H.style.cssText=g.c; H.classList.toggle('qt-on',!!g.on); } }
async function landing(){
  if(document.getElementById('qgLogin')) return;
  gate0();
  const d = document.createElement('div'); d.id = 'qgLogin'; document.body.appendChild(d);
  let rows = [];
  try{ const r = await sb.from('qg_league').select('owner,name,division,week,secs,avatar'); rows = r.data || []; }catch(e){}
  const local = lsGet('qg.profiles', []), w = monA(), me = curSession && curSession.user;
  const people = rows.map(r => ({ owner: r.owner, name: r.name, email: (local.find(p => p.owner === r.owner || p.name === r.name) || {}).email || '' }));
  local.forEach(p => { if(!people.some(x => x.owner && x.owner === p.owner) && !people.some(x => !x.owner && x.email === p.email)) people.push({ owner: p.owner || '', name: p.name, email: p.email }); });
  if(me) people.sort((a, b) => (b.owner === me.id) - (a.owner === me.id));
  const rank = rows.map(r => ({ ...r, s: r.week === w ? r.secs : 0 })).sort((a, b) => b.s - a.s || a.name.localeCompare(b.name));
  d.innerHTML = '<div class="qgl-box qgl-wide"><h1>Le QG</h1><p>Qui es-tu ?</p><div class="qgl-profs">'
    + people.map((p, i) => '<button class="qgl-prof' + (me && p.owner === me.id ? ' qgl-me' : '') + '" data-i="' + i + '"><span>' + (phOf(p.owner) ? phImg(p.owner) : ((rows.find(r => r.owner === p.owner) || {}).avatar) ? escH(rows.find(r => r.owner === p.owner).avatar) : escH((p.name || '?')[0].toUpperCase())) + '</span>' + escH(p.name || p.email) + (me && p.owner === me.id ? '<em>▶ Entrer</em>' : '') + '</button>').join('')
    + '<button class="qgl-prof qgl-new" id="qglNew"><span>+</span>Nouveau profil</button></div>'
    + '<div id="qglForm" hidden></div>'
    + (rank.length ? '<div class="qgl-rank"><h3>🏆 Classement de la semaine</h3>' + '<div class="qgl-podwrap">' + podium(rank, me && me.id) + '</div>' + rank.map((r, i) => '<div class="qgl-rr' + (me && r.owner === me.id ? ' me' : '') + '"><b>' + (i + 1) + '</b><span>' + escH(r.name) + ' <small>' + (DIVS0[r.division] || DIVS0[0])[1] + '</small></span><em>' + fhA(r.s) + '</em></div>').join('') + '</div>' : '')
    + '</div>';
  // appareil neuf : le formulaire d'abord (créer ou se connecter), le classement ensuite ; l'installation se propose plus tard (instTip)
  const fresh = !people.length || (!me && !local.length), iosApp = /iPhone|iPad|iPod/.test(navigator.userAgent) && isStandalone();
  if(fresh){ d.querySelector('.qgl-profs').remove(); d.querySelector('.qgl-box > p').textContent = 'Tes tâches, ton chrono, et une ligue avec tes potes.'; }
  const form = d.querySelector('#qglForm');
  const showForm = (p, isNew) => {
    form.hidden = false;
    form.innerHTML = (fresh ? '<div class="qgl-seg"><button type="button" id="qglHave0"' + (isNew ? ' class="on"' : '') + '>Créer mon profil</button><button type="button" id="qglHave"' + (isNew ? '' : ' class="on"') + '>J\'ai déjà un compte</button></div>' : '<p class="qgl-who">' + (isNew ? 'Crée ton profil' : p && p.name ? 'Salut ' + escH(p.name) + ' 👋' : 'Connecte-toi à ton compte') + '</p>')
      + '<label class="qgl-lab">' + 'Ton adresse mail' + '</label><input id="qglMail" type="email" placeholder="exemple@gmail.com" autocomplete="email" value="' + escH(p && p.email || '') + '">'
      + '<label class="qgl-lab">' + (isNew ? 'Invente un mot de passe' : 'Ton mot de passe') + '</label><div class="qgl-pw"><input id="qglPw" type="password" placeholder="' + (isNew ? '6 caractères minimum' : 'Mot de passe') + '" autocomplete="' + (isNew ? 'new-password' : 'current-password') + '"><button type="button" id="qglEye" aria-label="Voir le mot de passe">👁</button></div>'
      + (isNew ? '<p class="qgl-tip">Le même sur ton téléphone et ton ordi.</p>' : '')
      + '<button id="qglGo" class="qgl-main">' + (isNew ? 'Créer mon profil' : 'Se connecter') + '</button>'
      + (isNew ? '' : '<button id="qglCode" class="qgl-link">Pas de mot de passe ou oublié ? Recevoir un lien par mail</button>')
      + '<div id="qglCodeBox" hidden><input id="qglCodeIn" inputmode="numeric" autocomplete="one-time-code" placeholder="Code reçu par mail"><button id="qglCodeGo" class="qgl-main">Valider le code</button></div>'
      + (isNew && !fresh ? '<button id="qglHave" class="qgl-link">J\'ai déjà un compte</button>' : '')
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
      if(r.error && isNew && /already registered|already been registered|already exists/i.test(r.error.message || '')){
        // le mail a déjà un compte : on tente direct la connexion avec le même mot de passe
        const r2 = await sb.auth.signInWithPassword({ email, password });
        if(!r2.error && r2.data.session){ lsSet('qg.pwset.' + r2.data.session.user.id, true); curSession = r2.data.session; return enter(r2.data.session); }
        showForm({ email }, false);
        return form.querySelector('#qglMsg').textContent = 'Ce mail a déjà un compte. Mets ton mot de passe, ou si tu l\'as oublié, touche « Recevoir un lien par mail » juste en dessous.';
      }
      if(r.error){ const m = r.error.message || ''; return msg(/not confirmed/i.test(m) ? 'Confirme d\'abord ton mail : clique sur le lien reçu à l\'inscription.' : /invalid login/i.test(m) ? 'Mail ou mot de passe incorrect. Pas encore de mot de passe ? Demande un lien par mail juste en dessous.' : /already registered/i.test(m) ? 'Ce mail a déjà un profil : clique sur ton profil pour te connecter.' : /at least/i.test(m) ? 'Mot de passe trop court (6 caractères minimum)' : 'Erreur : ' + m); }
      if(!r.data.session){ if(r.data.user) lsSet('qg.pwset.' + r.data.user.id, true); return msg('📩 Dernière étape : ouvre le mail de confirmation et clique sur le lien. Ensuite, reviens ici et connecte-toi avec ton mot de passe (sur iPhone, Mac…).'); }
      lsSet('qg.pwset.' + r.data.session.user.id, true); curSession = r.data.session; enter(r.data.session);
    };
    if($f('#qglHave')) $f('#qglHave').onclick = () => showForm({ email: mail() }, false);
    if($f('#qglHave0')) $f('#qglHave0').onclick = () => showForm({ email: mail() }, true);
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
    d.querySelectorAll('.qgl-prof').forEach(x => x.classList.toggle('on', x === bt));
    const sv = p.owner && savedSess()[p.owner];
    if(sv){ bt.classList.add('busy');
      sb.auth.setSession(sv).then(({ data, error }) => { bt.classList.remove('busy');
        if(!error && data.session && data.session.user.id === p.owner){ curSession = data.session; saveSess(data.session); enter(data.session); }
        else { const m = savedSess(); delete m[p.owner]; try{ localStorage.setItem('qg.saved', JSON.stringify(m)); }catch(e){} showForm(p, false); } });
      return; }
    showForm(p, false);
  });
  if(!fresh) d.querySelector('#qglNew').onclick = () => { d.querySelectorAll('.qgl-prof').forEach(x => x.classList.remove('on')); d.querySelector('#qglNew').classList.add('on'); showForm(null, true); };
  if(fresh) showForm(null, !iosApp); // appli iPhone installée : le profil existe déjà, il reste à se connecter
}
const storedSession = () => { try{ const k = Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k)); const v = k && JSON.parse(localStorage.getItem(k)); return v && v.user ? v : null; }catch(e){ return null; } };
const sessWait = sb.auth.getSession().catch(() => ({ data:{ session:null } }));
// réseau mort mais « connecté » (wifi de train) : on n'attend pas plus de 5 s, on ouvre avec la session gardée sur l'appareil
Promise.race([sessWait, new Promise(r => setTimeout(() => r({ data:{ session:null }, slow:true }), storedSession() ? 5000 : 60000))]).then(({ data }) => {
  const kept = data.session ? null : storedSession(); // si le compte est vraiment déconnecté, la session gardée n'existe plus
  curSession = data.session || kept;
  if(curSession && (kept || !navigator.onLine)){ window.QG_OFFLINE_START = true; enter(curSession); return; }
  let again = false; try{ again = sessionStorage.getItem('qg.entered') === '1'; }catch(e){}
  if(curSession && again){ enter(curSession); return; }
  if(document.body) landing(); else addEventListener('DOMContentLoaded', landing);
});
const savedSess = () => { try{ return JSON.parse(localStorage.getItem('qg.saved') || '{}') || {}; }catch(e){ return {}; } };
const saveSess = s => { if(!s || !s.user || !s.refresh_token) return; const m = savedSess(); m[s.user.id] = { access_token: s.access_token, refresh_token: s.refresh_token }; try{ localStorage.setItem('qg.saved', JSON.stringify(m)); }catch(e){} };
sb.auth.onAuthStateChange((ev, s) => {
  if(s) { curSession = s; saveSess(s); }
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

/* hors ligne : copie locale (IndexedDB) + file d'attente des écritures, synchronisée au retour du réseau */
const idb = (() => { let dbp = null; const open = async () => { const u = await uid(); return new Promise((res, rej) => { const r = indexedDB.open('qg-' + u, 1); r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('outbox'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); };
  const tx = async (st, mode, fn) => { try{ const d = await (dbp = dbp || open()); return await new Promise((res, rej) => { const t = d.transaction(st, mode), o = t.objectStore(st), out = fn(o); t.oncomplete = () => res(out && out.result); t.onerror = () => rej(t.error); }); }catch(e){ console.warn('cache local', e); return null; } };
  const all = async st => { const out = {}; try{ const d = await (dbp = dbp || open()); await new Promise((res, rej) => { const t = d.transaction(st, 'readonly'), r = t.objectStore(st).openCursor(); r.onsuccess = () => { const c = r.result; if(c){ out[c.key] = c.value; c.continue(); } else res(); }; r.onerror = () => rej(r.error); }); }catch(e){} return out; };
  return { put: (st, k, v) => tx(st, 'readwrite', o => o.put(v, k)), del: (st, k) => tx(st, 'readwrite', o => o.delete(k)), all, putMany: (st, obj) => tx(st, 'readwrite', o => { Object.entries(obj).forEach(([k, v]) => o.put(v, k)); }), replaceAll: (st, obj) => tx(st, 'readwrite', o => { o.clear(); Object.entries(obj).forEach(([k, v]) => o.put(v, k)); }) };
})();
const outbox = {}; // path -> {op:'set'|'del', data, at, base, chk}
const srv = {};     // path -> dernière version connue du serveur
const touched = {}; // path -> heure de la dernière modif (une lecture commencée avant ne l'écrase pas)
let flushing = false, flushT = null, serverOk = false, cacheOk = false, needLogin = false;
function netState(){ const n = Object.keys(outbox).length; window.QG_pending = n; document.documentElement.classList.toggle('qg-offline', !navigator.onLine || n > 0 && !flushing && window.QG_netFail === true);
  let b = document.getElementById('qgOff'); const show = !navigator.onLine || needLogin || (n > 0 && window.QG_netFail);
  if(!show){ if(b) b.remove(); return; }
  if(!b){ b = document.createElement('div'); b.id = 'qgOff'; document.body && document.body.appendChild(b); }
  const m = n ? n + ' modif' + (n > 1 ? 's' : '') + ' en attente' : '';
  if(needLogin && navigator.onLine){ b.textContent = '🔑 Reconnecte-toi pour envoyer tes modifs' + (m ? ' · ' + m : '') + ' (touche ici, rien n\'est perdu)'; b.style.pointerEvents = 'auto'; b.style.cursor = 'pointer'; b.onclick = () => { try{ sessionStorage.removeItem('qg.entered'); }catch(e){} location.reload(); }; return; }
  b.style.pointerEvents = ''; b.style.cursor = ''; b.onclick = null;
  b.textContent = '📴 Hors ligne' + (m ? ' · ' + m : '') + ' — le chrono continue, tout se synchronise au retour du réseau';
}
/* connexion valide obligatoire : sans elle le serveur refuse les écritures et répond « aucune donnée » aux lectures */
async function authed(){
  let session = null, error = null;
  try{ ({ data:{ session }, error } = await sb.auth.getSession()); }catch(e){ error = e; }
  needLogin = !session && !storedSession();
  if(!session) throw err('unavailable', (error && error.message) || 'connexion pas encore rétablie');
  return session;
}
const same = (a, b) => stab(a) === stab(b);
const stab = v => JSON.stringify(v === undefined ? null : v, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, kk) => (o[kk] = x[kk], o), {}) : x);
/* deux appareils ont modifié la même chose : on garde les deux modifs, et jamais moins de temps de travail */
function mergeDoc(path, base, loc, cur){
  if(cur == null || same(cur, loc) || same(cur, base)) return loc;
  if(!base && /^tasks\/(rec|perma)-/.test(path) && !loc.spent && !loc.done) return cur; // tâche du jour recréée à vide : celle du serveur gagne
  // temps modifié des deux côtés : on garde le plus grand, sauf si l'un des deux a retiré du temps exprès, alors ce retrait s'applique
  const num = (l, c, b) => { l = +l || 0; c = +c || 0; b = +b || 0; return l < b ? Math.max(0, c + l - b) : c < b ? Math.max(0, l + c - b) : Math.max(l, c); };
  const B = base || {}, out = { ...cur }, segs = a => (a || []).reduce((n, x) => n + (x.b - x.a), 0);
  new Set([...Object.keys(B), ...Object.keys(loc)]).forEach(k => {
    if(same(loc[k], B[k])) return;                 // pas touché ici
    if(!(k in loc)){ if(same(cur[k], B[k])) delete out[k]; return; }
    if(same(cur[k], B[k])){ out[k] = loc[k]; return; } // pas touché ailleurs
    const l = loc[k], c = cur[k];
    if(path.startsWith('tasks/')){
      if(k === 'spent' || k === 'paused'){ out[k] = num(l, c, B[k]); return; }
      if(k === 'runLog' || k === 'spentLog'){ const o = { ...(c || {}) }; Object.entries(l || {}).forEach(([d, v]) => o[d] = num(v, o[d], (B[k] || {})[d])); out[k] = o; return; }
      if(k === 'cred'){ const o = { ...(c || {}) }; Object.entries(l || {}).forEach(([d, v]) => { const b = (B[k] || {})[d] || {}, c0 = o[d]; if(!c0){ o[d] = v; return; } o[d] = { ...c0, ...v, s: num(v.s, c0.s, b.s), pz: num(v.pz, c0.pz, b.pz), ov: num(v.ov, c0.ov, b.ov) }; }); out[k] = o; return; }
      if(k === 'slog'){ const o = { ...(c || {}) }; Object.entries(l || {}).forEach(([d, v]) => { if(segs(v) >= segs(o[d])) o[d] = v; }); out[k] = o; return; }
    }
    out[k] = l;
  });
  return out;
}
const sent = {}; // path -> dernières versions envoyées d'ici
const sentAdd = (path, data) => { const L = sent[path] = (sent[path] || []).filter(x => Date.now() - x.at < 60e3).slice(-11); L.push({ at: Date.now(), k: stab(data) }); };
const lateEcho = (path, data) => { const L = sent[path]; if(!L || !L.length) return false; const k = stab(data), i = L.findIndex(x => x.k === k); return i >= 0 && i < L.length - 1 && L[L.length - 1].k !== k && Date.now() - L[i].at < 60e3 && same(store[path], srv[path]); };
/* un emoji coupé en deux ou un caractère nul : le serveur refuse tout le document, et la modif restait en attente pour toujours */
const okText = v => JSON.parse(JSON.stringify(v, (k, x) => typeof x === 'string' ? x.replace(/\u0000|[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g, m => m.length === 2 ? m : '') : x));
async function flush(){
  if(flushing || !Object.keys(outbox).length) return; flushing = true;
  let stop = false, bad = 0;
  try{
    await authed();
    const owner = await uid();
    for(const [path, w] of Object.entries(outbox)){
      let error = null, data = w.data;
      try{
        if(w.op === 'set' && (w.chk || Date.now() - w.at > 10000)){ // écrit hors ligne : on regarde d'abord ce que le serveur a
          const r = await sb.from('qg_docs').select('data').eq('path', path).maybeSingle();
          if(r.error) throw r.error;
          data = mergeDoc(path, w.base, w.data, r.data && r.data.data);
        }
        if(w.op === 'set'){ data = okText(data); sentAdd(path, data); }
        ({ error } = w.op === 'del' ? await sb.from('qg_docs').delete().eq('path', path) : await sb.from('qg_docs').upsert({ owner, path, coll: collOf(path), data, updated_at: new Date().toISOString() }));
      }catch(e){ error = e; }
      if(error){
        window.QG_lastErr = error.message;
        const refused = /^(22|23)/.test(error.code || ''); // donnée refusée : on garde quand même et on passe à la suivante
        if(refused){ bad++; console.warn('QG écriture refusée', path, error); continue; }
        stop = true; break; // réseau ou connexion : on garde tout et on réessaie
      }
      touched[path] = Date.now();
      if(w.op === 'del') delete srv[path]; else srv[path] = data;
      if(outbox[path] === w){ delete outbox[path]; await idb.del('outbox', path); keepLs();
        if(w.op === 'set' && !same(data, store[path])){ store[path] = data; idb.put('docs', path, data); emit(path); } }
      else if(outbox[path]) outbox[path].base = clone(data);
    }
  }catch(e){ stop = true; window.QG_lastErr = e.message; }
  finally { flushing = false; window.QG_netFail = stop; netState(); const left = Object.keys(outbox).length; if(left){ clearTimeout(flushT); flushT = setTimeout(flush, stop ? (navigator.onLine ? 15000 : 60000) : left > bad ? 50 : 300000); } }
}
/* secours si la base locale du navigateur refuse d'écrire */
let lsBox = false;
const boxKey = async () => 'qg.obx.' + (await uid());
async function keepLs(){ if(lsBox) lsSet(await boxKey(), outbox); }
async function queueWrite(path, w){
  const prev = outbox[path]; w.at = Date.now(); w.chk = !navigator.onLine || !serverOk || !!window.QG_netFail || !!(prev && prev.chk);
  w.base = prev ? prev.base : (path in srv ? clone(srv[path]) : null);
  outbox[path] = w; touched[path] = w.at;
  const saved = idb.put('outbox', path, w);
  flush(); netState();
  if(await saved == null){ lsBox = true; } await keepLs(); // gardée sur l'appareil avant de rendre la main
}
addEventListener('online', () => { netState(); flush().then(() => resync()); });
addEventListener('offline', netState);
document.addEventListener('visibilitychange', () => { if(!document.hidden && navigator.onLine) flush(); });

let chanOn = false;
async function fetchAll(){
  await authed();
  const rows = []; let from = 0;
  for(;;){
    const { data, error } = await sb.from('qg_docs').select('path,data').range(from, from + 999);
    if(error) throw error;
    rows.push(...data); if(data.length < 1000) break; from += 1000;
  }
  return rows;
}
function applyServer(rows, full, t0){
  if(!rows.length && Object.keys(srv).length > 5) throw err('unavailable', 'réponse vide du serveur'); // jamais tout effacer sur une réponse vide
  const seen = new Set(), late = p => (touched[p] || 0) >= t0;
  rows.forEach(r => { seen.add(r.path); if(late(r.path)) return; srv[r.path] = r.data; if(r.path in outbox) return; if(!same(store[r.path], r.data)){ store[r.path] = r.data; emit(r.path); } });
  if(full) Object.keys(store).forEach(p => { if(!seen.has(p) && !late(p)){ delete srv[p]; if(!(p in outbox)){ delete store[p]; emit(p); } } });
  idb.replaceAll('docs', { ...store });
  if(!serverOk){ serverOk = true; emitAll(); }
}
async function pull(){ const t0 = Date.now(), rows = await fetchAll(); applyServer(rows, true, t0); window.QG_netFail = false; netState(); }
async function loadAll(){
  await ready;
  const [cached, pend, box] = await Promise.all([idb.all('docs'), idb.all('outbox'), boxKey().then(k => lsGet(k, {}))]);
  Object.entries(box).forEach(([p, w]) => { if(!pend[p] || pend[p].at < w.at) pend[p] = w; });
  if(Object.keys(box).length) lsBox = true;
  Object.entries(cached).forEach(([p, v]) => { store[p] = v; if(!(p in pend)) srv[p] = v; });
  Object.entries(pend).forEach(([p, w]) => { w.chk = true; outbox[p] = w; if(w.base != null) srv[p] = w.base; if(w.op === 'del') delete store[p]; else store[p] = w.data; });
  const haveCache = Object.keys(cached).length > 0;
  const local = () => { if(!cacheOk && !serverOk){ cacheOk = true; emitAll(); } }; // pas de réseau : on travaille sur la copie locale
  if(haveCache && (!navigator.onLine || window.QG_OFFLINE_START)) cacheOk = true;
  const server = (async () => {
    for(let t = 0; ; t++){
      try{ await pull(); flush(); return; }
      catch(e){ if(haveCache){ window.QG_netFail = true; netState(); if(t >= 2) { local(); setTimeout(() => { if(navigator.onLine) resync(); }, 30000); return; } }
        else if(t >= 6) throw err('unavailable', e.message);
        await new Promise(r => setTimeout(r, 800 * (t + 1))); }
    }
  })();
  if(!haveCache) await server; else { server.catch(() => {}); setTimeout(local, 8000); }
  if(!chanOn){ chanOn = true; openChan(); }
}
/* temps réel + filet de sécurité : si le direct décroche (téléphone en veille, réseau qui saute), on relit tout */
let chan = null, chanOk = false, lastSync = Date.now();
function openChan(){
  if(chan) try{ sb.removeChannel(chan); }catch(e){}
  chanOk = false;
  const ch = chan = sb.channel('qg_docs_' + Math.random().toString(36).slice(2)).on('postgres_changes', { event:'*', schema:'public', table:'qg_docs' }, p => {
      if(p.eventType === 'DELETE'){ const path = p.old && p.old.path; if(path){ touched[path] = Date.now(); delete srv[path]; } if(path && path in store && !(path in outbox)){ delete store[path]; idb.del('docs', path); emit(path); } }
      else { const r = p.new; if(!r) return; if(lateEcho(r.path, r.data)) return; if(r.path in outbox){ if(!flushing) srv[r.path] = r.data; return; } touched[r.path] = Date.now(); srv[r.path] = r.data; if(JSON.stringify(store[r.path]) === JSON.stringify(r.data)) return; store[r.path] = r.data; idb.put('docs', r.path, r.data); emit(r.path); }
    }).subscribe(st => {
      if(ch !== chan) return;
      if(st === 'SUBSCRIBED'){ chanOk = true; if(subOnce) resync(); subOnce = true; }
      else if(st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED'){ chanOk = false; setTimeout(() => { if(!chanOk && navigator.onLine) openChan(); }, 5000); }
    });
}
const syncNow = () => { if(!navigator.onLine || !subOnce || Date.now() - lastSync < 8000) return; lastSync = Date.now(); resync(); if(!chanOk) openChan(); };
document.addEventListener('visibilitychange', () => { if(!document.hidden) syncNow(); });
addEventListener('focus', syncNow); addEventListener('pageshow', syncNow);
setInterval(() => { if(!document.hidden && (Date.now() - lastSync > 60000)) syncNow(); }, 15000);
/* après une coupure : relit tout pour ne rien rater */
async function resync(){
  lastSync = Date.now();
  await flush();
  try{ await pull(); }catch(e){ if(Object.keys(outbox).length) window.QG_netFail = true; netState(); }
}
const collOf = p => p.slice(0, p.lastIndexOf('/'));
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
function collSnap(name){
  const docs = Object.keys(store).filter(p => collOf(p) === name).map(p => ({ id: p.slice(name.length + 1), data: () => clone(store[p]) }));
  return { docs, size: docs.length, empty: !docs.length, metadata:{ fromCache: !serverOk && !cacheOk } };
}
function docSnap(path){ const ex = path in store; return { id: path.split('/').pop(), exists: ex, data: () => ex ? clone(store[path]) : undefined, metadata:{ fromCache: !serverOk && !cacheOk } }; }
function emitAll(){ listeners.forEach(l => { try{ l.cb(l.kind === 'doc' ? docSnap(l.key) : collSnap(l.key)); }catch(e){ console.error(e); } }); }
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
  data = clone(data); store[path] = data; emit(path); idb.put('docs', path, data);
  await queueWrite(path, { op:'set', data });
}
async function delDoc(path){
  if(path in store){ delete store[path]; emit(path); } idb.del('docs', path);
  await queueWrite(path, { op:'del' });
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
const gGo = () => connectGoogle(false).then(() => { toastQ('✅ Google connecté'); try{ localStorage.setItem('qg.gguide', '1'); }catch(e){} })
  .catch(e => { if(everConnected()) toastQ('Google pas reconnecté : retouche « Reconnecter Google » et valide la petite fenêtre'); else { toastQ('Connexion Google pas finie'); gGuide(true); } });
window.QG_connectGoogle = () => { let seen = false; try{ seen = localStorage.getItem('qg.gguide') === '1'; }catch(e){} if(everConnected() || seen) return gGo(); gGuide(false); };
/* Google affiche « appli non validée » et cache le bouton pour continuer : on montre exactement où toucher, avant */
function gGuide(retry){
  if(document.getElementById('qgGG')) return;
  const d = document.createElement('div'); d.id = 'qgGG'; let k = 0;
  const S = [
    ['1', 'Google va te faire peur', 'Il affiche <b>« Google n\'a pas validé cette application »</b>. C\'est normal : le QG est fait maison. Ne touche <b>PAS</b> le gros bouton bleu : touche le <b>petit lien gris « Paramètres avancés »</b> en bas à gauche.',
      '<div class="gg-scr"><div class="gg-g">G</div><b class="gg-h">Google n\'a pas validé cette application</b><p>L\'application demande l\'accès à des informations sensibles…</p><div class="gg-row"><span class="gg-adv gg-hot">Paramètres avancés</span><span class="gg-blue gg-no">Retour à la sécurité</span></div><i class="gg-arrow" style="left:18%">👆</i></div>'],
    ['2', 'Puis « Accéder à… (non sécurisé) »', 'Un texte apparaît en dessous. Descends et touche le lien <b>« Accéder à kiroscry.github.io (non sécurisé) »</b>. Promis, c\'est sans risque : c\'est ton propre QG.',
      '<div class="gg-scr"><p>Continuez uniquement si vous connaissez le développeur…</p><span class="gg-adv gg-hot">Accéder à kiroscry.github.io (non sécurisé)</span><i class="gg-arrow" style="left:30%">👆</i></div>'],
    ['3', 'Coche tout, puis Continuer', 'Google te demande ce que le QG peut voir. Coche <b>« Tout sélectionner »</b> (sinon ton agenda et tes mails ne marcheront pas), puis <b>Continuer</b>.',
      '<div class="gg-scr"><label class="gg-ck gg-hot">☑ Tout sélectionner</label><label class="gg-ck">☑ Agenda</label><label class="gg-ck">☑ Gmail (lecture seule)</label><div class="gg-row" style="justify-content:flex-end"><span class="gg-blue">Continuer</span></div><i class="gg-arrow" style="left:8%;top:18px">👆</i></div>']];
  const draw = () => { const x = S[k];
    d.innerHTML = '<div class="gg-box">' + (retry && k === 0 ? '<p class="gg-warn">Tu t\'es arrêté à l\'écran d\'alerte de Google ? Normal, le bouton est bien caché. Voilà où toucher 👇</p>' : '') + '<div class="gg-dots">' + S.map((_, i) => '<i class="' + (i === k ? 'on' : '') + '"></i>').join('') + '</div><h2><span class="gg-n">' + x[0] + '</span> ' + x[1] + '</h2>' + x[3] + '<p class="gg-p">' + x[2] + '</p>'
      + (k < S.length - 1 ? '<button class="gg-go" id="ggNext">Suivant →</button>' : '<button class="gg-go" id="ggGo">🔌 C\'est compris, connecter Google</button>') + '<button class="gg-later" id="ggLater">' + (k ? '← Retour' : 'Plus tard') + '</button></div>';
    const q = s => d.querySelector(s);
    if(q('#ggNext')) q('#ggNext').onclick = () => { k++; draw(); };
    if(q('#ggGo')) q('#ggGo').onclick = () => { d.remove(); gGo(); };
    q('#ggLater').onclick = () => { if(k){ k--; draw(); } else d.remove(); };
  };
  document.body.appendChild(d); draw();
}
function toastQ(t){ if(window.QG_toast) return QG_toast(t); console.log(t); }
function showPill(){
  let p = document.getElementById('qgGPill');
  if(window.QG_P && !QG_P.modules.google) gNeedAuth = false;
  if(!gNeedAuth){ if(p) p.remove(); return; }
  if(p || !document.body) return;
  p = document.createElement('button'); p.id = 'qgGPill'; p.textContent = everConnected() ? '🔌 Reconnecter Google (1 clic)' : '🔌 Connecter Google (Agenda, Gmail, Drive)';
  p.onclick = () => window.QG_connectGoogle(); document.body.appendChild(p);
}
/* ---------- Google Agenda → QG : un événement ajouté dans l'Agenda devient une échéance du QG (et disparaît si on le supprime) ---------- */
let calImpAt = 0;
async function calImport(force){
  if(!force && Date.now() - calImpAt < 8 * 60e3) return; 
  if(window.QG_P && QG_P.cal !== 'google') return;
  if(lsGet('qg.calImp', '') === 'no') return;
  if(!(gTok && Date.now() < gExp - 30e3)) return; // jamais de fenêtre Google ici : seulement si déjà connecté
  calImpAt = Date.now();
  const now = new Date(), min = new Date(now.getTime() - 864e5).toISOString(), max = new Date(now.getTime() + 60 * 864e5).toISOString();
  let evs = [];
  window.QG_calDbg = 'start';
  try{ const r = await gfetch(CAL + 'primary/events?singleEvents=true&showDeleted=true&maxResults=250&orderBy=startTime&timeMin=' + encodeURIComponent(min) + '&timeMax=' + encodeURIComponent(max)); evs = (r && r.items) || []; window.QG_calDbg = 'got ' + evs.length; }catch(e){ window.QG_calDbg = 'err ' + (e.message || e.code); return; }
  if(!Array.isArray(evs)) return;
  const all = JSON.stringify(store), known = new Set([...all.matchAll(/"(?:calId|gid|eventId|calEventId)":"([^"]+)"/g)].map(m => m[1]));
  const dls = Object.entries(store).filter(([p]) => p.startsWith('deadlines/'));
  const isExam = t => /exam|partiel|[ée]val|contr[ôo]le|\bcc\b|\bds\b|rendu|oral|concours|toeic|tage/i.test(t);
  let added = 0, removed = 0; const cand = [];
  for(const ev of evs){
    if(!ev || !ev.id) continue;
    if(ev.status === 'cancelled'){
      for(const [p, d] of dls) if(d && d.calId === ev.id){ await delDoc(p); removed++; }
      continue;
    }
    if(ev.recurringEventId) continue; // cours qui reviennent chaque semaine : restent dans l'emploi du temps
    if(Date.now() - new Date(ev.created || 0).getTime() < 3 * 60e3) continue; // laisse le QG enregistrer ses propres créations
    const allDay = !!(ev.start && ev.start.date), date = allDay ? ev.start.date : String(ev.start && ev.start.dateTime || '').slice(0, 10);
    if(!date) continue;
    const time = allDay ? null : new Date(ev.start.dateTime).toTimeString().slice(0, 5);
    const dur = allDay ? null : Math.max(0, Math.round((new Date(ev.end.dateTime) - new Date(ev.start.dateTime)) / 60e3)) || null;
    const title = String(ev.summary || '(sans titre)').slice(0, 200), path = 'deadlines/gcal-' + ev.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const cur = store[path];
    if(cur){ if(cur.title !== title || cur.date !== date || (cur.time || null) !== time){ await setDoc(path, { ...cur, title, date, time, dur, calSynced: true }); } continue; }
    if(known.has(ev.id)) continue; // créé par le QG lui-même
    if(date < ymdL(now)) continue;
    cand.push([path, { title, col: 'inbox', date, time, dur, kind: isExam(title) ? 'eval' : 'rdv', diff: 3, imp: isExam(title) ? 8 : 5, calSynced: true, calId: ev.id, fromCal: true }]);
  }
  const doAdd = async () => { for(const [p, d] of cand){ await setDoc(p, d); added++; } };
  if(cand.length > 12 && lsGet('qg.calImp', '') !== 'yes'){
    // beaucoup d'un coup (première fois) : on demande avant
    if(!document.getElementById('qgCalAsk')) sheet('<h3 id="qgCalAsk">📅 ' + cand.length + ' événements dans ton Agenda</h3><p>Les ajouter au QG comme échéances ? (Ensuite, chaque nouvel événement de ton Agenda arrivera tout seul, et s\'il est supprimé d\'un côté, il l\'est de l\'autre.)</p><button class="gg-go" id="caYes">Oui, tout synchroniser</button><button class="lg-cancel" id="caNo">Non, ne pas importer l\'Agenda</button>', d => {
      d.querySelector('#caYes').onclick = async () => { d.remove(); lsSet('qg.calImp', 'yes'); await doAdd(); toastQ('📅 ' + added + ' échéances ajoutées depuis ton Agenda'); };
      d.querySelector('#caNo').onclick = () => { d.remove(); lsSet('qg.calImp', 'no'); toastQ('OK, ton Agenda reste seulement affiché dans l\'emploi du temps'); }; });
  } else await doAdd();
  if(added || removed) toastQ('📅 Agenda synchronisé' + (added ? ' : ' + added + ' nouvelle' + (added > 1 ? 's' : '') + ' échéance' + (added > 1 ? 's' : '') : '') + (removed ? (added ? ', ' : ' : ') + removed + ' supprimée' + (removed > 1 ? 's' : '') : ''));
}
window.QG_calImport = () => calImport(true);
setInterval(() => { if(!document.hidden) calImport(false); }, 60e3);
document.addEventListener('visibilitychange', () => { if(!document.hidden) setTimeout(() => calImport(false), 4000); });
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
/* ---------- ÉTUDES : filières, catalogue de matières, notes paramétrables ---------- */
const CATALOG = {
  'Maths & sciences': ['Maths','Analyse','Algèbre','Probabilités','Statistiques','Physique','Chimie','Physique-chimie','SVT','Biologie','Géologie','Mécanique','Électronique','Sciences de l\'ingénieur','Thermodynamique'],
  'Éco & gestion': ['Microéconomie','Macroéconomie','Économie','Gestion','Comptabilité','Finance','Finance d\'entreprise','Finance publique','Marketing','Management','Stratégie','RH','Contrôle de gestion','Économétrie','Histoire économique','Économie internationale','Monnaie et banque','SES'],
  'Droit & science po': ['Droit civil','Droit constitutionnel','Droit administratif','Droit pénal','Droit des affaires','Droit du travail','Droit européen','Droit international','Introduction au droit','Sciences juridiques','Science politique','Institutions','Relations internationales'],
  'Lettres & langues': ['Français','Littérature','Philosophie','Anglais','Espagnol','Allemand','Italien','Chinois','Arabe','Latin','Grec','LLCER','Linguistique','Expression écrite','TOEIC','TOEFL / IELTS'],
  'Sciences humaines': ['Histoire','Géographie','Histoire-géo','Sociologie','Psychologie','Anthropologie','Sciences de l\'éducation','Info-com','Culture générale','Géopolitique','HGGSP','EMC'],
  'Informatique': ['Informatique','Algorithmique','Programmation','Python','Bases de données','Réseaux','Systèmes','Web','Data / IA','NSI','Bureautique / Excel'],
  'Santé': ['Anatomie','Physiologie','Biochimie','Biologie cellulaire','Pharmacologie','Santé publique','Soins infirmiers','Chimie organique','Biophysique'],
  'Arts & sport': ['Arts plastiques','Musique','Cinéma','Design','Architecture','Histoire de l\'art','STAPS','EPS','Sport'],
  'Méthodo & projets': ['Mémoire','Stage','Projet tutoré','Oral / grand oral','Méthodologie','Projet pro (PPP)','Concours','Tage Mage','TOEIC','Révisions bac','Partiels']
};
const FILIERES = {
  etudes: [
    ['fac', '🏛️', 'Fac (licence, master)', 'Notes par UE, CC + examen', ['Éco-gestion','Droit','Lettres / langues','Sciences','Psycho / socio','Histoire / géo','Info','STAPS','Santé (PASS / LAS)','AES']],
    ['prepa', '📐', 'Prépa (CPGE)', 'DS, colles, coefs concours', ['ECG (éco)','D1 / D2 (ENS éco)','MPSI / MP','PCSI / PC','BCPST','Hypokhâgne / khâgne']],
    ['bts', '🧰', 'BTS', 'Épreuves avec coefficients', ['Commerce / NDRC','MCO','Gestion PME','Compta (CG)','SIO (info)','Communication','Tourisme','Autre']],
    ['but', '🏢', 'BUT (IUT)', 'Compétences et ressources', ['GEA','TC','Info','GEII','Carrières juridiques','Autre']],
    ['ecole', '🎯', 'École (commerce, ingé…)', 'Matières à coefficients ou ECTS', ['Commerce','Ingénieur','Sciences po','Art / design','Autre']],
    ['autre', '✏️', 'Autre formation', 'Je règle tout moi-même', ['Autre']]],
  lycee: [
    ['seconde', '1️⃣', 'Seconde', 'Tronc commun', ['Générale','Pro']],
    ['premiere', '2️⃣', 'Première', 'Tronc commun + spés', ['Générale','Techno','Pro']],
    ['terminale', '3️⃣', 'Terminale', 'Bac en vue', ['Générale','Techno','Pro']]]
};
const TPL_SUBJ = {
  'fac|Éco-gestion': ['Microéconomie','Macroéconomie','Maths','Statistiques','Gestion','Comptabilité','Droit civil','Anglais','Informatique','Projet pro (PPP)'],
  'fac|Droit': ['Droit civil','Droit constitutionnel','Droit administratif','Droit pénal','Introduction au droit','Institutions','Histoire','Anglais'],
  'fac|Lettres / langues': ['Littérature','Linguistique','Anglais','Espagnol','Expression écrite','Culture générale','Méthodologie'],
  'fac|Sciences': ['Maths','Physique','Chimie','Biologie','Informatique','Anglais'],
  'fac|Psycho / socio': ['Psychologie','Sociologie','Statistiques','Anthropologie','Méthodologie','Anglais'],
  'fac|Histoire / géo': ['Histoire','Géographie','Géopolitique','Méthodologie','Anglais'],
  'fac|Info': ['Programmation','Algorithmique','Bases de données','Réseaux','Systèmes','Maths','Anglais'],
  'fac|STAPS': ['STAPS','Anatomie','Physiologie','Psychologie','Sociologie','Sport','Anglais'],
  'fac|Santé (PASS / LAS)': ['Anatomie','Physiologie','Biochimie','Biologie cellulaire','Biophysique','Chimie organique','Santé publique'],
  'fac|AES': ['Économie','Gestion','Droit civil','Droit administratif','Sociologie','Comptabilité','Anglais'],
  'prepa|ECG (éco)': ['Maths','Histoire économique','Géopolitique','Culture générale','Anglais','Espagnol','Économie'],
  'prepa|D1 / D2 (ENS éco)': ['Microéconomie','Macroéconomie','Maths','Statistiques','Droit civil','Gestion','Anglais','Culture générale'],
  'prepa|MPSI / MP': ['Maths','Physique','Sciences de l\'ingénieur','Informatique','Français','Anglais'],
  'prepa|PCSI / PC': ['Maths','Physique','Chimie','Sciences de l\'ingénieur','Informatique','Français','Anglais'],
  'prepa|BCPST': ['Maths','Physique','Chimie','Biologie','Géologie','Informatique','Français','Anglais'],
  'prepa|Hypokhâgne / khâgne': ['Français','Philosophie','Histoire','Géographie','Anglais','Latin'],
  'bts|Compta (CG)': ['Comptabilité','Finance','Droit des affaires','Économie','Management','Bureautique / Excel','Anglais'],
  'bts|SIO (info)': ['Programmation','Réseaux','Bases de données','Maths','Droit des affaires','Anglais'],
  'but|GEA': ['Comptabilité','Gestion','Finance','RH','Droit des affaires','Économie','Anglais','Projet tutoré'],
  'but|TC': ['Marketing','Gestion','Économie','Droit des affaires','Communication','Anglais','Espagnol'],
  'lycee|Générale': ['Français','Philosophie','Maths','Histoire-géo','Anglais','Espagnol','SES','SVT','Physique-chimie','EMC'],
  'lycee|Techno': ['Français','Philosophie','Maths','Histoire-géo','Anglais','Gestion','Management','Économie'],
  'lycee|Pro': ['Français','Maths','Histoire-géo','Anglais','Économie','Gestion']
};

/* ----- moteur de notes : un arbre de blocs ----- */
// bloc : {id, name, type:'avg'|'best'|'bonus'|'grade', coef, kids:[], note, max, drop}
const nid = () => 'n' + Math.random().toString(36).slice(2, 8);
function nVal(n){
  if(!n) return null;
  if(n.type === 'grade') return (n.note === null || n.note === undefined || n.note === '') ? null : +n.note / (+n.max || 20) * 20;
  const K = (n.kids || []).filter(k => k.type !== 'bonus');
  let vals = K.map(k => ({ v: nVal(k), c: +k.coef || 0 })).filter(x => x.v !== null && x.c > 0);
  if(n.type === 'best'){ const v = K.map(nVal).filter(x => x !== null); return v.length ? Math.max(...v) : null; }
  if(n.drop && vals.length > 1){ const lo = vals.reduce((a, b) => b.v < a.v ? b : a); vals = vals.filter(x => x !== lo); }
  const c = vals.reduce((s, x) => s + x.c, 0);
  let avg = c ? vals.reduce((s, x) => s + x.v * x.c, 0) / c : null;
  if(n.type === 'bonus') return avg;
  const B = (n.kids || []).filter(k => k.type === 'bonus').map(k => { const v = nVal(k); return v !== null && v > 10 ? (v - 10) * (+k.coef || 0) : 0; }).reduce((a, b) => a + b, 0);
  if(avg !== null && B) avg = Math.min(20, avg + B);
  return avg;
}
const f2 = v => v === null || v === undefined || isNaN(v) ? '–' : (Math.round(v * 100) / 100).toString().replace('.', ',');
function nFind(root, id, parent = null){ if(root.id === id) return { n: root, p: parent }; for(const k of root.kids || []){ const r = nFind(k, id, root); if(r) return r; } return null; }
function nStrip(n){ const c = { ...n, kids: (n.kids || []).map(nStrip) }; if(c.type === 'grade') c.note = null; return c; }
function nTemplate(fil, subjects){
  const subj = (name, i) => {
    if(fil === 'fac' || fil === 'but') return { id: nid(), name, type: 'best', coef: 3, kids: [
      { id: nid(), name: '50 % CC + 50 % examen', type: 'avg', coef: 1, kids: [ { id: nid(), name: 'Contrôle continu', type: 'avg', coef: 1, kids: [] }, { id: nid(), name: 'Examen final', type: 'grade', coef: 1, note: null, max: 20 } ] },
      { id: nid(), name: 'Examen final seul', type: 'avg', coef: 1, kids: [ { id: nid(), name: 'Examen final (même note)', type: 'grade', coef: 1, note: null, max: 20, link: true } ] } ] };
    if(fil === 'prepa') return { id: nid(), name, type: 'avg', coef: 1, kids: [ { id: nid(), name: 'DS', type: 'avg', coef: 3, kids: [] }, { id: nid(), name: 'Colles', type: 'avg', coef: 1, kids: [] } ] };
    return { id: nid(), name, type: 'avg', coef: 1, kids: [] };
  };
  const root = { id: 'root', name: fil === 'fac' || fil === 'but' ? 'Semestre' : fil === 'prepa' ? 'Moyenne générale' : 'Moyenne générale', type: 'avg', coef: 1, kids: subjects.map(subj) };
  return root;
}
/* note « Examen final seul » = même note que l'examen du 50/50 (règle « meilleure des deux » de la fac) */
function nSyncLinks(n){ (n.kids || []).forEach(nSyncLinks); if(n.type === 'best' && n.kids.length === 2){ const a = n.kids[0], b = n.kids[1]; const ex = (a.kids || []).find(k => k.type === 'grade'); const lk = (b.kids || []).find(k => k.link); if(ex && lk){ lk.note = ex.note; lk.max = ex.max; } } }

/* ---------- MOODLE : un favori lit tes notes sur Moodle (connecté) et les envoie au QG ---------- */
// Le favori tourne SUR Moodle (avec ta connexion), lit le carnet de notes de chaque cours,
// puis ouvre le QG avec les notes dans l'adresse (#moodle=…, jamais envoyée à un serveur).
const MD_BM = "javascript:(async()=>{try{if(!window.M||!M.cfg){alert('Ouvre ton Moodle (connecté), puis touche ce favori.');return}"
  + "const P=s=>new DOMParser().parseFromString(s,'text/html'),C=e=>{if(!e)return'';const c=e.cloneNode(true);c.querySelectorAll('.dropdown,.action-menu,.dropdown-menu,button,.sr-only,.visually-hidden,.accesshide').forEach(x=>x.remove());return c.textContent.replace(/\\s+/g,' ').trim()};"
  + "const d=P(await(await fetch('/grade/report/overview/index.php')).text());const seen={},out=[];"
  + "const L=[...d.querySelectorAll('table a')].map(a=>({n:a.textContent.trim(),id:((a.getAttribute('href')||'').match(/[?&]id=(\\d+)/)||[])[1]})).filter(c=>c.id);"
  + "for(const c of L){if(seen[c.id])continue;seen[c.id]=1;const t=P(await(await fetch('/grade/report/user/index.php?id='+c.id)).text());const it=[];"
  + "t.querySelectorAll('table.user-grade tr').forEach(r=>{const th=r.querySelector('th');const g=C(r.querySelector('td.column-grade'));if(!th||!g||g==='-')return;"
  + "const n=C(th.querySelector('.rowtitle,.gradeitemheader'))||C(th);const tot=/courseitem|categoryitem|level1 /.test(th.className)||/^total/i.test(n);"
  + "it.push([n.slice(0,80),g.slice(0,20),C(r.querySelector('td.column-range')).slice(0,20),tot?1:0])});if(it.length)out.push({c:c.n.slice(0,90),id:c.id,i:it})}"
  + "location.href='https://kiroscry.github.io/qg/#moodle='+encodeURIComponent(JSON.stringify({s:location.origin,t:Date.now(),c:out}))}catch(e){alert('Souci : '+e.message)}})()";

const PR_BM = "javascript:(()=>{try{const L=[...document.querySelectorAll('[role=treeitem]')].filter(i=>i.querySelector('.note-devoir'));if(!L.length){alert('Sur Pronote, ouvre Notes › Mes notes (par ordre chronologique), choisis la période, puis touche ce favori.');return}"
  + "const T=e=>e?e.textContent.replace(/\\s+/g,' ').trim():'',by={};L.forEach(i=>{const t=i.querySelector('.titre-principal'),s=T(t&&t.querySelector('.ie_ellipsis'))||'Matière',dv=T(t).slice(s.length).trim(),d=T(i.querySelector('time')),n=T(i.querySelector('.note-devoir')),m=n.match(/\\/\\s*(\\d+(?:[.,]\\d+)?)/);"
  + "(by[s]=by[s]||[]).push([(dv||'Note')+' ('+d+')',n.split('/')[0].trim(),'0–'+(m?m[1].replace(',','.'):'20'),0])});"
  + "const cl=(document.body.innerText.match(/Espace [ÉE]l[èe]ves - [^\\n(]*\\(([^)]{1,20})\\)/)||[])[1]||'',per=T(document.querySelector('[role=combobox]')).slice(0,30);"
  + "location.href='https://kiroscry.github.io/qg/#moodle='+encodeURIComponent(JSON.stringify({src:'pronote',s:location.hostname,cls:cl,per:per,t:Date.now(),c:Object.keys(by).map(k=>({c:k,id:'p-'+k.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g,'-').slice(0,30),i:by[k]}))}))}catch(e){alert('Souci : '+e.message)}})()";
function mdNum(s){ const m = String(s || '').replace(/\s/g, '').replace(',', '.').match(/^-?\d+(\.\d+)?/); return m ? +m[0] : null; }
function mdMax(range){ const p = String(range || '').replace(/\s/g, '').split(/[–—-]/); const v = mdNum(p[p.length - 1]); return v && v > 0 ? v : 20; }
const mdNorm = s => normS(s).replace(/\b(l[123]|td|cm|groupe|grp|semestre|s[12]|eg|dspeg|licence|\d{4}(\/\d{2,4})?)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
function mdMatch(course, subjects){
  const c = mdNorm(course); let best = null, bs = 0;
  subjects.forEach(s => { const n = mdNorm(s.name); if(!n) return;
    const words = n.split(' ').filter(w => w.length > 3), hit = words.filter(w => c.includes(w)).length;
    const sc = c.includes(n) ? 10 + n.length : words.length ? hit / words.length : 0;
    if(sc > bs && (sc >= 10 || sc >= 0.6)){ bs = sc; best = s; } });
  return best;
}
// la case où ranger les notes d'une matière : son « Contrôle continu » s'il existe, sinon la matière
function mdTarget(subj){
  const find = n => { for(const k of n.kids || []){ if(k.type !== 'grade' && /contr[oô]le continu|^cc$|colles|devoirs/i.test(k.name)) return k; const r = find(k); if(r) return r; } return null; };
  return find(subj) || (subj.type === 'avg' ? subj : (subj.kids = subj.kids || [], subj.kids.find(k => k.id === subj.id + '-md') || (subj.kids.push({ id: subj.id + '-md', name: 'Notes Moodle', type: 'avg', coef: 1, kids: [] }), subj.kids[subj.kids.length - 1])));
}
function moodleGuide(which){
  const src = which || lsGet('qg.mdSrc', '');
  if(!src) return sheet('<h3>📥 Importer mes notes</h3><p>Tes notes sont où ?</p><button class="lg-opt" data-src="moodle">🎓 Moodle<small>la fac, certaines écoles</small></button><button class="lg-opt" data-src="pronote">📗 Pronote<small>collège, lycée, BTS, prépa</small></button><button class="lg-cancel">Fermer</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove(); d.querySelectorAll('[data-src]').forEach(b => b.onclick = () => { d.remove(); lsSet('qg.mdSrc', b.dataset.src); moodleGuide(b.dataset.src); }); });
  const PR = src === 'pronote', BM = PR ? PR_BM : MD_BM, href = BM.replace(/"/g, '&quot;'), nm = PR ? 'Pronote' : 'Moodle', where = PR ? 'Pronote dans ton navigateur, ouvre Notes › Mes notes (par ordre chronologique)' : 'ton Moodle (connecté)';
  sheet('<h3>📥 Mes notes ' + nm + ' dans le QG</h3>'
    + '<p>Un « favori magique » lit tes notes sur ' + nm + ' (là où tu es déjà connecté) et les envoie ici. Ton mot de passe ne passe jamais par le QG.' + (PR ? ' Marche aussi si tu passes par l\'ENT.' : '') + '</p>'
    + '<div class="md-steps"><b>Sur ordi</b><ol><li>Glisse ce bouton dans ta barre de favoris : <a class="md-bm" href="' + href + '" onclick="event.preventDefault();return false">📥 Notes → QG</a></li><li>Ouvre ' + where + '.</li><li>Touche le favori « 📥 Notes → QG ». Le QG s\'ouvre avec tes notes.</li></ol>'
    + '<b>Sur téléphone</b><ol><li>Copie le code avec le bouton ci-dessous.</li><li>Ajoute n\'importe quelle page en favori, puis modifie ce favori : nom « Notes QG », adresse = colle le code.</li><li>Ouvre ' + where + ', tape « Notes QG » dans la barre d\'adresse et touche le favori.</li></ol></div>'
    + '<button class="gg-go" id="mdCp">📋 Copier le code du favori</button><button class="lg-opt" id="mdOther">' + (PR ? '🎓 Plutôt Moodle' : '📗 Plutôt Pronote') + '</button><button class="lg-cancel">Fermer</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove();
    d.querySelector('#mdOther').onclick = () => { d.remove(); const o = PR ? 'moodle' : 'pronote'; lsSet('qg.mdSrc', o); moodleGuide(o); };
    d.querySelector('#mdCp').onclick = async () => { try{ await navigator.clipboard.writeText(BM); lgToast('Code copié 👌'); }catch(e){ prompt('Copie ce code :', BM); } };
  });
}
async function moodleImport(raw){
  let data; try{ data = JSON.parse(raw); }catch(e){ return lgToast('Données Moodle illisibles'); }
  const courses = (data.c || []).map(c => ({ ...c, i: (c.i || []).filter(x => !x[3] && mdNum(x[1]) !== null) })).filter(c => c.i.length);
  if(!courses.length) return sheet('<h3>📥 Moodle</h3><p>Aucune note trouvée sur ton Moodle pour l\'instant (les cours sans note sont ignorés).</p><button class="lg-cancel">OK</button>', d => d.querySelector('.lg-cancel').onclick = () => d.remove());
  let tree = await notesLoad();
  if(!tree){ const P = window.QG_P; tree = nTemplate((P && P.raw.fil) || 'autre', P ? P.raw.cats.filter(c => c.work).map(c => c.name) : []); }
  const db = await window.claude.use('db'); let mem = {}; try{ const r = await db.doc('meta/moodle').get(); mem = r.exists ? ((typeof r.data === 'function' ? r.data() : r.data).map || {}) : {}; }catch(e){}
  const subs = tree.kids || [];
  const opts = cur => '<option value="skip"' + (cur === 'skip' ? ' selected' : '') + '>Ignorer</option>' + subs.map(s => '<option value="' + s.id + '"' + (cur === s.id ? ' selected' : '') + '>' + escH(s.name) + '</option>').join('') + '<option value="new"' + (cur === 'new' ? ' selected' : '') + '>➕ Nouvelle matière</option>';
  const SRC = data.src === 'pronote' ? 'Pronote' : 'Moodle', CLS = data.cls ? (data.s ? String(data.s).split('.')[0].slice(0, 12) + ' · ' : '') + data.cls : '';
  sheet('<h3>📥 ' + courses.reduce((a, c) => a + c.i.length, 0) + ' notes trouvées sur ' + SRC + (data.per ? ' (' + escH(data.per) + ')' : '') + '</h3><p>Choisis dans quelle matière ranger chaque cours. Le QG s\'en souviendra la prochaine fois.</p>'
    + '<div class="md-list">' + courses.map(c => { const m = mem[c.id] || ((mdMatch(c.c, subs) || {}).id) || 'skip';
      return '<div class="md-c"><b>' + escH(c.c) + '</b><small>' + c.i.length + ' note' + (c.i.length > 1 ? 's' : '') + ' : ' + escH(c.i.slice(0, 3).map(x => x[0] + ' ' + x[1]).join(' · ')) + (c.i.length > 3 ? '…' : '') + '</small><select data-c="' + c.id + '">' + opts(m) + '</select></div>'; }).join('') + '</div>'
    + (CLS ? '<label class="cl-sh"><input type="checkbox" id="mdCls" checked> 🎓 Me comparer à ma classe (' + escH(CLS) + ') : ma moyenne est visible par ceux de la classe qui partagent aussi la leur</label>' : '')
    + '<button class="gg-go" id="mdGo">Importer</button><button class="lg-cancel">Annuler</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove();
    d.querySelector('#mdGo').onclick = async () => {
      const wantCls = CLS && d.querySelector('#mdCls') && d.querySelector('#mdCls').checked;
      let n = 0, upd = 0; const map = {};
      d.querySelectorAll('select[data-c]').forEach(s => map[s.dataset.c] = s.value);
      for(const c of courses){ let to = map[c.id]; if(!to || to === 'skip') continue;
        let S = to === 'new' ? null : subs.find(s => s.id === to);
        if(!S){ S = nTemplate((window.QG_P && QG_P.raw.fil) || 'autre', [c.c.replace(/\s*[-–(].*$/, '').slice(0, 40) || c.c.slice(0, 40)]).kids[0]; tree.kids.push(S); map[c.id] = S.id; }
        const T = mdTarget(S); T.kids = T.kids || []; const cnt = {};
        c.i.forEach(([name, g, range]) => { const k = normS(name) || 'note'; cnt[k] = (cnt[k] || 0) + 1; const id = 'md' + c.id + '-' + k.replace(/[^a-z0-9]/g, '').slice(0, 24) + '-' + cnt[k];
          const note = mdNum(g), max = mdMax(range), ex = nFind(tree, id);
          if(ex){ if(ex.n.note !== note || ex.n.max !== max){ ex.n.note = note; ex.n.max = max; upd++; } }
          else { T.kids.push({ id, name: name.slice(0, 60), type: 'grade', coef: 1, note, max, src: 'moodle' }); n++; } });
      }
      if(wantCls){ try{ const v = nVal(tree); await sb.from('qg_league').update({ classe: CLS, share_moy: true, moy: v == null ? null : Math.round(v * 100) / 100 }).eq('owner', await uid()); if(LG.me){ LG.me.classe = CLS; LG.me.share_moy = true; } }catch(e){} }
      await notesSave(tree); try{ await db.doc('meta/moodle').set({ map: { ...mem, ...map }, site: data.s || '', at: Date.now() }); }catch(e){}
      d.remove(); lgToast('📥 ' + n + ' note' + (n > 1 ? 's' : '') + ' ajoutée' + (n > 1 ? 's' : '') + (upd ? ', ' + upd + ' mise' + (upd > 1 ? 's' : '') + ' à jour' : ''));
      const old = document.getElementById('qgNotes'); if(old) old.remove(); notesOpen();
    };
  });
}
window.QG_moodle = moodleGuide;
function moodleInbox(){
  let raw = null; try{ raw = sessionStorage.getItem('qg.mdIn'); }catch(e){}
  if(!raw) return;
  let n = 0; const t = setInterval(() => { if(++n > 60){ clearInterval(t); return; }
    if(document.querySelector('#qgOnb,#qgTour,#qgLogin,#qgPw,#qgNP,.lg-sheet,#qgInst')) return;
    clearInterval(t); try{ sessionStorage.removeItem('qg.mdIn'); }catch(e){} const h = document.getElementById('qgHub'); if(h) h.remove(); moodleImport(raw); }, 1000);
}

const gx = (owner, m, f) => { const r = owner ? LG.rows.find(x => x.owner === owner) : (LG.me || {}); const sx = (r && r.sexe) || (!owner && window.QG_P && QG_P.sexe); return sx === 'f' ? f : m; };
/* ---------- VILLES DES AUTRES + TROC + MA CLASSE ---------- */
const CTY = () => window.QG_city || null;
const kOf = o => typeof o === 'string' ? o : (o && (o.k || o.t)) || '';
function cityItem(id){ const C = CTY(); const it = C && C.V95()[id]; return it || { id, ic: '❔', n: id.split(':')[1] || id, r: 'com' }; }
const rarC = r => { const C = CTY(); const R = C && C.RAR()[r]; return R ? R.c : '#AEB6D4'; };
// ce que les autres voient de ta ville (publié dans la ligue)
function citySnap(){
  const C = CTY(); if(!C) return null; let B; try{ B = C.bld(); }catch(e){ return null; } if(!B) return null;
  const I = B.inv || {}, L = B.lots || {};
  const iv = {}; const addIv = id => { iv[id] = (iv[id] || 0) + 1; };
  (I.floors || []).forEach(f => addIv('floor:' + f.t)); (I.deco || []).forEach(d => addIv('deco:' + kOf(d)));
  ['roof', 'res', 'city'].forEach(k => (I[k] || []).forEach(x => addIv(k + ':' + kOf(x)))); (I.sp || []).forEach(x => addIv('sp:' + kOf(x)));
  return { f: (B.floors || []).slice(0, 40).map(f => [f.t, (f.res || []).filter(Boolean).map(kOf).slice(0, 8)]), r: (B.roof || []).map(kOf).slice(0, 12), c: (B.city || []).map(kOf).slice(0, 6),
    g: [...(B.gnd || []), ...(L.L || []), ...(L.R || []), ...(B.sp || [])].map(kOf).filter(Boolean).slice(0, 24), s: (B.sky || []).map(kOf).slice(0, 10), iv,
    // le plan exact, pour que les autres voient la même chose que toi
    b: { floors: (B.floors || []).slice(0, 80).map(f => ({ t: f.t, c: f.c, d: f.d || {}, res: f.res || [] })), roof: B.roof || [], city: B.city || [], lots: { L: L.L || [], R: L.R || [] }, gnd: (B.gnd || []).map(o => ({ k: o.k, x: o.x })), sky: (B.sky || []).map(o => ({ k: o.k, x: o.x, y: o.y })) } };
}
/* --- inventaire : retirer / donner un objet --- */
function invTake(B, id){
  const C = CTY(); const I = C.inv(B); const [kind, k] = id.split(':');
  const arr = kind === 'floor' ? I.floors : kind === 'deco' ? I.deco : I[kind]; if(!arr) return false;
  const i = arr.findIndex(x => kind === 'floor' ? x.t === k : kOf(x) === k); if(i < 0) return false; arr.splice(i, 1); return true;
}
function invGive(B, id){ const C = CTY(); C.inv(B); B.got = B.got || {}; const it = C.V95()[id]; if(!it) return false; try{ C.give(B, it); return true; }catch(e){ return false; } }
function myInv(){ const s = citySnap(); return s ? s.iv : {}; }
/* --- les trocs --- */
let TR = [];
async function trLoad(){ try{ const u = await uid(); const { data } = await sb.from('qg_trades').select('*').or('a.eq.' + u + ',b.eq.' + u).order('created_at', { ascending: false }).limit(40); if(data) TR = data; }catch(e){} return TR; }
// côté proposeur : récupère ce qu'on lui doit (troc accepté) ou rend ses objets (refusé / annulé)
async function trSettle(){
  const C = CTY(); if(!C) return; const u = await uid(); await trLoad();
  const todo = TR.filter(t => t.a === u && !t.a_applied && ['accepted', 'declined', 'cancelled'].includes(t.status)); if(!todo.length) return;
  const B = JSON.parse(JSON.stringify(C.bld())); let msgs = [];
  for(const t of todo){
    const { data, error } = await sb.from('qg_trades').update({ a_applied: true }).eq('id', t.id).eq('a_applied', false).select(); if(error || !data || !data.length) continue;
    const list = t.status === 'accepted' ? (t.want || []) : (t.give || []); list.forEach(id => invGive(B, id));
    msgs.push(t.status === 'accepted' ? '🤝 Troc accepté par ' + t.b_name + ' : c\'est dans ton inventaire' : '↩️ Troc ' + (t.status === 'declined' ? 'refusé par ' + t.b_name : 'annulé') + ' : tes objets sont revenus');
  }
  if(msgs.length){ C.put(B); lgToast(msgs[0]); }
}
function itemsPick(title, inv, sel, done){
  const ids = Object.keys(inv || {}).sort((a, b) => cityItem(a).n.localeCompare(cityItem(b).n));
  sheet('<h3>' + title + '</h3>' + (ids.length ? '<div class="tr-grid">' + ids.map(id => { const it = cityItem(id), n = inv[id], s = sel[id] || 0;
    return '<button class="tr-it' + (s ? ' on' : '') + '" data-id="' + id + '" style="--r:' + rarC(it.r) + '"><span>' + escH(it.ic) + '</span><small>' + escH(it.n) + '</small>' + (n > 1 || s ? '<em>' + (s ? s + '/' : '×') + n + '</em>' : '') + '</button>'; }).join('') + '</div>' : '<p class="lg-empty">Rien en stock à échanger.</p>')
    + '<button class="gg-go" id="trOk">OK</button>', d => {
    d.querySelectorAll('[data-id]').forEach(b => b.onclick = () => { const id = b.dataset.id; sel[id] = ((sel[id] || 0) + 1) % ((inv[id] || 1) + 1); if(!sel[id]) delete sel[id]; const it = cityItem(id), n = inv[id], s = sel[id] || 0; b.classList.toggle('on', !!s); const e = b.querySelector('em'); if(e) e.textContent = s ? s + '/' + n : '×' + n; else if(s) b.insertAdjacentHTML('beforeend', '<em>' + s + '/' + n + '</em>'); });
    d.querySelector('#trOk').onclick = () => { d.remove(); done(); };
  });
}
const flat = sel => Object.entries(sel).flatMap(([id, n]) => Array(n).fill(id));
const listTxt = L => { const c = {}; L.forEach(id => c[id] = (c[id] || 0) + 1); return Object.entries(c).map(([id, n]) => cityItem(id).ic + ' ' + cityItem(id).n + (n > 1 ? ' ×' + n : '')).join(', ') || 'rien'; };
function tradeNew(row){
  const give = {}, want = {};
  const draw = () => sheet('<h3>🔁 Troc avec ' + escH(row.name) + '</h3><p>Tes objets partent en dépôt dès l\'envoi. ' + gx(row.owner, 'S\'il', 'Si elle') + ' refuse, ils te reviennent.</p>'
    + '<div class="tr-side"><b>Tu donnes</b><p>' + escH(listTxt(flat(give))) + '</p><button class="lg-opt" id="trG">Choisir dans mon inventaire</button></div>'
    + '<div class="tr-side"><b>Tu veux</b><p>' + escH(listTxt(flat(want))) + '</p><button class="lg-opt" id="trW">Choisir chez ' + escH(row.name) + '</button></div>'
    + '<button class="gg-go" id="trSend">Envoyer la proposition</button><button class="lg-cancel">Annuler</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove();
    d.querySelector('#trG').onclick = () => { d.remove(); itemsPick('Tu donnes…', myInv(), give, draw); };
    d.querySelector('#trW').onclick = () => { d.remove(); itemsPick('Tu veux…', (row.ville || {}).iv || {}, want, draw); };
    d.querySelector('#trSend').onclick = async () => {
      const G = flat(give), W = flat(want); if(!G.length && !W.length) return lgToast('Choisis au moins un objet');
      const C = CTY(); if(!C) return lgToast('Ouvre une fois ta ville avant');
      const B = JSON.parse(JSON.stringify(C.bld())); for(const id of G) if(!invTake(B, id)) return lgToast('Tu n\'as plus : ' + cityItem(id).n);
      const me = LG.me || {}; d.querySelector('#trSend').disabled = true;
      const { data, error } = await sb.from('qg_trades').insert({ a: await uid(), b: row.owner, a_name: me.name || LG.myName || '?', b_name: row.name, give: G, want: W, status: 'pending' }).select().single();
      if(error) { d.querySelector('#trSend').disabled = false; return lgToast('Pas envoyé : ' + error.message); }
      C.put(B); d.remove(); lgToast('📦 Proposition envoyée à ' + row.name);
      lgFn({ action: 'notify', kind: 'trade', id: data.id, text: gx(null, 'Il', 'Elle') + ' donne ' + listTxt(G) + ' contre ' + listTxt(W) }).catch(() => {});
    };
  });
  draw();
}
async function tradeAnswer(t, ok){
  const C = CTY(); if(!C) return lgToast('Ouvre une fois ta ville avant');
  if(ok){ const B = JSON.parse(JSON.stringify(C.bld())); for(const id of t.want || []) if(!invTake(B, id)) return lgToast('Tu n\'as plus : ' + cityItem(id).n + ' (il faut l\'avoir en stock, pas posé)');
    const { data, error } = await sb.from('qg_trades').update({ status: 'accepted', b_applied: true, done_at: new Date().toISOString() }).eq('id', t.id).eq('status', 'pending').select();
    if(error || !data || !data.length) return lgToast('Ce troc n\'est plus disponible');
    (t.give || []).forEach(id => invGive(B, id)); C.put(B); lgToast('🤝 Marché conclu ! Va poser tes nouveaux objets');
  } else { const { error } = await sb.from('qg_trades').update({ status: 'declined', done_at: new Date().toISOString() }).eq('id', t.id).eq('status', 'pending'); if(error) return lgToast('Souci : ' + error.message); lgToast('🙅 Troc refusé'); }
  lgFn({ action: 'notify', kind: 'trade_ans', id: t.id }).catch(() => {});
}
async function villesOpen(focus){
  await Promise.all([lgLoad(), trLoad()]); const u = await uid();
  const others = LG.rows.filter(r => r.owner !== u && r.ville && (r.ville.f || []).length);
  const pin = TR.filter(t => t.b === u && t.status === 'pending'), pout = TR.filter(t => t.a === u && t.status === 'pending');
  const d = sheet('<h3>🏙️ Les villes</h3>'
    + (pin.length ? '<p class="qch-h">📦 Trocs reçus</p>' + pin.map(t => '<div class="tr-card"><b>' + escH(t.a_name) + ' te propose</b><p>' + gx(t.a, 'Il', 'Elle') + ' donne : ' + escH(listTxt(t.give || [])) + '<br>Contre : ' + escH(listTxt(t.want || [])) + '</p><div class="qch-btns"><button class="qch-no" data-tno="' + t.id + '">🙅 Refuser</button><button class="qch-yes" data-tok="' + t.id + '">🤝 Accepter</button></div></div>').join('') : '')
    + (pout.length ? '<p class="qch-h">⏳ Tes propositions</p>' + pout.map(t => '<div class="tr-card"><b>À ' + escH(t.b_name) + '</b><p>' + escH(listTxt(t.give || [])) + ' contre ' + escH(listTxt(t.want || [])) + '</p><button class="lg-cancel" data-tcx="' + t.id + '">Annuler</button></div>').join('') : '')
    + '<p class="qch-h">Les villes de tes potes</p>' + (others.length ? '<div class="cv-list">' + others.map(r => '<button class="cv-row" data-city="' + r.owner + '"><span class="lg-av">' + avOf(r) + '</span><div><b>' + escH(r.name) + '</b><small>' + r.ville.f.length + ' étage' + (r.ville.f.length > 1 ? 's' : '') + ' · ' + Object.values(r.ville.iv || {}).reduce((a, b) => a + b, 0) + ' objet(s) à échanger</small></div><em>›</em></button>').join('') + '</div>' : '<p class="lg-empty">Personne n\'a encore de ville visible. Ça arrive dès qu\'ils ouvrent le QG.</p>')
    + '<button class="lg-cancel">Fermer</button>', dd => {
    dd.querySelector('.lg-cancel:not([data-tcx])').onclick = () => dd.remove();
    dd.querySelectorAll('[data-city]').forEach(b => b.onclick = () => { dd.remove(); cityView(LG.rows.find(r => r.owner === b.dataset.city)); });
    dd.querySelectorAll('[data-tok],[data-tno]').forEach(b => b.onclick = async () => { b.disabled = true; const id = +(b.dataset.tok || b.dataset.tno); await tradeAnswer(TR.find(t => t.id === id), !!b.dataset.tok); dd.remove(); villesOpen(); });
    dd.querySelectorAll('[data-tcx]').forEach(b => b.onclick = async () => { b.disabled = true; await sb.from('qg_trades').update({ status: 'cancelled' }).eq('id', +b.dataset.tcx).eq('status', 'pending'); await trSettle(); dd.remove(); villesOpen(); });
  });
  if(focus){ const r = LG.rows.find(x => x.owner === focus); if(r){ d.remove(); cityView(r); } }
}
function cityView(r){
  if(!r) return; const v = r.ville || {}, F = v.f || [], hab = F.reduce((a, f) => a + (f[1] || []).length, 0);
  let svg = ''; if(F.length && window.QG_cityDraw) try{ svg = QG_cityDraw(v, r.name); }catch(e){ console.warn('ville', e); }
  const old = document.getElementById('qgCity'); if(old) old.remove();
  const d = document.createElement('div'); d.id = 'qgCity';
  d.innerHTML = '<div class="ct-h"><button class="ct-b" id="ctBack">‹ Retour</button><button class="ct-b" data-home title="Revenir à l\'accueil du QG">🏠 Accueil</button><div><b>' + avOf(r) + ' La ville de ' + escH(r.name) + '</b><small>' + F.length + ' étage' + (F.length > 1 ? 's' : '') + ' · ' + hab + ' habitant' + (hab > 1 ? 's' : '') + '</small></div>'
    + (svg ? '<button class="ct-b" id="ctZ">🔍 Zoomer</button>' : '') + '<button class="ct-b ct-tr" id="cvTr">🔁 Troc</button></div>'
    + '<div class="ct-s">' + (svg || '<p class="lg-empty">Pas encore de ville. Il faut bosser pour construire, eh oui.</p>') + '</div>';
  document.body.appendChild(d);
  const st = d.querySelector('.ct-s'), z = d.querySelector('#ctZ');
  const mid = () => { st.scrollLeft = (st.scrollWidth - st.clientWidth) / 2; st.scrollTop = st.scrollHeight; }; mid();
  if(z) z.onclick = () => { const on = st.classList.toggle('zoom'); z.textContent = on ? '🏙️ Tout voir' : '🔍 Zoomer'; mid(); };
  d.querySelector('#ctBack').onclick = () => { d.remove(); villesOpen(); };
  d.querySelector('#cvTr').onclick = () => { d.remove(); tradeNew(r); };
}
window.QG_villes = villesOpen; window.QG_trSettle = () => trSettle(); window.QG_citySnap = citySnap;
/* --- MA CLASSE : comparer sa moyenne avec ceux qui la partagent --- */
async function classeOpen(){
  await lgLoad(); const me = LG.me || {}, u = await uid();
  const cl = me.classe || '', L = cl ? LG.rows.filter(r => r.classe === cl && r.share_moy && r.moy != null).sort((a, b) => b.moy - a.moy) : [];
  sheet('<h3>🎓 Ma classe</h3>'
    + (cl ? '<p>Classe : <b>' + escH(cl) + '</b>' + (me.share_moy ? '' : ' · ta moyenne n\'est pas partagée') + '</p>' + (L.length ? '<div class="lg-list">' + L.map((r, i) => '<div class="lg-row' + (r.owner === u ? ' me' : '') + '"><span class="lg-r">' + (i + 1) + '</span><span class="lg-av">' + avOf(r) + '</span><span class="lg-n">' + escH(r.name) + '</span><span class="lg-s">' + f2(+r.moy) + '</span></div>').join('') + '</div>' : '<p class="lg-empty">Personne n\'a encore partagé sa moyenne dans cette classe.</p>')
      : '<p>Mets le même nom de classe que tes potes (ex. « L2 EG TD15 » ou celui de Pronote) pour comparer vos moyennes. Seuls ceux qui partagent la leur apparaissent.</p>')
    + '<input id="clName" class="qo-search" placeholder="Nom de ta classe" value="' + escH(cl) + '"><label class="cl-sh"><input type="checkbox" id="clShare"' + (me.share_moy ? ' checked' : '') + '> Partager ma moyenne générale (de Mes notes)</label>'
    + '<button class="gg-go" id="clOk">Enregistrer</button><button class="lg-cancel">Fermer</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove();
    d.querySelector('#clOk').onclick = async () => { const classe = d.querySelector('#clName').value.trim().slice(0, 40) || null, share = d.querySelector('#clShare').checked;
      const t = await notesLoad(), moy = t ? nVal(t) : null;
      const { error } = await sb.from('qg_league').update({ classe, share_moy: share, moy: share && moy != null ? Math.round(moy * 100) / 100 : null }).eq('owner', u);
      if(error) return lgToast('Pas enregistré : ' + error.message); d.remove(); lgToast('🎓 C\'est noté'); classeOpen(); };
  });
}
window.QG_classe = classeOpen;
async function moyPush(tree){ try{ if(!LG.me || !LG.me.share_moy) return; const v = nVal(tree); await sb.from('qg_league').update({ moy: v == null ? null : Math.round(v * 100) / 100 }).eq('owner', await uid()); }catch(e){} }

/* ---------- AVATAR : emoji ou photo ---------- */
/* les photos sont dans qg_photos (lisible seulement connecté) ; chaque appareil garde une copie et ne retélécharge que celles qui ont changé */
const PH_K = 'u:photos', PH_RE = /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/;
let phC = lsGet(PH_K, {}) || {}, phBusy = null;
const phOf = o => { const p = o && phC[o]; return p && PH_RE.test(p.img || '') ? p.img : ''; };
const phV = o => (phC[o] || {}).v || 0;
const phImg = o => { const s = phOf(o); return s ? '<img class="av-ph" src="' + s + '" alt="" draggable="false">' : ''; };
const phSave = () => { lsSet(PH_K, phC); };
function phLoad(){
  return phBusy = phBusy || (async () => { try{
    const r = await sb.from('qg_photos').select('owner,v'); if(r.error || !r.data) return;
    const want = r.data.filter(x => phV(x.owner) !== +x.v).map(x => x.owner), gone = Object.keys(phC).filter(o => !r.data.some(x => x.owner === o));
    if(!want.length && !gone.length) return;
    if(want.length){ const q = await sb.from('qg_photos').select('owner,v,img').in('owner', want); if(q.error || !q.data) return; q.data.forEach(x => { phC[x.owner] = { v: +x.v, img: x.img }; }); }
    gone.forEach(o => delete phC[o]); phSave(); avRedraw();
  }catch(e){ console.warn('photos', e.message || e); } finally{ phBusy = null; } })();
}
function avRedraw(){ try{ lgBtn(); if(LG.open) lgDraw(); hubDraw(); lgCard(); }catch(e){ console.warn('avatar', e.message || e); } }
const avId = () => (LG.me && LG.me.owner) || (curSession && curSession.user && curSession.user.id) || '';
const avEmo = () => (LG.me && LG.me.avatar) || (window.QG_P && QG_P.avatar) || '';
const avMine = () => phImg(avId()) || (avEmo() ? '<span class="lg-emo">' + escH(avEmo()) + '</span>' : escH(((window.QG_P && QG_P.name) || LG.myName || '?')[0].toUpperCase()));
async function avSetPhoto(img){
  const u = await uid();
  if(img){ const v = Date.now(), { error } = await sb.from('qg_photos').upsert({ owner: u, v, img }); if(error) throw error; phC[u] = { v, img }; }
  else { const { error } = await sb.from('qg_photos').delete().eq('owner', u); if(error) throw error; delete phC[u]; }
  phSave();
}
async function avSetEmoji(e){
  const u = await uid(); if(!LG.me) await lgSync();
  const { error } = await sb.from('qg_league').update({ avatar: e }).eq('owner', u); if(error) throw error;
  if(LG.me) LG.me.avatar = e; const r = LG.rows.find(x => x.owner === u); if(r) r.avatar = e;
  if(phOf(u)) await avSetPhoto('');
  if(window.QG_P && QG_P.raw){ QG_P.avatar = e; QG_P.raw.avatar = e; await setDoc('meta/profile', QG_P.raw); }
}
const avOne = t => { t = String(t || '').trim(); if(!t) return ''; const L = window.Intl && Intl.Segmenter ? [...new Intl.Segmenter('fr', { granularity: 'grapheme' }).segment(t)].map(x => x.segment) : [...t]; return L.reverse().find(x => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(x)) || ''; };
function avatarOpen(after){
  const fail = e => lgToast(navigator.onLine === false ? 'Pas de connexion : ton avatar n\'a pas changé' : 'Pas enregistré : ' + (e && e.message || 'réessaie'));
  const ok = t => { lgToast(t); avRedraw(); if(after) after(); };
  sheet('<h3>Ton avatar</h3><p>C\'est ce que tes potes voient dans le classement, la course et les villes.</p><div class="av-now">' + avMine() + '</div>'
    + '<input type="file" accept="image/*" id="avF" hidden><button class="lg-opt av-pick" id="avP">' + (phOf(avId()) ? 'Changer la photo' : 'Choisir une photo') + '</button>'
    + (phOf(avId()) ? '<button class="lg-opt av-pick" id="avX">Enlever la photo</button>' : '')
    + '<p class="av-or">ou un emoji</p><div class="qo-av">' + AVATARS.map(a => '<button data-e="' + a + '"' + (!phOf(avId()) && avEmo() === a ? ' class="on"' : '') + '>' + a + '</button>').join('') + '</div>'
    + '<input class="av-in" id="avI" placeholder="Un autre emoji : tape-le ici" aria-label="Un autre emoji" autocomplete="off"><button class="lg-cancel">Fermer</button>', d => {
    const q = s => d.querySelector(s), run = async (f, t) => { if(d.dataset.busy) return; d.dataset.busy = '1'; try{ await f(); d.remove(); ok(t); }catch(e){ delete d.dataset.busy; fail(e); } };
    q('.lg-cancel').onclick = () => d.remove();
    q('#avP').onclick = () => q('#avF').click();
    q('#avF').onchange = e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; if(f) avCrop(f, img => run(() => avSetPhoto(img), 'Photo enregistrée')); };
    if(q('#avX')) q('#avX').onclick = () => run(() => avSetPhoto(''), 'Photo enlevée');
    d.querySelectorAll('[data-e]').forEach(b => b.onclick = () => run(() => avSetEmoji(b.dataset.e), 'Avatar enregistré'));
    q('#avI').oninput = e => { const x = avOne(e.target.value); if(x && !e.isComposing) run(() => avSetEmoji(x), 'Avatar enregistré'); };
  });
}
window.QG_avatar = avatarOpen;
/* recadrage : on glisse la photo, on zoome (curseur, molette ou deux doigts) */
function avCrop(file, done){
  const url = URL.createObjectURL(file), im = new Image();
  im.onerror = () => { URL.revokeObjectURL(url); lgToast('Cette image ne s\'ouvre pas ici. Essaie en JPG ou PNG.'); };
  im.onload = () => {
    const W = im.naturalWidth, H = im.naturalHeight, S = 260; if(!W || !H) return im.onerror();
    const base = S / Math.min(W, H); let z = 1, x = (S - W * base) / 2, y = (S - H * base) / 2;
    sheet('<h3>Cadre ta photo</h3><p>Glisse pour la placer, zoome si besoin.</p><div class="av-crop"><canvas width="' + S * 2 + '" height="' + S * 2 + '"></canvas></div><input type="range" class="av-z" min="1" max="4" step="0.01" value="1" aria-label="Zoom"><button class="lg-opt av-pick av-ok">Enregistrer</button><button class="lg-cancel">Annuler</button>', d => {
      const cv = d.querySelector('canvas'), c = cv.getContext('2d'), rg = d.querySelector('.av-z'), P = new Map(); let gap = 0;
      const paint = (ctx, k) => { ctx.imageSmoothingQuality = 'high'; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, S * k, S * k); ctx.drawImage(im, x * k, y * k, W * base * z * k, H * base * z * k); };
      const fix = () => { x = Math.min(0, Math.max(S - W * base * z, x)); y = Math.min(0, Math.max(S - H * base * z, y)); paint(c, 2); };
      const zoom = (n, cx = S / 2, cy = S / 2) => { n = Math.min(4, Math.max(1, n)); x = cx - (cx - x) * n / z; y = cy - (cy - y) * n / z; z = n; rg.value = z; fix(); };
      const at = e => { const r = cv.getBoundingClientRect(), k = S / r.width; return [(e.clientX - r.left) * k, (e.clientY - r.top) * k]; };
      const dist = () => { const [a, b] = [...P.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
      cv.onpointerdown = e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, at(e)); if(P.size === 2) gap = dist(); };
      cv.onpointermove = e => { const o = P.get(e.pointerId); if(!o) return; const n = at(e); P.set(e.pointerId, n);
        if(P.size === 1){ x += n[0] - o[0]; y += n[1] - o[1]; fix(); }
        else if(P.size === 2){ const g = dist(), [a, b] = [...P.values()]; if(gap) zoom(z * g / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = g; } };
      cv.onpointerup = cv.onpointercancel = e => { P.delete(e.pointerId); gap = 0; };
      cv.addEventListener('wheel', e => { e.preventDefault(); const p = at(e); zoom(z * Math.exp(-e.deltaY / 300), p[0], p[1]); }, { passive: false });
      rg.oninput = () => zoom(+rg.value);
      const bye = () => { d.remove(); URL.revokeObjectURL(url); };
      d.onclick = e => { if(e.target === d) bye(); };
      d.querySelector('.lg-cancel').onclick = bye;
      d.querySelector('.av-ok').onclick = () => { const o = document.createElement('canvas'); o.width = o.height = 192; paint(o.getContext('2d'), 192 / S); const img = o.toDataURL('image/jpeg', .84); bye(); done(img); };
      fix();
    });
  };
  im.src = url;
}
/* ---------- EXTRAS : paris, mois, pires, records, compte à rebours, widget, avatar, vocaux ---------- */
const mondayOf = (d = new Date()) => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return ymdL(x); };
const addD = (ymd, n) => { const x = new Date(ymd + 'T12:00:00'); x.setDate(x.getDate() + n); return ymdL(x); };
const sumDays = (days, from, to) => Object.entries(days || {}).reduce((s, [d, v]) => s + (d >= from && d <= to ? +v || 0 : 0), 0);
/* --- avatar qui évolue avec la ville --- */
const AV_TIERS = [[36, '👑', 'Légende'], [21, '💎', 'Diamant'], [11, '🔥', 'En feu'], [6, '⭐', 'Étoile'], [3, '🌱', 'Pousse']];
const avTier = r => { const n = r && r.ville && r.ville.f ? r.ville.f.length : 0; return AV_TIERS.find(t => n >= t[0]) || null; };
/* --- classement du mois et des pires --- */
function monthRows(){ const m = ymdL(new Date()).slice(0, 7); return LG.rows.map(r => ({ ...r, s: Object.entries(r.days || {}).reduce((a, [d, v]) => a + (d.startsWith(m) ? +v || 0 : 0), 0) })).sort((a, b) => b.s - a.s); }
const WORST = ['🛋️ Fusionné avec le canapé', '🐌 Escargot officiel', '😴 Hibernation', '🪦 Porté disparu', '🤡 Touriste de la ligue', '📵 Allergique au chrono'];
function rowsHtml(L, me, fmt){ return '<div class="lg-list">' + (L.length ? L.map((r, i) => '<div class="lg-row' + (me && r.owner === me.owner ? ' me' : '') + '"><span class="lg-r">' + (i + 1) + '</span><span class="lg-av">' + avOf(r) + '</span><span class="lg-n">' + escH(r.name) + (me && r.owner === me.owner ? ' (toi)' : '') + (fmt.sub ? ' <small>' + fmt.sub(r, i) + '</small>' : '') + '</span><span class="lg-s">' + fmt.v(r) + '</span></div>').join('') : '<p class="lg-empty">Personne pour l\'instant.</p>') + '</div>'; }
function tabMois(me){ const L = monthRows(), mn = new Date().toLocaleDateString('fr-FR', { month: 'long' }), end = new Date(); end.setMonth(end.getMonth() + 1, 1); end.setHours(0, 0, 0, 0); const left = Math.ceil((end - new Date()) / 864e5);
  return '<div class="lg-gap">📅 Saison de <b>' + mn + '</b> · fin dans ' + left + ' j. Le n°1 du mois gagne un coffre légendaire.</div>' + rowsHtml(L, me, { v: r => fhL(r.s), sub: (r, i) => i === 0 && r.s > 0 ? '👑' : '' }); }
function tabPires(me){ const mon = mondayOf(), L = LG.rows.map(r => ({ ...r, s: sumDays(r.days, mon, addD(mon, 6)) })).sort((a, b) => a.s - b.s);
  return '<div class="lg-gap">💀 Le classement de la honte : ceux qui ont le moins bossé cette semaine.</div>' + rowsHtml(L, me, { v: r => fhL(r.s), sub: (r, i) => i < WORST.length ? WORST[i] : '' }); }
/* --- paris de début de semaine --- */
const BET_H = [10, 15, 20, 25, 30, 40];
const betPrize = h => h >= 30 ? 'leg' : h >= 20 ? 'epic' : 'rare';
function tabParis(me){
  const mon = mondayOf(), dow = (new Date().getDay() + 6) % 7, mine = me && me.bet && me.bet.w === mon ? me.bet : null;
  const all = LG.rows.filter(r => r.bet && r.bet.w === mon);
  const prog = b => { const t = LG.rows.find(x => x.owner === b.on); const s = t ? sumDays(t.days, mon, addD(mon, 6)) : 0; return [s, Math.min(100, Math.round(s / (b.h * 3600) * 100))]; };
  return '<div class="lg-gap">🎲 Du lundi au mercredi, parie sur toi ou sur un pote : « il fera X h cette semaine ». Gagné = gros coffre (rare, épique dès 20 h, légendaire dès 30 h).</div>'
    + (mine ? '' : dow <= 2 ? '<button class="gg-go" id="betNew">🎲 Faire mon pari de la semaine</button>' : '<p class="lg-empty">Les paris sont fermés (lundi → mercredi). Rendez-vous lundi.</p>')
    + '<div class="lg-list">' + (all.length ? all.map(r => { const b = r.bet, [s, p] = prog(b); return '<div class="bet-c"><b>' + escH(r.name) + '</b> parie que <b>' + (b.on === r.owner ? (r.sexe === 'f' ? 'elle' : 'il') : escH(nameOf(b.on))) + '</b> fera <b>' + b.h + ' h</b><div class="qch-bar"><s style="width:' + p + '%"></s></div><small>' + fhL(s) + ' / ' + b.h + ' h</small></div>'; }).join('') : '<p class="lg-empty">Aucun pari cette semaine.</p>') + '</div>';
}
function betNew(){
  const me = LG.me; if(!me) return; let on = me.owner;
  const draw = () => sheet('<h3>🎲 Mon pari de la semaine</h3><p>Sur qui ?</p><div class="gl-q">' + LG.rows.map(r => '<button data-on="' + r.owner + '"' + (r.owner === on ? ' class="on"' : '') + '>' + avOf(r) + ' ' + escH(r.owner === me.owner ? 'Moi' : r.name) + '</button>').join('') + '</div><p>Combien d\'heures de chrono d\'ici dimanche ?</p><div class="gl-q">' + BET_H.map(h => '<button data-h="' + h + '">' + h + ' h</button>').join('') + '</div><button class="lg-cancel">Annuler</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove();
    d.querySelectorAll('[data-on]').forEach(b => b.onclick = () => { on = b.dataset.on; d.remove(); draw(); });
    d.querySelectorAll('[data-h]').forEach(b => b.onclick = async () => { const h = +b.dataset.h, bet = { w: mondayOf(), on, h, at: Date.now() };
      const { error } = await sb.from('qg_league').update({ bet }).eq('owner', me.owner); if(error) return lgToast('Pari pas enregistré : ' + error.message);
      me.bet = bet; d.remove(); const who = on === me.owner ? 'lui-même' : nameOf(on); lgToast('🎲 Pari posé : ' + (on === me.owner ? 'toi' : who) + ', ' + h + ' h');
      lgFn({ action: 'feed', key: 'bet-' + bet.w, fk: 'info', text: '🎲 ' + me.name + ' parie que ' + (on === me.owner ? (gx(null, 'il', 'elle') + ' fera') : who + ' fera') + ' ' + h + ' h cette semaine' }).catch(() => {}); if(LG.open) lgDraw(); });
  });
  draw();
}
// règlement des paris des semaines passées (côté parieur)
async function betSettle(){
  const me = LG.me; if(!me || !me.bet || me.bet.done || me.bet.w >= mondayOf()) return;
  const b = me.bet, t = LG.rows.find(x => x.owner === b.on), s = t ? sumDays(t.days, b.w, addD(b.w, 6)) : 0, won = s >= b.h * 3600;
  const bet = { ...b, done: true, won, got: Math.round(s) };
  const { error } = await sb.from('qg_league').update({ bet }).eq('owner', me.owner).eq('bet->>w', b.w); if(error) return; me.bet = bet;
  if(won){ try{ window.QG_city.chest(betPrize(b.h), '🎲 Pari gagné : ' + b.h + ' h'); }catch(e){} lgToast('🎲 Pari gagné (' + fhL(s) + ' / ' + b.h + ' h) : coffre ' + ({ rare: 'rare', epic: 'épique', leg: 'légendaire' })[betPrize(b.h)] + ' dans ta ville !'); }
  else lgToast('🎲 Pari perdu : ' + fhL(s) + ' sur ' + b.h + ' h. La prochaine fois, vise juste.');
  lgFn({ action: 'feed', key: 'betres-' + b.w, fk: 'info', text: won ? '🎲 ' + me.name + ' a gagné son pari (' + b.h + ' h) 💰' : '🎲 ' + me.name + ' a perdu son pari de ' + b.h + ' h. Rincé.' }).catch(() => {});
}
// le n°1 du mois dernier récupère son coffre légendaire
async function monthSettle(){
  const me = LG.me; if(!me) return; const prev = new Date(); prev.setDate(1); prev.setMonth(prev.getMonth() - 1); const pm = ymdL(prev).slice(0, 7);
  if(lsGet('qg.monthWin', '') >= pm || new Date().getDate() > 10) return;
  const L = LG.rows.map(r => ({ o: r.owner, s: Object.entries(r.days || {}).reduce((a, [d, v]) => a + (d.startsWith(pm) ? +v || 0 : 0), 0) })).sort((a, b) => b.s - a.s);
  lsSet('qg.monthWin', pm);
  if(L[0] && L[0].o === me.owner && L[0].s > 0){ try{ window.QG_city.chest('leg', '📅 N°1 du mois'); }catch(e){} lgToast('👑 T\'as été ' + gx(null, 'le n°1', 'la n°1') + ' du mois dernier : coffre légendaire !'); lgFn({ action: 'feed', key: 'month-' + pm, fk: 'info', text: '👑 ' + me.name + ' a gagné la saison du mois (' + fhL(L[0].s) + ')' }).catch(() => {}); }
}
/* --- records perso --- */
function recordsCalc(){
  const days = (window.QG_dayWork && QG_dayWork(400)) || {}, E = Object.entries(days).filter(([, v]) => v > 0);
  const bestDay = E.sort((a, b) => b[1] - a[1])[0] || null, W = {}, M = {};
  Object.entries(days).forEach(([d, v]) => { const w = mondayOf(new Date(d + 'T12:00:00')); W[w] = (W[w] || 0) + v; M[d.slice(0, 7)] = (M[d.slice(0, 7)] || 0) + v; });
  const top = o => Object.entries(o).sort((a, b) => b[1] - a[1])[0] || null;
  let best = 0, cur = 0; for(let k = 400; k >= 0; k--){ const x = new Date(); x.setDate(x.getDate() - k); if((days[ymdL(x)] || 0) >= 7200){ cur++; best = Math.max(best, cur); } else cur = 0; }
  return { bestDay, bestWeek: top(W), bestMonth: top(M), streak: best, total: Object.values(days).reduce((a, b) => a + b, 0), today: days[ymdL(new Date())] || 0, prevBest: Object.entries(days).filter(([d]) => d !== ymdL(new Date())).reduce((m, [, v]) => Math.max(m, v), 0) };
}
function recordsOpen(){
  const R = recordsCalc(), me = LG.me, t = avTier(me), fd = d => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  sheet('<h3>🏅 Mes records</h3><div class="rec-g">'
    + '<div><b>' + (R.bestDay ? fhL(R.bestDay[1]) : '—') + '</b><small>Meilleure journée' + (R.bestDay ? ' · ' + fd(R.bestDay[0]) : '') + '</small></div>'
    + '<div><b>' + (R.bestWeek ? fhL(R.bestWeek[1]) : '—') + '</b><small>Meilleure semaine' + (R.bestWeek ? ' · ' + fd(R.bestWeek[0]) : '') + '</small></div>'
    + '<div><b>' + (R.bestMonth ? fhL(R.bestMonth[1]) : '—') + '</b><small>Meilleur mois' + (R.bestMonth ? ' · ' + new Date(R.bestMonth[0] + '-15').toLocaleDateString('fr-FR', { month: 'long' }) : '') + '</small></div>'
    + '<div><b>' + R.streak + ' j</b><small>Plus longue série (2 h/jour)</small></div>'
    + '<div><b>' + fhL(R.total) + '</b><small>Total sur un an</small></div>'
    + '<div><b>' + (t ? t[1] + ' ' + t[2] : '🥚 Œuf') + '</b><small>Ton avatar · ' + (me && me.ville ? me.ville.f.length : 0) + ' étages</small></div></div>'
    + '<p class="lg-rules">Ton avatar évolue avec ta ville : 🌱 3 étages · ⭐ 6 · 🔥 11 · 💎 21 · 👑 36.</p><button class="lg-cancel">Fermer</button>', d => d.querySelector('.lg-cancel').onclick = () => d.remove());
}
function recordWatch(){
  const k = 'qg.recDay.' + ymdL(new Date()); if(lsGet(k, false)) return; const R = recordsCalc();
  if(R.today >= 7200 && R.today > R.prevBest && R.prevBest > 0){ lsSet(k, true); const me = LG.me;
    lgToast('🏅 Nouveau record perso : ' + fhL(R.today) + ' en une journée !');
    if(me) lgFn({ action: 'feed', key: 'rec-' + ymdL(new Date()), fk: 'info', text: '🏅 ' + me.name + ' bat son record perso : ' + fhL(R.today) + ' en une journée' }).catch(() => {}); }
}
/* --- compte à rebours des exams --- */
const isExamT = t => /exam|partiel|[ée]val|contr[ôo]le|\bcc\b|\bds\b|rendu|oral|concours|toeic|tage|bac|colle|interro/i.test(t || '');
function examsNext(){ const t = ymdL(new Date()); return Object.entries(store).filter(([p, d]) => p.startsWith('deadlines/') && d && !d.done && d.date && d.date >= t && (d.kind === 'eval' || isExamT(d.title))).map(([, d]) => d).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))); }
const jOf = d => Math.round((new Date(d + 'T12:00:00') - new Date(ymdL(new Date()) + 'T12:00:00')) / 864e5);
const jTxt = n => n === 0 ? 'Aujourd\'hui' : n === 1 ? 'Demain' : 'J-' + n;
function examsOpen(){
  const L = examsNext().slice(0, 8);
  sheet('<h3>⏳ Compte à rebours</h3>' + (L.length ? '<div class="ex-l">' + L.map((d, i) => { const n = jOf(d.date); return '<div class="ex-r' + (i === 0 ? ' first' : '') + (n <= 3 ? ' hot' : '') + '"><b>' + jTxt(n) + '</b><span>' + escH(d.title) + '<small>' + new Date(d.date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }) + (d.time ? ' · ' + d.time : '') + '</small></span></div>'; }).join('') + '</div>'
    : '<p class="lg-empty">Aucun exam dans tes échéances. Ajoute-les (Nouvelle tâche › Échéance) et le compte à rebours apparaît ici.</p>') + '<button class="lg-cancel">Fermer</button>', d => d.querySelector('.lg-cancel').onclick = () => d.remove());
}
/* --- widget iPhone (appli gratuite Scriptable) --- */
function widgetScript(key){
  return '// Widget « Le QG » pour Scriptable\nconst KEY = "' + key + '";\nconst URL = "https://zcijdygisimucuouphfh.supabase.co/functions/v1/qg-mcp";\n'
    + 'async function load(){ const r = new Request(URL); r.method = "POST"; r.headers = { "Content-Type": "application/json", "Accept": "application/json, text/event-stream", "Authorization": "Bearer " + KEY }; r.body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "qg_widget", arguments: {} } }); const j = await r.loadJSON(); return JSON.parse(j.result.content[0].text); }\n'
    + 'const fh = s => { const m = Math.round(s / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0"); };\n'
    + 'let d; try { d = await load(); } catch (e) { d = null; }\nconst w = new ListWidget(); const g = new LinearGradient(); g.colors = [new Color("#1b1f4b"), new Color("#3a2a6e")]; g.locations = [0, 1]; w.backgroundGradient = g; w.url = "https://kiroscry.github.io/qg/";\n'
    + 'const t = (s, size, op) => { const x = w.addText(s); x.font = Font.boldSystemFont(size); x.textColor = new Color("#ffffff", op || 1); x.lineLimit = 1; x.minimumScaleFactor = 0.6; return x; };\n'
    + 'if (!d) { t("Le QG", 16); t("Pas de réseau", 12, .7); } else {\n  t("⏱ " + fh(d.today_s), 22); t("Semaine : " + fh(d.week_s) + (d.goal_h ? " / " + d.goal_h + " h" : ""), 13, .85);\n  if (d.rank) t("🏆 " + d.rank, 12, .8);\n  w.addSpacer(6);\n  if (d.exam) t("⏳ " + (d.exam.j === 0 ? "Aujourd\'hui" : "J-" + d.exam.j) + " · " + d.exam.title, 12, .9);\n  if (d.live) t("🔴 " + d.live, 11, .75);\n}\n'
    + 'w.refreshAfterDate = new Date(Date.now() + 15 * 60e3);\nif (config.runsInWidget) Script.setWidget(w); else await w.presentSmall();\nScript.complete();\n';
}
async function widgetOpen(){
  sheet('<h3>📱 Widget sur ton écran d\'accueil</h3><p>Sur iPhone, une page web ne peut pas créer de widget toute seule. On passe par l\'appli gratuite <b>Scriptable</b> : ton chrono du jour, ta semaine, ton rang et ton prochain exam, directement sur l\'écran d\'accueil.</p>'
    + '<div class="md-steps"><ol><li>Installe <b>Scriptable</b> (App Store, gratuit).</li><li>Touche « Générer mon widget » ici, puis « Copier ».</li><li>Dans Scriptable : <b>+</b> en haut à droite, colle, puis nomme le script « QG ».</li><li>Sur l\'écran d\'accueil : appui long › <b>+</b> › Scriptable › petit widget. Appui long sur le widget › Modifier › Script : « QG ».</li></ol></div>'
    + '<button class="gg-go" id="wgGen">🔑 Générer mon widget</button><div id="wgOut"></div><button class="lg-cancel">Fermer</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove();
    d.querySelector('#wgGen').onclick = async () => {
      const raw = crypto.getRandomValues(new Uint8Array(24)), key = 'qg_' + btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const hb = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)), hash = [...new Uint8Array(hb)].map(x => x.toString(16).padStart(2, '0')).join('');
      const { error } = await sb.from('qg_keys').insert({ hash, owner: await uid(), label: 'widget' }); if(error) return lgToast('Pas réussi : ' + error.message);
      const code = widgetScript(key); d.querySelector('#wgGen').remove();
      d.querySelector('#wgOut').innerHTML = '<button class="gg-go" id="wgCp">📋 Copier le code du widget</button><p class="lg-rules">Garde ce code pour toi : il donne accès à ton QG. Pour couper l\'accès : Relier mon Claude › Couper l\'accès.</p>';
      d.querySelector('#wgCp').onclick = async () => { try{ await navigator.clipboard.writeText(code); lgToast('Code copié 👌 Colle-le dans Scriptable'); }catch(e){ prompt('Copie ce code :', code); } };
    };
  });
}
/* --- vocaux de chambrage --- */
let VO = [];
async function voLoad(){ try{ const u = await uid(); const { data } = await sb.from('qg_voices').select('*').or('a.eq.' + u + ',b.eq.' + u).order('created_at', { ascending: false }).limit(30); if(data) VO = data; }catch(e){} return VO; }
const voUnheard = () => { const me = LG.me; return me ? VO.filter(v => v.b === me.owner && !v.heard).length : 0; };
async function voPlay(v, btn){
  try{ const { data, error } = await sb.storage.from('voices').createSignedUrl(v.path, 600); if(error) throw error; const a = new Audio(data.signedUrl); btn.textContent = '🔊'; a.onended = () => btn.textContent = '▶️'; await a.play();
    if(LG.me && v.b === LG.me.owner && !v.heard){ v.heard = true; await sb.from('qg_voices').update({ heard: true }).eq('id', v.id); } }catch(e){ lgToast('Lecture impossible : ' + (e.message || e)); }
}
async function voOpen(){
  await Promise.all([lgLoad(), voLoad()]); const me = LG.me || {}, inb = VO.filter(v => v.b === me.owner), outb = VO.filter(v => v.a === me.owner).slice(0, 5);
  sheet('<h3>🎙️ Vocaux</h3><button class="gg-go" id="voNew">🎙️ Envoyer un vocal à un pote</button>'
    + '<p class="qch-h">Reçus</p>' + (inb.length ? inb.map(v => '<div class="vo-r' + (v.heard ? '' : ' new') + '"><button class="vo-p" data-vo="' + v.id + '">▶️</button><span><b>' + escH(v.a_name) + '</b><small>' + (v.secs || '?') + ' s · ' + ago(v.created_at) + '</small></span>' + (v.heard ? '' : '<em>NOUVEAU</em>') + '</div>').join('') : '<p class="lg-empty">Aucun vocal reçu.</p>')
    + (outb.length ? '<p class="qch-h">Envoyés</p>' + outb.map(v => '<div class="vo-r"><button class="vo-p" data-vo="' + v.id + '">▶️</button><span><b>À ' + escH(v.b_name) + '</b><small>' + (v.heard ? 'écouté ✓' : 'pas encore écouté') + ' · ' + ago(v.created_at) + '</small></span></div>').join('') : '')
    + '<button class="lg-cancel">Fermer</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove();
    d.querySelectorAll('[data-vo]').forEach(b => b.onclick = () => voPlay(VO.find(v => v.id == b.dataset.vo), b));
    d.querySelector('#voNew').onclick = () => { d.remove(); voPick(); };
  });
}
function voPick(){
  const me = LG.me || {}, L = LG.rows.filter(r => r.owner !== me.owner);
  sheet('<h3>🎙️ Pour qui ?</h3>' + (L.length ? '<div class="cv-list">' + L.map(r => '<button class="cv-row" data-to="' + r.owner + '"><span class="lg-av">' + avOf(r) + '</span><div><b>' + escH(r.name) + '</b></div><em>›</em></button>').join('') + '</div>' : '<p class="lg-empty">Personne dans la ligue pour l\'instant.</p>') + '<button class="lg-cancel">Annuler</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove();
    d.querySelectorAll('[data-to]').forEach(b => b.onclick = () => { d.remove(); voRec(LG.rows.find(r => r.owner === b.dataset.to)); });
  });
}
function voRec(to){
  if(!navigator.mediaDevices || !window.MediaRecorder) return lgToast('Ton navigateur ne sait pas enregistrer de vocal');
  let rec = null, chunks = [], t0 = 0, tick = null, stream = null, blob = null, secs = 0;
  const stop = () => { try{ rec && rec.state !== 'inactive' && rec.stop(); }catch(e){} clearInterval(tick); };
  sheet('<h3>🎙️ Vocal pour ' + escH(to.name) + '</h3><p>15 secondes max. Lâche-toi.</p><div class="vo-big"><button id="voRec">⏺</button><b id="voT">0 s</b></div><div id="voAct"></div><button class="lg-cancel">Annuler</button>', d => {
    const cancel = () => { stop(); try{ stream && stream.getTracks().forEach(t => t.stop()); }catch(e){} d.remove(); };
    d.querySelector('.lg-cancel').onclick = cancel;
    d.querySelector('#voRec').onclick = async () => {
      const btn = d.querySelector('#voRec');
      if(rec && rec.state === 'recording'){ stop(); return; }
      try{ stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }catch(e){ return lgToast('Micro refusé : autorise-le dans les réglages'); }
      const mt = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(m => MediaRecorder.isTypeSupported && MediaRecorder.isTypeSupported(m)) || '';
      rec = new MediaRecorder(stream, mt ? { mimeType: mt } : undefined); chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); blob = new Blob(chunks, { type: rec.mimeType || mt || 'audio/webm' }); secs = Math.max(1, Math.round((Date.now() - t0) / 1000)); btn.textContent = '⏺'; btn.classList.remove('on');
        d.querySelector('#voAct').innerHTML = '<button class="lg-opt" id="voHear">▶️ Réécouter</button><button class="gg-go" id="voSend">📨 Envoyer à ' + escH(to.name) + '</button>';
        d.querySelector('#voHear').onclick = () => new Audio(URL.createObjectURL(blob)).play();
        d.querySelector('#voSend').onclick = async e => { e.target.disabled = true; const u = await uid(), ext = /mp4/.test(blob.type) ? 'm4a' : 'webm', path = u + '/' + Date.now() + '.' + ext;
          const up = await sb.storage.from('voices').upload(path, blob, { contentType: blob.type }); if(up.error){ e.target.disabled = false; return lgToast('Envoi raté : ' + up.error.message); }
          const { data, error } = await sb.from('qg_voices').insert({ a: u, b: to.owner, a_name: (LG.me && LG.me.name) || LG.myName || '?', b_name: to.name, path, secs }).select().single(); if(error){ e.target.disabled = false; return lgToast('Envoi raté : ' + error.message); }
          lgFn({ action: 'notify', kind: 'voice', id: data.id }).catch(() => {}); d.remove(); lgToast('🎙️ Vocal envoyé à ' + to.name); };
      };
      rec.start(); t0 = Date.now(); btn.textContent = '⏹'; btn.classList.add('on'); d.querySelector('#voAct').innerHTML = '';
      tick = setInterval(() => { const s = Math.round((Date.now() - t0) / 1000); d.querySelector('#voT').textContent = s + ' s'; if(s >= 15) stop(); }, 250);
    };
  });
}
window.QG_extras = { records: recordsOpen, exams: examsOpen, widget: widgetOpen, voices: voOpen, bet: betNew };

/* ----- écran Notes ----- */
let NB = null;
async function notesLoad(){ const db = await window.claude.use('db'); const r = await db.doc('notes/main').get(); const v = r.exists ? (typeof r.data === 'function' ? r.data() : r.data) : null; return v && v.kids ? v : null; }
async function notesSave(tree){ nSyncLinks(tree); const db = await window.claude.use('db'); await db.doc('notes/main').set(tree); moyPush(tree); }
async function notesOpen(){
  let tree = await notesLoad();
  if(!tree){ const P = window.QG_P; const subs = P ? P.raw.cats.filter(c => c.work).map(c => c.name) : ['Matière 1']; tree = nTemplate((P && P.raw.fil) || 'autre', subs); await notesSave(tree); }
  let box = document.getElementById('qgNotes'); if(!box){ box = document.createElement('div'); box.id = 'qgNotes'; document.body.appendChild(box); }
  const typeLab = { avg: 'moyenne', best: 'meilleure des deux', bonus: 'bonus', grade: 'note' };
  const row = (n, depth) => { const v = nVal(n), kids = n.kids || [];
    const head = '<div class="nt-row d' + Math.min(depth, 3) + (n.type === 'grade' ? ' g' : '') + '" data-id="' + n.id + '"><div class="nt-n"><b>' + escH(n.name) + '</b><small>' + (n.type === 'grade' ? (n.note === null || n.note === undefined ? 'pas encore de note' : f2(n.note) + ' / ' + (n.max || 20)) : typeLab[n.type] + (n.drop ? ' · sans la pire' : '')) + (depth ? ' · coef ' + f2(+n.coef || 0) : '') + '</small></div><div class="nt-v' + (v !== null && v < 10 ? ' low' : '') + '">' + f2(v) + '</div></div>';
    return head + (n.type !== 'grade' && kids.length ? '<div class="nt-kids">' + kids.map(k => row(k, depth + 1)).join('') + '</div>' : '') + (n.type === 'avg' && depth >= 1 && !kids.some(k => k.type !== 'grade' || k.link) ? '<button class="nt-add" data-add="' + n.id + '">＋ Ajouter une note</button>' : '');
  };
  const draw = () => { nSyncLinks(tree); const v = nVal(tree);
    box.innerHTML = '<div class="nt-in"><div class="nt-top"><button class="hb-x" id="ntX">✕</button><h2>📊 Mes notes</h2><button class="ct-b" data-home>🏠 Accueil</button><button class="nt-menu" id="ntMenu">⋯</button></div>'
      + '<div class="nt-big"><span>' + f2(v) + '</span><small>' + escH(tree.name) + (v !== null ? (v >= 16 ? ' · très bien 🔥' : v >= 14 ? ' · bien 👏' : v >= 12 ? ' · assez bien' : v >= 10 ? ' · validé ✅' : ' · pas encore validé') : ' · ajoute tes premières notes') + '</small></div>'
      + '<p class="nt-help">Touche une ligne pour la modifier (nom, coef, façon de calculer). Les moyennes se recalculent toutes seules.</p>'
      + (tree.kids || []).map(k => row(k, 1)).join('') + '<button class="nt-add big" data-add="root">＋ Ajouter une matière / UE</button></div>';
    box.querySelector('#ntX').onclick = () => box.remove();
    box.querySelector('#ntMenu').onclick = menu;
    box.querySelectorAll('.nt-row').forEach(r => r.onclick = () => edit(r.dataset.id));
    box.querySelectorAll('[data-add]').forEach(b => b.onclick = () => add(b.dataset.add));
  };
  const save = async () => { await notesSave(tree); draw(); };
  const add = id => { const f = nFind(tree, id); if(!f) return; const par = f.n;
    const isRoot = id === 'root';
    sheet('<h3>' + (isRoot ? '＋ Nouvelle matière / UE' : '＋ Ajouter dans « ' + escH(par.name) + ' »') + '</h3>'
      + (isRoot ? '<input class="nt-in1" id="naName" placeholder="Nom (ex. Macroéconomie, UE 2…)"><label class="nt-l">Coef</label><input class="nt-in1" id="naCoef" type="number" step="0.5" value="1">'
        : '<div class="gl-q nt-kind"><button class="on" data-k="grade">📝 Une note</button><button data-k="avg">📂 Un groupe</button></div><input class="nt-in1" id="naName" placeholder="Nom (ex. DS 1, Partiel, TD…)"><div class="nt-2"><div><label class="nt-l">Note</label><input class="nt-in1" id="naNote" type="number" step="0.25" placeholder="ex. 14"></div><div><label class="nt-l">Sur</label><input class="nt-in1" id="naMax" type="number" value="20"></div><div><label class="nt-l">Coef</label><input class="nt-in1" id="naCoef" type="number" step="0.5" value="1"></div></div>')
      + '<button class="gg-go" id="naOk">Ajouter</button><button class="lg-cancel">Annuler</button>', d => {
      let k = isRoot ? 'avg' : 'grade';
      d.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { k = b.dataset.k; d.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === b)); d.querySelector('.nt-2').style.display = k === 'grade' ? '' : 'none'; if(k !== 'grade'){ d.querySelector('.nt-2').insertAdjacentHTML('afterend', '<input class="nt-in1" id="naCoef2" type="number" step="0.5" value="1" placeholder="Coef">'); } });
      d.querySelector('.lg-cancel').onclick = () => d.remove();
      d.querySelector('#naOk').onclick = async () => { const q = s => d.querySelector(s), name = q('#naName').value.trim() || (k === 'grade' ? 'Note' : 'Groupe');
        const coef = +((q('#naCoef2') || q('#naCoef')).value) || 1;
        const n = k === 'grade' ? { id: nid(), name, type: 'grade', coef, note: q('#naNote') && q('#naNote').value !== '' ? +q('#naNote').value : null, max: +(q('#naMax') && q('#naMax').value) || 20 } : { id: nid(), name, type: 'avg', coef, kids: [] };
        par.kids = par.kids || []; par.kids.push(n); d.remove(); await save(); };
    });
  };
  const edit = id => { const f = nFind(tree, id); if(!f) return; const n = f.n, p = f.p;
    if(n.link) return lgToast('Cette note recopie toute seule ton examen final : modifie l\'examen juste au-dessus');
    const isG = n.type === 'grade';
    sheet('<h3>✏️ ' + escH(n.name) + '</h3><label class="nt-l">Nom</label><input class="nt-in1" id="neName" value="' + escH(n.name) + '">'
      + (isG ? '<div class="nt-2"><div><label class="nt-l">Note</label><input class="nt-in1" id="neNote" type="number" step="0.25" value="' + (n.note ?? '') + '" placeholder="pas encore"></div><div><label class="nt-l">Sur</label><input class="nt-in1" id="neMax" type="number" value="' + (n.max || 20) + '"></div></div>' : '')
      + (p ? '<label class="nt-l">Coefficient (poids dans « ' + escH(p.name) + ' »)</label><input class="nt-in1" id="neCoef" type="number" step="0.5" value="' + (n.coef ?? 1) + '">' : '')
      + (!isG ? '<label class="nt-l">Comment on calcule ce bloc</label><div class="gl-q nt-kind">' + [['avg', '⚖️ Moyenne avec coefs'], ['best', '🏆 Meilleure des deux'], ['bonus', '➕ Bonus (points au-dessus de 10)']].map(([t, l]) => '<button class="' + (n.type === t ? 'on' : '') + '" data-t="' + t + '">' + l + '</button>').join('') + '</div><label class="nt-t"><input type="checkbox" id="neDrop"' + (n.drop ? ' checked' : '') + '> Enlever la pire note</label><p class="nt-help">« Meilleure des deux » : garde le meilleur résultat entre deux façons de calculer (ex. à la fac : 50 % CC + 50 % examen, ou l\'examen seul). « Bonus » : ex. l\'UE sport, chaque point au-dessus de 10 × le coef s\'ajoute à la moyenne.</p>' : '')
      + '<button class="gg-go" id="neOk">Enregistrer</button>' + (p ? '<button class="lg-cancel" id="neDel">🗑 Supprimer</button>' : '') + '<button class="lg-cancel" id="neX">Annuler</button>', d => {
      let t = n.type; d.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { t = b.dataset.t; d.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); });
      d.querySelector('#neX').onclick = () => d.remove();
      if(d.querySelector('#neDel')) d.querySelector('#neDel').onclick = async () => { if(!confirm('Supprimer « ' + n.name + ' »' + ((n.kids || []).length ? ' et tout ce qu\'il contient' : '') + ' ?')) return; p.kids = p.kids.filter(k => k !== n); d.remove(); await save(); };
      d.querySelector('#neOk').onclick = async () => { const q = s => d.querySelector(s);
        n.name = q('#neName').value.trim() || n.name;
        if(q('#neCoef')) n.coef = +q('#neCoef').value || 0;
        if(isG){ n.note = q('#neNote').value === '' ? null : +q('#neNote').value; n.max = +q('#neMax').value || 20; }
        else { n.type = t; n.drop = q('#neDrop').checked; }
        d.remove(); await save(); };
    });
  };
  const menu = () => sheet('<h3>⋯ Ma maquette de notes</h3><p>La maquette = la liste des matières, coefs et façons de calculer (sans tes notes).</p>'
    + '<button class="lg-opt" id="nmShare">📤 Partager ma maquette<small>tes potes de la même formation n\'ont rien à régler</small></button>'
    + '<button class="lg-opt" id="nmImport">📥 Utiliser la maquette d\'un pote<small>avec son code</small></button>'
    + '<button class="lg-opt" id="nmMoodle">📥 Importer mes notes Moodle<small>avec un favori, sans donner ton mot de passe</small></button>'
    + '<button class="lg-opt" id="nmReset">🔄 Repartir d\'un modèle<small>fac, prépa, BTS… (efface tout)</small></button><button class="lg-cancel">Fermer</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove();
    d.querySelector('#nmMoodle').onclick = () => { d.remove(); moodleGuide(); };
    d.querySelector('#nmShare').onclick = async () => { const code = Math.random().toString(36).slice(2, 7).toUpperCase(); const { error } = await sb.from('qg_templates').insert({ code, owner: await uid(), name: tree.name, tree: nStrip(tree) }); if(error) return lgToast('Pas partagé : ' + error.message);
      d.querySelector('.lg-sbox').innerHTML = '<h3>📤 Ton code</h3><div class="nt-code">' + code + '</div><p>Donne-le à tes potes : dans Mes notes › ⋯ › Utiliser la maquette d\'un pote. Ils auront tes matières et tes coefs, avec leurs propres notes.</p><button class="gg-go" id="nmCp">Copier le code</button><button class="lg-cancel">Fermer</button>';
      d.querySelector('#nmCp').onclick = () => navigator.clipboard && navigator.clipboard.writeText(code).then(() => lgToast('Code copié'));
      d.querySelector('.lg-cancel').onclick = () => d.remove(); };
    d.querySelector('#nmImport').onclick = async () => { const code = (prompt('Code de la maquette :') || '').trim().toUpperCase(); if(!code) return;
      const { data } = await sb.from('qg_templates').select('tree,name').eq('code', code).maybeSingle(); if(!data) return lgToast('Code inconnu');
      if(!confirm('Remplacer ta maquette par celle-ci ? Tes notes actuelles seront effacées.')) return; tree = data.tree; d.remove(); await save(); lgToast('📥 Maquette importée : ajoute tes notes'); };
    d.querySelector('#nmReset').onclick = () => { d.remove(); filPick(async (fil, subs) => { if(!confirm('Tout effacer et repartir de ce modèle ?')) return; tree = nTemplate(fil, subs); await save(); }); };
  });
  draw();
}
window.QG_notes = notesOpen;
/* petit choix de modèle (réutilisé par le menu) */
function filPick(cb){
  const P = window.QG_P, subs = P ? P.raw.cats.filter(c => c.work).map(c => c.name) : [];
  sheet('<h3>Quel modèle ?</h3>' + FILIERES.etudes.concat(FILIERES.lycee.slice(0, 1).map(x => ['lycee', '🏫', 'Lycée', 'Matières à coefs', []])).map(f => '<button class="lg-opt" data-f="' + f[0] + '">' + f[1] + ' ' + f[2] + '<small>' + f[3] + '</small></button>').join('') + '<button class="lg-cancel">Annuler</button>',
    d => { d.querySelector('.lg-cancel').onclick = () => d.remove(); d.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { d.remove(); cb(b.dataset.f, subs.length ? subs : ['Matière 1']); }); });
}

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
  return { name: p.name, raw: p, sexe: p.sexe || '', avatar: p.avatar || '', cal, ics: cal === 'ics' ? (p.ics || '') : '', style: p.style || null, modules: { ville: (p.modules || {}).ville !== false, google: cal === 'google', notes: false, notes2: p.kind === 'etudes' || p.kind === 'lycee', trajets: false },
    cols: [{ id:'inbox', name:'À trier', c:'#9AA0B5' }].concat(cats.map(c => ({ id:c.id, name:c.name, c:c.c }))),
    subjects: cats.map(c => c.id), study: work.map(c => c.id), kw,
    groups: [['all','Tout'], ['w', KIND_L[p.kind] || '📚 Mes domaines', work.map(c => c.id)], ['vie','🏠 Perso & vie', ['inbox'].concat(life.map(c => c.id))]] };
}
const SEXES = [['h','🙋‍♂️ Un mec'],['f','🙋‍♀️ Une meuf'],['x','🙂 Je préfère pas dire']];
const AVATARS = ['😎','🦊','🐼','🐯','🦁','🐸','🐙','🦄','🐻','🐨','🐧','🦉','🌸','⚡','🔥','🌙','🍀','🎧','🎨','⚽','🏀','🎸','🚀','👑'];
// mêmes clés, noms et couleurs que QT_PRESETS (app.js) : ce qu'on choisit ici est exactement ce qu'on obtient
const BG_OPTS = [['sunset','Coucher de soleil','#17233F','#C2553A','#FFA45C'],['ocean','Grand large','#03264A','#07647F','#43D3EA'],['foret','Forêt brumeuse','#1B4A40','#0A241F','#A9DB7C'],['desert','Désert','#5A2B2E','#A3532E','#FFB565'],['aurore','Aurore boréale','#041420','#0E4A50','#4DE3AE'],['bordeaux','Bordeaux la nuit','#0A1836','#33517F','#FFBD66']];
function onboarding(prev, done, only){
  const st = prev ? JSON.parse(JSON.stringify(prev)) : { name:'', kind:'', cats:[], modules:{ ville:true }, goal:'', avatar:'', style:{ accent:'violet', bg:'sunset' }, cal:'', nv:1, ics:'' };
  st.style = st.style || { accent:'violet', bg:'galaxie' }; st.modules = st.modules || {};
  if(!st.cal) st.cal = prev ? (st.modules.google ? 'google' : 'none') : '';
  let sel = new Set((st.cats || []).filter(c => c.work).map(c => c.name)), life = new Set(prev ? (st.cats || []).filter(c => !c.work).map(c => c.name) : ['Perso','Admin']);
  const extra = { w: [...sel].filter(n => !Object.values(SUGG).flat().includes(n)), l: [...life].filter(n => !LIFE.includes(n)) };
  const ORDER = only ? [only] : (prev ? ['name','kind','fil','work','life','cal','extras'] : ['name','kind','fil','work','style']);
  let q = '', allW = !!prev;
  let si = 0;
  const d = document.createElement('div'); gate0(); d.id = 'qgOnb'; document.body.appendChild(d);
  const chips = (list, set, key) => '<div class="qo-chips">' + list.map(n => '<button class="qo-c' + (set.has(n) ? ' on' : '') + '" data-' + key + '="' + escH(n) + '">' + (set.has(n) ? '✓ ' : '') + escH(n) + '</button>').join('') + '</div>';
  const card = (key, val, ic, t, sub, on) => '<button class="qo-card' + (on ? ' on' : '') + '" data-' + key + '="' + val + '"><span class="qo-ic">' + ic + '</span><span><b>' + t + '</b><small>' + sub + '</small></span></button>';
  const S = {
    name: () => '<h2>Comment tu t\'appelles ?</h2><p>C\'est ce que les autres verront dans le classement.</p><input id="qoName" placeholder="Ton prénom" value="' + escH(st.name) + '" autocomplete="given-name"><p class="qo-sub">T\'es…</p><div class="qo-chips qo-sx">' + SEXES.map(([k, t]) => '<button class="qo-c' + (st.sexe === k ? ' on' : '') + '" data-sx="' + k + '">' + t + '</button>').join('') + '</div><p class="qo-hint" style="margin-top:4px">Facultatif : pour que les notifs te chambrent au bon genre.</p>' + (prev ? '<button class="qo-c" id="qoAv">Changer mon avatar</button>' : '<p class="qo-sub">Choisis ton avatar</p><div class="qo-av">' + AVATARS.map(a => '<button class="' + (st.avatar === a ? 'on' : '') + '" data-av="' + a + '">' + a + '</button>').join('') + '</div>'),
    kind: () => '<h2>Tu fais quoi en ce moment' + (st.name ? ', ' + escH(st.name) : '') + ' ?</h2><p>Touche la case qui te correspond.</p><div class="qo-cards">'
      + card('k','etudes','🎓','Études sup','Fac, école, BTS, prépa…', st.kind === 'etudes') + card('k','lycee','🏫','Lycée','Seconde, première, terminale', st.kind === 'lycee')
      + card('k','travail','💼','Je travaille','Boulot, alternance, freelance', st.kind === 'travail') + card('k','autre','🌱','Autre','Projet perso, recherche d\'emploi…', st.kind === 'autre') + '</div>',
    fil: () => { const F = FILIERES[st.kind] || [], cur = F.find(f => f[0] === st.fil);
      return '<h2>' + (st.kind === 'lycee' ? 'Tu es en quelle classe ?' : 'Tu es dans quel type d\'études ?') + '</h2><p>Pour te proposer tes matières.</p><div class="qo-cards">'
        + F.map(f => card('fil', f[0], f[1], f[2], f[3], st.fil === f[0])).join('') + '</div>'
        + (cur && cur[4].length > 1 ? '<p class="qo-sub">' + (st.kind === 'lycee' ? 'Quelle voie ?' : 'Quelle filière ?') + '</p><div class="qo-chips">' + cur[4].map(x => '<button class="qo-c' + (st.dom === x ? ' on' : '') + '" data-dom="' + escH(x) + '">' + (st.dom === x ? '✓ ' : '') + escH(x) + '</button>').join('') + '</div>' : ''); },
    work: () => { const isStudy = st.kind === 'etudes' || st.kind === 'lycee', key = (st.kind === 'lycee' ? 'lycee' : st.fil) + '|' + (st.dom || ''), sug = TPL_SUBJ[key] || SUGG[st.kind || 'autre'];
      const nq = normS(q), match = n => !nq || normS(n).includes(nq);
      const more = isStudy && !allW && !nq, cat = isStudy && !more ? Object.entries(CATALOG).map(([g, L]) => { const M = L.filter(n => match(n) && !sug.includes(n)); return M.length ? '<p class="qo-sub">' + escH(g) + '</p>' + chips(M, sel, 'w') : ''; }).join('') : '';
      return '<h2>' + ({ travail:'Sur quoi tu bosses ?', autre:'Tes projets', lycee:'Tes matières', etudes:'Tes matières' }[st.kind] || 'Tes domaines') + '</h2><p>Garde celles qui te concernent. Le temps passé dessus compte dans la ligue.</p>'
      + (isStudy ? '<input id="qoSearch" class="qo-search" placeholder="🔎 Chercher une matière (ex. compta, droit, SVT…)" value="' + escH(q) + '">' : '')
      + (isStudy ? '<p class="qo-sub">✨ Proposées pour toi</p>' : '') + chips(sug.filter(match).concat(extra.w.filter(match)), sel, 'w') + cat + (more ? '<button class="qgl-link" id="qoAll">Voir toutes les matières</button>' : '') + '<div class="qo-add"><input id="qoAddW" placeholder="Il en manque une ? Écris-la ici"><button id="qoAddWb">+ Ajouter</button></div><p class="qo-count">' + sel.size + ' choisie' + (sel.size > 1 ? 's' : '') + '</p>'; },
    life: () => '<h2>Et le reste de ta vie ?</h2><p>Pour ranger les tâches qui ne sont pas du travail (elles ne comptent pas dans la ligue).</p>' + chips(LIFE.concat(extra.l), life, 'l') + '<div class="qo-add"><input id="qoAddL" placeholder="Autre (ex. Musique)"><button id="qoAddLb">+ Ajouter</button></div>',
    style: () => { const b = BG_OPTS.find(x => x[0] === st.style.bg) || BG_OPTS[0];
      return '<h2>Ton ambiance</h2><p>Touche celle qui te plaît. Il y en a d\'autres dans « Fond et couleurs ».</p>'
      + '<div class="qo-prev" style="background:linear-gradient(160deg,' + b[2] + ',' + b[3] + ');--a:' + b[4] + '"><div class="qo-prev-h">' + (st.avatar || '🙂') + ' Le QG de ' + escH(st.name || 'toi') + '</div><div class="qo-prev-b">▶ Lancer le chrono</div><div class="qo-prev-t"><i></i>Réviser 45 min ce soir</div></div>'
      + '<div class="qo-sw qo-bg qo-amb">' + BG_OPTS.map(([k, n, x, y, c]) => '<button class="' + (st.style.bg === k ? 'on' : '') + '" data-bg="' + k + '"><i style="background:linear-gradient(160deg,' + x + ',' + y + ' 70%,' + c + ')"></i><span>' + n + '</span></button>').join('') + '</div>'; },
    cal: () => '<h2>Ton agenda 📅</h2><p>Pour voir tes cours et tes rendez-vous dans ton QG.</p><div class="qo-cards">'
      + card('cal','google','📆','Google Agenda','Tu le relies en 1 clic dans ton QG', st.cal === 'google')
      + card('cal','ics','🍎','Calendrier Apple (iPhone)','On le relie avec un lien, je te montre', st.cal === 'ics')
      + card('cal','none','🗓️','Pas d\'agenda','J\'utilise l\'agenda du QG', st.cal === 'none') + '</div>'
      + (st.cal === 'ics' ? '<div class="qo-steps"><b>Sur ton iPhone :</b><ol><li>Ouvre l\'appli <b>Calendrier</b>, touche <b>Calendriers</b> en bas.</li><li>Touche le <b>ⓘ</b> à côté de ton calendrier.</li><li>Active <b>Calendrier public</b>, puis <b>Partager le lien</b> → <b>Copier</b>.</li><li>Colle le lien ici :</li></ol><input id="qoIcs" placeholder="webcal://p…icloud.com/…" value="' + escH(st.ics) + '"><small>Pas le temps ? Laisse vide, tu pourras le faire plus tard depuis l\'onglet Agenda.</small></div>' : '')
      + (st.cal === 'google' ? '<div class="qo-steps"><b>C\'est noté.</b> Une fois dans ton QG, touche le bouton bleu <b>🔌 Connecter Google</b> et accepte. Si Google affiche « appli non validée », touche <b>Paramètres avancés</b> puis <b>Continuer</b> : c\'est normal, c\'est le QG.</div>' : ''),
    extras: () => '<h2>Les bonus</h2><p>Active ce qui te motive.</p><label class="qo-t"><input type="checkbox" id="qoVille"' + (st.modules.ville !== false ? ' checked' : '') + '><span><b>🏙️ La ville</b><br>Ta tour grandit quand tu bosses, tu gagnes des coffres avec des objets à poser. Un petit jeu pour te motiver.</span></label>'
      + '<p class="qo-sub">Un objectif en ce moment ? (facultatif)</p><input id="qoGoal" placeholder="Ex. avoir mon bac, finir mon mémoire…" value="' + escH(st.goal) + '">'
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
    if(!st.cal) st.cal = 'none'; st.modules.google = st.cal === 'google'; if(st.cal !== 'ics') st.ics = st.ics || '';
    st.v = 2; st.updated = Date.now();
    return Promise.resolve(done(st)).then(() => d.remove());
  };
  const draw = () => {
    const k = ORDER[si], last = si === ORDER.length - 1;
    d.innerHTML = '<div class="qo-box">' + (ORDER.length > 1 ? (() => { const SO = ORDER.filter(x => x !== 'fil' || !st.kind || FILIERES[st.kind]), n = SO.indexOf(k) + 1; return '<div class="qo-top"><span>Étape ' + n + ' sur ' + SO.length + '</span><div class="qo-bar"><i style="width:' + Math.round(n / SO.length * 100) + '%"></i></div></div>'; })() : '')
      + '<div class="qo-body">' + S[k]() + '</div><p class="qo-err" id="qoErr"></p>'
      + '<div class="qo-nav">' + (si ? '<button class="qo-back" id="qoBack">← Retour</button>' : (prev ? '<button class="qo-back" id="qoCancel">Annuler</button>' : '<span></span>'))
      + '<button class="qo-next" id="qoNext">' + (last ? (prev ? 'Enregistrer' : 'Entrer dans mon QG') : 'Suivant →') + '</button></div></div>';
    const $q = x => d.querySelector(x), err = t => { $q('#qoErr').textContent = t; };
    d.querySelectorAll('[data-sx]').forEach(b => b.onclick = () => { collect(); st.sexe = b.dataset.sx; draw(); });
    if($q('#qoAv')) $q('#qoAv').onclick = () => { collect(); avatarOpen(() => { st.avatar = avEmo() || st.avatar; }); };
    d.querySelectorAll('[data-av]').forEach(b => b.onclick = () => { collect(); st.avatar = b.dataset.av; draw(); });
    d.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { st.kind = b.dataset.k; si++; if(ORDER[si] === 'fil' && !FILIERES[st.kind]) si++; draw(); });
    d.querySelectorAll('[data-fil]').forEach(b => b.onclick = () => { st.fil = b.dataset.fil; const F = (FILIERES[st.kind] || []).find(f => f[0] === st.fil); st.dom = F && F[4].length === 1 ? F[4][0] : ''; draw(); });
    d.querySelectorAll('[data-dom]').forEach(b => b.onclick = () => { st.dom = b.dataset.dom; draw(); });
    if($q('#qoAll')) $q('#qoAll').onclick = () => { allW = true; draw(); };
    { const sr = $q('#qoSearch'); if(sr){ sr.oninput = () => { q = sr.value; const pos = sr.selectionStart; draw(); const n = d.querySelector('#qoSearch'); if(n){ n.focus(); try{ n.setSelectionRange(pos, pos); }catch(e){} } }; } }
    d.querySelectorAll('[data-cal]').forEach(b => b.onclick = () => { collect(); st.cal = b.dataset.cal; draw(); });
    d.querySelectorAll('[data-bg]').forEach(b => b.onclick = () => { st.style.bg = b.dataset.bg; draw(); });
    d.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { const n = b.dataset.w; sel.has(n) ? sel.delete(n) : sel.add(n); draw(); });
    d.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { const n = b.dataset.l; life.has(n) ? life.delete(n) : life.add(n); draw(); });
    const addF = (inpS, btnS, set, key) => { const i = $q(inpS), bt = $q(btnS); if(!i) return; const f = () => { const v = i.value.trim().slice(0, 24); if(!v) return; set.add(v); if(!extra[key].includes(v)) extra[key].push(v); draw(); setTimeout(() => { const j = d.querySelector(inpS); if(j) j.focus(); }, 20); }; bt.onclick = f; i.onkeydown = e => { if(e.key === 'Enter') f(); }; };
    addF('#qoAddW', '#qoAddWb', sel, 'w'); addF('#qoAddL', '#qoAddLb', life, 'l');
    if($q('#qoBack')) $q('#qoBack').onclick = () => { collect(); si--; if(ORDER[si] === 'fil' && !FILIERES[st.kind]) si--; draw(); };
    if($q('#qoCancel')) $q('#qoCancel').onclick = () => d.remove();
    $q('#qoNext').onclick = () => {
      collect();
      if(k === 'name' && !st.name) return err('Écris ton prénom 🙂');
      if(k === 'name' && !st.sexe) st.sexe = 'x';
      if(k === 'name' && !st.avatar) st.avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
      if(k === 'kind' && !st.kind) return err('Touche une des 4 cases');
      if(k === 'fil' && !st.fil) return err('Touche la case qui te correspond');
      if(k === 'fil' && !st.dom){ const F = (FILIERES[st.kind] || []).find(f => f[0] === st.fil); if(F && F[4].length > 1) return err('Choisis aussi ta filière (ou « Autre »)'); }
      if(k === 'fil' && !sel.size){ const sug = TPL_SUBJ[(st.kind === 'lycee' ? 'lycee' : st.fil) + '|' + (st.dom || '')]; if(sug) sug.forEach(n => sel.add(n)); } // matières pré-cochées, à ajuster
      if(k === 'work' && !sel.size) return err('Choisis au moins une case (ou écris la tienne)');
      if(k === 'cal' && !st.cal) return err('Choisis une des 3 options');
      if(last){ $q('#qoNext').disabled = true; $q('#qoNext').textContent = '…'; finish().catch(e => { $q('#qoNext').disabled = false; $q('#qoNext').textContent = 'Réessayer'; err('Pas enregistré : ' + (e.message || e)); }); return; }
      si++; if(ORDER[si] === 'fil' && !FILIERES[st.kind]) si++; q = ''; draw(); d.scrollTop = 0;
    };
    const f = d.querySelector('#qoName'); if(f && !f.value) setTimeout(() => f.focus(), 30);
    if(f) f.onkeydown = e => { if(e.key === 'Enter') $q('#qoNext').click(); };
  };
  draw();
}
const saveProfile = np => setDoc('meta/profile', np).then(async () => {
  // le profil part sur le serveur AVANT de recharger la page (sinon il peut se perdre)
  for(let t = 0; t < 4; t++){ try{ const { error } = await sb.from('qg_docs').upsert({ owner: await uid(), path: 'meta/profile', coll: 'meta', data: np }); if(!error){ delete outbox['meta/profile']; await idb.del('outbox', 'meta/profile'); break; } }catch(e){} await new Promise(r => setTimeout(r, 700)); }
}).then(() => { try{ sessionStorage.setItem('qg.entered', '1'); }catch(e){} location.reload(); });
window.QG_calSetup = () => { if(window.QG_P) onboarding(QG_P.raw, saveProfile, 'cal'); };
let deferredInstall = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const onPhone = () => /iPhone|iPad|iPod|Android/.test(navigator.userAgent);
/* installer : fenêtre du navigateur si elle est disponible (Android), sinon le guide en images */
async function instGo(){ if(!deferredInstall) return installGuide(); const e = deferredInstall; deferredInstall = null; try{ e.prompt(); await e.userChoice; }catch(x){ installGuide(); } }
addEventListener('appinstalled', () => { deferredInstall = null; const t = document.getElementById('qgIT'); if(t) t.remove(); });
/* petite carte refusable, après un premier vrai chrono et jamais pendant : 3 fois au plus, à 5 jours d'écart */
let asked = false; // une seule proposition (installer ou notifs) par ouverture
const hasWorked = () => { const W = window.QG_weekWork && QG_weekWork(), D = window.QG_dayWork && QG_dayWork(21); return !!(W && !W.running && (W.tot > 0 || Object.keys(D || {}).length)); };
const BUSY = '#qgOnb,#qgTour,#qgInst,#qgLogin,#qgCoach,#qgPw,#qgHub,#qgGG,#qgNP,#qgIT,.lg-sheet,#qgRace,#qgCity,#qgLg,#qgNotes,.cp';
function instTip(){
  if(asked || !window.QG_P || !onPhone() || isStandalone() || !hasWorked() || document.querySelector(BUSY) || document.querySelector('#modalRoot .modal')) return;
  const h = lsGet('qg.inst', { n:0, at:0 }); if(h.n >= 3 || Date.now() - h.at < 5 * 864e5) return;
  asked = true; lsSet('qg.inst', { n: h.n + 1, at: Date.now() });
  const d = document.createElement('div'); d.id = 'qgIT';
  d.innerHTML = '<img src="apple-touch-icon.png" alt=""><div><b>Ton chrono à portée de pouce</b><small>Mets le QG sur ton écran d\'accueil.</small></div><button class="it-go">Installer</button><button class="it-x" aria-label="Plus tard">✕</button>';
  document.body.appendChild(d);
  d.querySelector('.it-x').onclick = () => d.remove();
  d.querySelector('.it-go').onclick = () => { d.remove(); instGo(); };
}
function installGuide(){
  if(document.getElementById('qgInst')) return;
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua), android = /Android/.test(ua), crios = /CriOS/.test(ua);
  const d = document.createElement('div'); d.id = 'qgInst';
  const phone = inner => '<div class="ig-phone">' + inner + '</div>';
  const SL = ios ? [
    ['Touche le bouton <b>Partager</b>', crios ? 'Dans Chrome, il est en haut à droite, dans la barre d\'adresse.' : 'C\'est le carré avec une flèche, en bas de Safari. Tu ne le vois pas ? Touche d\'abord <b>•••</b>.',
      phone('<div class="ig-page"><div class="ig-line"></div><div class="ig-line s"></div><div class="ig-line"></div></div><div class="ig-bar"><span>‹</span><span>›</span><span class="ig-hl">⬆︎</span><span>📖</span><span>⧉</span></div>')],
    ['Touche <b>Sur l\'écran d\'accueil</b>', 'Si tu ne le vois pas, fais défiler la liste vers le bas.',
      phone('<div class="ig-sheet"><div class="ig-row">Copier <span>⧉</span></div><div class="ig-row">Ajouter aux favoris <span>☆</span></div><div class="ig-row ig-hl">Sur l\'écran d\'accueil <span>⊞</span></div><div class="ig-row">Imprimer <span>🖨</span></div></div>')],
    ['Touche <b>Ajouter</b>', 'En haut à droite. Tu peux changer le nom juste avant : « ' + escH(QG_nom.get() || 'Le QG') + ' » est déjà rempli.',
      phone('<div class="ig-top"><span>Annuler</span><b>Écran d\'accueil</b><span class="ig-hl">Ajouter</span></div><div class="ig-app"><span class="ig-ico">QG</span><span>' + escH(QG_nom.get() || 'Le QG') + '</span></div>')],
    ['Ouvre le QG <b>depuis l\'icône</b>', 'Connecte-toi avec ton mot de passe. C\'est fait : le QG marche comme une appli, avec les notifs.',
      phone('<div class="ig-home">' + ['📷','💬','🗺️','🎵','⚙️','📅','🌤️'].map(x => '<span>' + x + '</span>').join('') + '<span class="ig-hl ig-ico">QG</span></div>')]
  ] : [
    ['Touche le menu <b>⋮</b>', 'En haut à droite de Chrome.', phone('<div class="ig-top"><span>🔒 kiroscry.github.io</span><span class="ig-hl">⋮</span></div><div class="ig-page"><div class="ig-line"></div><div class="ig-line s"></div></div>')],
    ['Touche <b>Installer l\'application</b>', 'Ou « Ajouter à l\'écran d\'accueil ».', phone('<div class="ig-sheet"><div class="ig-row">Nouvel onglet</div><div class="ig-row">Favoris</div><div class="ig-row ig-hl">Installer l\'application <span>⊞</span></div><div class="ig-row">Partager</div></div>')],
    ['Touche <b>Installer</b>', 'Le QG arrive sur ton écran d\'accueil.', phone('<div class="ig-app"><span class="ig-ico">QG</span><span>' + escH(QG_nom.get() || 'Le QG') + '</span></div><div class="ig-top"><span>Annuler</span><span class="ig-hl">Installer</span></div>')],
    ['Ouvre le QG <b>depuis l\'icône</b>', 'Connecte-toi avec ton mot de passe. C\'est fait !', phone('<div class="ig-home">' + ['📷','💬','🗺️','🎵','⚙️','📅','🌤️'].map(x => '<span>' + x + '</span>').join('') + '<span class="ig-hl ig-ico">QG</span></div>')]
  ];
  // ouvert depuis Instagram, Snapchat… : on ne peut pas installer là, il faut le vrai navigateur
  if(/Instagram|FBAN|FBAV|Snapchat|musical_ly|TikTok/i.test(ua)) SL.splice(0, SL.length, ['Ouvre d\'abord le QG dans ' + (ios ? 'Safari' : 'Chrome'), 'Touche le menu <b>•••</b> de cette page, puis « Ouvrir dans le navigateur ». Ensuite, reviens ici : Toutes les actions, « Installer sur mon téléphone ».', '']);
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
  const close = () => d.remove();
  document.body.appendChild(d); draw();
}
window.QG_installGuide = installGuide;
/* « déjà vu » gardé dans le profil : rien ne se réaffiche sur un deuxième appareil ou dans l'appli installée */
const profMark = k => { const P = window.QG_P; if(!P || !P.raw || P.raw[k]) return; P.raw[k] = 1; setDoc('meta/profile', P.raw).catch(() => {}); };
/* liste « Premiers pas » pour les nouveaux profils */
function firstSteps(P){
  const K = 'qg.fs.done';
  if(lsGet(K, false) || P.raw.fsx) return;
  const el = document.createElement('div'); el.id = 'qgFs'; document.body.appendChild(el);
  let open = !lsGet('qg.fs.min', innerWidth < 760 && !window.QG_first);
  const fin = () => { lsSet(K, true); profMark('fsx'); el.remove(); };
  const items = () => [
    ['task', '✍️', 'Ajoute ta première tâche', Object.keys(store).some(p => p.startsWith('tasks/')), () => { document.dispatchEvent(new KeyboardEvent('keydown', { key:'n', bubbles:true })); }],
    ['chrono', '⏱️', 'Lance le chrono sur une matière', !!(window.QG_weekWork && (QG_weekWork() || {}).tot > 0) || lsGet('qg.fs.chrono', false), () => { location.hash = '#jour'; setTimeout(() => { const e = [...document.querySelectorAll('h1,h2,h3,b,strong,div')].find(x => /^Lancer le chrono$/.test((x.textContent || '').trim())); if(e) e.scrollIntoView({ block:'center', behavior:'smooth' }); }, 300); }],
    ['dl', '🎯', 'Ajoute ta prochaine échéance', Object.keys(store).some(p => p.startsWith('deadlines/')), () => { window.QG_openComposer && QG_openComposer(); setTimeout(() => { const b = [...document.querySelectorAll('.cp button')].find(x => /Échéance/.test(x.textContent || '')); if(b) b.click(); }, 250); }],
    P.cal !== 'none' && ['cal', '📅', P.cal === 'google' ? 'Connecte Google Agenda' : 'Relie ton calendrier Apple', (P.cal === 'ics' && !!P.ics) || (P.cal === 'google' && !!gTok), () => { if(P.cal === 'google') window.QG_connectGoogle(); else window.QG_calSetup(); }],
    onPhone() && ['install', '📲', 'Installe le QG sur ton téléphone', !!isStandalone(), instGo],
    !/^(ios|no)$/.test(pushState()) && ['notif', '🔔', 'Active les notifs de la ligue', pushState() === 'granted', () => notifPitch(true)]
  ].filter(Boolean);
  const draw = () => {
    const L = items(), n = L.filter(x => x[3]).length;
    if(n === L.length){ fin(); try{ QG_toast('🎉 Premiers pas terminés !'); }catch(e){} return; }
    el.className = open ? 'open' : '';
    el.innerHTML = '<button class="fs-h" id="fsH"><b>🚀 Premiers pas</b><span>' + n + '/' + L.length + '</span><i>' + (open ? '▾' : '▸') + '</i></button>'
      + (open ? '<div class="fs-l">' + L.map(([k, ic, t, ok]) => '<button class="fs-i' + (ok ? ' ok' : '') + '" data-fs="' + k + '"><span>' + (ok ? '✅' : ic) + '</span>' + t + '</button>').join('') + '<button class="fs-x" id="fsX">Masquer pour toujours</button></div>' : '');
    el.querySelector('#fsH').onclick = () => { open = !open; lsSet('qg.fs.min', !open); draw(); };
    if(el.querySelector('#fsX')) el.querySelector('#fsX').onclick = fin;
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
  lsSet('qg.tour', true); if(!force) profMark('vu');
  { const hb = document.getElementById('qgHub'); if(hb) hb.remove(); }
  const vis = e => { if(!e) return false; const r = e.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > 0 && r.top < innerHeight * 1.5 && getComputedStyle(e).visibility !== 'hidden'; };
  const byText = (sel, re) => [...document.querySelectorAll(sel)].find(e => re.test((e.textContent || '').trim()) && vis(e));
  const up = (e, sel) => { if(!e) return e; const c = e.closest(sel); if(c && c.getBoundingClientRect().height < innerHeight * 0.6) return c; let p = e; while(p.parentElement && p.parentElement !== document.body && p.parentElement.getBoundingClientRect().height < Math.min(420, innerHeight * 0.6)) p = p.parentElement; return p; };
  const STEPS = [
    [() => byText('button', /^\+?\s*Nouvelle tâche/) || document.getElementById('mAdd'), '✍️ Une chose à faire ? Ajoute-la ici.'],
    [() => document.querySelector('.v8h-idle') || up(byText('h1,h2,h3,b,strong,div', /^Lancer le chrono$/), '.clay,section,.card,[class*=card]'), '⏱️ Touche une matière : le chrono démarre. Tu bosses, il compte.'],
    [() => up(byText('b,strong,div,span', /^Bossé aujourd'hui$/), 'section,div'), '📊 Ici, tout ce que tu as bossé aujourd\'hui.'],
    [() => up(byText('b,strong,h3,div,span', /^Au programme$/), '.clay,section,[class*=card]'), '📋 Tes tâches du jour. ▶ sur une tâche = chrono sur cette tâche.'],
    [() => up(byText('b,strong,h3,div,span', /^Ma journée$/), '.clay,section,[class*=card]'), '🕒 Glisse une tâche sur une heure pour planifier ta journée.'],
    [() => document.querySelector('#spTabs button[data-sp="taches"]') || byText('button', /Tâches$/), '🗂️ Toutes tes tâches, rangées par matière.'],
    [() => byText('button,a', /^Agenda$/) || byText('button', /Agenda/), '📅 Ton agenda, comme Google Agenda.'],
    [() => document.querySelector('#spTabs button[data-sp="stats"]'), '📈 Tes heures de la semaine.'],
    [() => document.getElementById('qgLgBtn'), '🏆 La ligue : ton rang contre les autres. Plus tu bosses, plus tu montes.'],
    [() => byText('button,a', /Toutes les actions/) || document.getElementById('mMore'), '☰ Tout le reste est ici : réglages, couleurs, agenda, profil…']
  ];
  if(!force) STEPS.splice(0, STEPS.length, STEPS[1], STEPS[0], STEPS[8], STEPS[9]); // à l'arrivée : l'essentiel ; la visite complète reste dans « Toutes les actions »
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
  const P = p ? derive(p) : null; window.QG_P = P; window.QG_RAWP = p;
  window.QG_first = !!(p && p.nv && !p.vu); // toute première ouverture du compte
  const name = P ? P.name : 'Louis';
  if(P){ // chaque profil a ses propres réglages sur l'appareil (Louis garde les siens)
    const pre = 'u:' + session.user.id + ':', keep = k => /^qg\.(profiles|lgwork|pwset\.|lgprev\.|mail|saved)/.test(k) || /^sb-/.test(k) || k.startsWith('u:');
    const sp = Storage.prototype, g = sp.getItem, st0 = sp.setItem, rm = sp.removeItem;
    sp.getItem = function(k){ return this === localStorage && !keep(String(k)) ? g.call(this, pre + k) : g.call(this, k); };
    sp.setItem = function(k, v){ return this === localStorage && !keep(String(k)) ? st0.call(this, pre + k, v) : st0.call(this, k, v); };
    sp.removeItem = function(k){ return this === localStorage && !keep(String(k)) ? rm.call(this, pre + k) : rm.call(this, k); };
    if(P.style){ let pr = {}; try{ pr = JSON.parse(localStorage.getItem('qg.prefs') || '{}') || {}; }catch(e){} pr.accent = P.style.accent || pr.accent; pr.bg = P.style.bg || pr.bg; localStorage.setItem('qg.prefs', JSON.stringify(pr)); }
  }
  if(P && !QG_first) lsSet('qg.tour', true);
  rememberProfile(name, session.user.email, session.user.id);
  document.title = QG_nom.get() || (P ? 'Le QG' : 'Le QG de Louis');
  const b = document.body; if(P){ b.classList.add('qgp'); if(!P.modules.ville) b.classList.add('qgp-noville'); if(!P.modules.notes) b.classList.add('qgp-nonotes'); }
  window.QG_EXTRA_ACTIONS = window.QG_EXTRA_ACTIONS || [];
  QG_EXTRA_ACTIONS.push(['Réglages','📷','Mon avatar (photo ou emoji)', () => avatarOpen()]);
  if(P){ QG_EXTRA_ACTIONS.push(['Réglages','👤','Mon profil (matières, options)', () => onboarding(P.raw, saveProfile)]);
    QG_EXTRA_ACTIONS.push(['Réglages','🎨','Fond et couleurs', () => window.QG_colors()]);
    QG_EXTRA_ACTIONS.push(['Réglages','📅','Mon agenda (Google, Apple)', () => window.QG_calSetup()]);
    QG_EXTRA_ACTIONS.push(['Réglages','📲','Installer sur mon téléphone', () => instGo()]); }
  QG_EXTRA_ACTIONS.push(['Réglages','✏️','Nom du QG', () => window.QG_nomEdit()]);
  QG_EXTRA_ACTIONS.push(['Réglages','🔁','Changer de profil', () => { try{ sessionStorage.removeItem('qg.entered'); }catch(e){} location.reload(); }]);
  QG_EXTRA_ACTIONS.push(['Réglages','🔑','Mon mot de passe', () => window.QG_setPassword(false)]);
  if(P && !P.modules.google) gNeedAuth = false;
  lgStart(name); setTimeout(() => { if(pushState() === "granted") lgEnablePush(true); }, 4000);
  QG_EXTRA_ACTIONS.push(['Réglages','🤖','Relier mon Claude au QG', () => claudeLink()]);
  if(P) QG_EXTRA_ACTIONS.push(['Stats','📊','Mes notes', () => notesOpen()]);
  QG_EXTRA_ACTIONS.push(['Stats','🏅','Mes records', () => recordsOpen()], ['Stats','⏳','Compte à rebours des exams', () => examsOpen()], ['Stats','🎙️','Vocaux', () => voOpen()], ['Stats','📱','Widget iPhone', () => widgetOpen()], ['Stats','🎲','Pari de la semaine', () => lgOpen('paris')], ['Stats','📥','Importer mes notes (Moodle, Pronote)', () => moodleGuide()], ['Stats','🏙️','Les villes et les trocs', () => villesOpen()], ['Stats','🎓','Ma classe', () => classeOpen()]);
  QG_EXTRA_ACTIONS.push(['Réglages','🧭','Visite guidée', () => qgTour(true)]);
  QG_EXTRA_ACTIONS.push(['Réglages','📌','Remettre les boutons flottants à leur place', () => window.QG_resetPos()]);
  QG_EXTRA_ACTIONS.push(['Réglages','🎓','Refaire les premiers pas guidés', () => window.QG_guide()]);
  if(P){ setTimeout(() => { if(QG_first) qgTour(false, () => firstSteps(P)); else firstSteps(P); calBanner(P); askSexe(); }, 3000); setInterval(instTip, 8000); }
  moodleInbox();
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
/* ---------- LA LIGUE : classement, défis, trophées, sessions live, fil, objectif hebdo ---------- */
const DIVS = [['Bronze','🥉','#c98a4b'],['Argent','🥈','#a9b4c2'],['Or','🥇','#f2b632'],['Saphir','💠','#3d7bfd'],['Rubis','♦️','#e0306a'],['Émeraude','💚','#25b86a'],['Améthyste','🔮','#9b59d0'],['Diamant','💎','#45c8f0']];
const LG = { rows: [], me: null, last: null, open: false, myName: 'Louis', started: false, feed: [], chs: [], tab: 'all' };
const fhL = s => { const m = Math.round((s || 0) / 60); return m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0'); };
const ymdL = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function curMon(){ const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); return ymdL(d); }
async function lgFn(body){ const { data, error } = await sb.functions.invoke('league', { body }); if(error){ let j = null; try{ j = await error.context.json(); }catch(e){} throw Object.assign(new Error((j && (j.message || j.code)) || error.message), { code: j && j.code }); } return data; }
const lgToast = m => { if(window.QG_toast) QG_toast(m); else console.log(m); };
const weekOf = r => { const mon = curMon(); let s = 0; Object.entries(r.days || {}).forEach(([d, v]) => { if(d >= mon) s += +v || 0; }); return Math.max(s, r.week === mon ? r.secs || 0 : 0); };
const isLive = r => r && r.live_since && (Date.now() - new Date(r.updated_at || 0).getTime() < 5 * 60e3);
function myDivRows(){ const me = LG.me; if(!me) return []; return LG.rows.filter(r => r.division === me.division).map(r => ({ ...r, s: weekOf(r) })).sort((a, b) => b.s - a.s || a.name.localeCompare(b.name)); }
function allRows(){ return LG.rows.map(r => ({ ...r, s: weekOf(r) })).sort((a, b) => b.s - a.s || a.name.localeCompare(b.name)); }
async function lgLoad(){
  const u = await uid();
  const [r1, r2, r3] = await Promise.all([ sb.from('qg_league').select('*'), sb.from('qg_feed').select('*').order('at', { ascending:false }).limit(60), sb.from('qg_challenges').select('*').order('created_at', { ascending:false }).limit(40) ]);
  if(r1.data){ LG.rows = r1.data; LG.me = r1.data.find(r => r.owner === u) || LG.me; }
  if(r2.data) LG.feed = r2.data; if(r3.data) LG.chs = r3.data; phLoad();
}
/* trophées détectés ici, annoncés à toute la ligue par le serveur */
function trophies(W, days, sess){
  const now = new Date(), h = now.getHours(), wd = now.getDay(), today = ymdL(now), md = (now.getMonth() + 1) * 100 + now.getDate();
  const tSec = (days || {})[today] || 0, got = lsGet('qg.troph', {}), fire = (code, key) => { if(got[key]) return; got[key] = 1; lsSet('qg.troph', got); lgFn({ action:'notify', kind:'trophy', code }).catch(() => {}); };
  if(W.running){
    if(h < 4) fire('night', 'night:' + today);
    if(h >= 5 && h < 7) fire('early', 'early:' + today);
    if(wd === 0 && h >= 21) fire('sunday', 'sun:' + today);
    if(wd === 5 && h >= 20) fire('friday', 'fri:' + today);
    if(wd === 6 && h < 10) fire('saturday', 'sat:' + today);
    if([1224, 1225, 1231, 101].includes(md)) fire('holiday', 'hol:' + today);
    if(sess && Date.now() - sess.start >= 4 * 3600e3) fire('marathon', 'mar:' + sess.start);
    const prev = [1, 2, 3].map(k => { const d = new Date(); d.setDate(d.getDate() - k); return (days || {})[ymdL(d)] || 0; });
    if(prev.every(v => !v) && Object.keys(days || {}).length > 1) fire('comeback', 'cb:' + today);
  }
  if(tSec >= 6 * 3600) fire('beast6', 'b6:' + today);
  if(tSec >= 10 * 3600) fire('beast10', 'b10:' + today);
  if(W.tot >= 30 * 3600) fire('week30', 'w30:' + curMon());
  const done = window.QG_doneToday ? QG_doneToday() : 0;
  [3, 5].forEach(n => { if(done >= n && !got['tk' + n + ':' + today]){ got['tk' + n + ':' + today] = 1; lsSet('qg.troph', got); lgFn({ action:'notify', kind:'feed', fk:'tasks', key:'tk' + n + today, text:'✅ ' + LG.myName + ' a fini ' + n + ' tâches aujourd\'hui' }).catch(() => {}); } });
  if(done >= 10) fire('tasks10', 'tk10:' + today);
}
async function lgSync(){
  const W = window.QG_weekWork && QG_weekWork(); if(!W) return;
  const u = await uid(), secs = W.tot, week = W.mon, days = (window.QG_dayWork && QG_dayWork(40)) || {};
  // session de travail (pour le live et le marathon)
  let sess = lsGet('qg.sess', null), now = Date.now(), newSess = false;
  const todayW = days[ymdL(new Date())] || 0, subj = window.QG_runSubj ? QG_runSubj() : null;
  // fin de session : plus de chrono depuis 15 min → on annonce si ça valait le coup
  if(sess && !sess.ended && now - sess.last > 15 * 60e3){ sess.ended = true; lsSet('qg.sess', sess);
    const dur = Math.round((sess.w || 0) - (sess.w0 || 0));
    if(dur >= 45 * 60 && now - sess.last < 3 * 3600e3) lgFn({ action:'notify', kind:'session_end', secs: dur, subj: (lsGet('qg.showTask', true) && sess.subj) || 'boulot' }).catch(() => {}); }
  if(W.running){
    if(!sess || now - sess.last > 15 * 60e3){ sess = { start: now, last: now, w0: todayW, w: todayW, subj }; newSess = true; }
    else { sess.last = now; if(sess.day && sess.day !== ymdL(new Date())) sess.w0 -= (sess.dayW || 0); sess.w = Math.max(sess.w || 0, todayW); if(subj) sess.subj = subj; }
    sess.day = ymdL(new Date()); sess.dayW = todayW; lsSet('qg.sess', sess); }
  const liveSince = W.running && sess ? new Date(sess.start).toISOString() : null;
  const before = allRows(), mineBefore = LG.last;
  const row = { owner: u, name: LG.myName, week, secs, days, live_since: liveSince, live_subj: W.running && lsGet('qg.showTask', true) ? subj : null };
  // l'avatar se change dans avatarOpen : ici on ne l'envoie que s'il n'y en a pas encore
  if(window.QG_P && QG_P.avatar && !(LG.me && LG.me.avatar)) row.avatar = QG_P.avatar;
  if(window.QG_P && QG_P.sexe) row.sexe = QG_P.sexe;
  const vsnap = villeRow(); if(vsnap) row.ville = vsnap;
  if(!W.running) row.live_with = null;
  // le chrono tourne sur un autre de mes appareils : celui-ci ne touche pas à mon direct
  if(otherDev()) ['live_since', 'live_subj', 'live_with'].forEach(k => delete row[k]);
  const sig = JSON.stringify([secs, week, LG.myName, row.avatar, liveSince, row.live_subj, days, row.sexe, vsnap && { ...vsnap, run: runSig(vsnap.run) }]);
  if(sig !== LG.sig || now - (LG.at || 0) > 120e3){ const { error } = await sb.from('qg_league').upsert(row); if(!error){ LG.sig = sig; LG.at = now; } else console.warn('ligue', error.message); }
  await lgLoad();
  if(LG.me && mineBefore != null && secs > mineBefore){
    before.filter(o => o.owner !== u && o.s >= mineBefore && o.s < secs && o.s > 0).slice(0, 3).forEach(o => lgFn({ action:'notify', kind:'overtake', to:o.owner }).catch(() => {}));
  }
  if(newSess){ const j = lsGet('qg.joinTo', null); if(j && now - j.at < 20 * 60e3){ lsSet('qg.joinTo', null); sb.from('qg_league').update({ live_with: j.to }).eq('owner', u).then(() => {}); lgFn({ action:'notify', kind:'join', to:j.to }).catch(() => {}); } else lgFn({ action:'notify', kind:'working' }).catch(() => {}); }
  try{ trophies(W, days, sess); }catch(e){ console.warn(e); }
  LG.last = secs; lgBtn(); if(LG.open) lgDraw(); hubDraw();
}
function unseen(){ const seen = lsGet('qg.feedSeen', 0); return LG.feed.filter(f => f.owner !== (LG.me || {}).owner && new Date(f.at).getTime() > seen).length; }
function pendingIn(){ const me = LG.me; return me ? LG.chs.filter(c => c.status === 'pending' && c.b === me.owner).length : 0; }
/* boutons flottants : appui long puis glisser pour les mettre où on veut (position gardée sur l'appareil) */
const posKey = k => 'qg.pos.' + k;
function applyPos(el, k){ const p = lsGet(posKey(k), null); if(!p) return false;
  const x = Math.max(4, Math.min(innerWidth - el.offsetWidth - 4, p.x * innerWidth)), y = Math.max(4, Math.min(innerHeight - el.offsetHeight - 4, p.y * innerHeight));
  [['left', x + 'px'], ['top', y + 'px'], ['right', 'auto'], ['bottom', 'auto'], ['transform', 'none']].forEach(([a, v]) => el.style.setProperty(a, v, 'important')); return true; }
function makeDrag(el, k){
  if(!el || el.dataset.qgDrag) return; el.dataset.qgDrag = k; applyPos(el, k);
  let t = null, on = false, sx = 0, sy = 0, ox = 0, oy = 0, moved = false;
  const start = e => { if(e.button > 0) return; const P = e.touches ? e.touches[0] : e; sx = P.clientX; sy = P.clientY; moved = false;
    t = setTimeout(() => { on = true; const r = el.getBoundingClientRect(); ox = sx - r.left; oy = sy - r.top; el.classList.add('qg-dragging'); try{ navigator.vibrate && navigator.vibrate(15); }catch(_){} }, 420); };
  const move = e => { const P = e.touches ? e.touches[0] : e;
    if(!on){ if(t && Math.hypot(P.clientX - sx, P.clientY - sy) > 10){ clearTimeout(t); t = null; } return; }
    e.preventDefault(); moved = true; const x = Math.max(4, Math.min(innerWidth - el.offsetWidth - 4, P.clientX - ox)), y = Math.max(4, Math.min(innerHeight - el.offsetHeight - 4, P.clientY - oy));
    [['left', x + 'px'], ['top', y + 'px'], ['right', 'auto'], ['bottom', 'auto'], ['transform', 'none']].forEach(([a, v]) => el.style.setProperty(a, v, 'important')); };
  const end = () => { clearTimeout(t); t = null; if(!on) return; on = false; el.classList.remove('qg-dragging');
    if(moved){ const r = el.getBoundingClientRect(); lsSet(posKey(k), { x: r.left / innerWidth, y: r.top / innerHeight }); el.addEventListener('click', ev => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true }); lgToast('📌 Bouton déplacé (appui long pour le rebouger)'); } };
  el.addEventListener('touchstart', start, { passive: true }); el.addEventListener('touchmove', move, { passive: false }); el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  el.addEventListener('mousedown', start); addEventListener('mousemove', move); addEventListener('mouseup', end);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
function dragScan(){ makeDrag(document.getElementById('qgLgBtn'), 'lg'); makeDrag(document.getElementById('askFab'), 'claude'); document.querySelectorAll('.wdg-add').forEach(el => makeDrag(el, 'minuteur')); }
let dragQ = false;
new MutationObserver(() => { if(dragQ) return; dragQ = true; requestAnimationFrame(() => { dragQ = false; dragScan(); }); }).observe(document.documentElement, { childList: true, subtree: true });
addEventListener('resize', () => [['qgLgBtn', 'lg'], ['askFab', 'claude']].forEach(([id, k]) => { const el = document.getElementById(id); if(el) applyPos(el, k); }));
window.QG_resetPos = () => { ['lg', 'claude', 'minuteur'].forEach(k => localStorage.removeItem(posKey(k))); location.reload(); };
/* sans position choisie, les boutons flottants de droite s'empilent sans se chevaucher : Claude en bas, minuteur au-dessus, ligue tout en haut */
function lgPlace(){
  const C = document.getElementById('askFab'), M = [...document.querySelectorAll('.wdg-add')].find(x => x.offsetWidth), L = document.getElementById('qgLgBtn');
  const free = (el, k) => el && el.offsetWidth && !lsGet(posKey(k), null);
  let top = null, right = 18;
  if(C && C.offsetWidth){ const r = C.getBoundingClientRect(); top = r.top; right = innerWidth - r.right; }
  if(free(M, 'minuteur')){ if(top != null){ M.style.setProperty('bottom', Math.round(innerHeight - top + 8) + 'px', 'important'); M.style.setProperty('right', Math.round(right) + 'px', 'important'); }
    const r = M.getBoundingClientRect(); top = r.top; right = innerWidth - r.right; }
  if(free(L, 'lg')){ if(top != null){ L.style.setProperty('bottom', Math.round(innerHeight - top + 8) + 'px', 'important'); L.style.setProperty('right', Math.round(right) + 'px', 'important'); } else { L.style.removeProperty('bottom'); L.style.removeProperty('right'); } }
}
let placeT = null; new MutationObserver(() => { clearTimeout(placeT); placeT = setTimeout(lgPlace, 60); }).observe(document.documentElement, { childList: true, subtree: true });
function lgBtn(){
  let b = document.getElementById('qgLgBtn');
  if(!b){ b = document.createElement('button'); b.id = 'qgLgBtn'; b.onclick = () => lgOpen(); document.body.appendChild(b); addEventListener('resize', lgPlace); setInterval(lgPlace, 3000); }
  lgPlace();
  const me = LG.me; if(!me){ b.textContent = '🏆 Ligue'; return; }
  const L = allRows(), r = L.findIndex(x => x.owner === me.owner) + 1, D = DIVS[me.division] || DIVS[0], n = unseen() + pendingIn();
  b.innerHTML = '🏆 <b>' + (r || '–') + '<sup>' + (r === 1 ? 'er' : 'e') + '</sup></b><small>sur ' + L.length + '</small>' + (n ? '<em class="lg-dot">' + n + '</em>' : '');
  b.style.setProperty('--lg', D[2]);
  try{ lgCard(); }catch(e){}
  hubLive();
}
function seasonLeft(){ const d = new Date(), end = new Date(d); end.setDate(d.getDate() + (7 - (d.getDay() + 6) % 7)); end.setHours(0, 0, 0, 0); const ms = end - d, h = Math.floor(ms / 3600e3); return h >= 24 ? Math.floor(h / 24) + ' j ' + (h % 24) + ' h' : h + ' h ' + Math.floor(ms % 3600e3 / 60e3) + ' min'; }
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function pushState(){ if(!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return isIOS && !standalone ? 'ios' : 'no'; return Notification.permission; }
const avOf = r => (r && phOf(r.owner) ? phImg(r.owner) : r && r.avatar ? '<span class="lg-emo">' + escH(r.avatar) + '</span>' : escH(((r && r.name) || '?')[0].toUpperCase())) + (typeof avTier === 'function' && avTier(r) ? '<b class="av-lv" title="' + avTier(r)[2] + '">' + avTier(r)[1] + '</b>' : '');
const nameOf = id => (LG.rows.find(r => r.owner === id) || {}).name || '?';
const ago = t => { const m = Math.round((Date.now() - new Date(t).getTime()) / 60e3); return m < 1 ? 'à l\'instant' : m < 60 ? 'il y a ' + m + ' min' : m < 1440 ? 'il y a ' + Math.floor(m / 60) + ' h' : 'il y a ' + Math.floor(m / 1440) + ' j'; };
function podium(L, meId){
  const P3 = [L[1], L[0], L[2]], cls = ['p2','p1','p3'], med = ['🥈','🥇','🥉'];
  return '<div class="lg-pod">' + P3.map((r, i) => r ? '<div class="lg-pc ' + cls[i] + (r.owner === meId ? ' me' : '') + '"><div class="lg-pav">' + avOf(r) + '<i>' + med[i] + '</i>' + (isLive(r) ? '<u class="lg-live">LIVE</u>' : '') + '</div><b>' + escH(r.name) + '</b><span>' + fhL(r.s) + '</span><div class="lg-step">' + (i === 1 ? 1 : i === 0 ? 2 : 3) + '</div></div>' : '<div class="lg-pc ' + cls[i] + ' empty"><div class="lg-step"></div></div>').join('') + '</div>';
}
function goalBar(me){
  const g = me.goal_h || 0, ws = weekOf(me);
  if(!g) return '<button class="lg-goal none" id="lgGoal">🎯 Fixe ton objectif de la semaine</button>';
  const pct = Math.min(100, Math.round(ws / (g * 3600) * 100));
  return '<button class="lg-goal" id="lgGoal"><span>🎯 Objectif : <b>' + fhL(ws) + '</b> / ' + g + ' h</span><i><s style="width:' + pct + '%"></s></i><small>' + (pct >= 100 ? 'Atteint 🎉' : pct + ' %') + '</small></button>';
}
function lgDraw(){
  const m = document.getElementById('qgLg'); if(!m) return;
  const me = LG.me, D = me ? DIVS[me.division] || DIVS[0] : DIVS[0], tab = LG.tab;
  const tabs = [['all','🏆 Tous'],['div',D[1] + ' Ma division'],['mois','📅 Mois'],['pires','💀 Pires'],['paris','🎲 Paris'],['fil','📣 Fil' + (unseen() ? ' (' + unseen() + ')' : '')],['defis','⚔️ Défis' + (pendingIn() ? ' (' + pendingIn() + ')' : '')]];
  let body = '';
  if(tab === 'div' || tab === 'all'){
    const L = tab === 'all' ? allRows() : myDivRows();
    const n = L.length, inDiv = tab === 'div';
    const up = inDiv && me && me.division < DIVS.length - 1 && n >= 2 ? Math.max(1, Math.floor(n * 0.3)) : 0, down = inDiv && me && me.division > 0 && n >= 3 ? Math.max(1, Math.floor(n * 0.3)) : 0;
    const myI = me ? L.findIndex(r => r.owner === me.owner) : -1;
    const gap = myI > 0 ? '⚔️ Encore <b>' + fhL(L[myI - 1].s - L[myI].s + 60) + '</b> pour passer devant <b>' + escH(L[myI - 1].name) + '</b>' : myI === 0 && n > 1 ? '👑 Tu mènes ! <b>' + escH(L[1].name) + '</b> est à ' + fhL(L[0].s - L[1].s) : '';
    body = (n ? podium(L, me && me.owner) : '') + (gap ? '<div class="lg-gap">' + gap + '</div>' : '') + (me ? goalBar(me) : '')
      + '<div class="lg-list">' + (n ? L.map((r, i) => {
        const zone = i < up ? 'up' : (i >= n - down ? 'down' : ''), mine = me && r.owner === me.owner;
        return (i === 0 && up ? '<div class="lg-line up">▲ Montent en ' + (DIVS[me.division + 1] || D)[0] + ' lundi</div>' : '') + (i === up && up ? '<div class="lg-line"></div>' : '') + (i === n - down && down ? '<div class="lg-line down">▼ Redescendent en ' + (DIVS[me.division - 1] || D)[0] + '</div>' : '')
          + '<div class="lg-row ' + zone + (mine ? ' me' : '') + '"><span class="lg-r">' + (i + 1) + '</span><span class="lg-av">' + avOf(r) + '</span><span class="lg-n">' + escH(r.name) + (mine ? ' (toi)' : '') + (isOn(r) ? ' <u class="lg-live' + (isLive(r) ? '">LIVE' : ' pz">PAUSE') + '</u>' : '') + (inDiv ? '' : ' <small>' + (DIVS[r.division] || DIVS[0])[1] + '</small>') + '</span><span class="lg-h">' + fhL(r.s) + '</span>'
          + (mine ? '<span></span><span></span>' : '<button class="lg-poke" data-duel="' + r.owner + '" title="Le défier">⚔️</button><button class="lg-poke" data-poke="' + r.owner + '" title="Le secouer">👊</button>') + '</div>';
      }).join('') : '<p class="lg-empty">Lance ton chrono pour entrer dans la ligue.</p>') + '</div>'
      + '<p class="lg-rules">Seul le <b>chrono</b> sur tes matières compte (hors pauses).' + (inDiv ? ' Lundi, les 30 % du haut montent, ceux du bas descendent.' : '') + ' ⚔️ = défier · 👊 = secouer.</p>';
  } else if(tab === 'mois'){ body = tabMois(me);
  } else if(tab === 'pires'){ body = tabPires(me);
  } else if(tab === 'paris'){ body = tabParis(me);
  } else if(tab === 'fil'){
    lsSet('qg.feedSeen', Date.now());
    body = '<div class="lg-feed">' + (LG.feed.length ? LG.feed.map(f => {
      const R = Object.entries(f.reactions || {}), myId = me && me.owner;
      return '<div class="fd"><span class="lg-av">' + avOf(f) + '</span><div class="fd-b"><p>' + escH(f.text) + '</p><small>' + ago(f.at) + '</small><div class="fd-r">'
        + R.map(([e, L]) => '<button class="fd-e' + (L.includes(myId) ? ' on' : '') + '" data-re="' + f.id + '" data-emo="' + escH(e) + '" title="' + escH(L.map(nameOf).join(', ')) + '">' + escH(e) + ' ' + L.length + '</button>').join('')
        + '<button class="fd-add" data-add="' + f.id + '">＋😀</button></div></div></div>';
    }).join('') : '<p class="lg-empty">Rien pour l\'instant. Lance un chrono pour mettre l\'ambiance.</p>') + '</div>';
  } else {
    const myId = me && me.owner, sc = (c, who) => { let s = 0; const r = LG.rows.find(x => x.owner === who); if(!r || !c.start_day) return 0; const endD = ymdL(new Date(new Date(c.end_at).getTime() - 1000)); Object.entries(r.days || {}).forEach(([d, v]) => { if(d >= c.start_day && d <= endD) s += +v || 0; }); return s; };
    const fmtEnd = t => new Date(t).toLocaleString('fr-FR', { weekday:'long', hour:'2-digit', minute:'2-digit' });
    const mine = LG.chs.filter(c => c.a === myId || c.b === myId), act = mine.filter(c => c.status === 'active'), pin = mine.filter(c => c.status === 'pending' && c.b === myId), pout = mine.filter(c => c.status === 'pending' && c.a === myId), old = mine.filter(c => ['done','declined','expired'].includes(c.status)).slice(0, 8);
    body = '<div class="qch-l">'
      + pin.map(c => '<div class="qch qch-in"><b>⚔️ ' + escH(c.a_name) + ' te défie</b><p>Qui bosse le plus d\'ici ' + fmtEnd(c.end_at) + ' ?</p><div class="qch-btns"><button class="qch-no" data-ans="' + c.id + '" data-acc="0">🐔 Refuser</button><button class="qch-yes" data-ans="' + c.id + '" data-acc="1">⚔️ Accepter</button></div></div>').join('')
      + act.map(c => { const o = c.a === myId ? c.b : c.a, a = sc(c, myId), b = sc(c, o), t = Math.max(a + b, 1); return '<div class="qch qch-act"><b>⚔️ Toi contre ' + escH(nameOf(o)) + '</b><small>Fin ' + fmtEnd(c.end_at) + '</small><div class="qch-bar"><s style="width:' + Math.round(a / t * 100) + '%"></s></div><div class="qch-sc"><span>Toi ' + fhL(a) + '</span><span>' + fhL(b) + ' ' + escH(nameOf(o)) + '</span></div><p class="qch-st">' + (a > b ? '😎 Tu mènes' : a < b ? '😬 Tu perds' : '🤝 Égalité') + '</p></div>'; }).join('')
      + pout.map(c => '<div class="qch"><b>⏳ Défi envoyé à ' + escH(c.b_name) + '</b><small>En attente de sa réponse…</small></div>').join('')
      + (!pin.length && !act.length && !pout.length ? '<p class="lg-empty">Aucun défi en cours. Touche ⚔️ à côté d\'un joueur dans le classement pour le défier.</p>' : '')
      + (old.length ? '<p class="qch-h">Historique</p>' + old.map(c => { const o = c.a === myId ? c.b_name : c.a_name, res = c.result || {}, a = c.a === myId ? res.a : res.b, b = c.a === myId ? res.b : res.a; return '<div class="qch qch-old">' + (c.status === 'done' ? (c.leader === myId ? '🏆 Gagné' : !c.leader ? '🤝 Égalité' : '💀 Perdu') + ' contre ' + escH(o) + ' (' + fhL(a) + ' – ' + fhL(b) + ')' : c.status === 'declined' ? '🐔 Refusé' + (c.b === myId ? ' par toi' : ' par ' + escH(o)) : '👻 Expiré (' + escH(o) + ')') + '</div>'; }).join('') : '')
      + '</div>';
  }
  const ps = pushState();
  m.querySelector('.lg-box').innerHTML = '<button class="lg-x" id="lgX">✕</button><button class="ct-b lg-home" data-home>🏠 Accueil</button>'
    + '<div class="lg-head" style="--lg:' + D[2] + '"><div class="lg-badge">' + (tab === 'div' ? D[1] : '🏆') + '</div><h2>' + (tab === 'div' ? 'Division ' + D[0] : 'Classement') + '</h2><p>⏳ Fin de la saison dans <b>' + seasonLeft() + '</b></p></div>'
    + (me && me.prev && me.prev.week && !lsGet('qg.lgprev.' + me.prev.week, false) ? '<div class="lg-prev">' + (me.prev.to > me.prev.from ? '🎉 Tu es monté' : me.prev.to < me.prev.from ? '📉 Tu es descendu' : '🏁 Tu es resté') + ' en <b>' + DIVS[me.prev.to][0] + '</b> la semaine dernière. <button id="lgPrevOk">OK</button></div>' : '')
    + '<div class="lg-tabs">' + tabs.map(([k, l]) => '<button class="' + (k === tab ? 'on' : '') + '" data-tab="' + k + '">' + l + '</button>').join('') + '</div>' + body
    + (ps === 'granted' ? '' : '<div class="lg-notif">' + (ps === 'ios' ? '🔔 Pour les notifs : installe le QG sur l\'écran d\'accueil. <button id="lgInst">Voir comment</button>' : ps === 'no' ? 'Ce navigateur ne gère pas les notifs.' : ps === 'denied' ? '🔕 Notifs bloquées : autorise-les dans les réglages pour ce site.' : '<button id="lgPush" class="lg-main">🔔 Activer les notifs</button><small>Sans ça, tu rates les défis, les dépassements et le chambrage.</small>') + '</div>');
  const $m = s => m.querySelector(s);
  $m('#lgX').onclick = lgClose;
  m.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { LG.tab = b.dataset.tab; lgDraw(); lgBtn(); });
  const bn = m.querySelector('#betNew'); if(bn) bn.onclick = () => betNew();
  if($m('#lgPrevOk')) $m('#lgPrevOk').onclick = () => { lsSet('qg.lgprev.' + me.prev.week, true); lgDraw(); };
  if($m('#lgGoal')) $m('#lgGoal').onclick = goalSet;
  m.querySelectorAll('[data-poke]').forEach(b => b.onclick = async () => { b.disabled = true; try{ const r = await lgFn({ action:'notify', kind:'nudge', to: b.dataset.poke }); lgToast(r.sent ? '👊 Secoué !' : '👊 Envoyé (pas encore de notifs chez ' + gx(b.dataset.poke, 'lui', 'elle') + ')'); }catch(e){ lgToast(e.code === 'too_soon' ? 'Déjà secoué il y a moins d\'une heure' : 'Pas envoyé'); } });
  m.querySelectorAll('[data-duel]').forEach(b => b.onclick = () => duelSheet(b.dataset.duel));
  m.querySelectorAll('[data-ans]').forEach(b => b.onclick = async () => { b.disabled = true; try{ await lgFn({ action:'challenge', op:'answer', id:b.dataset.ans, accept: b.dataset.acc === '1' }); lgToast(b.dataset.acc === '1' ? '⚔️ Défi accepté. Au boulot.' : '🐔 Défi refusé. ' + gx((LG.chs.find(c => c.id == b.dataset.ans) || {}).a, 'Il', 'Elle') + ' va le savoir.'); await lgLoad(); lgDraw(); lgBtn(); }catch(e){ lgToast('Pas envoyé'); b.disabled = false; } });
  m.querySelectorAll('[data-re]').forEach(b => b.onclick = () => react(+b.dataset.re, b.dataset.emo));
  m.querySelectorAll('[data-add]').forEach(b => b.onclick = () => emojiPick(+b.dataset.add));
  if($m('#lgPush')) $m('#lgPush').onclick = lgEnablePush;
  if($m('#lgInst')) $m('#lgInst').onclick = () => { lgClose(); installGuide(); };
}
function sheet(html, bind){ const d = document.createElement('div'); d.className = 'lg-sheet'; d.innerHTML = '<div class="lg-sbox">' + html + '</div>'; d.onclick = e => { if(e.target === d) d.remove(); }; document.body.appendChild(d); bind(d); return d; }
function duelSheet(to){
  const o = LG.rows.find(r => r.owner === to); if(!o) return;
  const at = (days, h) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, 0, 0, 0); return d; };
  const sun = (() => { const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7)); d.setHours(23, 59, 0, 0); if(d - new Date() < 3600e3) d.setDate(d.getDate() + 7); return d; })();
  const opts = [['Ce soir minuit', at(1, 0)], ['Demain soir', at(2, 0)], ['Dimanche soir', sun], ['Dans 3 jours', at(3, 23)], ['Dans 7 jours', at(7, 23)]].filter(x => x[1] - new Date() > 40 * 60e3);
  sheet('<h3>⚔️ Défier ' + escH(o.name) + '</h3><p>Qui bosse le plus (chrono) d\'ici…</p>' + opts.map((x, i) => '<button class="lg-opt" data-i="' + i + '">' + x[0] + '<small>' + x[1].toLocaleString('fr-FR', { weekday:'short', day:'numeric', hour:'2-digit', minute:'2-digit' }) + '</small></button>').join('') + '<button class="lg-cancel">Annuler</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove();
    d.querySelectorAll('.lg-opt').forEach(b => b.onclick = async () => { b.disabled = true; try{ await lgFn({ action:'challenge', op:'new', to, end_at: opts[+b.dataset.i][1].toISOString() }); d.remove(); lgToast('⚔️ Défi envoyé à ' + o.name + '. On verra si ' + gx(o.owner, 'il', 'elle') + ' a le cran.'); LG.tab = 'defis'; await lgLoad(); lgDraw(); }catch(e){ lgToast(e.code === 'already' ? 'Vous avez déjà un défi en cours' : 'Pas envoyé'); b.disabled = false; } });
  });
}
async function react(id, emo){
  const { data, error } = await sb.rpc('qg_react', { fid: id, emo }); if(error){ lgToast('Réaction pas envoyée'); return; }
  const f = LG.feed.find(x => x.id === id); if(f){ f.reactions = data; const mine = (data[emo] || []).includes((LG.me || {}).owner); if(mine) lgFn({ action:'react', id, emoji: emo }).catch(() => {}); }
  lgDraw();
}
function emojiPick(id){
  const quick = ['🔥','💀','😂','👏','🫡','🤡','😭','🐐','💪','🧠','👀','🫠'];
  sheet('<h3>Réagir</h3><div class="ej-q">' + quick.map(e => '<button data-e="' + e + '">' + e + '</button>').join('') + '</div><p>Ou n\'importe quel emoji :</p><div class="ej-in"><input id="ejIn" placeholder="Tape ou colle un emoji 😜" maxlength="16" autocomplete="off"><button id="ejGo">OK</button></div><p class="ej-err" id="ejErr"></p>', d => {
    const go = e => { e = (e || '').trim(); if(!e || !/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(e) || /[a-z0-9]/i.test(e)){ d.querySelector('#ejErr').textContent = 'Mets un emoji (pas du texte)'; return; } d.remove(); react(id, [...e].slice(0, 8).join('')); };
    d.querySelectorAll('[data-e]').forEach(b => b.onclick = () => go(b.dataset.e));
    d.querySelector('#ejGo').onclick = () => go(d.querySelector('#ejIn').value);
    d.querySelector('#ejIn').onkeydown = e => { if(e.key === 'Enter') go(e.target.value); };
  });
}
window.QG_askSexe = () => askSexe();
function askSexe(){
  const P = window.QG_P; if(!P || P.sexe || lsGet('qg.sxAsked', false)) return;
  let n = 0; const t = setInterval(() => { if(++n > 120){ clearInterval(t); return; } if(document.querySelector('#qgOnb,#qgTour,#qgHub,#qgCoach,#qgInst,#qgLogin,#qgPw,#qgGG,#qgNP,#qgNotes,.lg-sheet,#qgRace,#qgCity,.cp') || document.querySelector('#modalRoot .modal')) return; clearInterval(t); lsSet('qg.sxAsked', true);
    sheet('<h3>😏 Petite question</h3><p>Les notifs te chambrent. Pour qu\'elles le fassent au bon genre : t\'es…</p><div class="gl-q">' + SEXES.map(([k, t]) => '<button data-sx="' + k + '">' + t + '</button>').join('') + '</div>', d => {
      d.querySelectorAll('[data-sx]').forEach(b => b.onclick = async () => { d.remove(); const sx = b.dataset.sx; window.QG_P.sexe = sx; const raw = window.QG_RAWP; if(raw){ raw.sexe = sx; raw.updated = Date.now(); try{ await setDoc('meta/profile', raw); }catch(e){} } LG.sig = null; lgToast('C\'est noté 👌'); try{ await lgSync(); }catch(e){} });
    });
  }, 5000);
}
function goalSet(){
  const cur = (LG.me && LG.me.goal_h) || 0;
  sheet('<h3>🎯 Objectif de la semaine</h3><p>Combien d\'heures de chrono tu vises cette semaine ?</p><div class="gl-q">' + [5, 10, 15, 20, 25, 30, 35, 40].map(h => '<button class="' + (h === cur ? 'on' : '') + '" data-h="' + h + '">' + h + ' h</button>').join('') + '</div><button class="lg-cancel" data-h="0">' + (cur ? 'Retirer l\'objectif' : 'Annuler') + '</button>', d => {
    d.querySelectorAll('[data-h]').forEach(b => b.onclick = async () => { const h = +b.dataset.h; d.remove(); if(!h && !cur) return; const { error } = await sb.from('qg_league').update({ goal_h: h || null }).eq('owner', await uid()); if(error) return lgToast('Pas enregistré'); lgToast(h ? '🎯 Objectif : ' + h + ' h cette semaine. On va voir.' : 'Objectif retiré'); await lgLoad(); lgBtn(); if(LG.open) lgDraw(); });
  });
}
/* ---------- LA COURSE : chacun avance tant que son chrono tourne ----------
   L'état de chacun voyage dans sa ligne de la ligue (ville.run et ville.msg).
   Distance = temps de chrono depuis le départ de la course (le moment où quelqu'un a rejoint). */
const RACE_MSG_GAP = 30 * 60e3, FRESH = 5 * 60e3;
const devId = () => { let d = lsGet('qg.dev', null); if(!d){ d = Math.random().toString(36).slice(2, 10); lsSet('qg.dev', d); } return d; };
const rowAge = r => Date.now() - new Date(r.updated_at || 0).getTime();
const otherDev = () => { const v = LG.me && LG.me.ville && LG.me.ville.run; return !!(v && v.dev !== devId() && v.st !== 'stop' && Date.now() - v.at < FRESH && !(window.QG_run && QG_run())); };
const getRace = () => lsGet('qg.race', null);
const runSig = v => v && [v.st, v.t, v.c, v.hid, v.since, v.race && v.race.h, v.race && v.race.t0];
const raceW = t0 => window.QG_workSince ? QG_workSince(ymdL(new Date(t0))) : null;
const dayWork0 = t0 => (window.QG_workSince && QG_workSince(ymdL(new Date(t0)))) || 0;
const myDist = R => { const w = dayWork0(R.t0) - R.base - (R.x || 0); return Math.max(0, Math.min(w, (Date.now() - R.t0) / 1000)); };
function myRun(){
  const R = window.QG_run && QG_run(), race = getRace(); if(!R && !race) return null;
  const s = lsGet('qg.sess', null), show = lsGet('qg.showTask', true), title = R && show && R.t && R.t !== R.c ? R.t.slice(0, 80) : '';
  return { dev: devId(), st: R ? R.st : 'stop', t: title, c: R && show ? R.c : '', col: R && show ? R.col : '', ...(show ? {} : { hid: 1 }), since: R ? R.since : (race.gone || Date.now()), s0: s && !s.ended ? s.start : null, at: Date.now(), race: race ? { h: race.h, t0: race.t0, d: Math.round(myDist(race)) } : null };
}
const myMsg = () => { const a = lsGet('qg.raceMsg', null), b = LG.me && LG.me.ville && LG.me.ville.msg; return !a ? b || null : !b || a.at >= b.at ? a : b; };
function villeRow(){
  const v = citySnap(); if(!v) return null;
  v.app = CFG.v; // version ouverte, pour voir tout de suite qui est resté sur une ancienne
  v.run = otherDev() ? LG.me.ville.run : myRun(); const m = myMsg(); if(m) v.msg = m; return v;
}
async function runPush(){
  const v = villeRow(); if(!v || !LG.me) return false;
  try{ const { error } = await sb.from('qg_league').update({ ville: v }).eq('owner', LG.me.owner); if(error) throw error; LG.me.ville = v; return true; }catch(e){ console.warn('course', e.message || e); return false; }
}
/* ce que fait quelqu'un, d'après sa ligne */
function runOf(r){
  const v = r && r.ville && r.ville.run;
  if(v && ['run', 'pause', 'stop'].includes(v.st)){
    const age = Math.max(rowAge(r), Date.now() - (+v.at || 0)), off = age > FRESH && !(LG.me && r.owner === LG.me.owner);
    if(age > 3 * 3600e3) return null;
    return { st: off && v.st !== 'stop' ? 'off' : v.st, was: v.st, t: String(v.t || '').slice(0, 80), c: String(v.c || '').slice(0, 40), hid: !!v.hid, col: /^#[0-9a-f]{3,8}$/i.test(v.col || '') ? v.col : '#5B9BF8', since: +v.since || 0, s0: +v.s0 || 0, at: +v.at || 0, race: v.race && typeof v.race.h === 'string' ? { h: v.race.h, t0: +v.race.t0 || 0, d: +v.race.d || 0 } : null };
  }
  return isLive(r) ? { st: 'run', was: 'run', t: '', c: r.live_subj || '', col: '#5B9BF8', since: new Date(r.live_since).getTime(), s0: new Date(r.live_since).getTime(), at: 0, race: null } : null;
}
const isOn = r => { const v = runOf(r); return !!v && (v.st === 'run' || v.st === 'pause'); };
const sinceTxt = t => { const s = Math.max(0, Date.now() - t) / 1000; return s < 60 ? 'moins d\'1 min' : fhL(s); };
const what = v => v.hid ? 'Bosse' : v.c || v.t ? escH(v.c || 'Une tâche') + (v.t ? ' : ' + escH(v.t) : '') : 'une tâche hors cours';
const doingIc = r => (runOf(r) || {}).st === 'pause' ? '⏸️' : '🔴';
const doing = r => { const v = runOf(r); return !v ? '' : v.hid && v.st === 'pause' ? 'En pause depuis ' + sinceTxt(v.since) : what(v) + (v.st === 'pause' ? ', en pause depuis ' + sinceTxt(v.since) : ', depuis ' + sinceTxt(v.s0 || v.since)); };

function raceSet(R){ if(R) lsSet('qg.race', R); else try{ localStorage.removeItem('qg.race'); }catch(e){} RC.sig = null; }
const RC = { sig: null, samples: [], rank: null, seen: null, pushing: false, next: 0 };
/* mon temps de travail au moment t0 (celui qu'on rejoint l'apprend quelques secondes après) */
function baseAt(t0){
  const now = dayWork0(t0), S = RC.samples.filter(x => x.day === ymdL(new Date(t0))), s = S.filter(x => x.t <= t0).pop();
  if(s) return Math.min(now, s.w + (s.run ? (t0 - s.t) / 1000 : 0));
  const R = QG_run(), c = Date.now(); return Math.max(0, now - (R && R.st === 'run' ? (c - Math.max(t0, R.since)) / 1000 : 0));
}
function raceJoin(to){
  lsSet('qg.raceHide', false);
  const o = LG.rows.find(r => r.owner === to), v = runOf(o), cur = getRace(), h = v && v.race ? v.race.h : to, t0 = v && v.race ? v.race.t0 : Date.now();
  if(!cur || cur.h !== h || cur.t0 !== t0) raceSet({ h, t0, base: dayWork0(t0) });
  RC.rank = null;
}
function joinSheet(to){
  const o = LG.rows.find(r => r.owner === to); const subs = window.QG_study ? QG_study() : [], R = window.QG_run && QG_run(), nm = escH(o ? o.name : 'ton pote');
  const start = () => { raceJoin(to); const s = lsGet('qg.sess', null);
    if(s && !s.ended && Date.now() - s.last < 15 * 60e3){ uid().then(u => sb.from('qg_league').update({ live_with: to }).eq('owner', u)).catch(() => {}); lgFn({ action:'notify', kind:'join', to }).catch(() => {}); } else lsSet('qg.joinTo', { to, at: Date.now() }); };
  // le chrono doit tourner pour courir : s'il est en pause (même matière reprise), on le relance ; longue pause = la question d'abord, puis la course s'ouvre
  const go = () => { const S = QG_run(); if(S && S.st === 'pause' && QG_pauseToggle() === 'ask'){ RC.openAt = Date.now(); RC.big = false; return; } raceShow(); };
  sheet('<h3>🏁 Rejoindre ' + nm + '</h3>' + (o && isOn(o) ? '<p class="js-do">' + doingIc(o) + ' ' + doing(o) + '</p>' : '')
    + (R ? '<button class="gg-go" id="jsKeep">Continuer ' + escH(R.c || 'ma tâche') + ' et lancer la course</button><p>Ou change de matière :</p>' : '<p>Choisis ta matière, ton chrono démarre et la course aussi :</p>')
    + '<div class="gl-q">' + subs.map(c => '<button data-c="' + c.id + '" style="--c:' + c.c + '"><i style="background:' + c.c + '"></i>' + escH(c.name) + '</button>').join('') + '</div><button class="lg-cancel">Plus tard</button>', d => {
    d.querySelector('.lg-cancel').onclick = () => d.remove();
    if(R) d.querySelector('#jsKeep').onclick = () => { d.remove(); start(); go(); };
    d.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { d.remove(); start(); location.hash = '#jour'; setTimeout(() => { window.QG_quick && QG_quick(b.dataset.c); setTimeout(go, 500); setTimeout(() => lgSync().catch(() => {}), 2500); }, 300); });
  });
}
/* la distance reste entre 0 et le temps écoulé depuis le départ. Vérifié à chaque seconde, donc valable pour tout ce qui change le temps
   (✏️, pause comptée en travail, tâche cochée avec sa durée, séance supprimée, autre appareil…) : sinon la course avancerait encore pendant une pause */
function raceNorm(r){ const w = raceW(r.t0); if(w == null) return r; const el = (Date.now() - r.t0) / 1000, k = r.h + r.t0; let b = r.base, x = r.x || 0;
  // x = temps ajouté qui dépasse le temps écoulé, mis de côté ; du temps retiré se prend d'abord là (ajouter 2 h par erreur puis les enlever ne change rien)
  // on ne baisse le départ que sur une vraie baisse vue en direct, jamais au démarrage (tâches pas encore toutes chargées)
  if(RC.wk === k && w < RC.w - 2){ x = Math.max(0, x - (RC.w - w)); if(w < b + x){ x = Math.max(0, w - b); b = Math.min(b, w); } } RC.w = w; RC.wk = k;
  if(w - b - x > el + 2) x = w - b - el;
  if(b !== r.base || x !== (r.x || 0)){ r.base = b; r.x = x; raceSet(r); } return r; }
window.QG_raceFix = raceTick;
/* temps noté à la main sur une tâche faite sans chrono : il compte dans la journée, pas dans la course */
window.QG_raceSkip = s => { const r = getRace(); if(r && s > 0){ r.base += s; raceSet(r); } };
/* mon temps affiché dans la course = le chiffre du chrono lui-même (même fonction, même instant) ; les autres sont situés par leur écart avec moi */
const raceChr = () => { const c = window.QG_chrono && QG_chrono(); return c || ''; };
window.QG_raceClock = c => document.querySelectorAll('.rc-chr').forEach(e => { if(e.textContent !== c) e.textContent = c; });
const raceT = (x, me) => { if(!me) return clk(x.d); if(x.mine) return raceChr() || clk(x.d); const g = x.d - me.d; return Math.abs(g) < 3 ? 'à égalité' : (g > 0 ? '+ ' : '− ') + clk(Math.abs(g)); };
/* notif « il t'a dépassé » à celui que je double, même QG fermé : seulement s'il est dans la course, une par personne toutes les 30 min */
function racePush(to){ const L = lsGet('qg.racePush', {}); if(Date.now() - (L[to] || 0) < 30 * 60e3) return; L[to] = Date.now(); lsSet('qg.racePush', L); lgFn({ action:'notify', kind:'race', to }).catch(() => {}); }
/* les coureurs, du premier au dernier */
function racers(race){
  const now = Date.now(), me = LG.me; if(!me) return [];
  return LG.rows.map(r => {
    const mine = r.owner === me.owner, v = mine ? (() => { const m = myRun(); return m && { ...m, was: m.st, col: m.col || '#5B9BF8' }; })() : runOf(r); if(!v) return null;
    const inRace = v.race && v.race.h === race.h; if(!mine && !inRace && r.owner !== race.h) return null;
    if(!mine && !inRace && v.race) return null;
    let d;
    if(mine) d = myDist(race);
    else { const end = v.st === 'off' ? v.at || new Date(r.updated_at).getTime() : now;
      if(inRace) d = v.race.d + (v.was === 'run' ? Math.max(0, end - v.at) / 1000 : 0);
      else d = v.was === 'run' ? (end - Math.max(race.t0, v.since)) / 1000 : Math.max(0, v.since - race.t0) / 1000;
      d = Math.max(0, Math.min(d, (now - race.t0) / 1000)); }
    return { r, v, d, mine };
  }).filter(Boolean).sort((a, b) => Math.abs(b.d - a.d) < 3 ? (a.r.owner < b.r.owner ? -1 : 1) : b.d - a.d);
}
const msgOf = (r, race) => { const m = LG.me && r.owner === LG.me.owner ? myMsg() : r.ville && r.ville.msg; return m && m.h === race.h && m.at >= race.t0 && typeof m.x === 'string' ? { x: m.x.slice(0, 140), at: +m.at } : null; };
function raceTick(){
  if(!LG.me || !window.QG_run) return;
  const now = Date.now(), R = QG_run(); let race = getRace();
  const day = ymdL(new Date()); if(now - (RC.st || 0) >= 5000){ RC.st = now; RC.samples.push({ t: now, day, w: QG_workSince(day), run: !!R && R.st === 'run' }); if(RC.samples.length > 240) RC.samples.shift(); }
  // quelqu'un m'a rejoint : j'entre dans la course
  if(R && !race){ const left = lsGet('qg.raceLeft', 0), g = LG.rows.map(r => ({ r, v: r.owner !== LG.me.owner && runOf(r) })).filter(x => x.v && x.v.race && x.v.race.h === LG.me.owner && x.v.race.t0 > left && ['run', 'pause'].includes(x.v.st)).sort((a, b) => a.v.race.t0 - b.v.race.t0)[0];
    if(g){ race = { h: LG.me.owner, t0: g.v.race.t0, base: baseAt(g.v.race.t0) }; raceSet(race); RC.rank = null; lgToast('🏁 ' + g.r.name + ' t\'a rejoint : la course est lancée !'); } }
  // chrono arrêté : 10 min pour en relancer un, sinon la course est finie pour moi
  if(race && !R){ if(!race.gone){ race.gone = now; lsSet('qg.race', race); } else if(now - race.gone > 10 * 60e3){ raceSet(null); race = null; raceClose(); } }
  else if(race && race.gone){ delete race.gone; lsSet('qg.race', race); }
  if(race && R) race = raceNorm(race);
  // tout changement (pause, reprise, tâche, course) part tout de suite
  // et une correction du temps (✏️, pause comptée en travail, séance modifiée…) aussi : les autres prolongent ma distance depuis mon dernier envoi, on vérifie qu'ils tombent juste
  if(!otherDev()){ const mr = myRun(), sent = LG.me.ville && LG.me.ville.run, sig = JSON.stringify(runSig(mr));
    if(RC.sig === sig && mr && mr.race && sent && sent.race && sent.race.t0 === mr.race.t0 && Math.abs(mr.race.d - sent.race.d - (sent.st === 'run' ? (now - sent.at) / 1000 : 0)) >= 5) RC.sig = null;
    if(sig !== RC.sig && !RC.pushing && now > RC.next){ RC.pushing = true; runPush().then(ok => { RC.pushing = false; if(ok) RC.sig = sig; else RC.next = Date.now() + 10000; }); } }
  if(!race){ raceMiniDrop(); RC.seen = null; return; }
  if(RC.openAt && R && R.st === 'run'){ const ok = now - RC.openAt < 10 * 60e3; RC.openAt = 0; if(ok) return RC.big ? raceOpen() : raceShow(); }
  const L = racers(race), i = L.findIndex(x => x.mine), open = document.getElementById('qgRace');
  // un saut (temps corrigé à la main) n'est pas un dépassement : on repart du nouvel ordre, sans annonce ni notif
  const lastD = RC.lastD || {}; if(L.some(x => { const o = lastD[x.r.owner]; return o && Math.abs(x.d - o.d) > (now - o.t) / 1000 + 5 || o && x.d < o.d - 5; })) RC.rank = null;
  RC.lastD = Object.fromEntries(L.map(x => [x.r.owner, { d: x.d, t: now }]));
  // dépassements
  const ids = L.map(x => x.r.owner); let ban = '';
  if(RC.rank && i >= 0) L.forEach((x, k) => { if(x.mine) return; const was = RC.rank.indexOf(x.r.owner), mw = RC.rank.indexOf(LG.me.owner); if(was < 0 || mw < 0 || Math.abs(x.d - L[i].d) < 3) return;
    if(was < mw && k > i){ ban = '⚡ Tu passes devant ' + x.r.name + ' !'; racePush(x.r.owner); } else if(was > mw && k < i) ban = '😬 ' + x.r.name + ' vient de te dépasser'; });
  const settled = L.every((x, k) => !k || Math.abs(x.d - L[k - 1].d) >= 3); if(!RC.rank || RC.rank.length !== ids.length || settled) RC.rank = ids;
  if(ban){ RC.ban = { x: ban, at: now }; if(!open) lgToast(ban); }
  // messages des autres (les pauses se voient dans la course, sans notif)
  const seen = RC.seen || {}; L.forEach(x => { if(x.mine) return; const m = msgOf(x.r, race), k = x.r.owner, o = seen[k];
    if(RC.seen && o){ if(m && m.at > (o.m || 0) && !open) lgToast('💬 ' + x.r.name + ' : ' + m.x); }
    seen[k] = { m: m ? m.at : 0, st: x.v.st }; }); RC.seen = seen;
  if(open){ raceMiniDrop(); raceDraw(open, race, L, i); } else raceMini(race, L, i);
}
/* la course en petit, dans un coin : on l'agrandit (⤢) ou on l'enlève (✕) ; enlevée, il reste un petit 🏁 sur l'écran du chrono pour la remettre */
function raceMiniDrop(){ const c = document.getElementById('qgRaceMini'), b = document.getElementById('qgRaceBack'); if(c) c.remove(); if(b) b.remove(); }
function raceMini(race, L, i){
  if(lsGet('qg.raceHide', false)){ if(document.getElementById('qgRaceBack')) return; raceMiniDrop();
    const b = document.createElement('button'); b.id = 'qgRaceBack'; b.textContent = '🏁'; b.title = 'Remettre la course'; b.onclick = raceShow; document.body.appendChild(b); return; }
  let d = document.getElementById('qgRaceMini');
  if(!d){ raceMiniDrop(); d = document.createElement('div'); d.id = 'qgRaceMini';
    d.innerHTML = '<div class="rm-h"><b id="rcB"></b><button id="rmBig" title="Agrandir la course" aria-label="Agrandir la course">⤢</button><button id="rmX" title="Enlever la course de l\'écran (elle continue)" aria-label="Enlever la course de l\'écran">✕</button></div><div class="rc-track"><div id="rcL"></div></div>' + RC_FORM;
    document.body.appendChild(d); RC.html = {}; raceForm(d);
    d.querySelector('#rmBig').onclick = raceOpen; d.querySelector('#rmX').onclick = () => { lsSet('qg.raceHide', true); raceTick(); }; }
  raceDraw(d, race, L, i);
}
function raceShow(){ lsSet('qg.raceHide', false); raceClose(); if(window.QG_full) QG_full(); raceTick(); }
function gapTxt(L, i){ const o = i === 0 ? L[1] : L[0]; if(i < 0 || !o) return 'Course'; const g = Math.abs(o.d - L[i].d); return g < 3 ? 'Au coude à coude avec ' + o.r.name : i === 0 ? 'Tu mènes, ' + clk(g) + ' devant ' + o.r.name : o.r.name + ' mène, ' + clk(g) + ' devant toi'; }
const clk = s => { s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? h + ' h ' + String(m).padStart(2, '0') : m ? m + ' min ' + String(s % 60).padStart(2, '0') : s + ' s'); };
function raceClose(){ const d = document.getElementById('qgRace'); if(d) d.remove(); }
const RC_FORM = '<form class="rc-msg"><input id="rcI" maxlength="140" autocomplete="off"><button id="rcS">Envoyer</button></form>';
function raceForm(d){
  d.querySelector('form').onsubmit = async e => { e.preventDefault(); const inp = d.querySelector('#rcI'), x = inp.value.trim().slice(0, 140), race = getRace(), old = myMsg(); if(!x || !race || RC.sending || (old && Date.now() - old.at < RACE_MSG_GAP)) return;
    RC.sending = true; const prev = lsGet('qg.raceMsg', null); lsSet('qg.raceMsg', { x, at: Date.now(), h: race.h }); const ok = await runPush(); RC.sending = false;
    if(ok) inp.value = ''; else { lsSet('qg.raceMsg', prev); lgToast('Message pas envoyé, réessaie'); } raceTick(); };
}
function raceOpen(){
  if(!getRace() || document.getElementById('qgRace')) return;
  const d = document.createElement('div'); d.id = 'qgRace';
  d.innerHTML = '<div class="rc-h"><h2>La course<small id="rcT"></small></h2><button class="ct-b" data-home title="Revenir à l\'accueil du QG">Accueil</button><button class="ct-b" id="rcX">Réduire</button></div><div class="rc-in"><div class="rc-track"><div id="rcL"></div></div><div class="rc-ban" id="rcB"></div><div id="rcC"></div>'
    + '<div class="rc-act"><button id="rcP"></button><button id="rcQ">Quitter la course</button></div>'
    + RC_FORM
    + '<label class="rc-tk"><input type="checkbox" id="rcK"' + (lsGet('qg.showTask', true) ? ' checked' : '') + '> Montrer ce que je fais (sinon, juste que je bosse)</label></div>';
  raceMiniDrop(); document.body.appendChild(d); raceForm(d);
  d.querySelector('#rcX').onclick = () => { lsSet('qg.raceHide', false); raceClose(); raceTick(); };
  d.querySelector('#rcQ').onclick = () => { lsSet('qg.raceLeft', Date.now()); raceSet(null); raceClose(); raceTick(); lgToast('Tu as quitté la course, ton chrono continue'); };
  d.querySelector('#rcP').onclick = () => { if(!QG_run()) return raceClose(); if(QG_pauseToggle() === 'ask'){ RC.openAt = Date.now(); RC.big = true; raceClose(); } raceTick(); };
  d.querySelector('#rcK').onchange = e => { lsSet('qg.showTask', e.target.checked); raceTick(); lgSync().catch(() => {}); };
  RC.html = {}; raceTick();
}
addEventListener('keydown', e => { if(e.key === 'Escape' && document.getElementById('qgRace')){ e.stopImmediatePropagation(); raceClose(); raceTick(); } }, true);
/* la ligne de crête du coureur k : x de 0 à 100, y en % de la hauteur du couloir */
const crete = (x, k, t = 0) => 49 + 18 * Math.sin(x * .11 + k * 2.1 + .6 - t * .55) + 7 * Math.sin(x * .21 + k * 3.3 + t * .4);
const creteD = (k, t) => { let p = ''; for(let x = 0; x <= 100; x += 2) p += (x ? 'L' : 'M') + x + ' ' + crete(x, k, t).toFixed(1); return p; };
/* les crêtes ondulent doucement et les coureurs montent et descendent avec : 20 images/s, rien quand la page est cachée */
let creteOn = false, creteT = 0;
function creteGo(){
  if(creteOn) return; creteOn = true; const calme = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const pas = n => { const L = document.querySelectorAll('.rc-lane'); if(!L.length){ creteOn = false; return; }
    const s0 = window.QG_tic ? QG_tic(n) : Math.floor(n / 52); if(s0 !== creteT){ creteT = s0; const t = calme ? 0 : n / 1000; L.forEach(el => { const k = +el.dataset.k, d = creteD(k, t), s = el.querySelectorAll('path'); s[0].setAttribute('d', d + 'V260H0z'); s[1].setAttribute('d', d); s[2].setAttribute('d', d); if(el.dataset.px){ const c = +el.dataset.px, x0 = el._x == null || calme ? c : el._x + (c - el._x) * .12, x = Math.abs(c - x0) < .06 ? c : x0; if(x !== el._x){ el._x = x; el.style.setProperty('--p', x.toFixed(2) + '%'); } el.style.setProperty('--y', crete(x, k, t).toFixed(1) + '%'); } }); }
    if(document.hidden || calme) setTimeout(() => requestAnimationFrame(pas), 1000); else requestAnimationFrame(pas); };
  requestAnimationFrame(pas);
}
function raceDraw(d, race, L, i){
  const q = s => d.querySelector(s), now = Date.now(), put = (k, v) => { if(RC.html[k] !== v && q(k)){ RC.html[k] = v; q(k).innerHTML = v; } };
  put('#rcT', 'Partie il y a ' + clk((now - race.t0) / 1000));
  const by = L.slice().sort((a, b) => a.r.owner < b.r.owner ? -1 : 1), top = L.length ? L[0].d : 0, span = Math.max(300, top - (L.length ? L[L.length - 1].d : 0));
  // les couloirs gardent leur place : on ne les recrée que si les coureurs changent
  put('#rcL', by.map((x, k) => '<div class="rc-lane" data-k="' + k + '" style="--c:' + x.v.col + ';--k:' + k + ';--n:' + by.length + '"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="rl-f" d="' + creteD(k) + 'V260H0z"/><path class="rl-l" d="' + creteD(k) + '"/></svg><div class="rc-tr"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="' + creteD(k) + '"/></svg></div><span class="rc-nm">' + escH(x.r.name) + (x.mine ? ' (toi)' : '') + '</span><div class="rc-bub"></div><div class="rc-run"><div class="rc-av">' + avOf(x.r) + '<span class="rc-fx"></span></div></div></div>').join(''));
  by.forEach((x, k) => { const el = q('[data-k="' + k + '"]'), go = x.v.st === 'run', m = msgOf(x.r, race), fx = go ? raceT(x, L[i]) : x.v.st === 'stop' ? 'Arrêté' : x.v.st === 'off' ? 'Hors ligne' : 'En pause', px = 84 - 70 * (top - x.d) / span, bub = m && now - m.at < 5 * 60e3 ? m.x : '';
    el.classList.toggle('stop', !go); el.dataset.px = px.toFixed(1); creteGo(); el.classList.toggle('av', px > 50);
    const f = el.querySelector('.rc-fx'); f.classList.toggle('rc-chr', go && x.mine && !!raceChr()); const b = el.querySelector('.rc-bub'); if(f.textContent !== fx) f.textContent = fx; if(b.textContent !== bub) b.textContent = bub; });
  q('.rc-track').classList.toggle('go', L.some(x => x.v.st === 'run'));
  const host = LG.rows.find(r => r.owner === race.h), old = host && host.owner !== LG.me.owner && !(host.ville && host.ville.b);
  const ban = RC.ban && now - RC.ban.at < 8000 ? RC.ban.x : old ? host.name + ' a encore l\'ancienne version du QG : recharger la page suffit' : L.length < 2 ? 'Personne d\'autre dans la course pour l\'instant' : gapTxt(L, i); put('#rcB', escH(ban));
  put('#rcC', L.map((x, k) => { const m = msgOf(x.r, race), st = x.v.st, lab = st === 'run' ? 'Bosse' : st === 'pause' ? 'En pause depuis ' + sinceTxt(x.v.since) : st === 'stop' ? 'A arrêté' : 'Plus de nouvelles depuis ' + sinceTxt(x.v.at || new Date(x.r.updated_at).getTime());
    return '<div class="rc-c' + (x.mine ? ' me' : '') + '"><i>' + (k + 1) + '</i><div><b>' + escH(x.r.name) + (x.mine ? ' (toi)' : '') + '</b><span class="rc-st ' + st + '">' + lab + '</span>' + (st === 'stop' || x.v.hid ? '' : '<p>' + what(x.v) + '</p>') + (m ? '<p class="rc-say">' + escH(m.x) + ' <small>' + ago(m.at) + '</small></p>' : '') + '</div><em>' + (x.mine && raceChr() ? '<span class="rc-chr">' + raceChr() + '</span><small>ton chrono</small>' : raceT(x, L[i])) + '</em></div>'; }).join(''));
  const R = QG_run(); put('#rcP', !R ? 'Relancer un chrono' : R.st === 'run' ? 'Me mettre en pause' : 'Reprendre');
  const m = myMsg(), left = m ? RACE_MSG_GAP - (now - m.at) : 0, inp = q('#rcI'), btn = q('#rcS'), ph = left > 0 ? 'Prochain message dans ' + Math.ceil(left / 60e3) + ' min' : 'Un message (1 toutes les 30 min)';
  inp.disabled = btn.disabled = left > 0; if(inp.placeholder !== ph) inp.placeholder = ph;
}
/* carte « Duel » en haut de la page Aujourd'hui */
function lgCard(){
  const pane = document.getElementById('todayPane'); if(!pane || !LG.me) return;
  let c = document.getElementById('qgDuel');
  if(!c){ c = document.createElement('div'); c.id = 'qgDuel';
    const h = [...pane.querySelectorAll('h1,h2,h3,b,strong,div')].find(e => /^Lancer le chrono$/.test((e.textContent || '').trim()));
    let card = h; while(card && card.parentElement && card.parentElement !== pane) card = card.parentElement;
    if(card && card.parentElement === pane) pane.insertBefore(c, card); else pane.insertBefore(c, pane.firstElementChild ? pane.firstElementChild.nextSibling : null); }
  const me = LG.me, D = DIVS[me.division] || DIVS[0], L = allRows(), i = L.findIndex(r => r.owner === me.owner), top = L.slice(0, 3);
  const lives = LG.rows.filter(r => r.owner !== me.owner && isOn(r)), pin = pendingIn(), act = LG.chs.filter(x => x.status === 'active' && (x.a === me.owner || x.b === me.owner)).length;
  const line = L.length < 2 ? 'Invite tes potes : plus on est, plus c\'est drôle 😈' : i > 0 ? '⚔️ <b>' + fhL(L[i - 1].s - L[i].s + 60) + '</b> pour passer devant <b>' + escH(L[i - 1].name) + '</b>' : '👑 Tu mènes ! <b>' + escH(L[1].name) + '</b> à ' + fhL(L[0].s - L[1].s);
  const g = me.goal_h || 0, ws = weekOf(me), pct = g ? Math.min(100, Math.round(ws / (g * 3600) * 100)) : 0;
  const sig = JSON.stringify([pushState(), me.division, L.map(r => [r.owner, Math.round(r.s / 60), r.avatar, phV(r.owner)]), lives.map(r => [r.owner, doing(r)]), pin, act, g, Math.round(ws / 60)]);
  if(c.dataset.sig === sig) return; c.dataset.sig = sig;
  c.style.setProperty('--lg', D[2]);
  c.innerHTML = '<button class="dl-main" id="dlMain"><div class="dl-l"><span class="dl-div">🏆 Classement</span><span class="dl-rank">' + (i + 1) + '<sup>' + (i === 0 ? 'er' : 'e') + '</sup><small>/' + L.length + '</small></span></div>'
    + '<div class="dl-m"><div class="dl-pod">' + top.map((r, k) => '<span class="dl-a' + (r.owner === me.owner ? ' me' : '') + '" title="' + escH(r.name) + '">' + avOf(r) + '<i>' + ['🥇','🥈','🥉'][k] + '</i></span>').join('') + '</div><div class="dl-t">' + line + '</div></div><span class="dl-go">›</span></button>'
    + '<button class="dl-goal" id="dlGoal">' + (g ? '🎯 <b>' + fhL(ws) + '</b> / ' + g + ' h cette semaine<i><s style="width:' + pct + '%"></s></i>' : '🎯 Fixe ton objectif de la semaine →') + '</button>'
    + (lives.length ? '<div class="dl-live">' + lives.slice(0, 3).map(r => '<button data-join="' + r.owner + '">' + doingIc(r) + ' ' + escH(r.name) + ' · ' + doing(r) + ' · <b>Rejoindre</b></button>').join('') + '</div>' : '')
    + (pushState() !== 'granted' && pushState() !== 'no' ? '<button class="dl-np" id="dlNp">🔕 Notifs coupées : t\'es sourd au chambrage. <b>Activer</b></button>' : '')
    + (pin ? '<button class="dl-ch" id="dlCh">⚔️ ' + pin + ' défi' + (pin > 1 ? 's' : '') + ' en attente de ta réponse</button>' : act ? '<button class="dl-ch soft" id="dlCh">⚔️ ' + act + ' défi' + (act > 1 ? 's' : '') + ' en cours · voir le score</button>' : '');
  c.querySelector('#dlMain').onclick = () => lgOpen();
  c.querySelector('#dlGoal').onclick = goalSet;
  if(c.querySelector('#dlNp')) c.querySelector('#dlNp').onclick = () => notifPitch(true);
  if(c.querySelector('#dlCh')) c.querySelector('#dlCh').onclick = () => lgOpen('defis');
  c.querySelectorAll('[data-join]').forEach(b => b.onclick = () => joinSheet(b.dataset.join));
}
function lgOpen(tab){ if(tab) LG.tab = tab; let m = document.getElementById('qgLg'); if(!m){ m = document.createElement('div'); m.id = 'qgLg'; m.innerHTML = '<div class="lg-box"></div>'; m.onclick = e => { if(e.target === m) lgClose(); }; document.body.appendChild(m); } LG.open = true; lgDraw(); lgLoad().then(() => { lgBtn(); lgDraw(); }); }
function lgClose(){ LG.open = false; const m = document.getElementById('qgLg'); if(m) m.remove(); lgBtn(); }
const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); };
async function lgEnablePush(silent){
  let perm;
  if(silent){ perm = ('Notification' in window) ? Notification.permission : 'no'; if(perm !== 'granted') return; }
  else { try{ perm = await Notification.requestPermission(); }catch(e){ perm = 'denied'; } }
  if(perm !== 'granted'){ lgToast('Notifs refusées'); if(LG.open) lgDraw(); return; }
  try{
    const reg = await navigator.serviceWorker.register('sw.js'); await navigator.serviceWorker.ready;
    const { key } = await lgFn({ action:'vapid' });
    let sub = await reg.pushManager.getSubscription();
    if(!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
    // l'appareil envoie ses notifs au compte connecté (même si un autre compte l'avait avant)
    const { error } = await sb.rpc('qg_push_claim', { p_endpoint: sub.endpoint, p_sub: sub.toJSON() }); if(error) throw error;
    if(silent) return;
    lgToast('🔔 Notifs activées'); lgFn({ action:'test' }).catch(() => {});
  }catch(e){ if(!silent) lgToast('Notifs : ' + (e.message || e)); }
  if(LG.open) lgDraw();
}
function routeHash(){
  const h = location.hash || '';
  if(h === '#lg') lgOpen('all'); else if(h === '#fil') lgOpen('fil'); else if(h === '#defis' || h.startsWith('#defi=')) lgOpen('defis');
  else if(h.startsWith('#live=')) { const to = h.slice(6); setTimeout(() => joinSheet(to), 600); }
  else if(h === '#villes') setTimeout(() => villesOpen(), 800);
  else if(h === '#vocaux') setTimeout(() => voOpen(), 800); else return;
  history.replaceState(null, '', location.pathname + '#jour');
}
/* ---------- ACCUEIL : la porte d'entrée (allégé par Louis le 24/12 ; le reste est dans « Toutes les actions ») ---------- */
const TROPH = [['night','🦉','Couche-tard','Bosser après minuit'],['early','🐓','Lève-tôt','Bosser avant 7 h'],['mar','🏃','Marathon','4 h d\'affilée'],['b6','🦍','Monstre','6 h dans la journée'],['b10','🤖','Machine','10 h dans la journée'],['w30','🚀','Semaine de fou','30 h dans la semaine'],['sun','😱','Panique du dimanche','Bosser dimanche après 21 h'],['fri','🍻','Vendredi studieux','Bosser vendredi après 20 h'],['sat','🥐','Samedi matin','Bosser samedi avant 10 h'],['cb','🧟','Revenant','Revenir après 3 jours sans rien'],['hol','🎄','Jour de fête','Bosser un jour férié de fin d\'année'],['tk10','🧹','Nettoyeur','10 tâches finies en un jour']];
function trophCount(){ const got = lsGet('qg.troph', {}), n = {}; Object.keys(got).forEach(k => { const c = k.split(':')[0]; n[c] = (n[c] || 0) + 1; }); return n; }
function trophSheet(){ const n = trophCount();
  sheet('<h3>🏅 Mes trophées</h3><p>' + TROPH.filter(t => n[t[0]]).length + ' / ' + TROPH.length + ' débloqués. Chaque trophée est annoncé à tes potes.</p><div class="hb-tro">' + TROPH.map(t => '<div class="' + (n[t[0]] ? 'on' : '') + '"><b>' + (n[t[0]] ? t[1] : '🔒') + '</b><span>' + t[2] + (n[t[0]] > 1 ? ' ×' + n[t[0]] : '') + '</span><small>' + t[3] + '</small></div>').join('') + '</div><button class="lg-cancel">Fermer</button>', d => d.querySelector('.lg-cancel').onclick = () => d.remove()); }
function liveSheet(){ const me = LG.me, L = LG.rows.filter(r => (!me || r.owner !== me.owner) && isOn(r));
  sheet('<h3>🔴 En live</h3>' + (L.length ? '<p>Touche quelqu\'un pour bosser avec.</p>' + L.map(r => '<button class="lg-opt" data-o="' + r.owner + '">' + avOf(r) + ' ' + escH(r.name) + '<small>' + doing(r) + '</small></button>').join('') : '<p>Personne ne bosse en ce moment. Lance ton chrono : tes potes seront prévenus 😈</p>') + '<button class="lg-cancel">Fermer</button>',
    d => { d.querySelector('.lg-cancel').onclick = () => d.remove(); d.querySelectorAll('[data-o]').forEach(b => b.onclick = () => { d.remove(); hubClose(); joinSheet(b.dataset.o); }); }); }
function hubClose(){ const h = document.getElementById('qgHub'); if(h){ h.classList.add('out'); setTimeout(() => h.remove(), 220); } }
const liveKey = () => LG.rows.filter(r => (!LG.me || r.owner !== LG.me.owner) && isOn(r)).map(r => r.owner).sort().join();
function hubDraw(){
  const h = document.getElementById('qgHub'); if(!h) return;
  const me = LG.me, L = allRows(), i = me ? L.findIndex(r => r.owner === me.owner) : -1, D = me ? DIVS[me.division] || DIVS[0] : DIVS[0];
  hubLive.k = liveKey(); const lives = LG.rows.filter(r => (!me || r.owner !== me.owner) && isOn(r));
  const W = window.QG_weekWork && QG_weekWork(), ws = me ? weekOf(me) : (W ? W.tot : 0), g = me && me.goal_h || 0, pct = g ? Math.min(100, Math.round(ws / (g * 3600) * 100)) : 0;
  const days = (window.QG_dayWork && QG_dayWork(60)) || {}; let streak = 0; for(let k = 0; k < 60; k++){ const d = new Date(); d.setDate(d.getDate() - k); const v = days[ymdL(d)] || 0; if(v >= 7200) streak++; else if(k > 0) break; }
  const tc = trophCount(), tn = TROPH.filter(t => tc[t[0]]).length;
  const nm = (window.QG_P && QG_P.name) || LG.myName || 'toi', hr = new Date().getHours();
  h.innerHTML = '<div class="hb-in"><div class="hb-top"><div class="hb-hi"><button class="hb-av" id="hbAv" aria-label="Changer mon avatar">' + avMine() + '<u><svg viewBox="0 0 24 24"><path d="M4 20l1-4.5L16.5 4l3.5 3.5L8.5 19z"/></svg></u></button><div><small>' + (hr < 6 ? 'Encore debout' : hr < 12 ? 'Bonjour' : hr < 18 ? 'Salut' : 'Bonsoir') + '</small><h1>' + escH(nm) + '</h1></div></div><button class="hb-x" id="hbX" aria-label="Fermer">✕</button></div>'
    + '<button class="hb-qg" data-go="qg"><span class="hb-i"><svg viewBox="0 0 24 24"><path d="M3.5 10.5 12 4l8.5 6.5V20h-6v-6h-5v6h-6z"/></svg></span><div><b>Mon QG</b><small>Ta journée, tes tâches, ton chrono</small></div><em>›</em></button>'
    + '<div class="hb-grid">'
    + '<button class="hb-t' + (lives.length ? '' : ' hb-wide') + '" data-go="lg" style="--t:' + D[2] + '"><span class="hb-i"><svg viewBox="0 0 24 24"><path d="M7 4h10v6a5 5 0 0 1-10 0zM7 6H4v1.5A3.5 3.5 0 0 0 7.3 11M17 6h3v1.5a3.5 3.5 0 0 1-3.3 3.5M12 15v4M8 20h8"/></svg></span><b>Classement</b><small>' + (i >= 0 ? (i + 1) + (i ? 'e' : 'er') + ' sur ' + L.length : 'Lance un chrono pour entrer') + '</small></button>'
    + (lives.length ? '<button class="hb-t" data-go="live"><span class="hb-i"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.5"/><path d="M7.5 7.5a6.4 6.4 0 0 0 0 9M16.5 7.5a6.4 6.4 0 0 1 0 9M4.8 4.8a10.2 10.2 0 0 0 0 14.4M19.2 4.8a10.2 10.2 0 0 1 0 14.4"/></svg></span><b>En live</b><small>' + lives.slice(0, 2).map(r => escH(r.name)).join(', ') + (lives.length > 2 ? '…' : '') + ' bosse' + (lives.length > 1 ? 'nt' : '') + '</small></button>' : '')
    + '<button class="hb-t hb-wide" data-go="week"><span class="hb-i"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/></svg></span><b>Ma semaine</b><small>' + fhL(ws) + (g ? ' / ' + g + ' h' : '') + ' · série 🔥 ' + streak + ' j</small>' + (g ? '<i class="hb-bar"><s style="width:' + pct + '%"></s></i>' : '<small class="hb-hint">Touche pour fixer ton objectif</small>') + '</button>'
    + '<button class="hb-t hb-wide" data-go="colors"><span class="hb-i"><svg viewBox="0 0 24 24"><path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.6 0 2-1 1.6-2.2-.5-1.5.4-2.8 2-2.8h1.9a3 3 0 0 0 3-3C20.5 7.2 16.7 3.5 12 3.5zM8 10.5v.01M12 8v.01M16 10.5v.01"/></svg></span><b>Fond et couleurs</b><small>15 fonds, et tes propres couleurs</small></button>'
    + '<button class="hb-t" data-go="villes"><span class="hb-i"><svg viewBox="0 0 24 24"><path d="M3 20h18M5 20V9h6v11M11 20V4h8v16M8 12.5v.01M8 16v.01M14 8h2M14 12h2M14 16h2"/></svg></span><b>Les villes</b><small>' + (TR.filter(t => me && t.b === me.owner && t.status === 'pending').length ? '📦 Troc reçu !' : 'Visite et troque') + '</small>' + (TR.filter(t => me && t.b === me.owner && t.status === 'pending').length ? '<em class="hb-dot">!</em>' : '') + '</button>'
    + '<button class="hb-t" data-go="records"><span class="hb-i"><svg viewBox="0 0 24 24"><circle cx="12" cy="15" r="5.5"/><path d="M8.5 10.5 6 3.5h12l-2.5 7M12 13v4"/></svg></span><b>Mes records</b><small>' + (avTier(me) ? avTier(me)[1] + ' ' + avTier(me)[2] : 'Journée, semaine, série') + '</small></button>'
    + '<button class="hb-t" data-go="widget"><span class="hb-i"><svg viewBox="0 0 24 24"><rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/></svg></span><b>Widget</b><small>Ton chrono sur l\'écran d\'accueil</small></button>'
    + '<button class="hb-t" data-go="troph"><span class="hb-i"><svg viewBox="0 0 24 24"><circle cx="12" cy="15" r="5.5"/><path d="M8.5 10.5 6 3.5h12l-2.5 7M12 13v4"/></svg></span><b>Trophées</b><small>' + tn + ' / ' + TROPH.length + ' débloqués</small></button>'
    + '<button class="hb-t hb-wide" data-go="claude"><span class="hb-i"><svg viewBox="0 0 24 24"><path d="M9 7 4 12l5 5M15 7l5 5-5 5"/></svg></span><b>Relier mon Claude</b><small>Ajoute tes tâches et pose tes questions au QG directement depuis Claude</small></button>'
    + '</div></div>';
  if(window.QG_deco) QG_deco(h);
  h.querySelector('#hbX').onclick = hubClose; h.querySelector('#hbAv').onclick = () => avatarOpen();
  h.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const k = b.dataset.go;
    if(k === 'qg') return hubClose();
    if(k === 'lg'){ hubClose(); return lgOpen('all'); }
    if(k === 'colors'){ hubClose(); return window.QG_colors && QG_colors(); }
    if(k === 'live') return liveSheet();
    if(k === 'week') return goalSet();
    if(k === 'troph') return trophSheet();
    if(k === 'claude') return claudeLink();
    if(k === 'villes'){ hubClose(); return villesOpen(); }
    if(k === 'records') return recordsOpen();
    if(k === 'widget') return widgetOpen();
  });
}
function hubOpen(){
  if(document.getElementById('qgHub')) return hubDraw();
  const h = document.createElement('div'); h.id = 'qgHub'; document.body.appendChild(h); hubDraw();
}
window.QG_hub = hubOpen;
/* la case « En live » apparaît et disparaît toute seule quand quelqu'un commence ou s'arrête */
function hubLive(){ if(!document.getElementById('qgHub')) return; const s = liveKey(); if(s !== hubLive.k) hubDraw(); }
/* 🏠 : retour à l'accueil depuis n'importe quel écran, sans recharger ; le chrono et la course continuent */
function homeGo(){ raceClose(); if(LG.open) lgClose(); document.querySelectorAll('#qgCity,#qgNotes,.lg-sheet').forEach(e => e.remove()); if(window.QG_mini) QG_mini(); hubOpen(); }
addEventListener('click', e => { if(e.target.closest && e.target.closest('[data-home]')) homeGo(); });
function homeBtns(){
  const top = document.getElementById('topbar'); if(!top || document.getElementById('topHome')) return;
  const b = document.createElement('button'); b.id = 'topHome'; b.className = 'qg-logo'; b.type = 'button'; b.dataset.home = '1'; b.title = 'Accueil du QG'; b.innerHTML = '<i>Q</i><span class="qg-nm">' + escH(window.QG_nomCourt ? QG_nomCourt() : 'Le QG') + '</span>'; top.appendChild(b);
}
/* ---------- RELIER MON CLAUDE : clé perso + mode d'emploi ---------- */
const MCP_URL = CFG.supabaseUrl + '/functions/v1/qg-mcp';
async function claudeLink(){
  let keys = []; try{ const { data } = await sb.from('qg_keys').select('hash,label,created_at,last_used').order('created_at', { ascending:false }); keys = data || []; }catch(e){}
  const copy = (t, b) => { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => { b.textContent = '✓ Copié'; setTimeout(() => b.textContent = 'Copier', 1500); }).catch(() => prompt('Copie :', t)); };
  sheet('<h3>🤖 Relier mon Claude au QG</h3><p>Ensuite, tu pourras dire à Claude (appli ou site) : « ajoute mes devoirs », « j\'ai bossé combien cette semaine ? », « qu\'est-ce que j\'ai demain ? »… et ça arrive direct dans ton QG.</p>'
    + (keys.length ? '<p class="cl-ok">✅ ' + keys.length + ' clé' + (keys.length > 1 ? 's' : '') + ' active' + (keys.length > 1 ? 's' : '') + (keys[0].last_used ? ' · dernière utilisation ' + ago(keys[0].last_used) : ' · pas encore utilisée') + '</p>' : '')
    + '<button class="gg-go" id="clGen">' + (keys.length ? '🔑 Générer une nouvelle clé' : '🔑 Générer ma clé') + '</button>'
    + (keys.length ? '<button class="lg-cancel" id="clDel">Couper l\'accès (supprimer mes clés)</button>' : '') + '<div id="clOut"></div><button class="lg-cancel" id="clClose">Fermer</button>', d => {
    d.querySelector('#clClose').onclick = () => d.remove();
    if(d.querySelector('#clDel')) d.querySelector('#clDel').onclick = async () => { if(!confirm('Claude n\'aura plus accès à ton QG. Sûr ?')) return; await sb.from('qg_keys').delete().eq('owner', await uid()); d.remove(); lgToast('🔒 Accès de Claude coupé'); };
    d.querySelector('#clGen').onclick = async () => {
      const raw = crypto.getRandomValues(new Uint8Array(24)), key = 'qg_' + btoa(String.fromCharCode(...raw)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const hb = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)), hash = [...new Uint8Array(hb)].map(x => x.toString(16).padStart(2, '0')).join('');
      const { error } = await sb.from('qg_keys').insert({ hash, owner: await uid(), label: (navigator.userAgent.match(/iPhone|Android|Mac|Windows/) || ['appareil'])[0] });
      if(error) return lgToast('Clé pas créée : ' + error.message);
      d.querySelector('#clGen').remove();
      d.querySelector('#clOut').innerHTML = '<div class="cl-steps">'
        + '<p><b>1.</b> Ouvre Claude › <b>Paramètres</b> › <b>Connecteurs</b> › <b>Ajouter un connecteur personnalisé</b>.</p>'
        + '<p><b>2.</b> Nom : <b>Le QG</b>. Adresse du serveur :</p><div class="cl-copy"><code>' + escH(MCP_URL) + '</code><button data-c="u">Copier</button></div>'
        + '<p><b>3.</b> Connexion : choisis <b>Clé API</b> (ou en-tête <b>Authorization</b>) et colle ta clé :</p><div class="cl-copy"><code>' + escH(key) + '</code><button data-c="k">Copier</button></div>'
        + '<p class="cl-warn">⚠️ Garde-la pour toi : elle ouvre ton QG. Elle ne s\'affichera plus après. Tu pourras toujours couper l\'accès ici.</p>'
        + '<p><b>4.</b> Ajouter. Dans une discussion, active <b>Le QG</b> (menu ＋ › Connecteurs) et demande « Qu\'est-ce que j\'ai à faire aujourd\'hui ? ».</p>'
        + '<p class="cl-note">Sur l\'offre gratuite de Claude, tu as droit à 1 connecteur perso : c\'est suffisant.</p></div>';
      d.querySelectorAll('[data-c]').forEach(b => b.onclick = () => copy(b.dataset.c === 'u' ? MCP_URL : key, b));
    };
  });
}
window.QG_claudeLink = claudeLink;
/* ---------- donner envie d'activer les notifs ---------- */
const FAKE = n => { const PR = LG.rows.filter(r => !LG.me || r.owner !== LG.me.owner), P = PR.map(r => r.name); const a = P[0] || 'Constant', b = P[1] || 'Flora', c = P[2] || 'Zoé'; const ga = PR[0] ? gx(PR[0].owner, 'Il', 'Elle') : 'Il', gb = PR[1] ? (PR[1].sexe === 'f' ? 'reine' : 'roi') : 'reine';
  return [['🐐', a + ' vient de finir 3 h d\'affilée de micro', ga + ' vous mog, bande de merdes.'], ['⚔️', b + ' te défie', 'Qui bosse le plus d\'ici dimanche ? Accepte ou assume d\'être une poule.'], ['💀', a + ' bosse à minuit', 'Couche-tard débloqué. Toi tu dors, ' + ga.toLowerCase() + ' te passe devant.'], ['⚡', c + ' vient de te dépasser', 'Tu vas laisser faire ?'], ['👑', b + ' ' + gb + ' de la journée : 7 h 12', 'Les autres, vous êtes des figurants.'], ['🫠', '0 min aujourd\'hui', 'Même le chat a plus bossé que toi.']].slice(0, n || 6); };
function notifPitch(force){
  const ps = pushState(); if(ps === 'granted' || ps === 'no') return false;
  if(!force && (ps === 'ios' || asked || (window.QG_P && QG_P.raw.nv && !hasWorked()) || (window.QG_P && onPhone() && !isStandalone() && !lsGet('qg.inst', { n:0 }).n))) return false; // iPhone sans l'appli : instTip suffit ; compte neuf : pas avant le premier chrono ; téléphone : l'installation d'abord
  if(document.getElementById('qgNP') || document.querySelector('#qgOnb,#qgTour,#qgInst,#qgLogin,#qgCoach,#qgPw,#qgHub,#qgGG,#qgIT,.lg-sheet,#qgRace,#qgCity,#qgLg,#qgNotes') || document.querySelector('#modalRoot .modal')) return false;
  const last = lsGet('qg.npAt', 0); if(!force && Date.now() - last < 20 * 3600e3) return false;
  asked = true; lsSet('qg.npAt', Date.now());
  const d = document.createElement('div'); d.id = 'qgNP';
  const btn = ps === 'ios' ? '<button class="np-go" id="npGo">📲 Installer le QG sur l\'écran d\'accueil</button><p class="np-s">Sur iPhone, les notifs ne marchent que si le QG est installé. 30 secondes, promis.</p>'
    : ps === 'denied' ? '<p class="np-s"><b>Tu les as bloquées.</b> Va dans <b>Réglages › Notifications › Le QG</b> (ou les réglages du site dans ton navigateur) et active-les.</p><button class="np-go" id="npOk">C\'est fait</button>'
    : '<button class="np-go" id="npGo">🔔 Activer les notifs</button><p class="np-s">Puis touche <b>Autoriser</b> dans la fenêtre qui s\'ouvre.</p>';
  d.innerHTML = '<div class="np-box"><h2>Le QG, c\'est surtout ça 👇</h2><p class="np-sub">Sans les notifs, tu rates tout le chambrage.</p><div class="np-stack">' + FAKE().map((x, i) => '<div class="np-n" style="animation-delay:' + (i * .45) + 's"><span class="np-ic">' + x[0] + '</span><div><b>' + escH(x[1]) + '</b><small>' + escH(x[2]) + '</small></div><em>maintenant</em></div>').join('') + '</div>' + btn + '<button class="np-later" id="npLater">Plus tard (et rater le chambrage)</button></div>';
  document.body.appendChild(d);
  const close = () => d.remove();
  d.querySelector('#npLater').onclick = close;
  const go = d.querySelector('#npGo'); if(go) go.onclick = async () => { if(ps === 'ios'){ close(); installGuide(); return; } go.disabled = true; go.textContent = '…'; await lgEnablePush(); if(pushState() === 'granted'){ d.querySelector('.np-box').innerHTML = '<h2>🔔 C\'est branché</h2><p class="np-sub">Tu viens de recevoir ta première notif. Maintenant, bosse.</p><button class="np-go" id="npEnd">Let\'s go</button>'; d.querySelector('#npEnd').onclick = close; } else close(); };
  const ok = d.querySelector('#npOk'); if(ok) ok.onclick = () => { close(); location.reload(); };
  return true;
}
function pitchLoop(){ let n = 0; const t = setInterval(() => { if(++n > 40 || notifPitch()) clearInterval(t); }, 6000); }
/* ---------- widget iPhone : le QG recopie temps du jour, semaine, objectif et tâches du jour dans un événement privé de l'agenda Google de Louis (1er janv. 2020) ; le widget lit cet événement ---------- */
const WG_EV = 'cg1edrejop2r742g5ur1ptjei4';
let wgSig = '', wgFast = '', wgAt = 0, wgOff = false, wgBusy = false;
function wgData(){
  const W = window.QG_weekWork && QG_weekWork(), days = window.QG_dayWork && QG_dayWork(10);
  if(!W || !days || !LG.me) return null;
  const t0 = ymdL(new Date()), clean = x => String(x == null ? '' : x).replace(/[<>&\s]+/g, ' ').trim(), wk = [];
  for(let k = 0; k < 7; k++){ const d = new Date(W.mon + 'T12:00:00'); d.setDate(d.getDate() + k); wk.push(Math.round((days[ymdL(d)] || 0) / 60)); }
  const L = Object.entries(store).filter(([p, t]) => p.startsWith('tasks/') && t && t.day === t0 && !t.done && !t.cancelled)
    .sort(([, a], [, b]) => (b.pin ? 1 : 0) - (a.pin ? 1 : 0) || String(a.at || '99').localeCompare(String(b.at || '99')) || (b.imp || 0) - (a.imp || 0));
  return { v: 1, day: t0, mon: W.mon, goal: LG.me.goal_h || 0, wk, n: L.length, t: L.slice(0, 20).map(([, t]) => [clean(t.title).slice(0, 90), t.col || 'inbox']) };
}
async function wgPush(){
  if(window.QG_P || wgOff || wgBusy || !serverOk || !(gTok && Date.now() < gExp - 30e3)) return; // Louis seulement, et jamais de fenêtre Google
  const d = wgData(); if(!d) return;
  const run = !!(QG_weekWork() || {}).running, sig = JSON.stringify(d), fast = JSON.stringify([d.day, d.goal, d.t, run]); // tâches, objectif, pause : tout de suite ; minutes : toutes les 4 min
  if(sig === wgSig || (fast === wgFast && Date.now() - wgAt < 4 * 60e3)) return;
  wgBusy = true;
  try{ await gfetch(CAL + 'primary/events/' + WG_EV + '?sendUpdates=none', { method: 'PATCH', body: JSON.stringify({ description: JSON.stringify({ ...d, at: Date.now() }) }) }); wgSig = sig; wgFast = fast; wgAt = Date.now(); }
  catch(e){ if(e.code === 'tool_error') wgOff = true; else { wgFast = fast; wgAt = Date.now(); } console.warn('widget', e.message || e); }
  wgBusy = false;
}
function lgStart(name){
  if(LG.started) return; LG.started = true; LG.myName = name;
  setTimeout(() => trSettle().catch(() => {}), 7000); setInterval(() => trSettle().catch(() => {}), 60000);
  const xtra = async () => { try{ await lgLoad(); await betSettle(); await monthSettle(); recordWatch(); await voLoad(); }catch(e){} }; setTimeout(xtra, 9000); setInterval(xtra, 10 * 60000);
  try{ if('serviceWorker' in navigator){ navigator.serviceWorker.register('sw.js').catch(() => {}); navigator.serviceWorker.addEventListener('message', e => { if(e.data && e.data.url){ location.hash = e.data.url.split('#')[1] ? '#' + e.data.url.split('#')[1] : ''; } }); } }catch(e){}
  window.QG_EXTRA_ACTIONS = window.QG_EXTRA_ACTIONS || []; QG_EXTRA_ACTIONS.push(['Stats','🏠','Accueil', () => hubOpen()], ['Stats','🏆','La ligue', () => lgOpen('all')], ['Stats','⚔️','Mes défis', () => lgOpen('defis')], ['Stats','📣','Le fil des potes', () => lgOpen('fil')], ['Stats','🎯','Objectif de la semaine', () => goalSet()]);
  homeBtns(); setInterval(homeBtns, 2000);
  lgBtn();
  lgFn({ action:'tick' }).catch(() => {});
  const upd = (key, idk) => p => { const r = p.new; if(!r) return; const L = LG[key], i = L.findIndex(x => x[idk] === r[idk]); if(i >= 0) L[i] = r; else L.unshift(r); lgBtn(); if(LG.open) lgDraw(); };
  sb.channel('qg_social_' + Math.random().toString(36).slice(2))
    .on('postgres_changes', { event:'*', schema:'public', table:'qg_league' }, p => {
      const r = p.new; if(!r || !r.owner) return;
      const before = allRows(), meI = LG.me ? before.findIndex(x => x.owner === LG.me.owner) : -1;
      const i = LG.rows.findIndex(x => x.owner === r.owner); if(i >= 0) LG.rows[i] = r; else LG.rows.push(r);
      if(LG.me && r.owner === LG.me.owner) LG.me = r;
      if(LG.me && r.owner !== LG.me.owner){ const after = allRows(), meJ = after.findIndex(x => x.owner === LG.me.owner), oI = before.findIndex(x => x.owner === r.owner), oJ = after.findIndex(x => x.owner === r.owner);
        if(meI >= 0 && meJ > meI && oI > meI && oJ < meJ) lgToast('⚡ ' + r.name + ' vient de te dépasser. Tu vas laisser faire ?'); }
      lgBtn(); if(LG.open) lgDraw();
    })
    .on('postgres_changes', { event:'*', schema:'public', table:'qg_feed' }, upd('feed', 'id'))
    .on('postgres_changes', { event:'*', schema:'public', table:'qg_challenges' }, upd('chs', 'id'))
    .subscribe();
  new MutationObserver(() => { if(LG.me && !document.getElementById('qgDuel')) try{ lgCard(); }catch(e){} }).observe(document.body, { childList:true, subtree:true });
  const go = () => lgSync().catch(e => console.warn('ligue', e));
  setInterval(raceTick, 1000);
  setTimeout(() => { go(); routeHash(); }, 4000);
  const hashGo = /^#(lg|fil|defis|defi=|live=)/.test(location.hash);
  if(!hashGo && !window.QG_first){ let n = 0; const t = setInterval(() => { if(++n > 20){ clearInterval(t); return; } if(document.querySelector('#qgOnb,#qgTour,#qgCoach,#qgInst,#qgLogin,#qgPw,#qgGG') || (window.QG_P && !lsGet('qg.tour', false))) return; clearInterval(t); hubOpen(); }, 700); } setInterval(go, 60000); setInterval(() => wgPush().catch(() => {}), 20000); setInterval(() => { try{ lgCard(); hubLive(); }catch(e){} }, 30000);
  addEventListener('hashchange', routeHash);
  setTimeout(pitchLoop, 9000);
}

(async () => {
  const session = await ready;
  const domReady = new Promise(r => document.body ? r() : addEventListener('DOMContentLoaded', r));
  let prof = null, count = 0, tries = 0;
  const PK = 'qg.bootprof.' + session.user.id, cached = lsGet(PK, null);
  if(cached && (!navigator.onLine || window.QG_OFFLINE_START)){ prof = cached.prof; count = cached.count; tries = -1; }
  for(;tries >= 0;){
    try{
      const r1 = await Promise.race([sb.from('qg_docs').select('data').eq('path', 'meta/profile').maybeSingle(), new Promise(r => setTimeout(() => r({ error: new Error('timeout') }), cached ? 4000 : 20000))]); if(r1.error) throw r1.error; prof = r1.data && r1.data.data;
      if(!prof){ const r2 = await sb.from('qg_docs').select('path', { count:'exact', head:true }); if(r2.error) throw r2.error; count = r2.count || 0; }
      lsSet(PK, { prof, count });
      break;
    }catch(e){ if(cached){ prof = cached.prof; count = cached.count; break; } if(++tries > 4){ await domReady; document.body.insertAdjacentHTML('beforeend', '<div id="qgLogin"><div class="qgl-box"><h1>Le QG</h1><p>Pas de connexion au serveur. Recharge la page.</p></div></div>'); return; } await new Promise(r => setTimeout(r, 1500 * tries)); }
  }
  await domReady;
  if(prof){ startApp(prof, session); return; }
  if(count > 0){ startApp(null, session); return; }
  onboarding(null, p => setDoc('meta/profile', p).then(() => { startApp(p, session); }));
})();
})();
