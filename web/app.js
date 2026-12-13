// Farsight : page « second écran », carte interactive de WoW Forever.
// Données : data/base/quetes.json (QuestieDB Forever + Wowhead Forever, base\construire_quetes.py),
// data/base/livres.json (base\construire_livres.py).
// État en direct : /api/events = lecture de l'écran (zone, coordonnées, code sous la mini-carte : niveau, points de
// talent, quêtes du journal) + relevé du dernier personnage joué ; /api/persos = le relevé de chaque personnage.
// Tout reste sur la carte tant que son option est cochée ; ce qui est déjà fait change de couleur (ou pas, ou se
// cache, au choix).
"use strict";

// noms du jeu en anglais (le client est en anglais)
const ZONE_NOM = {
  1411: "Durotar", 1412: "Mulgore", 1413: "The Barrens", 1416: "Alterac Mountains", 1417: "Arathi Highlands",
  1418: "Badlands", 1419: "Blasted Lands", 1420: "Tirisfal Glades", 1421: "Silverpine Forest",
  1422: "Western Plaguelands", 1423: "Eastern Plaguelands", 1424: "Hillsbrad Foothills", 1425: "The Hinterlands",
  1426: "Dun Morogh", 1427: "Searing Gorge", 1428: "Burning Steppes", 1429: "Elwynn Forest", 1430: "Deadwind Pass",
  1431: "Duskwood", 1432: "Loch Modan", 1433: "Redridge Mountains", 1434: "Stranglethorn Vale",
  1435: "Swamp of Sorrows", 1436: "Westfall", 1437: "Wetlands", 1438: "Teldrassil", 1439: "Darkshore",
  1440: "Ashenvale", 1441: "Thousand Needles", 1442: "Stonetalon Mountains", 1443: "Desolace", 1444: "Feralas",
  1445: "Dustwallow Marsh", 1446: "Tanaris", 1447: "Azshara", 1448: "Felwood", 1449: "Un'Goro Crater",
  1450: "Moonglade", 1451: "Silithus", 1452: "Winterspring", 1453: "Stormwind City", 1454: "Orgrimmar",
  1455: "Ironforge", 1456: "Thunder Bluff", 1457: "Darnassus", 1458: "Undercity",
  // zones ajoutées par Forever (cartes tirées du client : base\construire_cartes_forever.py)
  2482: "Mount Hyjal", 2521: "Zephras Isle", 2548: "Riverglades", 2652: "Shen'dralas" };
// noms affichés des métiers (les données gardent les noms anglais : NOM_METIER_LONG dans modules.js)
const METIER = LX({ 171: "Alchimie", 164: "Forge", 185: "Cuisine", 333: "Enchantement", 202: "Ingénierie",
  129: "Secourisme", 356: "Pêche", 182: "Herboristerie", 165: "Travail du cuir", 186: "Minage", 393: "Dépeçage",
  197: "Couture" }, { 171: "Alchemy", 164: "Blacksmithing", 185: "Cooking", 333: "Enchanting", 202: "Engineering",
  129: "First Aid", 356: "Fishing", 182: "Herbalism", 165: "Leatherworking", 186: "Mining", 393: "Skinning",
  197: "Tailoring" });
const RACE_BIT = { Human: 1, Orc: 2, Dwarf: 4, NightElf: 8, Scourge: 16, Tauren: 32, Gnome: 64, Troll: 128 };
// couleurs des classes du jeu (RAID_CLASS_COLORS)
const COULEUR_CLASSE = { WARRIOR: "#C69B6D", PALADIN: "#F48CBA", HUNTER: "#AAD372", ROGUE: "#FFF468", PRIEST: "#FFFFFF",
  SHAMAN: "#0070DD", MAGE: "#3FC7EB", WARLOCK: "#8788EE", DRUID: "#FF7C0A" };
const CLASSE_BIT = { WARRIOR: 1, PALADIN: 2, HUNTER: 4, ROGUE: 8, PRIEST: 16, SHAMAN: 64, MAGE: 128, WARLOCK: 256,
  DRUID: 1024 };
// ordre de préférence pour la couleur d'un donneur qui a plusieurs quêtes
const ORDRE = ["jaune", "orange", "vert", "rouge", "gris", "journal", "bloque", "fait"];
// services (base\construire_services.py) : [clé, icône, nom, coché par défaut]
// icônes : celles du jeu (base\exporter_icones.py -> icones\)
const SERVICES = [
  ["vol", "vol", ["Maîtres de vol", "Flight masters"], true], ["auberge", "auberge", ["Aubergistes", "Innkeepers"], false],
  ["banque", "banque", ["Banquiers", "Bankers"], false], ["encheres", "encheres", ["Hôtels des ventes", "Auction houses"], false],
  ["courrier", "courrier", ["Boîtes aux lettres", "Mailboxes"], false], ["reparation", "reparation", ["Réparateurs", "Repairs"], false],
  ["marchand", "marchand", ["Marchands", "Vendors"], false], ["ecurie", "ecurie", ["Maîtres des écuries", "Stable masters"], false],
  ["formateur_classe", "formateur_classe", ["Formateurs de classe", "Class trainers"], false],
  ["formateur_metier", "formateur_metier", ["Formateurs de métier", "Profession trainers"], false],
  ["formateur_autre", "formateur_classe", ["Autres formateurs (montures, armes)", "Other trainers (riding, weapons)"], false],
  ["guerre", "guerre", ["Maîtres de guerre", "Battlemasters"], false], ["rencontre", "point_or", ["Pierres de rencontre (donjons)", "Meeting stones (dungeons)"], false],
];
const ICONE_QUETE = { jaune: "quete_jaune", orange: "quete_orange", rouge: "quete_rouge", vert: "quete_verte",
  gris: "quete_grise", journal: "quete_encours", fait: "fait" };
const URL_WH = "https://www.wowhead.com/forever/";
const lienWowhead = (genre, id) => `${URL_WH}${genre === "obj" ? "object" : genre}=${id}`;
const image = (nom, t) => `<image href="icones/${nom}.png" x="${-t / 2}" y="${-t / 2}" width="${t}" height="${t}"/>`;
const CASES = { voirQuetes: true, voirLivres: false, voirGrises: true, voirBloquees: true, voirClasses: false,
  voirFaction: false, voirEvenements: false, voirPvp: false, voirRepetables: false, voirPatrons: true,
  voirFaites: true, voirRendus: true, voirZonesObj: true, voirNomsZones: true, voirRares: true, voirTrajetsRares: true };

const D = { quetes: {}, donneurs: {}, livres: [], services: {} };
let S = {};
let PERSOS = {};
let suivre = localStorage.getItem("fr_suivre") !== "0";
let zoneChoisie = parseInt(localStorage.getItem("fr_zone") || "1413", 10);
let persoChoisi = localStorage.getItem("fr_perso") || "auto";
let vise = null;
const ouvertes = new Set();      // suites de quêtes dépliées dans la liste (première quête de la suite)
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const lire = (k, def) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? def; } catch { return def; } };
const coche = (id) => $(id).checked;

const live = () => S.live || {};
const frais = () => live().t && Date.now() / 1000 - live().t < 5;
// personnage regardé : le dernier joué (auto), un personnage choisi, ou aucun (tout afficher sans suivi)
function persoVu() { return persoChoisi === "auto" ? (S.snapshot_perso || null) : (persoChoisi === "aucun" ? null : persoChoisi); }
function snap() {
  if (persoChoisi === "aucun") return null;
  if (persoChoisi === "auto" || persoChoisi === S.snapshot_perso) return S.snapshot || PERSOS[persoVu()]?.snapshot || null;
  return PERSOS[persoChoisi]?.snapshot || null;
}
const enJeu = () => persoChoisi === "auto" || persoChoisi === S.snapshot_perso;

function niveau() { return (enJeu() && frais() && live().lvl) || snap()?.level || (frais() && live().lvl) || null; }
function carteJoueur() { return (frais() && live().map) || S.snapshot?.map || null; }
function carteVue() {
  if (typeof vue !== "undefined" && vue === "donjons" && D.dj) return carteDonjonVue();
  return (suivre && carteJoueur() && ZONE_NOM[carteJoueur()]) ? carteJoueur() : zoneChoisie; }

// écart du vert : relevé par l'addon (GetQuestGreenRange), sinon valeur approchée
function ecartVert(pl) {
  if (snap()?.vert) return snap().vert;
  return pl <= 9 ? 5 : pl <= 19 ? 6 : pl <= 29 ? 7 : pl <= 39 ? 8 : pl <= 49 ? 9 : 10;
}
// couleur du journal de quêtes : écart entre le niveau de la quête et le tien
function couleur(lv, pl) {
  if (!pl) return "jaune";
  const d = lv - pl;
  if (d >= 5) return "rouge";
  if (d >= 3) return "orange";
  if (d >= -2) return "jaune";
  if (-d <= ecartVert(pl)) return "vert";
  return "gris";
}

// ------------------------------------------------------------------ état d'une quête pour le personnage regardé
// journal en direct : celui du dernier relevé (/reload), corrigé par la 4e ligne du code lue à l'écran
// (S.live.quetes = {quête: {objectif: [fait, requis, heure]}}, objectif 0 = quête rendue) quand elle est plus récente.
// {quests: [{id, t, c, o: [{t, f}]}], rendues: Set}
let JD = null, JDcle = "";
function journalDirect() {
  const s = snap();
  const cle = `${persoChoisi}|${s?.time}|${live().t}`;
  if (JD && JDcle === cle) return JD;
  const quests = (s?.quests || []).map((q) => ({ ...q, o: (q.o || []).map((o) => ({ ...o })) }));
  const rendues = new Set(), sorties = new Set();
  if (enJeu()) {
    const t0 = s?.time || 0;
    for (const [id, objs] of Object.entries(live().quetes || {})) {
      const q = +id;
      // objectif 0 : sortie du journal (1 sur 1 = rendue, 0 sur 1 = abandonnée), sauf si la quête a été revue
      // dans le journal depuis (reprise après un abandon, quête répétable)
      const s0 = objs["0"];
      const vueApres = s0 && Object.entries(objs).some(([i, v]) => +i > 0 && v[2] > s0[2]);
      if (s0 && s0[2] > t0 && !vueApres) { if (s0[0] >= 1) rendues.add(q); else sorties.add(q); continue; }
      const recents = Object.entries(objs).filter(([i, v]) => +i > 0 && v[2] > t0 && !(s0 && v[2] < s0[2]));
      if (!recents.length) continue;
      let e = quests.find((x) => x.id === q);
      if (!e) { e = { id: q, t: D.quetes?.[q]?.n || "", lv: D.quetes?.[q]?.lv || 0, o: [], c: false }; quests.push(e); }
      for (const [i, [n, r]] of recents) {
        const k = +i - 1;
        e.o[k] = { ...(e.o[k] || { t: "" }), f: n >= r, n, r };
      }
      e.c = e.o.length > 0 && e.o.every((o) => o && o.f);
    }
  }
  JD = { quests: quests.filter((q) => !rendues.has(q.id) && !sorties.has(q.id)), rendues };
  JDcle = cle;
  return JD;
}

