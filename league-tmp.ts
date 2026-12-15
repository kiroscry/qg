// Fonction Supabase « league » : ligue, défis, trophées, sessions live, fil, rappels — et des notifs qui chambrent
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const DIVS = ["Bronze", "Argent", "Or", "Saphir", "Rubis", "Émeraude", "Améthyste", "Diamant"];
const ICON = ["🥉", "🥈", "🥇", "💠", "♦️", "💚", "🔮", "💎"];
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });
// deno-lint-ignore no-explicit-any
type DB = any; type Row = Record<string, any>;

/* ------------------------------------------------------------------ */
/*  LES PHRASES (on tire au hasard pour ne jamais répéter la même)     */
/* ------------------------------------------------------------------ */
// [masc|fém] = genre de la personne dont on parle ({n} ou {o}) ; <masc|fém> = genre de celui/celle qui reçoit la notif
const T: Record<string, [string, string][]> = {
  nudge: [
    ["👊 {n} te secoue", "Lance ton chrono. La ligue n'attend pas les larves."],
    ["👋 {n} t'a mis une claque", "Virtuelle. La prochaine, [il|elle] vient la mettre en vrai."],
    ["📢 {n} te réveille", "Ton chrono prend la poussière. Debout, <le fainéant|la fainéante>."],
    ["💌 {n} pense à toi", "Pas comme ça. [Il|Elle] veut juste que tu bosses, <mon grand|ma grande>."],
    ["🫵 {n} te pointe du doigt", "Toute la ligue te regarde glander. C'est gênant pour tout le monde."],
    ["👊 Secousse de {n}", "Tes partiels vont pas se réviser tout seuls, <champion|championne>."],
    ["🔔 {n} sonne à ta porte", "Ouvre ton chrono. Ou fais <le mort|la morte>, ça marche aussi."],
  ],
  overtake: [
    ["⚡ {n} t'a <dépassé|dépassée>", "{h} cette semaine pour [lui|elle]. Toi tu fais quoi, tu regardes ?"],
    ["⚡ {n} vient de te passer devant", "Humiliant. Lance le chrono avant que ça se voie trop."],
    ["😬 {n} t'a <doublé|doublée>", "{h} au compteur. Tu vas laisser passer ça sans rien dire ?"],
    ["🚗 {n} t'a mis dans le rétro", "Pendant que tu scrollais, [il|elle] bossait. Juste pour info."],
    ["🚨 Dépassement de {n}", "{n} met la pression en {d}. Réponds au chrono, pas sur Insta."],
    ["🪦 RIP ta place", "{n} vient de te la piquer. Va la chercher, <feignasse|feignasse>."],
  ],
  live_others: [
    ["🔥 {n} vient de lancer son chrono", "Rejoins la session, ou continue de glander. Ton choix, on juge pas. Si, on juge."],
    ["🔥 {n} bosse", "[Il|Elle] a lancé le chrono. Toi t'es où ? Sur TikTok ?"],
    ["📚 {n} s'y met", "Session live en cours. Viens bosser avec [lui|elle], ça motive."],
    ["🔥 {n} est en mode sérieux", "Chrono lancé. Tu [le|la] laisses gratter des points [tout seul|toute seule] ?"],
    ["⏱️ {n} a démarré", "Rejoins-[le|la], à deux c'est moins chiant."],
    ["🔥 Session live : {n}", "{n} bosse. Tu viens ou tu préfères perdre ?"],
    ["🧠 {n} a allumé le cerveau", "Ça arrive pas souvent, profites-en pour [le|la] rejoindre."],
  ],
  live_self: [
    ["⏱️ 1 h déjà", "Pas mal. Encore 30 min et t'es <officiellement chiant|officiellement chiante>."],
    ["⏱️ {m} de chrono", "T'es <chaud|chaude>. Tiens encore un peu, tes potes rament."],
    ["💪 {m} non-stop", "Respect. Bois un verre d'eau et tu repars, <machine|machine>."],
    ["🧠 {m} de cerveau en fusion", "Tu peux être <fier|fière>. Encore un bloc ?"],
    ["🔥 {m}", "À ce rythme tu finis <premier|première> de la ligue. Lâche rien."],
  ],
  live_milestone: [
    ["🔥 {n} bosse depuis {m}", "Toi t'es où ? Sur TikTok ?"],
    ["😳 {n} : {m} de chrono", "Pendant ce temps toi t'as fait quoi ? Rien. Voilà."],
    ["📈 {n} est à {m}", "Ça creuse l'écart. Va falloir bouger ton cul."],
    ["🚨 {n} tient depuis {m}", "C'est plus du travail, c'est de la provocation."],
    ["🔥 {m} pour {n}", "Rejoins-[le|la] avant de te faire distancer pour de bon."],
  ],
  session_end: [
    ["🧠 {n} vient de finir {m} de {s}", "Pendant ce temps toi t'as scrollé. [Il|Elle] vous mog, bande de merdes."],
    ["📚 {n} : {m} de {s} d'affilée", "Session terminée. Vous allez faire quoi, applaudir ?"],
    ["😤 {n} sort de {m} de {s}", "[Il|Elle] a fini. Toi t'as même pas commencé."],
    ["🔥 {m} de {s} pour {n}", "C'est fini pour [lui|elle]. Pour toi ça a jamais commencé."],
    ["💀 {n} vient de se taper {m} de {s}", "Et vous ? Rien. Comme d'hab."],
    ["🎓 {n} a lâché {m} de {s}", "Ça sent la mention. Ou au moins le rattrapage évité."],
  ],
  session_end_big: [
    ["🐐 {n} vient de finir {m} d'affilée de {s}", "[Il|Elle] vous mog, bande de merdes. Littéralement."],
    ["🚨 {m} DE {s} NON-STOP", "{n} est pas [humain|humaine]. Vous, par contre, vous êtes bien des humains. Des nuls."],
    ["☠️ {n} : {m} de {s} sans lâcher", "À ce stade c'est plus réviser, c'est humilier tout le monde."],
    ["👑 {n} sort de {m} de {s}", "Les autres, vous êtes des figurants dans sa vie."],
    ["🧨 {m} de {s} pour {n}", "[Il|Elle] a pas vu la lumière du jour. Vous, vous avez vu quoi ? TikTok."],
  ],
  live_subj: [
    ["🔥 {n} est à {m} de {s}", "Et toi t'es à combien ? Ah oui, zéro."],
    ["😳 {n} : {m} de {s} d'affilée", "Ça commence à faire peur. Rejoins-[le|la] ou quitte la ligue."],
    ["📈 {n} enchaîne : {m} de {s}", "L'écart se creuse pendant que tu lis cette notif."],
    ["🧠 {m} de {s} pour {n}", "[Le mec|La meuf] est en train de vous mog en direct."],
  ],
  day_open: [
    ["🌅 {n} a ouvert le bal à {t}", "Premier chrono de la journée. Vous dormez encore, les loques ?"],
    ["☀️ {n} bosse déjà ({t})", "Pendant que t'es sous la couette, [il|elle] prend de l'avance."],
    ["🐓 {n} est [debout|debout] depuis {t}", "Le réveil a sonné pour tout le monde. Pas pour toi apparemment."],
    ["🌄 {t} : {n} a lancé son chrono", "Les meilleurs bossent tôt. Les autres lisent cette notif au lit."],
  ],
  king_day: [
    ["👑 {n} [roi|reine] de la journée : {h}", "Les autres, vous êtes des figurants."],
    ["🏆 Journée pliée : {n} avec {h}", "Personne n'a fait mieux. Personne n'a même essayé, en fait."],
    ["👑 {n} a tout cassé aujourd'hui ({h})", "Demain vous ferez mieux. Ou pas, on vous connaît."],
  ],
  king_self: [
    ["👑 T'es <le roi|la reine> de la journée", "{h} aujourd'hui, personne n'a fait mieux. Dors <fier|fière>."],
    ["🏆 Meilleure journée de la ligue : toi", "{h}. Les autres ont été humiliés, ils le savent."],
  ],
  slacker: [
    ["🫠 0 min aujourd'hui", "Même le chat a plus bossé que toi. Il reste encore un peu de temps."],
    ["😴 Rien. Nada. Zéro.", "Ta journée en un mot : néant. Un petit chrono avant de dormir ?"],
    ["🪦 Journée blanche", "Tes potes ont bossé, toi t'as existé. 30 min et on n'en parle plus ?"],
    ["📉 Aujourd'hui : 0 h", "Ton classement pleure. Lance au moins 20 min, pour l'honneur."],
    ["🛋️ T'as fusionné avec le canapé ?", "0 min de chrono. Le canapé te remercie, ta moyenne non."],
  ],
  yday: [
    ["📊 Hier : {top}", "{tail}"],
  ],
  last_div: [
    ["🫵 T'es <dernier|dernière> de ta division", "Mercredi soir, encore le temps de remonter. Sinon c'est la descente."],
    ["📉 Dernière place en {d}", "Les autres te regardent de haut. Remonte ou assume."],
    ["🪜 Tout en bas du classement", "La descente lundi te tend les bras. Un bon chrono ce soir et c'est réglé."],
  ],
  join: [
    ["🤝 {n} t'a <rejoint|rejointe>", "Session à deux. [Le premier|La première] qui lâche paie sa tournée."],
    ["🤝 {n} bosse avec toi", "Vous êtes deux maintenant. Pas le droit d'abandonner."],
    ["👀 {n} a rejoint ta session", "Ça bosse en équipe. Ou ça fait semblant, on verra."],
  ],
  trophy_night: [
    ["💀 {n} est dans la merde", "[Il|Elle] vient de lancer son chrono à {t}. Respirez fort pour [lui|elle]."],
    ["🦉 {n} bosse à {t}", "Quand ça révise à cette heure-là, c'est qu'il y a le feu."],
    ["🌙 {n} : chrono à {t}", "Soit c'est un génie, soit c'est la panique. On parie sur la panique."],
    ["🧟 {n} est encore [debout|debout]", "{t}, chrono lancé. Demain ça va être une épave."],
  ],
  trophy_early: [
    ["🐓 {n} bosse à {t}", "Le soleil est même pas levé. [Psychopathe|Psychopathe]."],
    ["☀️ [Lève-tôt|Lève-tôt] : {n}", "Chrono à {t}. Pendant que toi tu dors, [il|elle] prend de l'avance."],
    ["🥶 {n} est déjà au taf", "{t}. Personne [lui|lui] a demandé ça."],
    ["🐓 {n} a lancé le chrono à {t}", "Ça sent [le fayot|la fayotte] de compet'."],
  ],
  trophy_marathon: [
    ["🏃 {n} : 4 h d'affilée", "[Il|Elle] a plus de vie sociale. Respect quand même."],
    ["🧠 Marathon pour {n}", "4 h de chrono non-stop. Le cerveau doit fumer."],
    ["🏆 {n} a tenu 4 h", "Sans craquer. Toi tu tiens 4 min sans ton tel."],
    ["🔥 {n} en mode marathon", "4 h. On commence à s'inquiéter pour sa santé mentale."],
  ],
  trophy_beast6: [
    ["🦍 {n} : 6 h aujourd'hui", "[Un monstre|Une bête]. La ligue tremble."],
    ["📚 6 h pour {n} aujourd'hui", "Pendant ce temps, les autres ont regardé des réels."],
    ["😤 {n} a fait 6 h", "On sait pas ce qu'[il|elle] prend, mais on en veut."],
  ],
  trophy_beast10: [
    ["🤖 {n} : 10 h aujourd'hui", "C'est plus [un humain|une humaine]. Appelez quelqu'un."],
    ["🚑 10 h de chrono pour {n}", "Quelqu'un peut vérifier qu'[il|elle] mange ?"],
  ],
  trophy_sunday: [
    ["😱 {n} panique un dimanche soir", "Chrono lancé à {t}. Les devoirs de lundi, c'est maintenant apparemment."],
    ["📉 Dimanche soir, {n} se réveille", "{t}. Le classique de la dernière minute."],
    ["🕯️ {n} bosse un dimanche à {t}", "Paix à son week-end."],
  ],
  trophy_friday: [
    ["🍻 {n} bosse un vendredi soir", "{t}. Pas d'amis, ou très [ambitieux|ambitieuse]. On vote ?"],
    ["🫠 Vendredi {t}, {n} révise", "Pendant que tout le monde est dehors. Respect ou pitié."],
  ],
  trophy_saturday: [
    ["🥐 {n} bosse un samedi matin", "{t}. Le week-end, ça existe pas chez [lui|elle]."],
  ],
  trophy_comeback: [
    ["🧟 {n} est [revenu|revenue] d'entre les morts", "Premier chrono depuis des jours. On [le|la] croyait [disparu|disparue]."],
    ["👀 Tiens, {n} est de retour", "Après des jours de néant. Applaudissez, [il|elle] a lancé un chrono."],
    ["🪦 {n} ressuscite", "Plusieurs jours sans bosser, et là d'un coup : chrono. Miracle."],
  ],
  trophy_week30: [
    ["🏋️ {n} : 30 h cette semaine", "C'est plus de la motivation, c'est un problème."],
    ["🚀 30 h pour {n} cette semaine", "Le reste de la ligue peut aller se cacher."],
  ],
  trophy_holiday: [
    ["🎄 {n} bosse un jour de fête", "Les autres mangent, [lui|elle] révise. Tragique."],
  ],
  tasks10: [
    ["✅ {n} a fini 10 tâches aujourd'hui", "Un robot. Ou [un menteur|une menteuse]. Les deux sont possibles."],
    ["🧹 {n} : 10 tâches pliées", "Pendant que toi t'en as fini zéro. On dit ça on dit rien."],
  ],
  ch_new: [
    ["⚔️ {n} veut te défier", "Qui bosse le plus d'ici {e} ? Accepte, ou assume d'avoir peur."],
    ["⚔️ Défi de {n}", "Toi contre {n}, jusqu'à {e}. Le perdant se fait chambrer."],
    ["🥊 {n} te provoque en duel", "Qui bosse le plus d'ici {e} ? T'as pas le cran."],
    ["⚔️ {n} te lance un défi", "Duel jusqu'à {e}. Refuser, c'est avouer."],
  ],
  ch_accepted: [
    ["⚔️ {n} a accepté ton défi", "C'est parti jusqu'à {e}. Lance le chrono, maintenant."],
    ["🥊 Défi accepté par {n}", "Fini de parler. Jusqu'à {e}, que le meilleur gagne."],
  ],
  ch_declined: [
    ["🐔 {n} a refusé ton défi", "La peur. Pure et simple."],
    ["🐔 {n} se dégonfle", "Défi refusé. On retiendra."],
  ],
  ch_ghost: [
    ["👻 {n} t'a <ghosté|ghostée>", "Ton défi a expiré. [Il|Elle] a même pas osé répondre."],
  ],
  ch_lead: [
    ["⚔️ Défi : {n} mène", "{a} contre {b}. Encore {r}."],
    ["📊 Point défi", "{n} est devant : {a} contre {b}. Il reste {r}."],
  ],
  ch_lead_you: [
    ["⚔️ Tu mènes contre {o}", "{a} contre {b}. Encore {r}. T'endors pas."],
    ["😎 Défi : t'es devant {o}", "{a} contre {b}. Reste {r}. Achève-[le|la]."],
  ],
  ch_behind: [
    ["⚔️ {o} te met la misère", "{a} pour toi, {b} pour [lui|elle]. Encore {r} pour remonter."],
    ["😬 Défi : tu perds contre {o}", "{a} pour toi, {b} pour {o}. Il reste {r}. Bouge."],
  ],
  ch_passed: [
    ["⚡ {o} vient de te passer devant dans votre défi", "Tu vas [le|la] laisser gagner comme ça ?"],
    ["🚨 Défi : {o} repasse devant", "Lance le chrono, c'est pas fini."],
  ],
  ch_last: [
    ["⏳ Dernières heures du défi contre {o}", "{a} contre {b}. Il reste {r}. C'est maintenant ou jamais."],
    ["🔥 Sprint final contre {o}", "Il reste {r}. {a} contre {b}. Tout se joue là."],
  ],
  ch_win: [
    ["🏆 T'as <écrasé|écrasé> {o}", "{a} contre {b}. Va [le|la] chambrer, [il|elle] le mérite."],
    ["🏆 Victoire contre {o}", "{a} contre {b}. Humiliation totale."],
    ["👑 {o} s'est [fait défoncer|fait défoncer]", "Par toi. {a} contre {b}. Profite."],
  ],
  ch_lose: [
    ["💀 {o} t'a <défoncé|défoncée>", "{a} contre {b}. [Il|Elle] va te chambrer pendant une semaine."],
    ["🤡 Défaite contre {o}", "{a} contre {b}. Tu vas devoir vivre avec ça."],
    ["😭 T'as perdu contre {o}", "{a} contre {b}. Revanche ?"],
  ],
  ch_draw: [
    ["🤝 Égalité avec {o}", "{a} partout. Revanche obligatoire."],
  ],
  react: [
    ["{e} {n} a réagi", "À « {t} »"],
  ],
  streak: [
    ["🔥 Ta série meurt dans {r}", "Elle avait une famille. Fais 2 h de chrono pour la sauver."],
    ["🕯️ Ta série de {s} jours est en danger", "Il te reste {r} pour faire tes 2 h. La laisse pas crever."],
    ["😰 Série de {s} jours en sursis", "Encore {r} avant qu'elle parte. Lance le chrono."],
    ["🔥 {s} jours d'affilée…", "…et tu vas tout foutre en l'air ce soir ? Il reste {r}."],
  ],
  goal_behind: [
    ["🎯 Objectif : {a} sur {g}", "T'es à la traîne cette semaine. Il reste {r} pour rattraper."],
    ["📉 Objectif hebdo mal parti", "{a} sur {g}. À ce rythme, c'est raté. Bouge."],
    ["🎯 {a} sur {g} cette semaine", "Tes ambitions étaient plus grandes que ton chrono."],
  ],
  goal_hit: [
    ["🎯 Objectif de la semaine atteint !", "{g} de chrono. Tu peux enfin te la péter."],
    ["🏁 {g} : objectif rempli", "Bon. On va pas trop te féliciter, tu vas prendre la grosse tête."],
  ],
  goal_hit_others: [
    ["🎯 {n} a atteint son objectif de {g}", "Et toi, t'en es où ? Ah oui. Nulle part."],
  ],
  dl_eve: [
    ["📅 Demain : {t}", "T'es <prêt|prête> ou tu fais semblant ?"],
    ["⏳ Demain c'est {t}", "Ce soir, c'est révisions. Pas Netflix."],
    ["📅 Rappel : {t} demain", "Dernière soirée pour sauver ta peau."],
    ["😬 {t}, c'est demain", "Si t'as pas commencé, c'est le moment de paniquer."],
  ],
  dl_day: [
    ["📅 Aujourd'hui : {t}", "C'est le jour J. Bonne chance, t'en auras besoin."],
    ["🎯 C'est aujourd'hui : {t}", "Respire. Ou panique. Mais vas-y."],
    ["📅 {t} aujourd'hui", "Pas d'excuse, pas de report. Go."],
  ],
  rem: [
    ["⏰ {t}", "Ton QG te le rappelle. Fais-le maintenant, pas dans 3 jours."],
    ["⏰ Rappel : {t}", "Tu l'as noté toi-même. Pas d'excuse."],
    ["🔔 {t}", "C'est l'heure. Bouge."],
  ],
  promo: [
    ["🎉 Tu montes en {d} !", "<Classé|Classée> {rk}e sur {nb} avec {h}. Va frimer auprès des autres."],
    ["🚀 <Promu|Promue> en {d}", "{rk}e sur {nb}, {h} de chrono. Les petits joueurs restent en bas."],
  ],
  demo: [
    ["📉 Tu redescends en {d}", "{h} la semaine dernière. Pas fou. Nouvelle saison, nouvelle chance."],
    ["😬 <Relégué|Reléguée> en {d}", "Ça fait mal. Ce lundi, on se rattrape."],
  ],
  stay: [
    ["🏁 Tu restes en {d}", "{rk}e sur {nb}, {h}. Ni honte ni gloire. Cette semaine, vise plus haut."],
  ],
  trade_new: [
    ["🔁 {n} te propose un troc", "{t}. Va voir avant qu'[il|elle] change d'avis."],
    ["🤝 Troc de {n}", "{t}. Arnaque ou affaire du siècle ? À toi de juger."],
    ["📦 {n} veut faire affaire", "{t}. Le marché noir du QG est ouvert."],
  ],
  trade_ok: [
    ["🤝 {n} a accepté ton troc", "C'est dans ton inventaire. Va poser ça dans ta ville."],
    ["✅ Marché conclu avec {n}", "Ton nouvel objet t'attend. Pose-le avant de le regretter."],
  ],
  trade_no: [
    ["🙅 {n} a refusé ton troc", "Tes objets sont revenus dans ton inventaire. Propose mieux, radin."],
    ["❌ Pas de deal avec {n}", "Refusé. Tes objets sont rentrés à la maison."],
  ],
  voice_new: [
    ["🎙️ {n} t'a laissé un vocal", "Écoute-le avant qu'[il|elle] le balance à tout le monde."],
    ["🎙️ Vocal de {n}", "Spoiler : c'est pas des compliments."],
    ["🔊 {n} a un truc à te dire", "En vocal. Ça sent le chambrage."],
  ],
  inactive: [
    ["🪦 Zéro chrono la semaine dernière", "Tu redescends en {d}. On t'a <perdu|perdue> ?"],
  ],
};
const pick = (k: string) => { const L = T[k] || [["{t}", ""]]; return L[Math.floor(Math.random() * L.length)]; };
const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => v[k] != null ? String(v[k]) : "");
// genre : GEN[owner] / GNAME[prénom] = 'h' | 'f' | 'x' ('x' => formulation masculine par défaut)
let GEN: Record<string, string> = {}, GNAME: Record<string, string> = {};
async function loadGen(admin: DB) { try { const { data } = await admin.from("qg_league").select("owner, name, sexe"); GEN = {}; GNAME = {}; for (const r of data || []) { GEN[r.owner] = r.sexe || "h"; if (r.name) GNAME[r.name] = r.sexe || "h"; } } catch { /* colonne absente : masculin par défaut */ } }
const gsub = (s: string, re: RegExp, g: string) => s.replace(re, (_m, a, b) => g === "f" ? b : a);
const msg = (k: string, v: Record<string, string | number>, extra: Record<string, unknown> = {}) => {
  const [a, b] = pick(k), g = GNAME[String(v.n ?? v.o ?? "")] || "h", sub = (x: string) => gsub(fill(x, v), /\[([^|\]]*)\|([^\]]*)\]/g, g);
  return { title: sub(a), body: sub(b), ...extra, _k: k };
};
const forMe = (s: unknown, g: string) => typeof s === "string" ? gsub(s, /<([^|>]*)\|([^>]*)>/g, g) : s;

