// Fonction Supabase « qg-mcp » : connecteur Claude ↔ Le QG (MCP, transport HTTP).
// Chaque utilisateur génère une clé dans le QG ; Claude l'envoie dans l'en-tête Authorization: Bearer <clé>.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, mcp-session-id, mcp-protocol-version, accept",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS, DELETE",
  "Access-Control-Expose-Headers": "mcp-session-id",
};
const J = (b: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json", ...extra } });

const COLS_ALL: [string, string][] = [["inbox", "À trier"], ["micro", "Micro"], ["macro", "Macro"], ["maths", "Maths"], ["info", "Info"], ["droit", "Droit"], ["anglais", "Anglais"], ["toeic", "TOEIC"], ["finpub", "Finance publique"], ["edenvi", "ED envi"], ["fac", "Fac · PPE2"], ["tagemage", "Tage Mage"], ["orientation", "Orientation"], ["admin", "Admin"], ["perso", "Perso"], ["quotidien", "Quotidien"], ["achats", "Achats"], ["sport", "Sport"]];

function paris(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short" }).formatToParts(d).map((x) => [x.type, x.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, hm: `${String(+p.hour % 24).padStart(2, "0")}:${p.minute}`, wd: p.weekday };
}
const addDays = (ymd: string, n: number) => { const d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const monday = (ymd: string) => { const d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - (d.getUTCDay() + 6) % 7); return d.toISOString().slice(0, 10); };
const fh = (s: number) => { const m = Math.round((s || 0) / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0"); };
const uid = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const norm = (s: string) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
async function sha256(s: string) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }

type Ctx = { admin: any; owner: string; docs: Record<string, any>; subjects: [string, string][] };

async function load(admin: any, owner: string, colls: string[]): Promise<Record<string, any>> {
  const out: Record<string, any> = {}; let from = 0;
  for (;;) {
    const { data, error } = await admin.from("qg_docs").select("path,data").eq("owner", owner).in("coll", colls).range(from, from + 999);
    if (error) throw error; (data || []).forEach((r: any) => out[r.path] = r.data);
    if (!data || data.length < 1000) break; from += 1000;
  }
  return out;
}
async function put(c: Ctx, path: string, data: unknown) {
  const { error } = await c.admin.from("qg_docs").upsert({ owner: c.owner, path, coll: path.slice(0, path.lastIndexOf("/")), data });
  if (error) throw error;
}
async function subjectsOf(admin: any, owner: string): Promise<[string, string][]> {
  const { data } = await admin.from("qg_docs").select("data").eq("owner", owner).eq("path", "meta/profile").maybeSingle();
  const cats = data?.data?.cats;
  if (Array.isArray(cats) && cats.length) return [["inbox", "À trier"], ...cats.map((x: any) => [String(x.id), String(x.name)] as [string, string])];
  return COLS_ALL;
}
function colOf(c: Ctx, name?: string) {
  if (!name) return "inbox"; const n = norm(name);
  const hit = c.subjects.find(([id, nm]) => norm(id) === n || norm(nm) === n) || c.subjects.find(([id, nm]) => norm(nm).includes(n) || n.includes(norm(nm)) || n.includes(norm(id)));
  return hit ? hit[0] : "inbox";
}
const colName = (c: Ctx, id: string) => (c.subjects.find((x) => x[0] === id) || COLS_ALL.find((x) => x[0] === id) || [id, id])[1];
const dayArg = (v?: string) => { if (!v) return null; const t = paris().date, n = norm(v);
  if (n === "aujourdhui" || n === "aujourd'hui" || n === "today") return t; if (n === "demain" || n === "tomorrow") return addDays(t, 1);
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; };
const openTask = (t: any) => t && !t.done && !t.cancelled;
const taskLine = (c: Ctx, id: string, t: any) => `- [${id.replace(/^tasks\//, "")}] ${t.title} (${colName(c, t.col)}${t.day ? ", prévue le " + t.day : ""}${t.done ? ", faite" : ""})`;

const TOOLS = [
  { name: "qg_resume", description: "Résumé du QG de l'utilisateur : tâches du jour, échéances à venir, rappels, heures de travail (aujourd'hui et semaine), classement. À appeler d'abord pour « je fais quoi ? » ou « où j'en suis ? ».", inputSchema: { type: "object", properties: {} } },
  { name: "qg_taches", description: "Liste des tâches du QG.", inputSchema: { type: "object", properties: { filtre: { type: "string", enum: ["aujourdhui", "ouvertes", "traine", "faites_recemment"], description: "aujourdhui = au programme du jour ; ouvertes = toutes celles pas faites ; traine = intactes depuis 10 jours ou plus ; faites_recemment = cochées ces 7 derniers jours" }, matiere: { type: "string", description: "Filtrer par matière (nom ou identifiant)" } } } },
  { name: "qg_ajouter_tache", description: "Ajoute une tâche au QG.", inputSchema: { type: "object", properties: { titre: { type: "string" }, matiere: { type: "string", description: "Nom de la matière (voir qg_matieres). Sinon « À trier »." }, jour: { type: "string", description: "« aujourdhui », « demain » ou AAAA-MM-JJ pour la mettre au programme ce jour-là" }, duree_min: { type: "number", description: "Durée estimée en minutes" } }, required: ["titre"] } },
  { name: "qg_terminer_tache", description: "Coche une tâche comme faite (id donné par qg_taches).", inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] } },
  { name: "qg_modifier_tache", description: "Modifie une tâche : titre, jour au programme, matière, ou la jeter.", inputSchema: { type: "object", properties: { id: { type: "string" }, titre: { type: "string" }, jour: { type: "string", description: "« aujourdhui », « demain », AAAA-MM-JJ, ou « aucun » pour la retirer du programme" }, matiere: { type: "string" }, jeter: { type: "boolean" } }, required: ["id"] } },
  { name: "qg_echeances", description: "Échéances à venir (évals, rendus, rendez-vous).", inputSchema: { type: "object", properties: { jours: { type: "number", description: "Sur combien de jours (30 par défaut)" } } } },
  { name: "qg_ajouter_echeance", description: "Ajoute une échéance (éval, rendu…) au QG.", inputSchema: { type: "object", properties: { titre: { type: "string" }, date: { type: "string", description: "AAAA-MM-JJ" }, heure: { type: "string", description: "HH:MM (optionnel)" }, matiere: { type: "string" }, type: { type: "string", enum: ["eval", "rendu", "rdv", "autre"] } }, required: ["titre", "date"] } },
  { name: "qg_ajouter_rappel", description: "Ajoute un rappel qui sonnera sur le téléphone à l'heure dite.", inputSchema: { type: "object", properties: { texte: { type: "string" }, quand: { type: "string", description: "AAAA-MM-JJTHH:MM, heure de Paris" } }, required: ["texte", "quand"] } },
  { name: "qg_stats", description: "Heures de travail (chrono) par jour et par matière.", inputSchema: { type: "object", properties: { semaine: { type: "number", description: "0 = cette semaine, -1 = la semaine dernière" } } } },
  { name: "qg_widget", description: "Données compactes pour le widget d'écran d'accueil (JSON).", inputSchema: { type: "object", properties: {} } },
  { name: "qg_matieres", description: "Liste des matières / catégories du QG de l'utilisateur.", inputSchema: { type: "object", properties: {} } },
];