function contexte() {
  const s = snap();
  const jd = journalDirect();
  return {
    s, pl: niveau(),
    faites: new Set([...(s?.faites || []).map(Number), ...jd.rendues]),
    journal: new Set(jd.quests.map((q) => q.id)),
    raceBit: RACE_BIT[s?.race] || 0, classeBit: CLASSE_BIT[s?.class] || 0,
    horde: s ? (s.faction || "Horde") === "Horde" : null,
    metiers: metiersCoches(), modeFait: coche("voirFaites") ? "couleur" : "cacher",
    cacheSuites: new Map(),
  };
}

// la quête concerne-t-elle ce personnage avec ces options (faction, classe, événement, métier) ?
function applicable(e, c) {
  if (!e || e.hors) return false;                                 // n'existe pas dans Forever (Wowhead)
  if (e.evt && !coche("voirEvenements")) return false;
  if (e.pvp && !coche("voirPvp")) return false;
  if (e.rep && !coche("voirRepetables")) return false;
  if (c.horde != null) {
    const autre = (e.side === 1 && c.horde) || (e.side === 2 && !c.horde)
      || (e.side == null && e.races && c.raceBit && ((e.races % 4294967296) & c.raceBit) === 0);
    if (autre && !coche("voirFaction")) return false;
  }
  if (e.classes && c.classeBit && (e.classes & c.classeBit) === 0 && !coche("voirClasses")) return false;
  const sk = e.skill || (e.skills && e.skills[0]);
  if (sk && !c.metiers.has(sk[0])) return false;
  return true;
}

// ------------------------------------------------------------------ suites de quêtes (à la façon d'Attune)
// Une suite = les quêtes reliées par « quête requise » et « quête suivante », rangées dans l'ordre où on les fait.
function construireChaines() {
  const parent = {}, succ = {};
  const trouver = (x) => (parent[x] === x ? x : (parent[x] = trouver(parent[x])));
  const lier = (a, b) => {
    if (a === b || !D.quetes[a] || !D.quetes[b] || D.quetes[a].hors || D.quetes[b].hors) return;
    for (const x of [a, b]) if (!(x in parent)) parent[x] = x;
    (succ[a] ??= new Set()).add(b);
    parent[trouver(a)] = trouver(b);
  };
  for (const [ids, e] of Object.entries(D.quetes)) {
    const id = +ids;
    for (const p of [...(e.pre || []), ...(e.preG || [])]) lier(p, id);
    if (e.suite) lier(id, e.suite);
  }
  const groupes = {};
  for (const x of Object.keys(parent)) (groupes[trouver(x)] ??= []).push(+x);
  const avant = (a, b) => ((D.quetes[a].lv || 0) - (D.quetes[b].lv || 0)) || a - b;
  D.chaineDe = {};
  for (const membres of Object.values(groupes)) {
    if (membres.length < 2) continue;
    const deg = Object.fromEntries(membres.map((m) => [m, 0]));
    for (const m of membres) for (const s of succ[m] || []) if (s in deg) deg[s]++;
    const file = membres.filter((m) => !deg[m]).sort(avant), ordre = [];
    while (file.length) {
      const m = file.shift();
      ordre.push(m);
      for (const s of succ[m] || []) if (--deg[s] === 0) { file.push(s); file.sort(avant); }
    }
    for (const m of membres) if (!ordre.includes(m)) ordre.push(m);
    // profondeur (comme les colonnes d'Attune) : 0 sans quête requise dans la suite, sinon 1 + la plus profonde requise
    const prof = {};
    for (const m of ordre) prof[m] = prof[m] ?? 0;
    for (const m of ordre) for (const s of succ[m] || []) if (s in prof) prof[s] = Math.max(prof[s], prof[m] + 1);
    const ch = { etapes: ordre, prof };
    for (const m of ordre) D.chaineDe[m] = ch;
  }
  // donneurs de chaque quête (pour les étapes dépliées)
  D.donneurDe = {};
  for (const [cle, g] of Object.entries(D.donneurs)) for (const q of g.q) (D.donneurDe[q] ??= []).push(cle);
}

// l'étape en cours d'une suite pour ce personnage : la première pas encore faite (la dernière si tout est fait)
function suiteDe(id, c) {
  const ch = D.chaineDe[id];
  if (!ch) return null;
  if (c.cacheSuites.has(ch)) return c.cacheSuites.get(ch);
  const et = ch.etapes.filter((q) => applicable(D.quetes[q], c));
  const cur = et.find((q) => !c.faites.has(q)) ?? et[et.length - 1];
  const prof = ch.prof;
  const nbEtapes = new Set(et.map((q) => prof[q])).size;
  const r = et.length > 1 ? { et, cur, prof, n: [...new Set(et.map((q) => prof[q]))].sort((a, b) => a - b).indexOf(prof[cur]) + 1,
    total: nbEtapes, faites: et.filter((q) => c.faites.has(q)).length } : null;
  c.cacheSuites.set(ch, r);
  return r;
}

// versions d'une même quête selon le niveau (même nom, exclusives entre elles : « Conflit sur les îles des
// Sombrelances » niveaux 39, 49, 59, 60) : une seule est montrée, celle de ton niveau (la plus haute que tu peux
// prendre ; sans personnage ou sous le niveau de toutes, la plus basse). Celle de ton journal passe avant.
function jumelles(e) { return (e.excl || []).filter((q) => D.quetes[q] && D.quetes[q].n === e.n); }
function versionEnTrop(id, e, c, jum) {
  if (!jum.length) return false;
  if (jum.some((q) => c.journal.has(q))) return true;
  const cands = [id, ...jum].filter((q) => applicable(D.quetes[q], c));
  const req = (q) => D.quetes[q].req || 0;
  const atteintes = c.pl ? cands.filter((q) => req(q) <= c.pl) : [];
  const garde = atteintes.length ? atteintes.reduce((a, b) => (req(b) > req(a) ? b : a))
    : cands.reduce((a, b) => (req(b) < req(a) ? b : a));
  return garde !== id;
}

// null = caché par les options ; sinon { coul, statut: ok | journal | bloque | fait, raison, metier }
function etatQuete(id, e, c) {
  if (!applicable(e, c)) return null;
  const sk = e.skill || (e.skills && e.skills[0]);
  const metier = sk ? sk[0] : null;
  const coul = couleur(e.lv || e.req || c.pl, c.pl);
  const jum = jumelles(e);
  if (c.s) {
    const fermee = (e.excl && e.excl.some((q) => c.faites.has(q))) || (e.suite && c.faites.has(e.suite));
    // une autre version de la même quête est déjà faite : c'est elle qui est montrée comme faite
    if (!c.faites.has(id) && jum.some((q) => c.faites.has(q))) return null;
    if ((!e.rep && c.faites.has(id)) || fermee) {
      if (c.modeFait === "cacher") return null;
      return c.modeFait === "pareil" ? { coul, statut: "ok", metier, fait: true } : { coul, statut: "fait", metier, fait: true };
    }
    if (c.journal.has(id)) return { coul, statut: "journal", metier };
  }
  if (versionEnTrop(id, e, c, jum)) return null;
  // « Quêtes grises » ne touche que les quêtes à prendre : les déjà faites et celles du journal restent
  if (coul === "gris" && !coche("voirGrises")) return null;
  // « Quêtes à prendre » décoché : seules les quêtes déjà faites restent (si elles sont cochées)
  if (!coche("voirQuetes")) return null;
  if (c.s) {
    let raison = null;
    const manque = (e.preG || []).filter((q) => !c.faites.has(q));
    const unDe = e.pre && e.pre.length && !e.pre.some((q) => c.faites.has(q)) ? e.pre : [];
    if (c.pl && e.req > c.pl) raison = L(`à partir du niveau ${e.req}`, `from level ${e.req}`);
    else if (c.pl && e.max && c.pl > e.max) raison = L(`seulement jusqu'au niveau ${e.max}`, `only up to level ${e.max}`);
    else if (manque.length || unDe.length) {
      const nom = (q) => L(`« ${D.quetes[q]?.n || "quête " + q} »`, `"${D.quetes[q]?.n || "quest " + q}"`);
      raison = manque.length ? L(`finis d'abord ${manque.map(nom).join(" et ")}`, `finish ${manque.map(nom).join(" and ")} first`)
        : L(`finis d'abord ${unDe.slice(0, 2).map(nom).join(" ou ")}`, `finish ${unDe.slice(0, 2).map(nom).join(" or ")} first`);
    }
    if (raison) {
      if (!coche("voirBloquees")) return null;
      return { coul, statut: "bloque", raison, metier };
    }
  }
  return { coul, statut: "ok", metier };
}
const teinte = (q) => (q.statut === "ok" ? q.coul : q.statut);