/* ------------------------------------------------------------------ */
const fh = (s: number) => { const m = Math.round((s || 0) / 60); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0"); };
function paris(d = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short" }).formatToParts(d).map((x) => [x.type, x.value]));
  const hour = +p.hour % 24;
  return { date: `${p.year}-${p.month}-${p.day}`, hour, min: +p.minute, hm: `${String(hour).padStart(2, "0")}:${p.minute}`, wd: p.weekday };
}
const addDays = (ymd: string, n: number) => { const d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
function parisMonday(offsetWeeks = 0) { const t = paris().date, d = new Date(t + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + offsetWeeks * 7); return d.toISOString().slice(0, 10); }
const weekSecs = (r: Row) => { const mon = parisMonday(0); let s = 0; for (const [d, v] of Object.entries(r.days || {})) if (d >= mon) s += +v || 0; return Math.max(s, r.week === mon ? r.secs || 0 : 0); };

async function vapid(admin: DB) {
  let { data } = await admin.from("qg_meta").select("v").eq("k", "vapid").maybeSingle();
  if (!data) {
    const keys = webpush.generateVAPIDKeys();
    await admin.from("qg_meta").upsert({ k: "vapid", v: keys }, { onConflict: "k", ignoreDuplicates: true });
    ({ data } = await admin.from("qg_meta").select("v").eq("k", "vapid").maybeSingle());
  }
  webpush.setVapidDetails("https://kiroscry.github.io/qg/", data.v.publicKey, data.v.privateKey);
  return data.v.publicKey as string;
}
// notifs « d'ambiance » (chambrage, lives, trophées…) : espacées comme une appli normale.
// Les défis, trocs, secousses d'un pote, rappels et échéances passent toujours.
const AMBIENT = new Set(["overtake", "live_others", "live_self", "live_milestone", "session_end", "session_end_big", "live_subj", "day_open", "king_day", "king_self", "slacker", "yday", "last_div", "join", "streak", "goal_behind", "goal_hit_others", "tasks10", "react", "trophy_night", "trophy_early", "trophy_marathon", "trophy_beast6", "trophy_beast10", "trophy_sunday", "trophy_friday", "trophy_saturday", "trophy_comeback", "trophy_week30", "trophy_holiday"]);
const AMB_GAP_MIN = 180, AMB_PER_DAY = 4;
async function ambientOk(admin: DB, owner: string) {
  const h = paris().hour;
  if (h >= 23 || h < 8) return false; // pas de chambrage la nuit
  const since = (m: number) => new Date(Date.now() - m * 60e3).toISOString();
  const { count: last } = await admin.from("qg_sent").select("id", { count: "exact", head: true }).eq("kind", "amb").eq("to_o", owner).gte("at", since(AMB_GAP_MIN));
  if ((last || 0) > 0) return false;
  const { count: day } = await admin.from("qg_sent").select("id", { count: "exact", head: true }).eq("kind", "amb").eq("to_o", owner).gte("at", since(24 * 60));
  return (day || 0) < AMB_PER_DAY;
}
async function sendTo(admin: DB, owner: string, payload: Record<string, unknown>) {
  const k = String(payload._k || ""); payload = { ...payload }; delete payload._k;
  if (AMBIENT.has(k)) { if (!(await ambientOk(admin, owner))) return 0; }
  const g = GEN[owner] || "h"; payload = { ...payload, title: forMe(payload.title, g), body: forMe(payload.body, g) };
  const { data: subs } = await admin.from("qg_push").select("endpoint, sub").eq("owner", owner);
  let n = 0;
  for (const s of subs || []) {
    try { await webpush.sendNotification(s.sub, JSON.stringify(payload), { TTL: 6 * 3600 }); n++; }
    catch (e) { const c = (e as { statusCode?: number }).statusCode; if (c === 404 || c === 410) await admin.from("qg_push").delete().eq("endpoint", s.endpoint); }
  }
  if (n && AMBIENT.has(k)) await admin.from("qg_sent").insert({ from_o: null, to_o: owner, kind: "amb" });
  return n;
}
// anti-spam : vrai si déjà envoyé dans la fenêtre ; sinon note l'envoi
async function once(admin: DB, from: string | null, to: string | null, kind: string, minutes: number) {
  let q = admin.from("qg_sent").select("id", { count: "exact", head: true }).eq("kind", kind).gte("at", new Date(Date.now() - minutes * 60e3).toISOString());
  q = from ? q.eq("from_o", from) : q.is("from_o", null);
  q = to ? q.eq("to_o", to) : q.is("to_o", null);
  const { count } = await q;
  if ((count || 0) > 0) return false;
  await admin.from("qg_sent").insert({ from_o: from, to_o: to, kind });
  return true;
}
const feed = (admin: DB, me: Row | null, kind: string, text: string) => admin.from("qg_feed").insert({ owner: me ? me.owner : null, name: me ? me.name : null, avatar: me ? me.avatar : null, kind, text });
const others = (rows: Row[], me: string) => rows.filter((r) => r.owner !== me);

/* ------------------------------------------------------------------ */
/*  FIN DE SAISON                                                       */
/* ------------------------------------------------------------------ */
async function rollover(admin: DB) {
  const cur = parisMonday(0), prevW = parisMonday(-1);
  const { data: ok } = await admin.rpc("qg_claim_roll", { w: cur });
  if (!ok) return { rolled: false };
  const { data: rows } = await admin.from("qg_league").select("*");
  const res: { r: Row; to: number; prev: Row }[] = [];
  for (let d = 0; d < DIVS.length; d++) {
    const inDiv = (rows || []).filter((r: Row) => r.division === d);
    const sec = (r: Row) => { let s = 0; for (let k = 0; k < 7; k++) s += +((r.days || {})[addDays(prevW, k)] || 0); return Math.max(s, r.week === prevW ? r.secs || 0 : 0); };
    const act = inDiv.filter((r: Row) => sec(r) > 0).sort((a: Row, b: Row) => sec(b) - sec(a));
    const n = act.length, up = d < DIVS.length - 1 && n >= 2 ? Math.max(1, Math.floor(n * 0.3)) : 0, down = d > 0 && n >= 3 ? Math.max(1, Math.floor(n * 0.3)) : 0;
    act.forEach((r: Row, i: number) => { const to = i < up ? d + 1 : (i >= n - down ? d - 1 : d); res.push({ r, to, prev: { week: prevW, rank: i + 1, n, from: d, to, secs: sec(r) } }); });
    inDiv.filter((r: Row) => !(sec(r) > 0)).forEach((r: Row) => { const to = Math.max(0, d - 1); res.push({ r, to, prev: { week: prevW, rank: null, n, from: d, to, secs: 0 } }); });
  }
  for (const { r, to, prev } of res) {
    await admin.from("qg_league").update({ division: to, prev }).eq("owner", r.owner);
    const v = { d: ICON[to] + " " + DIVS[to], rk: prev.rank || "", nb: prev.n, h: fh(prev.secs) };
    await sendTo(admin, r.owner, msg(!prev.rank ? "inactive" : to > prev.from ? "promo" : to < prev.from ? "demo" : "stay", v, { tag: "league-week", url: "./#lg" }));
    if (prev.rank && to > prev.from) await feed(admin, r, "promo", `${r.name} monte en ${ICON[to]} ${DIVS[to]} (${prev.rank}e, ${fh(prev.secs)})`);
    if (prev.rank === 1 && prev.n >= 2) await feed(admin, r, "first", `👑 ${r.name} a fini 1er de la ligue ${DIVS[prev.from]} avec ${fh(prev.secs)}`);
  }
  return { rolled: true, n: res.length };
}

/* ------------------------------------------------------------------ */
/*  LE PASSAGE TOUTES LES 5 MINUTES                                     */
/* ------------------------------------------------------------------ */
const chScore = (r: Row | undefined, c: Row) => { if (!r) return 0; const end = paris(new Date(new Date(c.end_at).getTime() - 1000)).date; let s = 0; for (const [d, v] of Object.entries(r.days || {})) if (d >= c.start_day && d <= end) s += +v || 0; return s; };
const leftTxt = (ms: number) => { const h = Math.floor(ms / 3600e3); return h >= 24 ? Math.floor(h / 24) + " j " + (h % 24) + " h" : h >= 1 ? h + " h" : Math.max(1, Math.round(ms / 60e3)) + " min"; };

async function tick(admin: DB) {
  const out: Record<string, unknown> = { roll: await rollover(admin) };
  const P = paris(), now = Date.now();
  const { data: rows0 } = await admin.from("qg_league").select("*");
  const rows: Row[] = rows0 || [];
  const byId = Object.fromEntries(rows.map((r) => [r.owner, r]));

  // --- défis ---
  const { data: chs } = await admin.from("qg_challenges").select("*").in("status", ["pending", "active"]);
  for (const c of chs || []) {
    if (c.status === "pending") {
      if (now - new Date(c.created_at).getTime() > 24 * 3600e3 || now > new Date(c.end_at).getTime()) {
        await admin.from("qg_challenges").update({ status: "expired" }).eq("id", c.id);
        await sendTo(admin, c.a, msg("ch_ghost", { n: c.b_name }, { url: "./#defis" }));
      }
      continue;
    }
    const A = byId[c.a], B = byId[c.b], sa = chScore(A, c), sb = chScore(B, c), end = new Date(c.end_at).getTime(), left = end - now;
    if (left <= 0) {
      const res = { a: sa, b: sb };
      const winner = sa === sb ? null : sa > sb ? c.a : c.b;
      await admin.from("qg_challenges").update({ status: "done", result: res, leader: winner }).eq("id", c.id);
      if (!winner) { for (const [me, o, x, y] of [[c.a, c.b_name, sa, sb], [c.b, c.a_name, sb, sa]] as [string, string, number, number][]) await sendTo(admin, me, msg("ch_draw", { o, a: fh(x), b: fh(y) }, { url: "./#defis" })); }
      else {
        const W = winner === c.a ? { id: c.a, n: c.a_name, s: sa } : { id: c.b, n: c.b_name, s: sb }, L = winner === c.a ? { id: c.b, n: c.b_name, s: sb } : { id: c.a, n: c.a_name, s: sa };
        await sendTo(admin, W.id, msg("ch_win", { o: L.n, a: fh(W.s), b: fh(L.s) }, { url: "./#defis" }));
        await sendTo(admin, L.id, msg("ch_lose", { o: W.n, a: fh(L.s), b: fh(W.s) }, { url: "./#defis" }));
        await feed(admin, byId[W.id] || { owner: W.id, name: W.n }, "challenge", `⚔️ ${W.n} a battu ${L.n} en duel (${fh(W.s)} contre ${fh(L.s)}). ${L.n}, on t'aime quand même. Un peu.`);
      }
      continue;
    }
    const lead = sa === sb ? null : sa > sb ? c.a : c.b;
    if (lead && c.leader && lead !== c.leader) {
      const loser = lead === c.a ? c.b : c.a, ln = lead === c.a ? c.a_name : c.b_name;
      if (await once(admin, c.id, loser, "ch-pass", 60)) await sendTo(admin, loser, msg("ch_passed", { o: ln }, { url: "./#defis" }));
    }
    if (lead !== c.leader) await admin.from("qg_challenges").update({ leader: lead }).eq("id", c.id);
    const r = leftTxt(left);
    if (left < 3 * 3600e3) {
      for (const [me, o, x, y] of [[c.a, c.b_name, sa, sb], [c.b, c.a_name, sb, sa]] as [string, string, number, number][])
        if (await once(admin, c.id, me, "ch-last", 24 * 60)) await sendTo(admin, me, msg("ch_last", { o, a: fh(x), b: fh(y), r }, { url: "./#defis" }));
    } else if (P.hour >= 9 && P.hour <= 22) {
      for (const [me, o, x, y] of [[c.a, c.b_name, sa, sb], [c.b, c.a_name, sb, sa]] as [string, string, number, number][]) {
        if (!(await once(admin, c.id, me, "ch-ping", 6 * 60))) continue;
        const k = x === y ? "ch_lead" : x > y ? "ch_lead_you" : "ch_behind";
        await sendTo(admin, me, msg(k, { n: x >= y ? (me === c.a ? c.a_name : c.b_name) : o, o, a: fh(x), b: fh(y), r }, { url: "./#defis" }));
      }
    }
  }

  // --- sessions live : relances ---
  for (const r of rows) {
    if (!r.live_since || now - new Date(r.updated_at).getTime() > 4 * 60e3) continue;
    const el = now - new Date(r.live_since).getTime(), m = Math.floor(el / 3600e3);
    if (m < 1) continue;
    const key = "live-" + r.live_since + "-" + m;
    if (!(await once(admin, r.owner, r.owner, key, 24 * 60))) continue;
    await sendTo(admin, r.owner, msg("live_self", { m: m + " h" }, { tag: "live-self" }));
    if (m >= 2 && P.hour >= 8 && P.hour <= 23) {
      for (const o of others(rows, r.owner)) {
        if (o.live_since && now - new Date(o.updated_at).getTime() < 4 * 60e3) continue; // déjà en train de bosser
        if (await once(admin, null, o.owner, "live-others", 120)) await sendTo(admin, o.owner, msg(r.live_subj ? "live_subj" : "live_milestone", { n: r.name, m: m + " h", s: r.live_subj || "" }, { tag: "live-" + r.owner, url: "./#live=" + r.owner }));
      }
    }
  }

  // --- objectif hebdo + séries en danger ---
  for (const r of rows) {
    const ws = weekSecs(r), mon = parisMonday(0);
    if (r.goal_h > 0) {
      const g = r.goal_h * 3600;
      if (ws >= g) {
        if (await once(admin, r.owner, r.owner, "goal-hit-" + mon, 8 * 24 * 60)) {
          await sendTo(admin, r.owner, msg("goal_hit", { g: r.goal_h + " h" }, { url: "./#lg" }));
          await feed(admin, r, "goal", `🎯 ${r.name} a atteint son objectif de ${r.goal_h} h cette semaine`);
          for (const o of others(rows, r.owner)) if (await once(admin, r.owner, o.owner, "goal-o-" + mon, 8 * 24 * 60)) await sendTo(admin, o.owner, msg("goal_hit_others", { n: r.name, g: r.goal_h + " h" }));
        }
      } else if ((P.wd === "Thu" && P.hour === 19) || (P.wd === "Sat" && P.hour === 17) || (P.wd === "Sun" && P.hour === 18)) {
        const dayIdx = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].indexOf(P.wd) + 1;
        if (ws < g * dayIdx / 7 * 0.9 && await once(admin, null, r.owner, "goal-behind-" + P.date, 20 * 60))
          await sendTo(admin, r.owner, msg("goal_behind", { a: fh(ws), g: r.goal_h + " h", r: P.wd === "Sun" ? "quelques heures" : (7 - dayIdx) + " jours" }, { url: "./#lg" }));
      }
    }
    // série = jours d'affilée avec au moins 2 h de chrono (même règle que la flamme du QG)
    if ((P.hour === 20 && P.min < 10) || (P.hour === 22 && P.min >= 30 && P.min < 40)) {
      const today = +((r.days || {})[P.date] || 0);
      if (today < 7200) {
        let s = 0; for (let k = 1; k < 60; k++) { if (+((r.days || {})[addDays(P.date, -k)] || 0) >= 7200) s++; else break; }
        if (s >= 2 && await once(admin, null, r.owner, "streak-" + P.date + "-" + P.hour, 20 * 60))
          await sendTo(admin, r.owner, msg("streak", { s, r: P.hour === 20 ? "4 h" : "1 h 30" }, { url: "./#jour" }));
      }
    }
  }

  // --- rappels et échéances de chacun ---
  const { data: docs } = await admin.from("qg_docs").select("owner,path,data").in("coll", ["reminders", "deadlines"]);
  const tomorrow = addDays(P.date, 1), nowStr = P.date + "T" + P.hm, from = (() => { const d = new Date(now - 6 * 60e3), q = paris(d); return q.date + "T" + q.hm; })();
  for (const d of docs || []) {
    const x = d.data || {};
    if (x.done || x.cancelled) continue;
    if (d.path.startsWith("reminders/")) {
      const at = String(x.at || "").slice(0, 16);
      if (at && at > from && at <= nowStr && await once(admin, null, d.owner, "rem-" + d.path + "-" + at, 24 * 60))
        await sendTo(admin, d.owner, msg("rem", { t: String(x.text || "Rappel").slice(0, 120) }, { tag: "rem-" + d.path, url: "./#jour" }));
    } else {
      const t = String(x.title || "Échéance").replace(/\s+·.*$/, "").slice(0, 90);
      if (x.date === tomorrow && P.hour === 19 && await once(admin, null, d.owner, "dl-eve-" + d.path + "-" + x.date, 24 * 60))
        await sendTo(admin, d.owner, msg("dl_eve", { t }, { tag: "dl-" + d.path, url: "./#jour" }));
      if (x.date === P.date && P.hour === 7 && P.min >= 30 && await once(admin, null, d.owner, "dl-day-" + d.path + "-" + x.date, 24 * 60))
        await sendTo(admin, d.owner, msg("dl_day", { t }, { tag: "dl-" + d.path, url: "./#jour" }));
    }
  }
  // --- rendez-vous quotidiens ---
  const yd = addDays(P.date, -1), act7 = (r: Row) => { for (let k = 1; k <= 7; k++) if (+((r.days || {})[addDays(P.date, -k)] || 0) > 0) return true; return false; };
  if (P.hour === 8 && P.min >= 30 && rows.length >= 2) {
    const L = rows.map((r) => ({ r, s: +((r.days || {})[yd] || 0) })).sort((a, b) => b.s - a.s);
    if (L[0] && L[0].s > 0) {
      const top = L.slice(0, 3).filter((x) => x.s > 0).map((x, i) => ["🥇", "🥈", "🥉"][i] + " " + x.r.name + " " + fh(x.s)).join(" · ");
      const zero = L.filter((x) => x.s === 0 && act7(x.r)).map((x) => x.r.name);
      const tail = zero.length ? "À 0 : " + zero.slice(0, 4).join(", ") + ". On ne juge pas. (Si.)" : "Tout le monde a bossé. Miracle de Noël.";
      for (const { r } of L) if (await once(admin, null, r.owner, "yday-" + P.date, 1440)) await sendTo(admin, r.owner, msg("yday", { top, tail }, { tag: "yday", url: "./#lg" }));
      if (await once(admin, null, null, "yday-feed-" + P.date, 1440)) await feed(admin, L[0].r, "first", `👑 Hier, ${L[0].r.name} a le plus bossé : ${fh(L[0].s)}`);
    }
  }
  if (P.hour === 21) for (const r of rows) {
    if (+((r.days || {})[P.date] || 0) > 0 || !act7(r) || (r.live_since && now - new Date(r.updated_at).getTime() < 4 * 60e3)) continue;
    if (await once(admin, null, r.owner, "slack-" + P.date, 1440)) await sendTo(admin, r.owner, msg("slacker", {}, { tag: "slack", url: "./#jour" }));
  }
  if (P.hour === 22 && P.min >= 30) {
    const L = rows.map((r) => ({ r, s: +((r.days || {})[P.date] || 0) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s);
    if (L.length >= 2 && L[0].s >= 2 * 3600 && await once(admin, null, null, "king-" + P.date, 1440)) {
      const k = L[0], h = fh(k.s);
      await feed(admin, k.r, "first", `👑 ${k.r.name} roi de la journée avec ${h}`);
      await sendTo(admin, k.r.owner, msg("king_self", { h }, { tag: "king", url: "./#fil" }));
      for (const o of others(rows, k.r.owner)) await sendTo(admin, o.owner, msg("king_day", { n: k.r.name, h }, { tag: "king", url: "./#fil" }));
    }
  }
  if (P.wd === "Wed" && P.hour === 19) for (let d = 0; d < DIVS.length; d++) {
    const L = rows.filter((r) => r.division === d).map((r) => ({ r, s: weekSecs(r) })).sort((a, b) => b.s - a.s);
    if (L.length < 3) continue;
    const last = L[L.length - 1];
    if (await once(admin, null, last.r.owner, "lastdiv-" + P.date, 1440)) await sendTo(admin, last.r.owner, msg("last_div", { d: DIVS[d] }, { tag: "lastdiv", url: "./#lg" }));
  }

  return out;
}

/* ------------------------------------------------------------------ */
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || (() => { try { const o = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}"); return o.default || Object.values(o)[0]; } catch { return ""; } })();
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, secret as string, { auth: { persistSession: false } });
  const body = await req.json().catch(() => ({}));
  await loadGen(admin);
  try {
    if (body.action === "tick" && body.cron) { await vapid(admin); return json(await tick(admin)); }

    const jwt = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: { user } } = await admin.auth.getUser(jwt);
    if (!user) return json({ code: "unauthorized" }, 401);
    const key = await vapid(admin);
    const uid = user.id;

    if (body.action === "vapid") return json({ key });
    if (body.action === "tick") return json(await rollover(admin));
    if (body.action === "test") return json({ sent: await sendTo(admin, uid, [{ title: "✅ Notifs activées", body: "Prépare-toi à te faire chambrer." }, { title: "🔔 C'est bon, t'es branché", body: "Maintenant tu sauras quand tes potes te mettent minable." }, { title: "😈 Notifs ON", body: "Bienvenue dans l'enfer du chambrage." }][Math.floor(Math.random() * 3)]) });
    if (body.action === "ics") {
      const u = String(body.url || "").trim().replace(/^webcal:/i, "https:");
      if (!/^https:\/\//i.test(u)) return json({ code: "bad_url" }, 400);
      const r = await fetch(u, { headers: { "User-Agent": "LeQG/1.0", "Accept": "text/calendar,*/*" } });
      if (!r.ok) return json({ code: "upstream_error", status: r.status }, 502);
      const t = await r.text();
      if (!/BEGIN:VCALENDAR/.test(t)) return json({ code: "not_ics" }, 400);
      return json({ text: t.slice(0, 3000000) });
    }

    const { data: me } = await admin.from("qg_league").select("*").eq("owner", uid).maybeSingle();
    const { data: all } = await admin.from("qg_league").select("*");
    const rows: Row[] = all || [];

    if (body.action === "react") {
      const { data: f } = await admin.from("qg_feed").select("*").eq("id", body.id).maybeSingle();
      if (f && f.owner && f.owner !== uid && me && await once(admin, uid, f.owner, "react-" + f.id, 30))
        await sendTo(admin, f.owner, msg("react", { e: String(body.emoji || "👀").slice(0, 16), n: me.name, t: String(f.text).slice(0, 60) }, { url: "./#fil" }));
      return json({ ok: true });
    }

    if (body.action === "challenge") {
      if (!me) return json({ code: "no_league" }, 400);
      if (body.op === "new") {
        const o = rows.find((r) => r.owner === body.to);
        if (!o || o.owner === uid) return json({ code: "bad_target" }, 400);
        const end = new Date(body.end_at); if (!(end.getTime() > Date.now() + 30 * 60e3) || end.getTime() > Date.now() + 15 * 864e5) return json({ code: "bad_end" }, 400);
        const { data: ex } = await admin.from("qg_challenges").select("id").in("status", ["pending", "active"]).or(`and(a.eq.${uid},b.eq.${o.owner}),and(a.eq.${o.owner},b.eq.${uid})`);
        if ((ex || []).length) return json({ code: "already" }, 409);
        const { data: c } = await admin.from("qg_challenges").insert({ a: uid, b: o.owner, a_name: me.name, b_name: o.name, end_at: end.toISOString() }).select().single();
        const e = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", hour: "2-digit", minute: "2-digit" }).format(end);
        await sendTo(admin, o.owner, msg("ch_new", { n: me.name, e }, { tag: "ch-" + c.id, url: "./#defi=" + c.id }));
        return json({ ok: true, id: c.id });
      }
      if (body.op === "answer") {
        const { data: c } = await admin.from("qg_challenges").select("*").eq("id", body.id).maybeSingle();
        if (!c || c.b !== uid || c.status !== "pending") return json({ code: "bad" }, 400);
        const e = new Intl.DateTimeFormat("fr-FR", { timeZone: "Europe/Paris", weekday: "long", hour: "2-digit", minute: "2-digit" }).format(new Date(c.end_at));
        if (body.accept) {
          await admin.from("qg_challenges").update({ status: "active", start_day: paris().date }).eq("id", c.id);
          await sendTo(admin, c.a, msg("ch_accepted", { n: c.b_name, e }, { url: "./#defis" }));
          await feed(admin, me, "challenge", `⚔️ Duel lancé : ${c.a_name} contre ${c.b_name}, jusqu'à ${e}. Faites vos jeux.`);
        } else {
          await admin.from("qg_challenges").update({ status: "declined" }).eq("id", c.id);
          await sendTo(admin, c.a, msg("ch_declined", { n: c.b_name }, { url: "./#defis" }));
          await feed(admin, me, "challenge", `🐔 ${c.b_name} a refusé le duel de ${c.a_name}. On n'oubliera pas.`);
        }
        return json({ ok: true });
      }
      return json({ code: "bad_op" }, 400);
    }

    if (body.action === "notify") {
      if (!me) return json({ code: "no_league" }, 400);
      const kind = String(body.kind || "");
      if (kind === "nudge" && body.to && body.to !== uid) {
        if (!(await once(admin, uid, body.to, "nudge", 60))) return json({ code: "too_soon" }, 429);
        return json({ sent: await sendTo(admin, body.to, msg("nudge", { n: me.name }, { tag: "nudge-" + uid, url: "./#jour" })) });
      }
      if (kind === "voice" && body.id) {
        const { data: v } = await admin.from("qg_voices").select("*").eq("id", body.id).maybeSingle();
        if (!v || v.a !== uid) return json({ code: "not_yours" }, 400);
        if (!(await once(admin, uid, v.b, "voice", 10))) return json({ code: "too_soon" }, 429);
        return json({ sent: await sendTo(admin, v.b, msg("voice_new", { n: me.name }, { tag: "voice-" + uid, url: "./#vocaux" })) });
      }
      if ((kind === "trade" || kind === "trade_ans") && body.id) {
        const { data: tr } = await admin.from("qg_trades").select("*").eq("id", body.id).maybeSingle();
        if (!tr) return json({ code: "no_trade" }, 400);
        if (kind === "trade") {
          if (tr.a !== uid || tr.status !== "pending") return json({ code: "not_yours" }, 400);
          return json({ sent: await sendTo(admin, tr.b, msg("trade_new", { n: me.name, t: String(body.text || "Ouvre le QG pour voir").slice(0, 90) }, { tag: "trade-" + tr.id, url: "./#villes" })) });
        }
        if (tr.b !== uid || (tr.status !== "accepted" && tr.status !== "declined")) return json({ code: "not_yours" }, 400);
        return json({ sent: await sendTo(admin, tr.a, msg(tr.status === "accepted" ? "trade_ok" : "trade_no", { n: me.name }, { tag: "trade-" + tr.id, url: "./#villes" })) });
      }
      if (kind === "overtake" && body.to && body.to !== uid) {
        const o = rows.find((r) => r.owner === body.to);
        if (!o || o.division !== me.division || !(weekSecs(me) > weekSecs(o))) return json({ code: "not_true" }, 400);
        if (!(await once(admin, uid, body.to, "overtake", 120))) return json({ code: "too_soon" }, 429);
        return json({ sent: await sendTo(admin, body.to, msg("overtake", { n: me.name, h: fh(weekSecs(me)), d: DIVS[me.division] }, { tag: "overtake-" + uid, url: "./#lg" })) });
      }
      if (kind === "working") {
        if (!(await once(admin, uid, null, "working", 180))) return json({ code: "too_soon" }, 429);
        await feed(admin, me, "live", `🔥 ${me.name} a lancé une session de travail`);
        let n = 0; const PP = paris(), H = PP.hour;
        const first = H >= 5 && H < 10 && await once(admin, null, null, "dayopen-" + PP.date, 1440);
        if (H >= 7 && H <= 23 || first) for (const o of others(rows, uid)) if (await once(admin, null, o.owner, "live-start-rx", 90)) n += await sendTo(admin, o.owner, msg(first ? "day_open" : "live_others", { n: me.name, t: PP.hm.replace(":", " h ") }, { tag: "live-" + uid, url: "./#live=" + uid }));
        return json({ sent: n });
      }
      if (kind === "session_end") {
        const secs = Math.round(+body.secs || 0), subj = String(body.subj || "boulot").slice(0, 30);
        const daySecs = +((me.days || {})[paris().date] || 0) + +((me.days || {})[addDays(paris().date, -1)] || 0);
        if (secs < 45 * 60 || secs > daySecs + 600) return json({ code: "not_true" }, 400);
        if (!(await once(admin, uid, null, "sessend", 45))) return json({ code: "too_soon" }, 429);
        const v = { n: me.name, m: fh(secs).replace(" 00", ""), s: subj };
        await feed(admin, me, "session", `${secs >= 3 * 3600 ? "🐐" : "📚"} ${me.name} vient de finir ${v.m} de ${subj} d'affilée`);
        let n = 0; const H = paris().hour;
        if (secs >= 90 * 60 && H >= 7 && H <= 23) for (const o of others(rows, uid)) if (await once(admin, null, o.owner, "sessend-rx", 60)) n += await sendTo(admin, o.owner, msg(secs >= 3 * 3600 ? "session_end_big" : "session_end", v, { tag: "sessend-" + uid, url: "./#fil" }));
        return json({ sent: n });
      }
      if (kind === "join" && body.to && body.to !== uid) {
        if (!(await once(admin, uid, body.to, "join", 60))) return json({ code: "too_soon" }, 429);
        await feed(admin, me, "live", `🤝 ${me.name} a rejoint la session de ${((rows.find((r) => r.owner === body.to) || {}) as Row).name || "quelqu'un"}`);
        return json({ sent: await sendTo(admin, body.to, msg("join", { n: me.name }, { tag: "join-" + uid })) });
      }
      if (kind === "trophy") {
        const code = String(body.code || ""), k = "trophy_" + code;
        if (!T[k] && code !== "tasks10") return json({ code: "bad_trophy" }, 400);
        if (!(await once(admin, uid, null, "trophy-" + code, 20 * 60))) return json({ code: "too_soon" }, 429);
        const v = { n: me.name, t: paris().hm.replace(":", " h ") };
        const m0 = msg(code === "tasks10" ? "tasks10" : k, v, { tag: "trophy-" + uid, url: "./#fil" });
        await feed(admin, me, "trophy", forMe(m0.title, "h") + " — " + forMe(m0.body, "h"));
        let n = 0; for (const o of others(rows, uid)) n += await sendTo(admin, o.owner, msg(code === "tasks10" ? "tasks10" : k, v, { tag: "trophy-" + uid, url: "./#fil" }));
        return json({ sent: n });
      }
      if (kind === "feed") {
        const txt = String(body.text || "").slice(0, 160); if (!txt) return json({ code: "bad" }, 400);
        if (!(await once(admin, uid, null, "feed-" + String(body.key || txt).slice(0, 60), 20 * 60))) return json({ code: "too_soon" }, 429);
        await feed(admin, me, String(body.fk || "info"), txt);
        return json({ ok: true });
      }
      return json({ code: "bad_kind" }, 400);
    }
    return json({ code: "bad_request" }, 400);
  } catch (e) {
    return json({ code: "server_error", message: String((e as Error).message || e) }, 500);
  }
});