async function call(c: Ctx, name: string, a: any): Promise<string> {
  const today = paris().date;
  if (name === "qg_widget") {
    const D = await load(c.admin, c.owner, ["deadlines"]);
    const isEx = (d: any) => d.kind === "eval" || /exam|partiel|[ée]val|contr[ôo]le|\bcc\b|\bds\b|rendu|oral|concours|toeic|tage|bac|colle|interro/i.test(d.title || "");
    const ex = Object.values(D).filter((d: any) => d && !d.done && d.date >= today && isEx(d)).sort((x: any, y: any) => (x.date + (x.time || "")).localeCompare(y.date + (y.time || "")))[0] as any;
    const { data: all } = await c.admin.from("qg_league").select("owner,name,division,days,goal_h,live_since,live_subj");
    const me = (all || []).find((r: any) => r.owner === c.owner) as any, mon = monday(today);
    const ws = (r: any) => Object.entries(r.days || {}).reduce((s: number, [d, v]: any) => s + (d >= mon ? +v || 0 : 0), 0);
    let rank = ""; if (me) { const L = (all || []).filter((r: any) => r.division === me.division).sort((x: any, y: any) => ws(y) - ws(x)); rank = `${L.findIndex((r: any) => r.owner === c.owner) + 1}e sur ${L.length}`; }
    const live = (all || []).filter((r: any) => r.owner !== c.owner && r.live_since && Date.now() - new Date(r.live_since).getTime() < 6 * 3600e3).map((r: any) => r.name);
    const j = ex ? Math.round((new Date(ex.date + "T12:00:00Z").getTime() - new Date(today + "T12:00:00Z").getTime()) / 864e5) : null;
    return JSON.stringify({ today_s: me?.days?.[today] || 0, week_s: me ? ws(me) : 0, goal_h: me?.goal_h || null, rank, exam: ex ? { title: String(ex.title).slice(0, 40), j } : null, live: live.length ? live.slice(0, 2).join(", ") + (live.length > 1 ? " bossent" : " bosse") : "" });
  }
  if (name === "qg_matieres") return c.subjects.map(([id, nm]) => `- ${nm} (${id})`).join("\n");
  if (name === "qg_taches" || name === "qg_resume") {
    const D = await load(c.admin, c.owner, ["tasks", "deadlines", "reminders"]);
    const tasks = Object.entries(D).filter(([p]) => p.startsWith("tasks/"));
    if (name === "qg_taches") {
      const f = a.filtre || "ouvertes", col = a.matiere ? colOf(c, a.matiere) : null;
      let L = tasks.filter(([, t]) => !col || t.col === col);
      if (f === "aujourdhui") L = L.filter(([, t]) => openTask(t) && t.day === today);
      else if (f === "ouvertes") L = L.filter(([, t]) => openTask(t));
      else if (f === "traine") L = L.filter(([, t]) => openTask(t) && !t.day && !t.recurId && Date.now() - (t.touched || t.created || 0) > 10 * 864e5);
      else L = L.filter(([, t]) => t.done && Date.now() - (t.doneAt || 0) < 7 * 864e5);
      return L.length ? `${L.length} tâche(s) :\n` + L.slice(0, 120).map(([p, t]) => taskLine(c, p, t)).join("\n") : "Aucune tâche.";
    }
    const todayT = tasks.filter(([, t]) => openTask(t) && t.day === today);
    const dls = Object.values(D).filter((x: any, i) => Object.keys(D)[i].startsWith("deadlines/") && x && !x.done && x.date >= today && x.date <= addDays(today, 14)).sort((x: any, y: any) => (x.date + (x.time || "")).localeCompare(y.date + (y.time || "")));
    const rems = Object.entries(D).filter(([p, r]: any) => p.startsWith("reminders/") && !r.done && String(r.at || "").slice(0, 10) >= today).sort((x: any, y: any) => String(x[1].at).localeCompare(String(y[1].at))).slice(0, 8);
    const { data: me } = await c.admin.from("qg_league").select("*").eq("owner", c.owner).maybeSingle();
    let rank = "";
    if (me) { const { data: all } = await c.admin.from("qg_league").select("owner,division,days,secs,week"); const mon = monday(today);
      const ws = (r: any) => Object.entries(r.days || {}).reduce((s: number, [d, v]: any) => s + (d >= mon ? +v || 0 : 0), 0);
      const L = (all || []).filter((r: any) => r.division === me.division).sort((x: any, y: any) => ws(y) - ws(x)); rank = `${L.findIndex((r: any) => r.owner === c.owner) + 1}e sur ${L.length} de sa division`; }
    const mon = monday(today), days = (me?.days || {}) as Record<string, number>;
    const week = Object.entries(days).reduce((s, [d, v]) => s + (d >= mon ? +v || 0 : 0), 0);
    return [`Aujourd'hui (${today}) : ${fh(days[today] || 0)} de chrono · semaine : ${fh(week)}${me?.goal_h ? " / objectif " + me.goal_h + " h" : ""}${rank ? " · ligue : " + rank : ""}`,
      `\nAu programme aujourd'hui (${todayT.length}) :`, ...(todayT.length ? todayT.map(([p, t]) => taskLine(c, p, t)) : ["- rien"]),
      `\nÉchéances des 14 prochains jours :`, ...(dls.length ? dls.map((d: any) => `- ${d.date}${d.time ? " " + d.time : ""} : ${d.title} (${colName(c, d.col)}, ${d.kind || "eval"})`) : ["- aucune"]),
      `\nProchains rappels :`, ...(rems.length ? rems.map(([, r]: any) => `- ${String(r.at).replace("T", " ")} : ${r.text}`) : ["- aucun"]),
      `\nTâches ouvertes au total : ${tasks.filter(([, t]) => openTask(t)).length}`].join("\n");
  }
  if (name === "qg_ajouter_tache") {
    const now = Date.now(), id = uid("t"), day = dayArg(a.jour);
    const t = { title: String(a.titre).slice(0, 200), col: colOf(c, a.matiere), imp: 5, est: a.duree_min ? Math.round(+a.duree_min) : null, day, done: false, doneAt: null, spent: 0, created: now, touched: now, subs: [], deadlineId: null, rolled: 0, why: null, recurId: null, by: "claude" };
    await put(c, "tasks/" + id, t);
    return `Tâche ajoutée [${id}] : ${t.title} (${colName(c, t.col)}${day ? ", au programme le " + day : ""}).`;
  }
  if (name === "qg_terminer_tache" || name === "qg_modifier_tache") {
    const path = "tasks/" + String(a.id).replace(/^tasks\//, "");
    const { data } = await c.admin.from("qg_docs").select("data").eq("owner", c.owner).eq("path", path).maybeSingle();
    if (!data) return "Tâche introuvable : " + a.id;
    const t = { ...data.data, touched: Date.now() };
    if (name === "qg_terminer_tache") Object.assign(t, { done: true, doneAt: Date.now(), pin: false, hot: null });
    else {
      if (a.titre) t.title = String(a.titre).slice(0, 200);
      if (a.matiere) t.col = colOf(c, a.matiere);
      if (a.jour) t.day = norm(a.jour) === "aucun" ? null : dayArg(a.jour);
      if (a.jeter) Object.assign(t, { cancelled: true, cancelledAt: Date.now(), day: null });
    }
    await put(c, path, t);
    return name === "qg_terminer_tache" ? `✅ « ${t.title} » cochée.` : `Tâche modifiée : ${taskLine(c, path, t).slice(2)}${t.cancelled ? " (jetée)" : ""}`;
  }
  if (name === "qg_echeances") {
    const D = await load(c.admin, c.owner, ["deadlines"]), end = addDays(today, Math.min(365, +a.jours || 30));
    const L = Object.values(D).filter((d: any) => d && !d.done && d.date >= today && d.date <= end).sort((x: any, y: any) => (x.date + (x.time || "")).localeCompare(y.date + (y.time || "")));
    return L.length ? L.map((d: any) => `- ${d.date}${d.time ? " " + d.time : ""} : ${d.title} (${colName(c, d.col)}, ${d.kind || "eval"})`).join("\n") : "Aucune échéance sur la période.";
  }
  if (name === "qg_ajouter_echeance") {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(a.date))) return "Date invalide (format AAAA-MM-JJ).";
    const d = { title: String(a.titre).slice(0, 200), col: colOf(c, a.matiere), date: a.date, time: /^\d{2}:\d{2}$/.test(String(a.heure || "")) ? a.heure : null, kind: a.type || "eval", diff: 3, imp: 8, dur: null, calSynced: false, by: "claude" };
    const id = uid("d"); await put(c, "deadlines/" + id, d);
    return `Échéance ajoutée : ${d.title} le ${d.date}${d.time ? " à " + d.time : ""} (${colName(c, d.col)}).`;
  }
  if (name === "qg_ajouter_rappel") {
    const at = String(a.quand).slice(0, 16); if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(at)) return "Heure invalide (format AAAA-MM-JJTHH:MM).";
    const id = uid("r"); await put(c, "reminders/" + id, { text: String(a.texte).slice(0, 200), at, alerts: [0], done: false, fired: {}, snoozeUntil: null, calSynced: false, by: "claude" });
    return `⏰ Rappel ajouté pour le ${at.replace("T", " à ")} : ${a.texte}`;
  }
  if (name === "qg_stats") {
    const off = Math.min(0, Math.max(-52, Math.round(+a.semaine || 0))), mon = addDays(monday(today), off * 7), end = addDays(mon, 6);
    const { data: me } = await c.admin.from("qg_league").select("days").eq("owner", c.owner).maybeSingle();
    const days = (me?.days || {}) as Record<string, number>;
    const per = Array.from({ length: 7 }, (_, k) => addDays(mon, k)).map((d) => `- ${d} : ${fh(+days[d] || 0)}`);
    const D = await load(c.admin, c.owner, ["tasks"]), sub: Record<string, number> = {};
    Object.values(D).forEach((t: any) => Object.entries(t?.spentLog || {}).forEach(([d, v]: any) => { if (d >= mon && d <= end) sub[t.col] = (sub[t.col] || 0) + (+v || 0); }));
    const tot = Object.entries(days).reduce((s, [d, v]) => s + (d >= mon && d <= end ? +v || 0 : 0), 0);
    return [`Semaine du ${mon} : ${fh(tot)} de chrono (matières de travail)`, ...per, `\nPar matière (temps enregistré sur les tâches) :`, ...Object.entries(sub).sort((x, y) => y[1] - x[1]).map(([k, v]) => `- ${colName(c, k)} : ${fh(v)}`)].join("\n");
  }
  throw new Error("Outil inconnu : " + name);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return J({ error: "Utilise POST (MCP)" }, 405, { Allow: "POST" });
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || (() => { try { const o = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); return o.default || Object.values(o)[0]; } catch { return ""; } })();
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, secret as string, { auth: { persistSession: false } });
  const key = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const { data: k } = key ? await admin.from("qg_keys").select("owner").eq("hash", await sha256(key)).maybeSingle() : { data: null };
  if (!k) return J({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Clé du QG manquante ou invalide. Génère-la dans le QG : Réglages › Relier mon Claude." } }, 401);
  admin.from("qg_keys").update({ last_used: new Date().toISOString() }).eq("hash", await sha256(key)).then(() => {});
  let body: any; try { body = await req.json(); } catch { return J({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON invalide" } }, 400); }
  const ctx: Ctx = { admin, owner: k.owner, docs: {}, subjects: await subjectsOf(admin, k.owner) };
  const one = async (m: any) => {
    if (!m || typeof m !== "object") return { jsonrpc: "2.0", id: null, error: { code: -32600, message: "Requête invalide" } };
    if (m.id === undefined || m.id === null) return null; // notification
    try {
      if (m.method === "initialize") return { jsonrpc: "2.0", id: m.id, result: { protocolVersion: m.params?.protocolVersion || "2025-06-18", capabilities: { tools: { listChanged: false } }, serverInfo: { name: "le-qg", title: "Le QG", version: "1.0.0" }, instructions: "Outils du QG (appli d'organisation et de travail de l'utilisateur). Commence par qg_resume pour savoir où il en est. Les dates sont à l'heure de Paris. Les ajouts apparaissent tout de suite dans son QG." } };
      if (m.method === "ping") return { jsonrpc: "2.0", id: m.id, result: {} };
      if (m.method === "tools/list") return { jsonrpc: "2.0", id: m.id, result: { tools: TOOLS } };
      if (m.method === "tools/call") {
        try { const text = await call(ctx, m.params?.name, m.params?.arguments || {}); return { jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text }] } }; }
        catch (e) { return { jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: "Erreur : " + String((e as Error).message || e) }], isError: true } }; }
      }
      if (m.method === "resources/list") return { jsonrpc: "2.0", id: m.id, result: { resources: [] } };
      if (m.method === "prompts/list") return { jsonrpc: "2.0", id: m.id, result: { prompts: [] } };
      return { jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "Méthode inconnue : " + m.method } };
    } catch (e) { return { jsonrpc: "2.0", id: m.id, error: { code: -32603, message: String((e as Error).message || e) } }; }
  };
  if (Array.isArray(body)) { const out = (await Promise.all(body.map(one))).filter(Boolean); return out.length ? J(out) : new Response(null, { status: 202, headers: CORS }); }
  const r = await one(body); return r ? J(r) : new Response(null, { status: 202, headers: CORS });
});