// ------------------------------------------------------------------ filtres
function metiersDuPerso() { return Object.keys(snap()?.skills || {}).map(Number).filter((m) => METIER[m]); }
function metiersCoches() { return new Set(lire("fr_metiers", null) ?? metiersDuPerso()); }
function dessinerFiltres() {
  const coches = metiersCoches();
  const miens = new Set(metiersDuPerso());
  $("metiers").innerHTML = Object.entries(METIER).sort((a, b) => a[1].localeCompare(b[1])).map(([id, n]) =>
    `<label class="case ${miens.has(+id) ? "a" : "b"}"><input type="checkbox" data-m="${id}" ${coches.has(+id) ? "checked" : ""}> ${n}</label>`).join("");
  $("metiers").querySelectorAll("input").forEach((i) => i.onchange = () => {
    const s = metiersCoches();
    if (i.checked) s.add(+i.dataset.m); else s.delete(+i.dataset.m);
    localStorage.setItem("fr_metiers", JSON.stringify([...s]));
    dessiner();
  });
}
function dessinerServices() {
  $("services").innerHTML = SERVICES.map(([cle, icone, nom, def]) =>
    `<label class="case"><input type="checkbox" data-s="${cle}" ${lire("fr_srv_" + cle, def) ? "checked" : ""}> <img class="leg" src="icones/${icone}.png"> ${L(...nom)}</label>`).join("");
  $("services").querySelectorAll("input").forEach((i) => i.onchange = () => {
    localStorage.setItem("fr_srv_" + i.dataset.s, JSON.stringify(i.checked));
    dessiner();
  });
}
// bouton EN / FR (langue.js) : tout redessiner dans la nouvelle langue, sans recharger la page
// noms des lieux dans la langue choisie : zones, donjons et leurs étages, zones de la carte du monde
// (le nom anglais est gardé à côté, nEn / eEn, pour revenir)
const ZONE_NOM_EN = { ...ZONE_NOM };
function traduireLieux() {
  for (const k of Object.keys(ZONE_NOM_EN)) ZONE_NOM[k] = lieu(ZONE_NOM_EN[k]);
  for (const r of Object.values(MONDE.zones || {})) { r.nEn ??= r.n; r.n = lieu(r.nEn); }
  if (D.dj) {
    for (const d of Object.values(D.dj.donjons)) { d.nEn ??= d.n; d.n = lieu(d.nEn); }
    for (const [u, c] of Object.entries(D.dj.cartes)) {
      c.nEn ??= c.n; c.eEn ??= c.e;
      c.n = lieu(c.nEn); c.e = c.eEn ? lieu(c.eEn) : c.eEn;
      ZONE_NOM[u] = c.eEn && c.eEn !== c.nEn ? `${c.n} · ${c.e}` : c.n;
    }
  }
}
// noms des PNJ, objets du monde et boss en français quand ils en ont un (data/base/pnj_fr.json, base\noms_pnj_fr.py)
let PNJ_FR = {};
let EN_FR_ATT = {};   // noms anglais restés dans les textes de l'onglet Attune -> français (data/base/en_fr_attune.json)
function traduirePnj() {
  const poser = (x, cle) => { if (!x) return; x.nEn ??= x.n; x.n = (LANGUE === "fr" && PNJ_FR[cle]) || x.nEn; };
  for (const [cle, g] of Object.entries(D.donneurs)) poser(g, cle);
  for (const [cle, r] of Object.entries(D.rendus || {})) poser(r, cle);
  for (const l of Object.values(D.services || {})) for (const e of l) poser(e, `${e.t === "obj" || e.t === "object" ? "obj" : "npc"}:${e.id}`);
  if (D.dj?.noms) {
    D.dj.nomsEn ??= { ...D.dj.noms };
    for (const [cle, n] of Object.entries(D.dj.nomsEn)) D.dj.noms[cle] = (LANGUE === "fr" && PNJ_FR[cle]) || n;
  }
}
// nom français d'un PNJ connu seulement par son nom anglais (sources de Simulation Craft, vendeurs) : table nom
// anglais -> français bâtie depuis les PNJ dont on a l'identifiant
let PNJ_PAR_NOM = null;
function pnjFr(en) {
  if (LANGUE !== "fr" || !en) return en;
  if (!PNJ_PAR_NOM && Object.keys(PNJ_FR).length) {
    PNJ_PAR_NOM = {};
    const noter = (cle, n) => { if (n && PNJ_FR[cle] && !PNJ_PAR_NOM[n]) PNJ_PAR_NOM[n] = PNJ_FR[cle]; };
    for (const [cle, n] of Object.entries(D.dj?.nomsEn || D.dj?.noms || {})) noter(cle, n);
    for (const [cle, g] of Object.entries(D.donneurs || {})) noter(cle, g.nEn || g.n);
    for (const [cle, r] of Object.entries(D.rendus || {})) noter(cle, r.nEn || r.n);
    for (const [id, p] of Object.entries(typeof MOD !== "undefined" && MOD.metiers?.pnj || {})) noter("npc:" + id, p.n);
  }
  return PNJ_PAR_NOM?.[en] || en;
}
// noms et objectifs des quêtes en français (data/base/quetes_fr.json, base\quetes_fr.py : Wowhead Forever) ; notes des
// quêtes de donjon de ForeverDungeonJournal en français (data/base/notes_fr.json)
let QUETES_FR = {}, NOTES_FR = {}, CONSEILS_DJ = {};      // CONSEILS_DJ : commentaires Wowhead résumés (donjons_conseils.json)
function traduireQuetes() {
  for (const [id, e] of Object.entries(D.quetes || {})) { e.nEn ??= e.n; e.n = (LANGUE === "fr" && QUETES_FR[id]?.[0]) || e.nEn; }
}
const objectifFr = (id, en) => (LANGUE === "fr" && QUETES_FR[id]?.[1]) || en;
const noteFr = (en) => (LANGUE === "fr" && en && NOTES_FR[en]) || en;
function redessinerLangue() {
  traduireLieux();
  traduirePnj();
  traduireQuetes();
  dessinerServices();
  if (typeof poserCouche === "function") poserCouche.der = null;
  dernierFiltres = "";
  dessiner();
  if (typeof dessinerVue === "function") dessinerVue(true);
  if (typeof dessinerFicheQuete === "function" && ficheQ != null) dessinerFicheQuete();
}
function dessinerPersos() {
  const noms = Object.keys(PERSOS).sort();
  const coul = (n) => COULEUR_CLASSE[PERSOS[n]?.snapshot?.class] || "var(--texte)";   // classe inconnue (ancien relevé) : couleur du texte
  // les choix qui ne sont pas un personnage : gris et en italique, pour ne pas ressembler au blanc du prêtre
  const neutre = "color:var(--gris);font-style:italic";
  const opts = `<option value="auto" style="${neutre}">${L("Dernier joué", "Last played")}${S.snapshot_perso ? ` (${esc(S.snapshot_perso)})` : ""}</option>`
    + noms.map((n) => `<option value="${esc(n)}" style="color:${coul(n)};font-style:normal">${esc(n)}${PERSOS[n].snapshot?.level ? ` (${L("niv", "lvl")} ${PERSOS[n].snapshot.level})` : ""}</option>`).join("")
    + `<option value="aucun" style="${neutre}">${L("Aucun : tout afficher", "None, show everything")}</option>`;
  const sel = $("perso");
  if (sel.dataset.o !== opts) { sel.innerHTML = opts; sel.dataset.o = opts; }
  sel.value = persoChoisi;
  if (sel.value !== persoChoisi) { persoChoisi = "auto"; sel.value = "auto"; }
  const estPerso = !!PERSOS[sel.value];
  sel.style.color = estPerso ? coul(sel.value) : "var(--gris)";      // un personnage : la couleur de sa classe
  sel.style.fontStyle = estPerso ? "normal" : "italic";
  // légende de la carte : le nom du personnage vu (sinon « toi »), à la couleur de sa classe
  const vu = persoVu(), leg = $("legendeToi");
  if (leg) {
    leg.textContent = vu || L("toi", "you");
    leg.style.color = vu && PERSOS[vu] ? coul(vu) : "";
  }
}

// ------------------------------------------------------------------ dessin
let dernierFiltres = "";
function dessiner() {
  if (typeof detecterDonjon === "function") detecterDonjon();
  const c = contexte();
  const m = carteVue();
  const l = live();
  $("statut").textContent = frais() ? L("lecture en direct", "live reading") : (S.calibre ? L("jeu non détecté", "game not detected") : L("à calibrer", "needs setup"));
  $("statut").className = "statut " + (frais() ? "ok" : "attente");
  const x = frais() ? l.x : S.snapshot?.x, y = frais() ? l.y : S.snapshot?.y;
  const nomIci = (k) => ZONE_NOM[k] || (typeof nomInstance === "function" && nomInstance(k)) || null;
  $("pos").textContent = carteJoueur() ? `${nomIci(carteJoueur()) || l.zone || "?"}  ${x?.toFixed?.(1) ?? "-"}, ${y?.toFixed?.(1) ?? "-"}` : "-";
  const s = snap();
  const htmlNiv = s ? `<span class="nom-perso" style="color:${COULEUR_CLASSE[s.class] || "inherit"}">${esc(persoVu() || "")}</span> · ${L("niveau", "level")} ${niveau() ?? "?"} · ${L("relevé", "snapshot")} ${ilYa(s.time)}`
    + (s.faites ? "" : L(" · ancien relevé : fais /reload", " · old snapshot, do a /reload")) : (persoChoisi === "aucun" ? L("aucun personnage : tout est affiché", "no character, everything is shown") : L("pas de relevé : fais /reload", "no snapshot, do a /reload"));
  if ($("niv").dataset.h !== htmlNiv) { $("niv").innerHTML = htmlNiv; $("niv").dataset.h = htmlNiv; }
  $("suivre").classList.toggle("actif", suivre);
  dessinerPersos();
  const cleFiltres = JSON.stringify([persoVu(), metiersDuPerso()]);
  if (cleFiltres !== dernierFiltres) { dernierFiltres = cleFiltres; dessinerFiltres(); }

  // quêtes de chaque donneur, compte par zone pour la liste des zones
  const parZone = {}, iciZ = {};
  if (coche("voirQuetes") || coche("voirFaites")) {
    for (const [cle, g] of Object.entries(D.donneurs)) {
      // même nom chez le même donneur (variantes de Forever : « Stalk With The Earthmother » existe en 3
      // quêtes chez Boarton Shadetotem) : une seule fois, la plus avancée (en cours, à prendre, bloquée, faite)
      const parNom = new Map();
      const rangSt = { journal: 0, ok: 1, bloque: 2, fait: 3 };
      for (const id of g.q) {
        const e = D.quetes[id];
        if (!e) continue;
        // une suite de quêtes : seulement son étape en cours (les autres se déplient dans la liste)
        const suite = suiteDe(id, c);
        if (suite && suite.cur !== id) continue;
        const st = etatQuete(id, e, c);
        if (!st) continue;
        const avant = parNom.get(e.n);
        if (!avant || rangSt[st.statut] < rangSt[avant.statut]) parNom.set(e.n, { id, e, suite, ...st });
      }
      const qs = [...parNom.values()];
      if (!qs.length) continue;
      const aFaire = qs.filter((q) => q.statut === "ok").length;
      const d = { cle, g, qs };
      for (const z of Object.keys(g.pts)) { parZone[z] = (parZone[z] || 0) + aFaire; (iciZ[z] ??= []).push(d); }
    }
  }
  const ici = iciZ[m] || [];
  dessinerZones(parZone, m, c);

  $("carteNom").textContent = ZONE_NOM[m] || m;
  if (typeof dessinerEtages === "function") dessinerEtages(m);
  const ouJ = typeof etageJoueur === "function" ? etageJoueur() || carteJoueur() : carteJoueur();
  $("carteInfo").textContent = ouJ && String(ouJ) !== String(m) ? L(`(tu es en ${nomIci(ouJ) || "?"})`, `(you are in ${nomIci(ouJ) || "?"})`) : "";
  REG = { d: new Map(), rendus: new Map(), livres: new Map(), serv: [], ecran: {} };
  if (typeof REG_RARES !== "undefined") REG_RARES = [];
  marqueursDj = [];
  if (typeof MOD !== "undefined") { MOD.patronsCarte = []; MOD.pnjCarte = []; }
  $("legendeLivres").hidden = !coche("voirLivres");
  $("legendePatrons").hidden = !coche("voirPatrons");
  if (typeof majRendre === "function") majRendre(c, x, y);         // quêtes à rendre et leur itinéraire (rendre.js)
  // suivi du personnage (bouton cible) : la caméra se pose sur lui à chaque dessin, donc à chaque relevé de position
  if (typeof suiviPerso !== "undefined" && suiviPerso && String(carteJoueur()) === String(m)) centrerPerso(false);
  if (monde(m)) dessinerMonde(c, m, iciZ, parZone, x, y);
  else dessinerSimple(c, m, ici, x, y);
  brancherMarques(c);
  const tous = etatLivres(c);
  const uniques = new Set(tous.map((b) => b.n)).size;
  const rendus = new Set(tous.filter((b) => b.rendu).map((b) => b.n)).size;
  $("nbLivres").textContent = c.s?.faites ? L(`(${rendus} rendus sur ${uniques})`, `(${rendus} of ${uniques} turned in)`) : "";

  // liste : à prendre d'abord, puis en cours, pas encore prenables, faites
  const vues = new Set();
  const rang = { ok: 0, journal: 1, bloque: 2, fait: 3 };
  const lignes = ici.flatMap((d) => d.qs.map((q) => ({ ...q, d })))
    .filter((q) => !vues.has(q.id) && vues.add(q.id))
    .sort((a, b) => (rang[a.statut] - rang[b.statut]) || (ORDRE.indexOf(a.coul) - ORDRE.indexOf(b.coul)) || (a.e.lv - b.e.lv));
  const aPrendre = lignes.filter((q) => q.statut === "ok").length;
  $("nbQuetes").textContent = lignes.length ? L(`(${aPrendre} à prendre, ${lignes.length} affichées)`, `(${aPrendre} to pick up, ${lignes.length} shown)`) : "";
  const enDonjon = typeof etageDe === "function" && !!etageDe(m);
  $("titreListe").textContent = enDonjon ? L("Quêtes de ce donjon", "Quests in this dungeon") : L("Quêtes de cette zone", "Quests in this zone");
  const listeDj = enDonjon ? listeDonjon(c, m) : "";
  $("liste").innerHTML = (lignes.length ? lignes.map((q) => {
    const p = q.d.g.pts[m][0];
    const t = teinte(q);
    const s = q.suite;
    const ouverte = s && ouvertes.has(s.et[0]);
    return `<div class="q${vise === q.d.cle ? " vise" : ""}" data-cle="${esc(q.d.cle)}" data-q="${q.id}"><span class="lv ${t === "bloque" ? q.coul : t}">${q.e.lv || "?"}</span>`
      + `<span class="nom ${t === "bloque" ? q.coul : t}">${esc(q.e.n)}${tags(q)}</span>`
      + `<span class="det">${esc(q.d.g.n)}${q.d.g.sous ? " &lt;" + esc(q.d.g.sous) + "&gt;" : ""} · ${p[0]}, ${p[1]}`
      + `${q.e.req ? L(" · requis ", " · requires ") + q.e.req : ""}</span>`
      + (s ? `<button class="deplier" data-suite="${s.et[0]}" title="${L("Voir toute la suite", "Show the whole chain")}">${ouverte ? "▾" : "▸"} ${L(`suite : étape ${s.n} sur ${s.total}`, `chain, step ${s.n} of ${s.total}`)}`
        + `${s.faites ? L(` (${s.faites} faite${s.faites > 1 ? "s" : ""})`, ` (${s.faites} done)`) : ""}</button>` : "")
      + `</div>` + (ouverte ? etapesHtml(s, c) : "");
  }).join("") : (enDonjon ? "" : `<div class="vide">${coche("voirQuetes") ? L("Aucune quête ici avec ces options.", "No quests here with these options.") : L("Les quêtes sont décochées.", "Quests are unchecked.")}</div>`)) + listeDj;
  if (enDonjon) brancherListeDonjon();
  $("liste").querySelectorAll(".q").forEach((el) => {
    el.onmouseenter = () => { vise = el.dataset.cle; marquer(); };
    el.onmouseleave = () => { vise = null; marquer(); };
    el.onclick = () => ouvrirFicheQuete(+el.dataset.q);         // la fenêtre de la quête (Wowhead s'ouvre depuis elle)
  });
  $("liste").querySelectorAll(".deplier").forEach((b) => b.onclick = (ev) => {
    ev.stopPropagation();
    const k = +b.dataset.suite;
    if (ouvertes.has(k)) ouvertes.delete(k); else ouvertes.add(k);
    dessiner();
  });
  // une étape dépliée : survol = son donneur sur la carte ; clic = aller à sa zone ; ↗ = sa page Wowhead
  $("liste").querySelectorAll(".etape").forEach((el) => {
    el.onmouseenter = () => { vise = el.dataset.cle || null; marquer(); };
    el.onmouseleave = () => { vise = null; marquer(); };
    el.onclick = () => {
      const z = +el.dataset.zone;
      vise = el.dataset.cle || null;
      if (z && z !== carteVue()) choisirZone(z); else dessiner();
    };
  });
  $("liste").querySelectorAll(".wh").forEach((a) => a.onclick = (ev) => ev.stopPropagation());
  dessinerEnCours();
  if (objVise != null) viserObj(objVise);
  if (typeof dessinerModules === "function") dessinerModules(c, m);
  if (typeof dessinerVue === "function") dessinerVue();
  $("pied").textContent = L(`${Object.keys(D.quetes).length} quêtes connues de Forever · ${Object.keys(D.donneurs).length} donneurs placés`, `${Object.keys(D.quetes).length} Forever quests known · ${Object.keys(D.donneurs).length} quest givers placed`)
    + (D.genere ? L(` · données du ${D.genere}`, ` · data from ${D.genere}`) : "");
}


// ------------------------------------------------------------------ marqueurs d'une zone (ou d'un donjon)
let REG = { d: new Map(), rendus: new Map(), livres: new Map(), serv: [], ecran: {} };
// niveau de détail : 1 = les donneurs de quêtes ; 2 = + livres, services, patrons, donjons, onglets
// sur la carte du monde, un PNJ placé à la fois sur une ville et sur sa zone (Ghede : Thunder Bluff et Mulgore)
// n'est dessiné qu'une fois : sur la ville quand elle est affichée, plus précise
function aussiEnVille(pts, z) {
  if (typeof modeMonde !== "function" || !modeMonde() || MONDE.zones[z]?.ville) return false;
  return Object.keys(pts).some((k) => k != z && MONDE.zones[k]?.ville && MONDE.zones[k].w * MONDE.cam.ppu >= VOIR_QUETES);
}
function marquesZone(c, z, ici, W, H, K, niveau, x, y) {
  // zones des objectifs des quêtes en cours : sous tout le reste
  let svg = niveau >= 1 ? coucheObjectifs(z, W, H, K) : "";
  if (niveau >= 2 && typeof couchePatrons === "function") svg += couchePatrons(c, z, W, H, K);
  // rares (rares.js) : où ils apparaissent, et le trajet de ceux qui patrouillent
  if (niveau >= 1 && typeof coucheRares === "function") svg += coucheRares(c, z, W, H, K);
  // où rendre les quêtes de ton journal : « ? » jaune quand elle est finie, gris sinon (comme en jeu)
  // « Quêtes à rendre » déplié (rendre.js) : ses arrêts restent visibles même de loin, chacun sur une seule zone,
  // avec un halo qui pulse et leur numéro d'étape
  const route = typeof ROUTE !== "undefined" && ROUTE.ouvert && typeof modeMonde === "function" && modeMonde() ? ROUTE : null;
  const etape = (cle) => {
    const o = route?.ordre.get(cle);
    return o ? [" arendre", `<circle class="pulse" r="15"/>`, `<g class="numero"><circle cx="13" cy="-13" r="8.5"/><text x="13" y="-13">${o.n}</text></g>`] : ["", "", ""];
  };
  const rendusIci = new Map();
  const normal = niveau >= 1 && coche("voirRendus");
  if (normal || route) {
    const jq = journalDirect().quests;
    for (const [cle, r] of Object.entries(D.rendus || {})) {
      if (!r.pts[z] || aussiEnVille(r.pts, z)) continue;
      const surRoute = route?.quetesDe.get(cle);
      if (!niveau && !(surRoute && route.ordre.get(cle).pt.z === z)) continue;
      let qs = normal ? r.q.filter((id) => D.quetes[id] && etatQuete(id, D.quetes[id], c)?.statut === "journal") : [];
      if (surRoute) qs = [...new Set([...qs, ...surRoute.filter((id) => D.quetes[id])])];
      if (qs.length) rendusIci.set(cle, { r, qs, fini: qs.some((id) => finie(jq.find((q) => q.id === id))) });
    }
  }
  for (const d of ici) {
    if (aussiEnVille(d.g.pts, z)) continue;
    // le même PNJ donne et reprend des quêtes : un seul marqueur, sa bulle a une partie « à rendre ici »
    d.rendu = rendusIci.get(d.cle) || null;
    if (d.rendu) rendusIci.delete(d.cle);
    // quêtes du journal : marquées là où on les rend, pas chez leur donneur
    else if (d.qs.every((q) => q.statut === "journal" && D.rendusDe?.[q.id])) continue;
    d.teinte = ORDRE.find((k) => d.qs.some((q) => teinte(q) === k)) || "jaune";
    let ico = ICONE_QUETE[d.teinte === "bloque" ? d.qs.find((q) => q.statut === "bloque").coul : d.teinte];
    if (d.rendu?.fini) ico = "quete_rendre";
    else if (d.rendu && !d.qs.some((q) => q.statut === "ok")) ico = "quete_encours";
    const [genre, ident] = d.cle.split(":");
    const [cls, sous, dessus] = d.rendu ? etape(d.cle) : ["", "", ""];
    REG.d.set(z + "|" + d.cle, d);
    for (const [px, py] of d.g.pts[z].slice(0, 6)) {
      svg += `<g class="donneur${d.teinte === "bloque" && !d.rendu ? " bloque" : ""}${cls}${vise === d.cle ? " vise" : ""}" data-z="${z}" data-cle="${esc(d.cle)}" data-url="${lienWowhead(genre, ident)}" transform="translate(${(px * W / 100).toFixed(1)},${(py * H / 100).toFixed(1)}) scale(${K})">`
        + `<circle class="halo" r="14"/>${sous}${image(ico, 26)}${dessus}</g>`;
    }
  }
  // les PNJ qui ne font que reprendre des quêtes
  for (const [cle, { r, qs, fini }] of rendusIci) {
    const [genre, ident] = cle.split(":");
    const [cls, sous, dessus] = etape(cle);
    REG.rendus.set(z + "|" + cle, { r, qs, fini });
    for (const [px, py] of r.pts[z].slice(0, 3)) {
      svg += `<g class="rendu${cls}" data-z="${z}" data-cle="${esc(cle)}" data-url="${lienWowhead(genre, ident)}" transform="translate(${(px * W / 100).toFixed(1)},${(py * H / 100).toFixed(1)}) scale(${K})">`
        + `<circle class="halo" r="14"/>${sous}${image(fini ? "quete_rendre" : "quete_encours", 26)}${dessus}</g>`;
    }
  }
  // livres de la bibliothèque : à tous les niveaux de zoom ; rendus = autre couleur, pareil ou cachés ; contour vert = dans ton sac
  const livresIci = coche("voirLivres") ? etatLivres(c).filter((b) => b.carte == z && !(b.rendu && c.modeFait === "cacher")) : [];
  for (const b of livresIci) {
    REG.livres.set(z + "|" + b.n, b);
    const cls = b.rendu && c.modeFait !== "pareil" ? " fait" : b.sac ? " sac" : "";
    svg += `<g class="livre${cls}" data-z="${z}" data-livre="${esc(b.n)}" data-url="${lienWowhead("item", b.obj)}" transform="translate(${(b.x * W / 100).toFixed(1)},${(b.y * H / 100).toFixed(1)}) scale(${K})">`
      + `<rect x="-12" y="-12" width="24" height="24" rx="3"/>`
      + `<image href="icones/livres/${b.obj}.png" x="-11" y="-11" width="22" height="22"/>`
      + ((b.rendu && c.modeFait !== "pareil") || b.sac ? `<g class="coche${b.rendu ? "" : " sac"}"><circle cx="11" cy="-11" r="8"/><path d="M6.5 -11 L10 -7.5 L16 -15"/></g>` : "") + `</g>`;
  }
  if (niveau >= 2) {
    // services cochés, de ta faction (ou des deux) sauf si l'autre faction est cochée
    const maFaction = c.horde == null ? null : c.horde ? "H" : "A";
    for (const [cle, icone, nom] of SERVICES) {
      if (!lire("fr_srv_" + cle, SERVICES.find((s) => s[0] === cle)[3])) continue;
      for (const e of D.services[cle] || []) {
        if (!e.pts[z]) continue;
        if (maFaction && e.f && !e.f.includes(maFaction) && !coche("voirFaction")) continue;
        const [px, py] = e.pts[z][0];
        const i = REG.serv.push({ ...e, icone, cat: L(...nom), px, py }) - 1;
        svg += `<g class="service" data-z="${z}" data-s="${i}" data-url="${lienWowhead(e.t || "npc", e.id)}" transform="translate(${(px * W / 100).toFixed(1)},${(py * H / 100).toFixed(1)}) scale(${K})">`
          + `<circle r="11"/>${image(icone, 20)}</g>`;
      }
    }
    // donjons (donjons.js) : entrées, boss, objectifs des quêtes de donjon
    if (typeof coucheDonjon === "function") svg += coucheDonjon(c, z, W, H, K);
    // marqueurs des onglets (modules.js : où apprendre les recettes, d'où viennent les améliorations...)
    if (typeof coucheModules === "function") svg += coucheModules(c, z, W, H, K);
  }
  if (cible && cible.cle && D.donneurs[cible.cle]?.pts[z]) {
    const [cx, cy] = D.donneurs[cible.cle].pts[z][0];
    svg += `<g class="cible" transform="translate(${(cx * W / 100).toFixed(1)},${(cy * H / 100).toFixed(1)}) scale(${K})"><circle r="16"/><circle r="16" class="onde"/></g>`;
  }
  if (carteJoueur() === z && x != null) {
    svg += `<circle class="joueur-pt" r="${7 * K}" cx="${(x * W / 100).toFixed(1)}" cy="${(y * H / 100).toFixed(1)}"/>`;
  }
  return svg;
}

// une seule carte (donjons, zones hors de la carte du monde) : l'image de la carte, zoom et déplacement
function dessinerSimple(c, m, ici, x, y) {
  $("carteSvg").classList.remove("monde");
  $("monde").innerHTML = "";
  $("carteImg").style.display = "";
  const img = $("carteImg");
  if (img.dataset.m != m) { img.setAttribute("href", `maps/${m}.jpg?v=20261208a`); img.dataset.m = m; }
  if (VUE.m !== m) Object.assign(VUE, { m, z: 1, x: 0, y: 0 });       // autre carte : vue d'ensemble
  const K = (+$("taille").value || 1) * (typeof vue !== "undefined" && vue === "donjons" ? +$("djTaille").value || 1 : 1) / Math.pow(VUE.z, 0.72);  // marqueurs : un peu plus petits quand on zoome ; la vue Donjons a sa propre taille
  appliquerVue();
  REG.ecran[m] = VUE.z * $("carteSvg").getBoundingClientRect().width;
  // donjon ajouté par Forever : le jeu n'a pas de carte dessinée pour lui
  const vide = typeof etageDe === "function" && etageDe(m)?.vide
    ? `<text class="carte-vide" x="511" y="320">${esc(L("Forever n'a pas de carte pour ce donjon.", "Forever has no map for this dungeon."))}</text>`
      + `<text class="carte-vide petit" x="511" y="350">${esc(L("Ses quêtes et son butin sont dans le panneau de droite.", "Its quests and loot are in the right panel."))}</text>` : "";
  if (poserCouche(`<g data-zg="${m}">` + vide + marquesZone(c, m, ici, 1022, 668, K, 2, x, y) + `</g>`)) etiqueter();
}

// survols et clics des marqueurs dessinés (toutes zones confondues)
function brancherMarques(c) {
  if (typeof brancherModules === "function") brancherModules(c);
  if (typeof brancherRares === "function") brancherRares();
  $("couche").querySelectorAll(".donneur").forEach((el) => {
    const d = REG.d.get(el.dataset.z + "|" + el.dataset.cle);
    el.onmouseenter = () => montrerBulle(el, d);
    el.onmouseleave = cacherBulle;
  });
  $("couche").querySelectorAll(".rendu").forEach((el) => {
    const { r, qs, fini } = REG.rendus.get(el.dataset.z + "|" + el.dataset.cle);
    el.onmouseenter = () => bulle(el, `<div class="qui"><img class="leg" src="icones/${fini ? "quete_rendre" : "quete_encours"}.png"> ${esc(r.n)}</div>`
      + qs.map((id) => `<div class="ligne journal">[${D.quetes[id].lv || "?"}] <a class="quete" href="${URL_WH}quest=${id}" target="_blank" rel="noopener">${esc(D.quetes[id].n)}</a> <span class="petit">· ${etatRendu(id)}</span></div>`).join(""));
    el.onmouseleave = cacherBulle;
  });
  $("couche").querySelectorAll(".livre").forEach((el) => {
    const b = REG.livres.get(el.dataset.z + "|" + el.dataset.livre);
    el.onmouseenter = () => bulle(el, `<div class="qui"><img class="leg" src="icones/livres/${b.obj}.png"> ${esc(b.n)} <span class="petit">${b.x}, ${b.y}</span></div>`
      + (b.lieu ? `<div>${esc(b.lieu)}</div>` : "")
      + `<div class="petit">${b.rendu ? L("Déjà rendu par ce personnage.", "Already turned in by this character.") : b.sac ? L("Dans ton sac : à rendre à Owen Thadd (Undercity, quartier de la Magie).", "In your bags, turn it in to Owen Thadd (Undercity, Magic Quarter).")
        : L("À ramasser, puis à rendre à Owen Thadd (Undercity, quartier de la Magie).", "Pick it up, then turn it in to Owen Thadd (Undercity, Magic Quarter).")}</div>`);
    el.onmouseleave = cacherBulle;
  });
  $("couche").querySelectorAll(".service").forEach((el) => {
    const s = REG.serv[+el.dataset.s];
    el.onmouseenter = () => bulle(el, `<div class="qui"><img class="leg" src="icones/${s.icone}.png"> ${esc(s.n)}${s.sous ? ` <span class="petit">&lt;${esc(s.sous)}&gt;</span>` : ""}</div>`
      + `<div class="petit">${esc(s.cat)} · ${s.px}, ${s.py}${s.f === "A" ? " · Alliance" : s.f === "H" ? " · Horde" : ""}</div>`);
    el.onmouseleave = cacherBulle;
  });
  // objectifs des quêtes en cours : la fiche au survol de l'icône, et aussi de sa zone (posée à côté de la souris)
  const ficheObj = (el) => {
    const x = enCoursListe().find((y) => y.q.id === +el.dataset.oq);
    const o = x?.ob[+el.dataset.oi];
    if (!o) return null;
    const j = objDuJournal(x.q, o);
    const quoi = { tuer: L("À tuer", "Kill"), butin: L("À ramasser", "Loot"), objet: L("À utiliser ou fouiller", "Use or search"),
      lieu: L("Lieu à atteindre", "Place to reach") }[o.t];
    return `<div class="qui"><span class="pastille" style="--c:${x.coul}"></span> <a class="quete" href="${URL_WH}quest=${x.q.id}" target="_blank" rel="noopener">${esc(x.e?.n || x.q.t || "")}</a></div>`
      + `<div class="ligne">${quoi} · <b>${esc(nomObjectifFr(o))}</b>${progres(j) ? ` <span class="petit">· ${progres(j)}</span>` : ""}</div>`
      + (o.src ? `<div class="petit">${L("Drop sur", "Drops from")} ${o.src.map((n, i) => esc((LANGUE === "fr" && PNJ_FR[o.si?.[i]]) || n)).join(", ")}</div>` : "");
  };
  $("couche").querySelectorAll(".objq").forEach((el) => {
    el.onmouseenter = () => {
      const h = ficheObj(el);
      if (!h) return;
      bulle(el, h);
      viserObj(+el.dataset.oq);
    };
    el.onmouseleave = () => { cacherBulle(); viserObj(null); };
  });
  $("couche").querySelectorAll(".objzone").forEach((el) => {
    const montrer = (ev) => {
      const h = ficheObj(el);
      if (!h) return;
      const pres = { dataset: el.dataset, getBoundingClientRect: () => ({ left: ev.clientX - 6, right: ev.clientX + 6, top: ev.clientY + 4 }) };
      bulle(pres, h);
      if (objVise !== +el.dataset.oq) viserObj(+el.dataset.oq);
    };
    el.onmouseenter = montrer;
    el.onmousemove = montrer;
    el.onmouseleave = () => { cacherBulle(); viserObj(null); };
  });
  if (typeof brancherDonjon === "function") brancherDonjon();
  // clic sur un marqueur ou son nom : sa fiche, figée (Wowhead s'ouvre depuis la fiche, pas directement)
  $("couche").querySelectorAll("[data-url], [data-dj]").forEach((el) => {
    el.onclick = (ev) => { ev.stopPropagation(); epingler(el); };
  });
}

// ------------------------------------------------------------------ objectifs des quêtes en cours (zones, comme Questie)
// data/base/objectifs.json (base\construire_objectifs.py) : pour chaque quête, où sont ses monstres, objets et lieux,
// regroupés en zones. Chaque quête du journal a sa couleur ; un interrupteur par quête dans « Quêtes en cours ».
const COUL_OBJ = ["#f2c14e", "#5ec8f2", "#f27c5e", "#8fe36b", "#c58cf2", "#f28cc8", "#4ee0c1", "#f2a03a", "#9fb4ff",
  "#e3e36b", "#ff6b8a", "#7fd6ff"];
const ICONE_OBJ = { tuer: "obj_tuer", butin: "obj_butin", objet: "obj_butin", lieu: "quete_encours" };
let objVise = null;
function objCaches() { return new Set(lire("fr_obj_caches", [])); }
function enCoursListe() {
  const l = journalDirect().quests.map((q) => ({ q, e: D.quetes[q.id], ob: D.obj?.[q.id] || [] }))
    .sort((a, b) => ((a.e?.lv || a.q.lv || 0) - (b.e?.lv || b.q.lv || 0)) || a.q.id - b.q.id);
  l.forEach((x, i) => { x.coul = COUL_OBJ[i % COUL_OBJ.length]; });
  return l;
}
// l'objectif du journal qui va avec (le jeu écrit « Mottled Boar slain: 3/10 », « Scorpid Worker Tail: 3/10 »)
function objDuJournal(q, o) {
  const n = (o.n || "").toLowerCase();
  return n ? (q.o || []).find((j) => j && j.t && j.t.toLowerCase().startsWith(n)) || null : null;
}
const progres = (j) => (j && j.r ? `${j.n ?? 0}/${j.r}` : j?.t?.match(/(\d+\s*\/\s*\d+)\s*$/)?.[1] || "");
function coucheObjectifs(z, W, H, K) {
  if (!coche("voirZonesObj") || !D.obj) return "";
  const caches = objCaches();
  let fonds = "", icones = "";
  for (const x of enCoursListe()) {
    if (caches.has(x.q.id) || finie(x.q)) continue;
    x.ob.forEach((o, i) => {
      const zs = o.z[z];
      if (!zs) return;
      if (objDuJournal(x.q, o)?.f) return;                    // objectif déjà rempli
      const url = o.g ? lienWowhead(o.g, o.id) : lienWowhead("quest", x.q.id);
      for (const a of zs) {
        let d = "";
        for (let k = 0; k < a.p.length; k += 2) d += (k ? "L" : "M") + (a.p[k] * W / 100).toFixed(1) + " " + (a.p[k + 1] * H / 100).toFixed(1);
        fonds += `<path class="objzone" data-oq="${x.q.id}" data-oi="${i}" data-url="${url}" d="${d}Z" style="--c:${x.coul}"/>`;
        icones += `<g class="objq" data-z="${z}" data-oq="${x.q.id}" data-oi="${i}" data-url="${url}" transform="translate(${(a.c[0] * W / 100).toFixed(1)},${(a.c[1] * H / 100).toFixed(1)}) scale(${K})">`
          + `<circle r="12" style="--c:${x.coul}"/>${image(ICONE_OBJ[o.t] || "obj_butin", 19)}</g>`;
      }
    });
  }
  return fonds + icones;
}
function viserObj(q) {
  objVise = q;
  document.querySelectorAll("#couche [data-oq], #enCours .enc").forEach((el) => el.classList.toggle("vise", q != null && +el.dataset.oq === q));
  document.querySelector("#carteSvg")?.classList.toggle("obj-vise", q != null);
}
function nomObjectif(el) {
  const x = enCoursListe().find((y) => y.q.id === +el.dataset.oq);
  return x?.ob[+el.dataset.oi]?.n || x?.e?.n || null;
}
// nom français d'un objectif : objet (noms_fr.json, Wowhead Classic), monstre ou objet du monde (pnj_fr.json)
function nomObjectifFr(o) {
  if (LANGUE !== "fr" || !o.id) return o.n || "";
  if (o.g === "item") return NOMS_FR.item?.[o.id] || o.n || "";
  return PNJ_FR[`${o.g === "obj" ? "obj" : "npc"}:${o.id}`] || o.n || "";
}
let NOMS_FR = { item: {} };
// la quête sur la carte : ses objectifs (ceux pas encore remplis d'abord), ou là où la rendre si elle est finie
function allerQuete(x) {
  const m = carteVue();
  const vers = (pts) => {
    const z = pts[m] ? m : +Object.keys(pts)[0];
    const [px, py] = pts[z][0];
    allerPoint(+z, px, py, 3.2);
  };
  if (finie(x.q)) {
    const cle = (D.rendusDe?.[x.q.id] || [])[0];
    if (cle && D.rendus[cle]?.pts) vers(D.rendus[cle].pts);
    return true;
  }
  // pas d'objectif placé : on ne va pas chez le donneur (trompeur), la ligne dit pourquoi
  if (!x.ob.length) return false;
  const restants = x.ob.filter((o) => !objDuJournal(x.q, o)?.f);
  const parZone = {};
  for (const o of (restants.length ? restants : x.ob)) for (const [z, zs] of Object.entries(o.z || {})) for (const a of zs) (parZone[z] ??= []).push(a);
  const cles = Object.keys(parZone);
  if (!cles.length) return;
  const z = parZone[m] ? String(m) : cles.sort((a, b) => parZone[b].reduce((s, y) => s + y.k, 0) - parZone[a].reduce((s, y) => s + y.k, 0))[0];
  const xs = [], ys = [];
  for (const a of parZone[z]) for (let k = 0; k < a.p.length; k += 2) { xs.push(a.p[k]); ys.push(a.p[k + 1]); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const ech = Math.max(1, Math.min(4, 60 / Math.max(x1 - x0, (y1 - y0) * 668 / 1022, 8)));
  allerPoint(+z, (x0 + x1) / 2, (y0 + y1) / 2, ech);
  return true;
}
const RAISON_SANS = {
  absente: ["quête propre à Forever, ses objectifs ne sont placés ni par Questie ni par ForeverDB", "Forever-only quest, its objectives are placed by neither Questie nor ForeverDB"],
  instance: ["objectifs dans un donjon ou un raid : voir l'onglet Donjons", "objectives inside a dungeon or raid: see the Dungeons tab"],
  inconnu: ["ni Questie ni ForeverDB ne disent où sont ses objectifs", "neither Questie nor ForeverDB says where its objectives are"],
  recolte: ["plantes, minerais, tissus ou cuirs : à récolter (Herboristerie, Minage, Dépeçage), sur une foule de monstres, ou à l'hôtel des ventes", "herbs, ores, cloth or leather: gather them (Herbalism, Mining, Skinning), from many monsters, or at the auction house"] };
// la liste « Journal de quêtes » : dessinerEnCours() dans journal.js

// ------------------------------------------------------------------ cartes repliables (flèche des titres)
function brancherPlis() {
  const plis = new Set(lire("fr_plis", []));
  document.querySelectorAll(".cote [data-pli]").forEach((bloc) => {
    const tete = bloc.querySelector(":scope > .pli, :scope > .ligne-titre > .pli");
    if (!tete) return;
    // les blocs « repliés par défaut » gardent dans fr_plis la clé « +nom » quand on les a ouverts
    const defPlie = bloc.dataset.pliDefaut === "plie";
    const cle = defPlie ? "+" + bloc.dataset.pli : bloc.dataset.pli;
    bloc.classList.toggle("plie", defPlie ? !plis.has(cle) : plis.has(cle));
    tete.onclick = (ev) => {
      if (ev.target.closest("select, input, a, button")) return;
      const s = new Set(lire("fr_plis", []));
      const ferme = !bloc.classList.contains("plie");
      bloc.classList.toggle("plie", ferme);
      if (ferme === !defPlie) s.add(cle); else s.delete(cle);
      localStorage.setItem("fr_plis", JSON.stringify([...s]));
    };
  });
}

// les étapes d'une suite dépliée : faite / en cours / à venir, avec le donneur et sa zone
function etapesHtml(s, c) {
  // rangées par profondeur : les quêtes au même numéro se font en parallèle (ou l'une ou l'autre)
  const niveaux = [...new Set(s.et.map((q) => s.prof[q]))].sort((a, b) => a - b);
  const rangees = [...s.et].sort((a, b) => (s.prof[a] - s.prof[b]) || ((D.quetes[a].lv || 0) - (D.quetes[b].lv || 0)));
  const vus = new Set();
  return `<div class="etapes">` + rangees.map((q) => {
    const num = niveaux.indexOf(s.prof[q]) + 1;
    const premier = !vus.has(num);
    vus.add(num);
    const i = premier ? num - 1 : null;
    const e = D.quetes[q];
    const fait = c.faites.has(q), enCours = q === s.cur && !fait;
    const ico = fait ? "fait" : enCours ? ICONE_QUETE[couleur(e.lv || e.req || c.pl, c.pl)] : "quete_grise";
    const cle = (D.donneurDe[q] || [])[0];
    const g = cle && D.donneurs[cle];
    const zone = g ? +Object.keys(g.pts)[0] : 0;
    const pos = g ? `${esc(g.n)} · ${ZONE_NOM[zone] || ""} ${g.pts[zone][0].join(", ")}` : (e.obj ? L("lancée par un objet", "started by an item") : L("donneur inconnu", "unknown quest giver"));
    return `<div class="etape${fait ? " faite" : enCours ? " courante" : ""}" data-cle="${cle || ""}" data-zone="${zone}">`
      + `<img class="leg" src="icones/${ico}.png"><span class="num">${i != null ? i + 1 + "." : "+"}</span>`
      + `<span><b>${esc(e.n)}</b> <span class="petit">[${e.lv || "?"}]</span>`
      + ` <a class="wh" href="${lienWowhead("quest", q)}" target="_blank" rel="noopener">↗</a>`
      + `<br><span class="petit">${pos}</span></span></div>`;
  }).join("") + `</div>`;
}

function etatLivres(c) {
  const sacs = c.s?.sacs || {};
  return (D.livres || []).map((b) => ({ ...b, rendu: b.q.some((q) => c.faites.has(q.id)), sac: !!(b.obj && sacs[b.obj]) }));
}

function tags(q) {
  let t = "";
  if (q.statut === "fait" || q.fait) t += `<span class="tag fait">${L("fait", "done")}</span>`;
  if (q.statut === "journal") t += `<span class="tag journal">${L("en cours", "in progress")}</span>`;
  if (q.statut === "bloque") t += `<span class="tag bientot">${esc(q.raison)}</span>`;
  if (q.metier) t += `<span class="tag met">${METIER[q.metier] || L("métier", "profession")}</span>`;
  if (q.e.classes) t += `<span class="tag cls">${L("classe", "class")}</span>`;
  if (q.e.evt) t += `<span class="tag cls">${L("événement", "event")}</span>`;
  if (q.e.nouv) t += `<span class="tag nouv">Forever</span>`;
  return t;
}

function marquer() {
  document.querySelectorAll("#couche .donneur").forEach((el) => el.classList.toggle("vise", el.dataset.cle === vise));
  document.querySelectorAll("#liste .q").forEach((el) => el.classList.toggle("vise", el.dataset.cle === vise));
}

// étape où en est le personnage : on descend les quêtes requises jusqu'à la première pas encore faite
// (celle dont les propres prérequis sont remplis) ; à défaut, l'étape en cours de la suite (suiteDe)
function premiereAFaire(id, c, vus) {
  if (vus.has(id)) return null;
  vus.add(id);
  const e = D.quetes[id];
  if (!e) return null;
  const ok = (q) => D.quetes[q] && !D.quetes[q].hors;
  const manque = (e.preG || []).filter((q) => ok(q) && !c.faites.has(q));
  const unDe = e.pre && e.pre.length && !e.pre.some((q) => c.faites.has(q)) ? e.pre.filter(ok) : [];
  const cand = manque.length ? manque : unDe;
  if (!cand.length) return null;
  const enCours = cand.find((q) => c.journal.has(q));
  if (enCours) return enCours;
  for (const p of cand) { const r = premiereAFaire(p, c, vus) ?? p; if (r != null) return r; }
  return null;
}
function etapeSuivante(id, c) {
  let q = premiereAFaire(id, c, new Set());
  if (q == null) { const st = suiteDe(id, c); if (st && st.cur !== id && D.quetes[st.cur]) q = st.cur; }
  return q == null || q === id ? null : { q, journal: c.journal.has(q) };
}
let cible = null, minuteurCible = null;
function allerAuDonneur(q) {
  const cle = (D.donneurDe[q] || [])[0], g = cle && D.donneurs[cle];
  if (!g) return;
  const m = carteVue(), z = g.pts[m] ? m : +Object.keys(g.pts)[0];
  vise = cle; cible = { cle };
  $("bulle").hidden = true;
  clearTimeout(minuteurCible);
  minuteurCible = setTimeout(() => { cible = null; dessiner(); }, 9000);
  const [px, py] = g.pts[z][0];
  allerPoint(z, px, py, 3.2);                    // la caméra se pose sur le donneur
}
function ligneSuite(q, c) {
  const r = etapeSuivante(q.id, c);
  if (!r) return "";
  const nom = D.quetes[r.q]?.n || L("quête ", "quest ") + r.q;
  const cle = (D.donneurDe[r.q] || [])[0], g = cle && D.donneurs[cle];
  const ou = g ? `${esc(g.n)}${ZONE_NOM[Object.keys(g.pts)[0]] ? " · " + ZONE_NOM[Object.keys(g.pts)[0]] : ""}` : (D.quetes[r.q]?.obj ? L("lancée par un objet", "started by an item") : L("donneur inconnu", "unknown quest giver"));
  return `<div class="suite">${L("Suite de la quête :", "Follow-up of")} ${g ? `<a href="#" data-goto="${r.q}">${esc(nom)}</a>` : `<b>${esc(nom)}</b>`}`
    + (r.journal ? ` <span class="petit">· ${L("quête dans le journal", "quest in your log")}</span>` : "") + `<div class="petit">${ou}</div></div>`;
}
// où en est une quête du journal : finie (à rendre maintenant) ou ses objectifs pas encore remplis (0/10...)
// une quête du journal prête à rendre : objectifs remplis, ou sans objectif (porter une lettre, parler à quelqu'un)
function finie(q) { return !!q && (!!q.c || !(q.o && q.o.length)); }
function etatRendu(id) {
  const j = journalDirect().quests.find((q) => q.id === id);
  if (finie(j)) return L("finie, à rendre ici", "complete, turn in here");
  const reste = (j?.o || []).filter((o) => o && !o.f).map((o) => (o.r ? `${o.n ?? 0}/${o.r}` + (o.t ? " " + o.t.replace(/:\s*\d+\/\d+$/, "") : "") : o.t || "")).filter(Boolean);
  return L("à rendre ici, pas encore finie", "turn in here, not complete yet") + (reste.length ? ` (${esc(reste.join(", "))})` : "");
}

function montrerBulle(el, d) {
  const c = contexte();
  const p = d.g.pts[+el.dataset.z || carteVue()][0];
  bulle(el, `<div class="qui">${esc(d.g.n)}${d.g.sous ? ` <span class="petit">&lt;${esc(d.g.sous)}&gt;</span>` : ""} <span class="petit">${p[0]}, ${p[1]}</span></div>`
    + d.qs.filter((q) => !d.rendu?.qs.includes(q.id)).map((q) => {
      const t = teinte(q);
      return `<div class="ligne ${t === "bloque" ? q.coul : t}">[${q.e.lv || "?"}] <a class="quete" href="${URL_WH}quest=${q.id}" target="_blank" rel="noopener">${esc(q.e.n)}</a>`
        + (q.statut === "fait" ? ` <span class="petit">(${L("fait", "done")})</span>` : q.statut === "journal" ? ` <span class="petit">(${L("en cours", "in progress")})</span>`
          : q.statut === "bloque" ? ` <span class="petit">(${esc(q.raison)})</span>` : "") + `</div>`
        + (q.statut === "bloque" ? ligneSuite(q, c) : "");
    }).join("")
    + (d.rendu ? `<div class="sous-titre">${L("À rendre ici", "Turn in here")}</div>`
      + d.rendu.qs.map((id) => `<div class="ligne journal">[${D.quetes[id].lv || "?"}] <a class="quete" href="${URL_WH}quest=${id}" target="_blank" rel="noopener">${esc(D.quetes[id].n)}</a> <span class="petit">· ${etatRendu(id)}</span></div>`).join("") : ""));
}

// Bulle d'un marqueur : au survol, elle suit la souris ; un clic sur le marqueur (ou son nom) la fige, et c'est
// seulement de là qu'on ouvre Wowhead (nom d'une quête, « Voir sur Wowhead »). Elle se ferme d'un clic ailleurs sur
// la carte, avec Échap ou sa croix.
let minuteurBulle = null, epinglee = null;
function cacherBulle() { if (epinglee) return; clearTimeout(minuteurBulle); minuteurBulle = setTimeout(() => { $("bulle").hidden = true; }, 220); }
function epingler(el) {
  epinglee = null;
  el.onmouseenter?.();
  if ($("bulle").hidden) return;
  epinglee = el;
  $("bulle").classList.add("epinglee");  $("bulle").insertAdjacentHTML("afterbegin", `<button class="fermer" title="${L("Fermer (Échap)", "Close (Esc)")}">×</button>`);
}
function desepingler() {
  if (!epinglee) return;
  epinglee = null;
  $("bulle").classList.remove("epinglee");
  $("bulle").hidden = true;
}
function bulle(el, html) {
  const b = $("bulle");
  if (epinglee) return;                          // une fiche figée reste tant qu'on ne la ferme pas
  clearTimeout(minuteurBulle);
  const url = el.dataset?.url;
  b.innerHTML = html;
  // la page Wowhead du marqueur : une petite flèche au bout de son nom
  const qui = b.querySelector(".qui");
  if (url && qui) qui.insertAdjacentHTML("beforeend", ` <a class="wh-fleche" href="${url}" target="_blank" rel="noopener" title="${L("Voir sur Wowhead", "View on Wowhead")}">↗</a>`);
  b.hidden = false;
  const r = el.getBoundingClientRect(), c = $("carteBloc").getBoundingClientRect();
  let left = r.right - c.left + 8, top = r.top - c.top - 8;
  if (left + 360 > c.width) left = r.left - c.left - 368;
  b.style.left = Math.max(0, left) + "px";
  b.style.top = Math.max(0, Math.min(top, c.height - b.offsetHeight)) + "px";
}

// liste des cartes : les zones, puis les donjons et les raids (un choix par donjon : son premier étage)
function dessinerZones(parZone, m, c) {
  const sel = $("zone");
  const zones = Object.entries(ZONE_NOM).filter(([id]) => !(D.dj && D.dj.cartes[id])).sort((a, b) => a[1].localeCompare(b[1]))
    .map(([id, n]) => `<option value="${id}">${n}${parZone[id] ? L(` (${parZone[id]} à prendre maintenant)`, ` (${parZone[id]} to pick up now)`) : ""}</option>`).join("");
  let opts = `<optgroup label="Zones">${zones}</optgroup>`;
  if (D.dj) {
    for (const [titre, raid] of [[L("Donjons", "Dungeons"), false], ["Raids", true]]) {
      const djs = Object.entries(D.dj.donjons).filter(([, d]) => d.raid === raid).sort((a, b) => a[1].n.localeCompare(b[1].n));
      opts += `<optgroup label="${titre}">` + djs.map(([id, d]) => {
        const n = aFaireDonjon(+id, c);
        return `<option value="${d.cartes[0]}">${esc(d.n)}${n ? L(` (${n} quête${n > 1 ? "s" : ""} à faire)`, ` (${n} quest${n > 1 ? "s" : ""} to do)`) : ""}</option>`;
      }).join("") + `</optgroup>`;
    }
  }
  if (sel.dataset.o !== opts) { sel.innerHTML = opts; sel.dataset.o = opts; }
  const etage = D.dj && D.dj.cartes[m];
  sel.value = etage ? D.dj.donjons[etage.d].cartes[0] : m;
}

function ilYa(t) {
  if (!t) return "";
  const s = Math.max(0, Date.now() / 1000 - t);
  if (s < 90) return L("à l'instant", "just now");
  if (s < 3600) return L(`il y a ${Math.round(s / 60)} min`, `${Math.round(s / 60)} min ago`);
  if (s < 86400) return L(`il y a ${Math.round(s / 3600)} h`, `${Math.round(s / 3600)} h ago`);
  return L(`il y a ${Math.round(s / 86400)} j`, `${Math.round(s / 86400)} d ago`);
}

async function chargerPersos() {
  try {
    const r = await fetch("/api/persos", { cache: "no-store" });
    if (r.ok) PERSOS = await r.json();
  } catch { /* compagnon ancien : seulement le dernier joué */ }
}

// écran de chargement : la barre avance à chaque étape ; la page ne se montre qu'une fois tout chargé et branché
function etapeChargement(part, fr, en) {
  $("chPlein").style.width = Math.round(part * 100) + "%";
  $("chEtape").textContent = L(fr, en);
}
function finChargement() {
  etapeChargement(1, "Prêt", "Ready");
  setTimeout(() => {
    document.body.classList.remove("charge");
    $("chargement").classList.add("fini");
    setTimeout(() => $("chargement").remove(), 600);
  }, 250);
}
async function charger() {
  etapeChargement(0.04, "Quêtes", "Quests");
  const j = await fetch("data/base/quetes.json", { cache: "no-cache" }).then((r) => r.json());
  D.quetes = j.quetes;
  D.donneurs = j.donneurs;
  D.rendus = j.rendus || {};
  D.rendusDe = {};
  for (const [cle, r] of Object.entries(D.rendus)) for (const q of r.q) (D.rendusDe[q] ??= []).push(cle);
  D.genere = j.genere;
  [QUETES_FR, NOTES_FR, CONSEILS_DJ] = await Promise.all(["quetes_fr", "notes_fr", "donjons_conseils"].map((f) => fetch(`data/base/${f}.json`, { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}))));
  traduireQuetes();
  construireChaines();
  etapeChargement(0.2, "Objectifs des quêtes", "Quest objectives");
  D.obj = await fetch("data/base/objectifs.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => null);
  NOMS_FR = await fetch("data/base/noms_fr.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({ item: {} }));
  etapeChargement(0.32, "Métiers, équipement, hauts faits", "Professions, gear, achievements");
  if (typeof chargerModules === "function") await chargerModules();
  etapeChargement(0.48, "Donjons et raids", "Dungeons and raids");
  if (typeof chargerDonjons === "function") await chargerDonjons();
  etapeChargement(0.6, "Carte du monde", "World map");
  await chargerMonde();
  LIEUX_FR = await fetch("data/base/lieux_fr.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}));
  traduireLieux();
  etapeChargement(0.72, "Talents", "Talents");
  if (typeof chargerTalents === "function") await chargerTalents();
  etapeChargement(0.8, "Livres et services", "Books and services");
  D.livres = await fetch("data/base/livres.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => []);
  D.services = await fetch("data/base/services.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}));
  if (typeof chargerRares === "function") await chargerRares();
  PNJ_FR = await fetch("data/base/pnj_fr.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}));
  EN_FR_ATT = await fetch("data/base/en_fr_attune.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}));
  traduirePnj();
  dessinerServices();
  etapeChargement(0.88, "Personnages", "Characters");
  await chargerPersos();
  etapeChargement(0.95, "Dessin de la carte", "Drawing the map");
  // ancien choix « déjà fait : caché » -> la case « Quêtes déjà faites » décochée
  if (localStorage.getItem("fr_voirFaites") == null && localStorage.getItem("fr_modeFait") === "cacher") localStorage.setItem("fr_voirFaites", "false");
  for (const [id, def] of Object.entries(CASES)) {
    $(id).checked = lire("fr_" + id, def);
    $(id).onchange = () => { localStorage.setItem("fr_" + id, JSON.stringify($(id).checked)); dessiner(); };
  }
  $("taille").value = lire("fr_taille", 1);
  const montrerTaille = () => { $("tailleVal").textContent = Math.round($("taille").value * 100) + " %"; };
  montrerTaille();
  $("taille").oninput = () => { localStorage.setItem("fr_taille", $("taille").value); montrerTaille(); dessiner(); };
  $("djTaille").value = lire("fr_djTaille", 1.3);
  const montrerDjTaille = () => { $("djTailleVal").textContent = Math.round($("djTaille").value * 100) + " %"; };
  montrerDjTaille();
  $("djTaille").oninput = () => { localStorage.setItem("fr_djTaille", $("djTaille").value); montrerDjTaille(); dessiner(); };
  $("perso").onchange = () => { persoChoisi = $("perso").value; localStorage.setItem("fr_perso", persoChoisi); dessiner(); };
  $("zone").onchange = () => choisirZone(parseInt($("zone").value, 10));
  $("suivre").onclick = () => { suivre = !suivre; localStorage.setItem("fr_suivre", suivre ? "1" : "0"); if (!suivre && suiviPerso) poserSuivi(false); MONDE.dernierJoueur = null; dessiner(); };
  initialiserCamera();
  dessiner();
  finChargement();
  const ev = new EventSource("/api/events");
  let attente = false, dernierReleve = null;
  ev.onmessage = (e) => {
    S = JSON.parse(e.data);
    // nouveau relevé (un /reload) : relire aussi la liste des personnages
    const t = S.snapshot?.time;
    if (t && t !== dernierReleve) { dernierReleve = t; chargerPersos().then(dessiner); }
    if (!attente) { attente = true; requestAnimationFrame(() => { attente = false; dessiner(); }); }
  };
  ev.onerror = () => { $("statut").textContent = L("compagnon arrêté ?", "companion stopped?"); $("statut").className = "statut perdu"; };
  window.addEventListener("resize", dessiner);
}
window.addEventListener("DOMContentLoaded", () => {
  const b = $("bulle");
  b.onmouseenter = () => clearTimeout(minuteurBulle);
  b.onmouseleave = cacherBulle;
  b.onclick = (ev) => {
    if (ev.target.closest(".fermer")) { desepingler(); return; }
    const a = ev.target.closest("[data-goto]");
    if (a) { ev.preventDefault(); desepingler(); allerAuDonneur(+a.dataset.goto); }
    const dj = ev.target.closest("[data-aller]");
    if (dj) { ev.preventDefault(); desepingler(); allerA(dj.dataset.aller); }
  };
  // une fiche figée se ferme d'un clic ailleurs sur la carte, ou avec Échap
  $("carteSvg").addEventListener("click", (ev) => { if (epinglee && !ev.target.closest("[data-url],[data-dj]")) desepingler(); });
  window.addEventListener("keydown", (ev) => { if (ev.key === "Escape") desepingler(); });
  brancherZoom();
  brancherPlis();
  charger().catch((e) => { $("chEtape").textContent = L("Erreur de chargement : ", "Loading error, ") + e.message; });
});   // après modules.js
