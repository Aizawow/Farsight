// Onglets Talents et Legacy : les arbres de Forever (base\construire_talents.py).
// Deux modes : « Plan » = la compo finale et l'ordre de remplissage (un calculateur : clic gauche ajoute un point,
// clic droit en retire, l'ordre des clics devient l'ordre du plan ; un curseur rejoue le remplissage) ;
// « Mes talents » = les points du personnage relevés en jeu (addon : traits) et où mettre les suivants.
"use strict";

const T = { arbres: null, presets: null };
let vue = localStorage.getItem("fr_vue") || "carte";
let modeTal = localStorage.getItem("fr_modeTal") || "plan";
const jusqua = {};               // curseur « montrer jusqu'au point N » par plan (absent = tout le plan)

async function chargerTalents() {
  T.arbres = await fetch("data/base/talents_arbres.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => null);
  T.builds = await fetch("data/presets_builds.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}));
  T.fr = await fetch("data/base/talents_fr.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}));
  // la vue d'abord (la carte se réaffiche), puis le dessin : sinon la carte était calculée encore cachée, à 1 pixel
  // de large, et revenait toute jaune (agrandie sur un seul point) jusqu'au prochain coup de molette
  document.querySelectorAll("#vues button").forEach((b) => b.onclick = () => { vue = b.dataset.v; localStorage.setItem("fr_vue", vue); dessinerVue(); dessiner(); });
}

// noms et descriptions en français (data/base/talents_fr.json, base\talents_fr.py) ; sinon l'anglais
// noms officiels des arbres Legacy (Blizzard : Professions, Adventure, Resourcefulness ; en français Métiers, Aventure, Ingéniosité)
const LEGACY_EN = { Artisanat: "Professions", Aventure: "Adventure", Endurance: "Resourcefulness" };
const LEGACY_FR = { Artisanat: "Métiers", Aventure: "Aventure", Endurance: "Ingéniosité" };
const nomT = (e) => (LANGUE === "fr" && T.fr?.[e.sp]?.n) || e.n;
const descT = (e) => (LANGUE === "fr" && T.fr?.[e.sp]?.d) || e.d?.[0] || "";
const nomSpec = (n) => (LANGUE === "fr" ? LEGACY_FR[n] || T.fr?._specs?.[n] || n : LEGACY_EN[n] || n);
const nomNoeud = (nd) => nd?.entrees.map((e) => nomT(e)).filter((v, i, a) => a.indexOf(v) === i).join(" / ") || "?";
// un talent à plusieurs rangs peut venir en une entrée par rang (Talented : 5 entrées du même sort, 1 rang chacune)
const maxNoeud = (nd) => (nd && nd.entrees.length > 1 && nd.entrees.every((e) => e.sp === nd.entrees[0].sp)
  ? nd.entrees.length : nd?.entrees[0]?.max || 1);

// ------------------------------------------------------------------ le plan (ordre des points), gardé par plan
function planDe(cle) {
  const p = lire("fr_plan_" + cle, null);
  if (Array.isArray(p)) return p.map(String);
  return [];                          // pas de plan imposé : chacun choisit (ou part d'un preset de la liste)
}
function garderPlan(cle, plan) { localStorage.setItem("fr_plan_" + cle, JSON.stringify(plan)); }

// où est ce nœud : son arbre et sa colonne (une colonne de spécialisation, ou un arbre Legacy entier)
function infoNoeud(arbres, nid) {
  for (const a of arbres) {
    const nd = T.arbres.arbres[a.arbre][nid];
    if (nd) return { arbre: a.arbre, nd, col: `${a.arbre}:${a.specs.length > 1 ? nd.spec : 0}` };
  }
  return null;
}

// rejoue un plan : rangs atteints, et le premier point impossible (palier, prérequis, rang ou total dépassé)
// prérequis d'un talent : les flèches qui viennent d'un talent plus haut dans l'arbre (les données ont parfois la
// flèche dans les deux sens, ce qui rendait les deux talents impossibles à prendre)
const preDe = (nds, nd) => nd.pre.filter((p) => nds[p] && nds[p].rang < nd.rang);

function rejouer(arbres, plan, maxi, n = plan.length) {
  const rangs = {}, parCol = {};
  let total = 0;
  for (let i = 0; i < n; i++) {
    const nid = plan[i];
    const inf = infoNoeud(arbres, nid);
    const err = !inf ? "inconnu" : (rangs[nid] || 0) >= maxNoeud(inf.nd) ? "rang max"
      : total >= maxi ? "plus de points" : (parCol[inf.col] || 0) < inf.nd.palier ? "palier"
        : preDe(T.arbres.arbres[inf.arbre], inf.nd).some((p) => (rangs[p] || 0) < maxNoeud(T.arbres.arbres[inf.arbre][p])) ? "prérequis" : null;
    if (err) return { rangs, parCol, total, erreur: i, raison: err };
    rangs[nid] = (rangs[nid] || 0) + 1;
    parCol[inf.col] = (parCol[inf.col] || 0) + 1;
    total++;
  }
  return { rangs, parCol, total, erreur: -1 };
}

// points du personnage relevés en jeu (addon) dans ces arbres
function pointsReels(arbres) {
  const rangs = {};
  let libres = null, connu = false;
  for (const a of arbres) {
    const t = snap()?.traits?.[a.arbre];
    if (!t) continue;
    connu = true;
    libres = Math.max(libres ?? 0, t.libres ?? 0);
    for (const [nid, v] of Object.entries(t.n || {})) rangs[nid] = Array.isArray(v) ? v[0] : v;
  }
  return { rangs, libres: libres ?? 0, connu, total: Object.values(rangs).reduce((a, b) => a + b, 0) };
}

// ------------------------------------------------------------------ dessin
let derniereVue = "";
let ongletBulle = "";
function dessinerVue(force, corpsSeul) {
  const v = (T.arbres || vue === "donjons" || vue === "simc" || vue === "attune") ? vue : "carte";
  // changement d'onglet : la fiche ouverte (boss, quête...) se ferme, même figée
  if (v !== ongletBulle) { ongletBulle = v; desepingler(); $("bulle").hidden = true; }
  const carte = v === "carte" || v === "donjons";
  document.querySelectorAll("#vues button").forEach((b) => b.classList.toggle("actif", b.dataset.v === v));
  document.body.classList.toggle("mode-donjons", v === "donjons");
  // le panneau de droite (quêtes, filtres de la carte...) ne sert que sur la carte : caché sur Talents, Legacy, Simulation Craft
  document.body.classList.toggle("sans-cote", v !== "carte");
  // onglets hors carte (Talents, Legacy, Simulation Craft) : le fond de pierre de l'app (icones/theme/fond_app.jpg)
  document.body.classList.toggle("vue-fond", !carte);
  $("carte").hidden = !carte;
  $("legende").hidden = v !== "carte";
  $("titreCarte").hidden = !carte;
  $("etages").hidden = !carte || !$("etages").innerHTML;
  $("vueTalents").hidden = carte || v === "simc" || v === "attune";
  $("atListe").hidden = $("atVue").hidden = v !== "attune";
  document.body.classList.toggle("mode-attune", v === "attune");
  $("vueSimc").hidden = v !== "simc";
  if (v === "simc") { derniereVue = ""; if (typeof dessinerSimcVue === "function") dessinerSimcVue(); }
  $("djListe").hidden = $("djPanneau").hidden = v !== "donjons";
  if (v === "donjons" && typeof dessinerDonjonsVue === "function") dessinerDonjonsVue();
  if (v === "attune") { derniereVue = ""; if (typeof dessinerAttuneVue === "function") dessinerAttuneVue(); return; }
  if (carte || v === "simc") { if (carte) derniereVue = ""; return; }
  const s = snap();
  // la page se redessine à chaque lecture de l'écran : les arbres seulement s'ils ont changé
  const cle = JSON.stringify([v, modeTal, persoVu(), s?.time, s?.traits, s?.class, niveau(), legSection, legCat, !!T.hf]);
  if (cle === derniereVue && !force) return;
  derniereVue = cle;
  if (v === "talents") {
    const cl = T.arbres.classes[s?.class];
    // pas de personnage choisi, ou un personnage dont l'addon n'a pas encore relevé la classe (jamais connecté avec)
    const p = persoVu();
    if (!cl) { $("vueTalents").innerHTML = `<div class="vide">${!p ? L("Choisis un personnage en haut.", "Pick a character at the top.")
      : L(`Connecte-toi au moins une fois en jeu avec ${esc(p.split("-")[0])} : l'addon ne connaît pas encore sa classe, donc pas son arbre de talents.`,
        `Log in with ${esc(p.split("-")[0])} at least once in game: the addon doesn't know their class yet, so not their talent tree.`)}</div>`; return; }
    dessinerArbres([{ arbre: cl.arbre, specs: cl.specs }], s.class, 51, corpsSeul);
  } else if (legSection === "arbres") {
    dessinerArbres(arbresLegacy(), "LEGACY", 16, corpsSeul);
  } else {
    $("vueTalents").innerHTML = cadreLegacy(legSection === "defis" ? htmlDefis() : htmlRecompenses());
    brancherLegacy();
  }
}

// ------------------------------------------------------------------ fenêtre Legacy
// comme la fenêtre du jeu : trois sections (récompenses, défis, arbres) en onglets à droite. Les défis sont des hauts
// faits du jeu (catégories Legacy, relevés par l'addon) : 1 point par défi, points du compte, 16 à placer par personnage
// (Blizzard, warcraft.wiki.gg)
let legSection = localStorage.getItem("fr_legSec") || "arbres";
let legCat = localStorage.getItem("fr_legCat") || "";
const arbresLegacy = () => T.arbres.legacy.map((l) => ({ arbre: l.arbre, specs: [{ n: l.n }] }));
const LEG_TOTAL = 65, LEG_PERSO = 16;
// pid : catégorie du jeu (Achievement_Category) dont le nom français vient du client (legacy_fr.json)
const LEG_CATS = [
  { id: "classes", pid: 15568, n: ["Classes", "Classes"], sous: [[15577, "Druide", "Druid"], [15578, "Chasseur", "Hunter"], [15579, "Mage", "Mage"], [15580, "Paladin", "Paladin"],
    [15581, "Prêtre", "Priest"], [15582, "Voleur", "Rogue"], [15583, "Chaman", "Shaman"], [15584, "Démoniste", "Warlock"], [15585, "Guerrier", "Warrior"]] },
  { id: "metiers", pid: 15586, n: ["Artisanat", "Tradeskills"], sous: [[15587, "Alchimie", "Alchemy"], [15588, "Forge", "Blacksmithing"], [15589, "Enchantement", "Enchanting"],
    [15590, "Ingénierie", "Engineering"], [15591, "Travail du cuir", "Leatherworking"], [15592, "Couture", "Tailoring"]] },
  { id: "jcj", pid: 15595, n: ["Joueur contre Joueur", "Player vs. Player"], sous: [[15597, "Rangs", "Ranks"], [15598, "Réputations", "Reputations"], [15620, "Parcours de saison", "Season's Journey"]] },
  { id: "aventure", pid: 15596, n: ["Aventure", "Adventure"], sous: [[15596]] },
  { id: "donjons", pid: 15593, n: ["Donjons", "Dungeons"], sous: [[15593]] },
  { id: "raids", pid: 15594, n: ["Raids", "Raids"], sous: [[15594]] },
];
// textes français du client (base\legacy_fr.py) ; l'anglais vient du relevé de l'addon et de hauts_faits.json
const nomCatLeg = (id, fr, en) => LANGUE === "fr" ? T.legFr?.cats?.[id] || fr : en;
const nomDefi = (a) => (LANGUE === "fr" && T.legFr?.defis?.[a.id]?.n) || a.n;
// icône du haut fait (icones/defis/<fdid>.png, base\exporter_icones_defis.py) ; coche verte par-dessus quand il est fait
const icDefi = (a) => {
  const ic = T.legFr?.defis?.[a.id]?.ic;
  return `<span class="leg-ic${ic ? " img" : ""}">${ic ? `<img src="icones/defis/${ic}.png" alt="" loading="lazy">` : a.f ? "" : "★"}${a.f ? `<i class="leg-ic-ok">✔</i>` : ""}</span>`;
};
const descDefi = (a) => (LANGUE === "fr" && T.legFr?.defis?.[a.id]?.d) || T.hf?.[a.id]?.desc || "";
const LEG_CAT_IDS = new Set(LEG_CATS.flatMap((c) => c.sous.map((x) => x[0])));
// récompenses du compte, à réclamer auprès d'Innkeeper Wiley à Ratchet (Blizzard, Warcraft Tavern)
const LEG_RECOMP = [[15, "Holstered Replica Ironforge Air Rifle", ["jouet", "toy"]], [25, "Spectral Bear Cub", ["mascotte", "pet"]],
  [40, "Spectral Bear Tabard", ["tabard", "tabard"]], [55, "Reins of the Spectral Bear", ["monture", "mount"]]];

// défis Legacy : ceux du COMPTE. Tous les relevés des personnages du même compte WoW (dossier WTF\Account\<compte>)
// comptent : un défi est fait s'il l'est dans l'un d'eux ; la liste vient du relevé le plus récent
function defisLegacy() {
  const compteDe = (f) => (f || "").replace(/\\/g, "/").match(/\/Account\/([^/]+)\//)?.[1];
  const moi = PERSOS[persoVu()];
  const compte = compteDe(moi?.fichier);
  const releves = Object.values(PERSOS).filter((p) => p.snapshot?.hautsFaits && (p === moi || (compte && compteDe(p.fichier) === compte)))
    .sort((a, b) => b.modifie - a.modifie).map((p) => p.snapshot.hautsFaits);
  const hf = releves[0] || snap()?.hautsFaits;
  if (!hf) return null;
  const faits = new Set(releves.flatMap((l) => l.filter((a) => a.f).map((a) => a.id)));
  const vus = new Set();
  return hf.filter((a) => LEG_CAT_IDS.has(a.cat) && !/^Hidden/i.test(a.n) && !vus.has(a.id) && vus.add(a.id))
    .map((a) => (faits.has(a.id) && !a.f ? { ...a, f: true } : a));
}
function chargerDefsHf() {
  if (T.hf !== undefined) return;
  T.hf = null;
  const j = (u) => fetch(u, { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}));
  Promise.all([j("data/base/hauts_faits.json"), j("data/base/legacy_fr.json")]).then(([d, fr]) => { T.legFr = fr; T.hf = d; dessinerVue(true); });
}
function cadreLegacy(contenu) {
  const defis = defisLegacy();
  const gagnes = defis ? defis.filter((a) => a.f).length : null;
  const places = snap() ? pointsReels(arbresLegacy()).total : null;
  const onglet = (id, ic, txt) => `<button data-leg="${id}" class="${legSection === id ? "actif" : ""}" title="${txt}"><span class="leg-o-ic">${ic}</span><span>${txt}</span></button>`;
  // points que ce personnage peut placer : ceux du compte, 16 au plus
  const dispo = gagnes != null ? Math.min(gagnes, LEG_PERSO) : LEG_PERSO;
  const reste = places != null ? Math.max(0, dispo - places) : null;
  const perso = places == null ? "" : `<i class="leg-sep"></i><span class="leg-stat"><span class="leg-perso">${esc(persoVu() || "")}</span>`
    + `<b class="${reste ? "leg-reste" : "leg-ok"}">${places}</b> ${L(places > 1 ? "placés" : "placé", "spent")}`
    + `<span class="petit">${reste ? L(` · encore ${reste} à placer`, ` · ${reste} left to spend`) : L(" · tous tes points", " · all your points")}`
    + L(` (${LEG_PERSO} au plus par personnage)`, ` (max ${LEG_PERSO} per character)`) + `</span></span>`;
  return `<div class="leg-fen"><div class="leg-tete"><div class="leg-titre"><span class="leg-blason"><b>${gagnes ?? "?"}</b></span><h2>${L("Héritage", "Legacy")}</h2></div>`
    + `<nav class="leg-onglets">${onglet("recompenses", "◆", L("Récompenses", "Rewards"))}${onglet("defis", "★", L("Défis", "Challenges"))}${onglet("arbres", "⌥", L("Arbres", "Trees"))}</nav>`
    + `<div class="leg-stats"><span class="leg-stat">${L("Points d'héritage du compte", "Account Legacy Points")}`
    + ` <b class="leg-or">${gagnes ?? "?"}</b> <span class="petit">${L("sur", "of")} ${LEG_TOTAL}</span></span>${perso}</div></div>`
    + `<div class="leg-zone">${contenu}</div></div>`;
}
function htmlRecompenses() {
  const defis = defisLegacy();
  if (!defis) return `<div class="vide">${L("Défis d'héritage pas encore relevés : choisis un personnage, puis /reload en jeu.", "Legacy challenges not read yet: pick a character, then /reload in game.")}</div>`;
  chargerDefsHf();
  const g = defis.filter((a) => a.f).length;
  return `<div class="leg-recomp"><div class="leg-gros-blason"><b>${g}</b><span>${L("Points d'héritage", "Legacy Points")}</span></div>`
    + `<div class="leg-piste"><i style="width:${Math.min(100, g / LEG_TOTAL * 100).toFixed(1)}%"></i>`
    + LEG_RECOMP.map(([p]) => `<span class="leg-jalon${g >= p ? " ok" : ""}" style="left:${(p / LEG_TOTAL * 100).toFixed(1)}%">${p}</span>`).join("") + `</div>`
    + `<div class="leg-cartes">${LEG_RECOMP.map(([p, n, t]) => `<div class="leg-carte${g >= p ? " ok" : ""}"><span class="leg-losange">${p}</span>`
      + `<a class="leg-rec-nom" href="${T.legFr?.recompenses?.[n] ? lienWowhead("item", T.legFr.recompenses[n].id) : "#"}" target="_blank" rel="noopener"><b>${esc((LANGUE === "fr" && T.legFr?.recompenses?.[n]?.fr) || n)}</b></a><span class="petit">${L(t[0], t[1])}</span>${g >= p ? `<span class="leg-coche">✔</span>` : `<span class="petit">${L(`encore ${p - g} point${p - g > 1 ? "s" : ""}`, `${p - g} more point${p - g > 1 ? "s" : ""}`)}</span>`}</div>`).join("")}</div>`
    + `<div class="petit leg-note">${L("Récompenses du compte, à réclamer auprès de Wiley l'aubergiste à Ratchet. Un point par défi d'héritage accompli, sur tout le compte ; chaque personnage en place 16 dans ses propres arbres.",
      "Account rewards, claimed from Innkeeper Wiley in Ratchet. One point per Legacy challenge completed, account-wide; each character spends 16 in its own trees.")}</div></div>`;
}
function htmlDefis() {
  const defis = defisLegacy();
  if (!defis) return `<div class="vide">${L("Défis d'héritage pas encore relevés : choisis un personnage, puis /reload en jeu.", "Legacy challenges not read yet: pick a character, then /reload in game.")}</div>`;
  chargerDefsHf();
  const compte = (cats) => { const l = defis.filter((a) => cats.includes(a.cat)); return `<span class="leg-n">${l.filter((a) => a.f).length}/${l.length}</span>`; };
  const gauche = `<div class="leg-gauche"><input type="search" id="legRecherche" placeholder="${L("Rechercher", "Search")}">`
    + `<button class="leg-cat${legCat ? "" : " actif"}" data-cat="">${L("Tous", "All")} ${compte([...LEG_CAT_IDS])}</button>`
    + LEG_CATS.map((c) => {
      const ids = c.sous.map((x) => x[0]);
      const ouvert = c.sous.length > 1 && (legCat === c.id || ids.some((i) => legCat === String(i)));
      return `<button class="leg-cat${legCat === c.id ? " actif" : ""}" data-cat="${c.id}">${c.sous.length > 1 ? `<span class="leg-plus">${ouvert ? "−" : "+"}</span>` : ""}${nomCatLeg(c.pid, c.n[0], c.n[1])} ${compte(ids)}</button>`
        + (ouvert ? c.sous.map(([i, fr, en]) => `<button class="leg-cat sous${legCat === String(i) ? " actif" : ""}" data-cat="${i}">${nomCatLeg(i, fr, en)} ${compte([i])}</button>`).join("") : "");
    }).join("") + `</div>`;
  const cat = LEG_CATS.find((c) => c.id === legCat);
  const cats = !legCat ? [...LEG_CAT_IDS] : cat ? cat.sous.map((x) => x[0]) : [+legCat];
  const ordre = [...LEG_CAT_IDS];
  const liste = defis.filter((a) => cats.includes(a.cat)).sort((a, b) => ordre.indexOf(a.cat) - ordre.indexOf(b.cat) || a.id - b.id);
  const carte = (a) => {
    const desc = descDefi(a);
    const crit = a.c?.length > 1 ? a.c : [];
    const nOk = crit.filter((x) => x[1]).length;
    // critères (boss, zones) : nom français du PNJ ou du lieu quand Farsight l'a
    const nomCrit = (n) => legCritFr(n);
    const manque = crit.filter((x) => !x[1]).map((x) => nomCrit(x[0]));
    return `<div class="leg-defi${a.f ? " fait" : ""}" data-txt="${esc((nomDefi(a) + " " + a.n + " " + desc).toLowerCase())}">${icDefi(a)}`
      + `<div class="leg-defi-t"><b>${esc(nomDefi(a))}</b><span class="petit">${esc(desc)}</span>`
      + (crit.length ? `<span class="petit leg-crit"${manque.length ? ` title="${esc(L("Reste : ", "Left: ") + manque.join(", "))}"` : ""}>${nOk} / ${crit.length}${!a.f && manque.length ? ` · ${L("reste", "left")} ${esc(manque.slice(0, 4).join(", "))}${manque.length > 4 ? " …" : ""}` : ""}</span>` : "")
      + `</div><span class="leg-pt">1</span></div>`;
  };
  return `<div class="leg-defis">${gauche}<div class="leg-liste">${liste.map(carte).join("") || `<div class="vide">${L("Aucun défi.", "No challenge.")}</div>`}</div></div>`;
}
// critères des défis en français : textes du client (legacy_fr.json), ailes des donjons et métiers de l'addon
// NaowhForever (frFR), boss et lieux de Farsight ; un nom que rien ne traduit reste tel quel
const LEG_CRIT_FR = {
  "Stratholme: Live": "Stratholme : Vivants", "Stratholme: Dead": "Stratholme : Morts-vivants",
  "Dire Maul: East": "Hache-Tripes : Est", "Dire Maul: North": "Hache-Tripes : Nord", "Dire Maul: West": "Hache-Tripes : Ouest",
  "Scarlet Monastery: Graveyard": "Monastère Écarlate : Cimetière", "Scarlet Monastery: Library": "Monastère Écarlate : Bibliothèque",
  "Scarlet Monastery: Armory": "Monastère Écarlate : Armurerie", "Scarlet Monastery: Cathedral": "Monastère Écarlate : Cathédrale",
  "Explorer": "Exploration d'Azeroth",
};
const LEG_METIERS_FR = { Alchemy: "alchimie", Blacksmithing: "forge", Enchanting: "enchantement", Engineering: "ingénierie",
  Leatherworking: "travail du cuir", Tailoring: "couture" };
const LEG_REP_FR = { "the Frostwolf Clan": "du clan Loup-de-givre", "The Defilers": "des Profanateurs",
  "the Warsong Outriders": "des voltigeurs Chanteguerre", "the Darkspear Raiders": "des chevaucheurs sombrelances" };
function legCritFr(n) {
  if (LANGUE !== "fr") return n;
  if (LEG_CRIT_FR[n]) return LEG_CRIT_FR[n];
  if (/ or /.test(n)) return n.split(/ or /).map(legCritFr).join(" ou ");
  let m = n.match(/^(\d+) (\w+) Skill$/);
  if (m && LEG_METIERS_FR[m[2]]) return `${m[1]} points en ${LEG_METIERS_FR[m[2]]}`;
  m = n.match(/^Reach exalted reputation with (.+)$/);
  if (m) return LEG_REP_FR[m[1]] ? `Être exalté auprès ${LEG_REP_FR[m[1]]}` : n;
  m = n.match(/^Complete Field of Honor: Week (\d+)$/);
  if (m) return `Champ d'honneur : semaine ${m[1]}`;
  const p = pnjFr(n);
  return p !== n ? p : lieu(n);
}
function brancherLegacy() {
  const el = $("vueTalents");
  el.querySelectorAll(".leg-onglets button").forEach((b) => b.onclick = () => {
    legSection = b.dataset.leg; localStorage.setItem("fr_legSec", legSection); dessinerVue(true);
  });
  el.querySelectorAll(".leg-cat").forEach((b) => b.onclick = () => {
    const c = b.dataset.cat;
    legCat = legCat === c && LEG_CATS.find((x) => x.id === c)?.sous.length > 1 ? "" : c;
    localStorage.setItem("fr_legCat", legCat); dessinerVue(true);
  });
  const rech = el.querySelector("#legRecherche");
  if (rech) rech.oninput = () => {
    const q = rech.value.trim().toLowerCase();
    el.querySelectorAll(".leg-defi").forEach((d) => { d.hidden = !!q && !d.dataset.txt.includes(q); });
  };
}

function dessinerArbres(arbres, clePlan, maxi, corpsSeul) {
  const plan = planDe(clePlan);
  const reel = pointsReels(arbres);
  const enPlan = modeTal === "plan";
  const n = Math.min(jusqua[clePlan] ?? plan.length, plan.length);
  const vu = rejouer(arbres, plan, maxi, n);
  const fin = rejouer(arbres, plan, maxi);
  // raisons du preset, rang par rang
  const raison = {};
  const etapes = [];
  const compte = {};
  plan.forEach((nid, i) => { compte[nid] = (compte[nid] || 0) + 1; etapes.push({ nid, r: compte[nid], num: i + 1, why: raison[`${nid}:${compte[nid]}`] || "" }); });
  const numsDe = {};
  for (const e of etapes) (numsDe[e.nid] ??= []).push(e.num);
  // mode « mes talents » : les points du plan pas encore placés en jeu
  const prochains = etapes.filter((e) => (reel.rangs[e.nid] || 0) < e.r);
  const rangs = enPlan ? vu.rangs : reel.rangs;

  const html = [];
  for (const a of arbres) {
    const nds = T.arbres.arbres[a.arbre];
    for (const [k, sp] of a.specs.entries()) {
      const ici = Object.entries(nds).filter(([, nd]) => nd.spec === k || a.specs.length === 1);
      const dep = ici.reduce((s, [nid]) => s + (rangs[nid] || 0), 0);
      const lignes = Math.max(...ici.map(([, nd]) => nd.rang)) + 1;
      const cols = Math.max(4, ...ici.map(([, nd]) => nd.col + 1));
      let cases = "";
      for (const [nid, nd] of ici) {
        const r = rangs[nid] || 0, mx = maxNoeud(nd);
        const ouvertIci = nd.palier <= dep && preDe(nds, nd).every((p) => (rangs[p] || 0) >= maxNoeud(nds[p]));
        const nums = numsDe[nid] || [];
        const prochain = enPlan ? plan[n] === nid : prochains[0]?.nid === nid;
        const etat = r >= mx ? "plein" : r > 0 ? "partiel" : ouvertIci ? "ouvert" : "ferme";
        const ic = nd.entrees[0]?.ic;
        const badge = nums.length ? `<span class="ordre${enPlan && nums.every((x) => x > n) ? " apres" : ""}">${plage(nums)}</span>` : "";
        cases += `<div class="talent ${etat}${prochain ? " prochain" : ""}" data-a="${a.arbre}" data-n="${nid}"`
          + ` style="grid-row:${nd.rang + 1};grid-column:${nd.col + 1}">`
          + (ic ? `<img src="talents/icones/${ic}.png" alt="">` : "")
          + `<span class="rang">${r}/${mx}</span>${badge}</div>`;
        for (const p of nd.pre) {
          const pn = nds[p];
          if (pn && pn.col === nd.col && nd.rang - pn.rang >= 2) {
            cases += `<div class="fleche" style="grid-row:${pn.rang + 2}/${nd.rang + 1};grid-column:${nd.col + 1}"></div>`;
          }
        }
      }
      html.push(`<section class="arbre"${sp.fond ? ` style="background-image:url(talents/fonds/${sp.fond}.jpg)"` : ""}>`
        + `<h4>${sp.ic ? `<img class="leg" src="talents/icones/${sp.ic}.png">` : ""}${esc(nomSpec(sp.n))} <span class="compte">${dep}</span></h4>`
        + `<div class="grille" style="grid-template-rows:repeat(${lignes},var(--case));grid-template-columns:repeat(${cols},var(--case))">${cases}</div></section>`);
    }
  }

  // barre : mode, curseur, boutons du plan
  const legacy = clePlan === "LEGACY";
  const depart = legacy ? null : (pointsReels(T.arbres.legacy.map((l) => ({ arbre: l.arbre, specs: [{}] }))).rangs[110298] ? 5 : 10);
  const niveauDu = (num) => (depart ? depart + num - 1 : null);
  let barre = `<div class="barre-tal"><div class="choix-mode">`
    + `<button data-m="plan" class="${enPlan ? "actif" : ""}">${L("Plan : build final et ordre", "Plan: final build and order")}</button>`
    + `<button data-m="moi" class="${enPlan ? "" : "actif"}">${L("Mes talents", "My talents")}</button></div>`;
  if (enPlan) {
    barre += `<label class="curseur">${L("Remplissage : point", "Fill up to point")} <input type="range" id="talJusqua" min="0" max="${plan.length}" value="${n}"> `
      + `<span id="talN"><b>${n}</b> / ${plan.length}${niveauDu(n) && n ? ` <span class="petit">(${L("niveau", "level")} ${niveauDu(n)})</span>` : ""}</span></label>`
      + `<span class="boutons-plan"><button data-p="annuler" title="${L("Retire le dernier point du plan", "Removes the last point of the plan")}">${L("Annuler le dernier", "Undo last")}</button>`
      + `<button data-p="vider">${L("Vider", "Clear")}</button></span>`;
  }
  barre += `</div>`;
  const aide = enPlan
    ? `<div class="petit aide">` + L(`Clic gauche sur un talent : ajoute un point à la fin du plan. Clic droit : retire son dernier point. `
      + `Les numéros sont l'ordre des points${depart ? ` (point 1 = niveau ${depart}${depart === 5 ? ", avec Talented" : ""})` : ""}.`, `Left click a talent to add a point at the end of the plan. Right click removes its last point. `
      + `Numbers are the order of the points${depart ? ` (point 1 = level ${depart}${depart === 5 ? ", with Talented" : ""})` : ""}.`) + `</div>`
    : "";

  // en dessous
  let bas = "";
  if (enPlan) {
    const parCol = arbres.flatMap((a) => a.specs.map((sp, k) => [nomSpec(sp.n), fin.parCol[`${a.arbre}:${a.specs.length > 1 ? k : 0}`] || 0]));
    bas += `<div class="points">${L("Plan :", "Plan:")} <b>${fin.total}</b> point${fin.total > 1 ? "s" : ""} ${L("sur", "of")} ${maxi} · ${parCol.map(([nm, x]) => `${esc(nm)} <b>${x}</b>`).join(" · ")}</div>`;
    // d'où vient ce plan : le site du build, et si l'ordre est le sien ou un ordre logique de Farsight
    const prC = presetChoisi(clePlan);
    if (prC && plan.length) {
      const r = planDuPreset(prC, arbres, maxi);
      const pareil = r.plan.length === plan.length && r.plan.every((x, i) => x === plan[i]);
      const nm = esc(L(prC.n, prC.n_en || prC.n)), site = `<b>${esc(prC.source)}</b>`;
      bas += `<div class="origine">${logoSource(prC.source)}<span>` + (!pareil
        ? L(`Parti du build « ${nm} » de ${site}, modifié depuis.`, `Started from the ${site} build "${nm}", edited since.`)
        : r.suivi ? L(`Build « ${nm} » de ${site}. Ceci est l'ordre donné par le site.`, `${site} build "${nm}". This is the order given by the site.`)
          : L(`Build « ${nm} » de ${site}. Ce site ne donne pas d'ordre pour ce build : l'ordre ci-dessous est un ordre logique attribué par Farsight, il ne vient pas de la source.`,
            `${site} build "${nm}". This site gives no order for this build, the order below is a logical one assigned by Farsight, not from the source.`)) + `</span></div>`;
    }
    if (fin.erreur >= 0) bas += `<div class="petit hors">${L(`Point ${fin.erreur + 1} impossible à cet endroit (${fin.raison}) : le plan s'arrête là.`, `Point ${fin.erreur + 1} can't go there (${RAISON_EN[fin.raison] || fin.raison}), the plan stops there.`)}</div>`;
    bas += `<div class="etapes liste-plan">` + etapes.map((e) => {
      const nd = infoNoeud(arbres, e.nid)?.nd;
      if (!nd) return "";
      const fait = (reel.rangs[e.nid] || 0) >= e.r;
      return `<div class="etape${e.num === n + 1 ? " courante" : ""}${fait && reel.connu ? " faite" : ""}" data-pas="${e.num}"><span class="num">${e.num}.</span>`
        + `<img class="leg" src="talents/icones/${nd.entrees[0]?.ic}.png"><span><b>${esc(nomNoeud(nd))}</b> ${e.r}/${maxNoeud(nd)}`
        + `${niveauDu(e.num) ? ` <span class="petit">${L("niveau", "level")} ${niveauDu(e.num)}</span>` : ""}${fait && reel.connu ? ` <span class="tag fait">${L("déjà", "done")}</span>` : ""}`
        + `${e.why ? `<br><span class="petit">${esc(e.why)}</span>` : ""}</span></div>`;
    }).join("") + `</div>`;
  } else {
    if (!snap()) bas = `<div class="vide">${L("Aucun personnage choisi.", "No character picked.")}</div>`;
    else if (!reel.connu) bas = `<div class="vide">${L("Le relevé de ce personnage n'a pas encore ses talents : en jeu, fais <b>/reload</b> (addon Farsight à jour). En attendant, le mode « Plan » montre la compo et l'ordre.", "This character's snapshot has no talents yet. Do a <b>/reload</b> in game (with Farsight addon up to date). Meanwhile, the Plan mode shows the build and the order.")}</div>`;
    const libres = reel.libres;
    bas += `<div class="points">${L(`<b>${reel.total}</b> point${reel.total > 1 ? "s" : ""} placé${reel.total > 1 ? "s" : ""} sur ${maxi} · <b>${libres}</b> libre${libres > 1 ? "s" : ""}`, `<b>${reel.total}</b> of ${maxi} points spent · <b>${libres}</b> free`)}</div>`;
    const hors = Object.entries(reel.rangs).filter(([nid, r]) => r > (fin.rangs[nid] || 0))
      .map(([nid, r]) => { const nd = infoNoeud(arbres, nid)?.nd; return nd ? `${nomNoeud(nd)} ${r}/${maxNoeud(nd)}` : ""; }).filter(Boolean);
    if (hors.length) bas += `<div class="petit hors">${L("Hors du plan (ton choix, gardé) :", "Outside the plan (your choice, kept),")} ${esc(hors.join(", "))}.</div>`;
    bas += prochains.length ? `<div class="petit sous-titre">${libres ? L(`À placer maintenant (${libres}), puis la suite :`, `Spend now (${libres}), then next`) : L("Ton prochain point, puis la suite :", "Your next point, then the rest")}</div><div class="etapes">`
      + prochains.slice(0, 20).map((e, i) => {
        const nd = infoNoeud(arbres, e.nid).nd;
        const quand = i < libres ? `<span class="tag journal">${L("maintenant", "now")}</span>`
          : legacy ? `<span class="petit">${L("point d'héritage suivant", "next Legacy point")}</span>` : `<span class="petit">${niveau() ? `${L("niveau", "level")} ${niveau() + (i - libres) + 1}` : ""}</span>`;
        return `<div class="etape${i < libres ? " courante" : ""}"><span class="num">${e.num}.</span><img class="leg" src="talents/icones/${nd.entrees[0]?.ic}.png">`
          + `<span><b>${esc(nomNoeud(nd))}</b> ${e.r}/${maxNoeud(nd)} ${quand}${e.why ? `<br><span class="petit">${esc(e.why)}</span>` : ""}</span></div>`;
      }).join("") + `</div>` : `<div class="vide">${L("Plan terminé.", "Plan complete.")}</div>`;
  }

  const corps = `<div class="tal-haut"><div class="arbres">${html.join("")}</div><div class="tal-droite">${htmlMajBuilds()}${panneauMesBuilds(arbres, clePlan, maxi, plan)}</div></div>`
    + `<div class="carteau talents-bas">${bas}</div>`;
  if (corpsSeul && $("talCorps")) {
    // pendant qu'on glisse le curseur : seuls l'arbre et la liste changent, le curseur reste le même élément
    $("talCorps").innerHTML = corps;
    $("talN").innerHTML = `<b>${n}</b> / ${plan.length}${niveauDu(n) && n ? ` <span class="petit">(${L("niveau", "level")} ${niveauDu(n)})</span>` : ""}`;
  } else {
    const cadre = `<div class="tal-cadre">${listePresets(arbres, clePlan, maxi, plan)}<div class="tal-principal">${barre}${aide}<div id="talCorps">${corps}</div></div></div>`;
    $("vueTalents").innerHTML = legacy ? cadreLegacy(cadre) : cadre;
    if (legacy) brancherLegacy();
  }

  // branchements
  const changerPlan = (p) => { garderPlan(clePlan, p); delete jusqua[clePlan]; dessinerVue(true); };
  $("vueTalents").querySelectorAll(".choix-mode button").forEach((b) => b.onclick = () => {
    modeTal = b.dataset.m; localStorage.setItem("fr_modeTal", modeTal); dessinerVue(true);
  });
  const cur = $("talJusqua");
  if (cur && !corpsSeul) cur.oninput = () => { jusqua[clePlan] = +cur.value; dessinerVue(true, true); };
  if (cur && corpsSeul === "liste") cur.value = n;
  if (!corpsSeul) $("vueTalents").querySelectorAll(".boutons-plan button").forEach((b) => b.onclick = () => {
    if (b.dataset.p === "annuler") changerPlan(plan.slice(0, -1));
    if (b.dataset.p === "vider") changerPlan([]);
  });
  $("vueTalents").querySelectorAll(".tal-presets [data-pr]").forEach((b) => b.onclick = () => {
    const pr = (T.builds[clePlan] || []).find((x) => x.id === b.dataset.pr);
    if (!pr) return;
    localStorage.setItem("fr_preset_" + clePlan, pr.id);
    localStorage.removeItem("fr_monbuild_" + clePlan);
    modeTal = "plan"; localStorage.setItem("fr_modeTal", modeTal);
    changerPlan(planDuPreset(pr, arbres, maxi).plan);
  });
  const selSource = $("talSource");
  if (selSource && !corpsSeul) selSource.onchange = () => { localStorage.setItem("fr_source_" + clePlan, selSource.value); dessinerVue(true); };
  brancherMesBuilds(arbres, clePlan, maxi, plan, changerPlan);
  brancherMajBuilds();
  if (!VB) vbLire().then(() => { vbRedessiner(); if (VB?.en_cours) vbSuivre(); });
  $("vueTalents").querySelectorAll(".liste-plan .etape").forEach((el) => el.onclick = () => {
    jusqua[clePlan] = +el.dataset.pas; dessinerVue(true, "liste");   // clic sur une ligne : l'arbre tel qu'à ce point
  });
  $("vueTalents").querySelectorAll(".talent").forEach((el) => {
    const nid = el.dataset.n;
    el.onmouseenter = () => bulleTalent(el, el.dataset.a, nid, rangs, numsDe[nid], etapes, enPlan);
    el.onmouseleave = () => { $("bulle").hidden = true; };
    if (!enPlan) return;
    el.onclick = () => {
      // ajoute un point à la fin du plan (le plan entier, même si le curseur montre moins)
      const p = [...plan, nid];
      const r = rejouer(arbres, p, maxi);
      if (r.erreur >= 0) return refus(el, r.raison);
      changerPlan(p);
    };
    el.oncontextmenu = (ev) => {
      ev.preventDefault();
      const i = plan.lastIndexOf(nid);
      if (i < 0) return;
      const p = plan.filter((_, k) => k !== i);
      const r = rejouer(arbres, p, maxi);
      if (r.erreur >= 0) return refus(el, L("d'autres points du plan en dépendent", "other points of the plan depend on it"));
      changerPlan(p);
    };
  });
}

function refus(el, raison) {
  const txt = L({ "palier": "pas assez de points dans cette colonne pour cette rangée", "prérequis": "le talent d'avant (flèche) doit être au maximum",
    "rang max": "déjà au maximum", "plus de points": "plus de points à placer" }, { "palier": "not enough points in this column for this row",
    "prérequis": "the talent before it (arrow) must be maxed", "rang max": "already maxed", "plus de points": "no points left to spend" })[raison] || raison;
  bulle(el, `<div class="qui">${L("Impossible", "Not possible")}</div><div>${esc(txt)}.</div>`);
  el.classList.add("refuse");
  setTimeout(() => el.classList.remove("refuse"), 400);
}

const RAISON_EN = { "palier": "tier", "prérequis": "prerequisite", "rang max": "max rank", "plus de points": "no points left", "inconnu": "unknown" };
function plage(nums) {
  const p = [];
  for (const n of nums) {
    const d = p[p.length - 1];
    if (d && n === d[1] + 1) d[1] = n; else p.push([n, n]);
  }
  return p.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)).join(",");
}

function bulleTalent(el, arbre, nid, rangs, nums, etapes, enPlan) {
  const nd = T.arbres.arbres[arbre][nid];
  const r = rangs[nid] || 0, mx = maxNoeud(nd);
  const desc = nd.entrees.map((e) => (descT(e) ? `<div>${esc(descT(e))}</div>` : "")).join("");
  const raisons = etapes.filter((e) => e.nid === String(nid) && e.why).map((e) => `${e.num}. ${esc(e.why)}`);
  bulle(el, `<div class="qui">${esc(nomNoeud(nd))} <span class="petit">${r}/${mx}${nd.choix ? L(" · choix", " · choice") : ""}</span></div>`
    + (desc || `<div class="petit">${L("Description pas encore relevée.", "Description not read yet.")}</div>`)
    + (desc && mx > 1 ? `<div class="petit">${L("Chiffres du 1er rang : ils montent avec les rangs.", "Numbers for rank 1, they grow with each rank.")}</div>` : "")
    + (nd.palier ? `<div class="petit">${L(`Rangée ouverte à ${nd.palier} points dans la colonne.`, `Row opens at ${nd.palier} points in the column.`)}</div>` : "")
    + (nums?.length ? `<div class="petit">${L("Plan : point", "Plan, point")}${nums.length > 1 ? "s" : ""} ${L("n°", "#")} ${plage(nums)}</div>` : "")
    + (raisons.length ? `<div class="petit">${raisons.join("<br>")}</div>` : ""));
}

// ------------------------------------------------------------------ presets (data/presets_builds.json)
// Builds recommandés relevés sur des guides de WoW Forever : la liste à gauche ; un clic met le build dans le plan.
// Quand la source donne l'ordre niveau par niveau, il est suivi ; sinon les points sont placés dans l'ordre de la
// liste de la source (colonne de la spé d'abord), en respectant les règles de l'arbre (paliers, flèches).
// un nom peut exister deux fois dans un arbre (ex. Holy Specialization chez le prêtre) : on garde le talent de la
// colonne où le preset met déjà le plus de points, sinon celui de la colonne la plus fournie
function noeudsParNom(arbres, nom) {
  const l = [];
  for (const a of arbres) for (const [nid, nd] of Object.entries(T.arbres.arbres[a.arbre])) if (nd.entrees.some((e) => e.n === nom)) l.push([nid, a.arbre + ":" + nd.spec]);
  return l;
}
function noeudParNom(arbres, nom) { return noeudsParNom(arbres, nom)[0]?.[0] || null; }
function planDuPreset(pr, arbres, maxi) {
  if (pr._plan) return pr._plan;                       // calculé une fois par preset (la liste le redemande à chaque dessin)
  const voulus = [];                                   // [nid, points] dans l'ordre de la source
  const inconnus = [];
  // un point peut donner le talent exact ([nom, k, nid], builds décodés des calculateurs) ou seulement son nom
  const direct = pr.points.map(([, , nid]) => (nid && infoNoeud(arbres, String(nid)) ? String(nid) : null));
  const cands = pr.points.map(([nom], i) => (direct[i] ? [] : noeudsParNom(arbres, nom)));
  const parCol = {}, taille = {};
  pr.points.forEach(([, k], i) => {
    const col = direct[i] ? infoNoeud(arbres, direct[i]).col : cands[i].length === 1 ? cands[i][0][1] : null;
    if (col) parCol[col] = (parCol[col] || 0) + k;
  });
  for (const a of arbres) for (const nd of Object.values(T.arbres.arbres[a.arbre])) taille[a.arbre + ":" + nd.spec] = (taille[a.arbre + ":" + nd.spec] || 0) + 1;
  pr.points.forEach(([nom, k], i) => {
    if (direct[i]) { voulus.push([direct[i], k]); return; }
    const c = [...cands[i]].sort((x, y) => (parCol[y[1]] || 0) - (parCol[x[1]] || 0) || taille[y[1]] - taille[x[1]]);
    if (!c.length) { inconnus.push(nom); return; }
    voulus.push([c[0][0], k]);
  });
  const plan = [];
  if (pr.ordre) {
    for (const [nid, k] of voulus) for (let i = 0; i < k; i++) plan.push(nid);
    const r = rejouer(arbres, plan, maxi);
    if (r.erreur < 0) return (pr._plan = { plan, inconnus, suivi: true });
    plan.length = 0;                                   // ordre de la source refusé par l'arbre : placement pas à pas
  }
  const reste = voulus.map(([nid, k]) => [nid, k]);
  for (let tour = 0; tour < 200 && reste.some(([, k]) => k > 0); tour++) {
    const i = reste.findIndex(([nid, k]) => k > 0 && rejouer(arbres, [...plan, nid], maxi).erreur < 0);
    if (i < 0) break;
    plan.push(reste[i][0]);
    reste[i][1]--;
  }
  return (pr._plan = { plan, inconnus, suivi: false });
}

// sites des builds : leur logo (web\sources\) ; l'ordre du menu
const SOURCES = { "Icy Veins": "icy-veins", "Timesaver": "timesaver", "Warcraft Tavern": "warcraft-tavern", "Kami-Labs": "kami-labs", "LePrestore": "leprestore",
  "AllThingsHow": "allthingshow", "Method": "method", "Guided.news": null, "Gamingcy": null, "ConquestCapped": null, "Frostyboost": null };
const logoSource = (s) => (SOURCES[s] ? `<img class="logo-source" src="sources/${SOURCES[s]}.png" alt="">` : "");
// complet : seuls les presets qui dépensent tous les points de l'arbre (51 talents, 16 Legacy) ; les autres ne servent à rien
function sourceDe(clePlan, complet = () => true) {
  const l = (T.builds?.[clePlan] || []).filter(complet);
  const srcs = [...new Set(l.map((x) => x.source))].sort((a, b) => Object.keys(SOURCES).indexOf(a) - Object.keys(SOURCES).indexOf(b));
  let s = localStorage.getItem("fr_source_" + clePlan);
  if (!srcs.includes(s)) s = l.find((x) => x.id === localStorage.getItem("fr_preset_" + clePlan))?.source || srcs[0];
  return { l, srcs, s };
}
const presetChoisi = (clePlan) => (T.builds?.[clePlan] || []).find((x) => x.id === localStorage.getItem("fr_preset_" + clePlan));
function listePresets(arbres, clePlan, maxi, plan) {
  const { l, srcs, s } = sourceDe(clePlan, (pr) => planDuPreset(pr, arbres, maxi).plan.length >= maxi);
  const choisi = localStorage.getItem("fr_preset_" + clePlan);
  const date = (d) => d ? new Date(d + "T12:00:00").toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" }) : "";
  let html = `<aside class="tal-presets"><div class="tal-presets-tete"><h3>${L("Presets", "Presets")}</h3>`;
  if (srcs.length) html += `<label class="choix-source" title="${L("Site d'où viennent les builds", "Site the builds come from")}">${logoSource(s)}`
    + `<select id="talSource">${srcs.map((x) => `<option value="${esc(x)}"${x === s ? " selected" : ""}>${esc(x)}</option>`).join("")}</select></label>`;
  html += `</div><div class="tal-presets-liste">`;
  if (!l.length) {
    html += `<div class="petit">${L("Pas encore de preset pour cette classe.", "No preset for this class yet.")}</div>`;
  } else {
    const ici = l.filter((x) => x.source === s);
    const specs = [...new Set(ici.map((x) => x.spec || ""))];
    for (const sp of specs) {
      if (sp) html += `<div class="sous-titre">${esc(nomSpec(sp))}</div>`;
      for (const pr of ici.filter((x) => (x.spec || "") === sp)) {
        const p = planDuPreset(pr, arbres, maxi).plan;
        const actif = choisi === pr.id;
        const pareil = actif && p.length === plan.length && p.every((x, i) => x === plan[i]);
        const d = date(pr.date);
        html += `<button class="preset${actif ? " actif" : ""}" data-pr="${esc(pr.id)}"><b>${esc(L(pr.n, pr.n_en || pr.n))}</b>`
          + `<small>${[pr.repartition && esc(pr.repartition), d, pr.ordre && L("ordre par niveau", "level order"), actif && !pareil && L("modifié", "edited")].filter(Boolean).join(" · ")}</small>`
          + (pr.maj_auto ? `<small class="mb-ok">${L("Mis à jour automatiquement le", "Updated automatically on")} ${date(pr.maj_auto)}</small>`
            : vbPage(pr.page || pr.url)?.change && !vbPage(pr.page || pr.url)?.auto ? `<small class="mb-mal">${L("La page source a changé", "The source page changed")}</small>` : "") + `</button>`;
      }
    }
    const pr = ici.find((x) => x.id === choisi);
    const inc = pr ? planDuPreset(pr, arbres, maxi).inconnus : [];
    if (inc.length) html += `<div class="petit hors">${L("Talents de la source pas trouvés dans l'arbre :", "Source talents not found in the tree:")} ${esc(inc.join(", "))}</div>`;
  }
  return html + `</div></aside>`;
}

// ------------------------------------------------------------------ mes builds : 5 par spé (Legacy : 5 en tout), gardés dans le navigateur
const MAX_MES = 5;
const mesBuilds = (clePlan) => lire("fr_mesbuilds_" + clePlan, {}) || {};
const garderMes = (clePlan, m) => localStorage.setItem("fr_mesbuilds_" + clePlan, JSON.stringify(m));
// la spé d'un plan : la colonne où il met le plus de points
function specDuPlan(arbres, plan, maxi) {
  if (arbres.length > 1 || arbres[0].specs.length === 1) return "Legacy";
  const r = rejouer(arbres, plan, maxi);
  const a = arbres[0];
  let k = 0;
  a.specs.forEach((_, i) => { if ((r.parCol[`${a.arbre}:${i}`] || 0) > (r.parCol[`${a.arbre}:${k}`] || 0)) k = i; });
  return a.specs[k].n;
}
function panneauMesBuilds(arbres, clePlan, maxi, plan) {
  const m = mesBuilds(clePlan);
  const groupes = arbres.length > 1 || arbres[0].specs.length === 1 ? ["Legacy"] : arbres[0].specs.map((s) => s.n);
  const ouvert = localStorage.getItem("fr_monbuild_" + clePlan);
  const aide = L(`${MAX_MES} builds par spé, rangés dans la spé où le plan met le plus de points.`, `${MAX_MES} builds per spec, filed under the spec where the plan spends the most points.`);
  const vide = !groupes.some((g) => (m[g] || []).length);
  // l'explication seulement tant qu'il n'y a aucun build (ensuite en bulle sur le titre) : les 5 se voient sans défiler
  // un seul groupe (Legacy) : le compte va dans le titre, pas sur une ligne à lui
  const seul = groupes.length === 1 ? ` <span class="petit">${(m[groupes[0]] || []).length}/${MAX_MES}</span>` : "";
  let h = `<aside class="mes-builds"><h3 title="${aide}">${L("Mes builds", "My builds")}${seul}</h3>`
    + `<button class="sauver-build"${plan.length ? "" : " disabled"}>${L("Enregistrer le plan actuel", "Save the current plan")}</button>`
    + (vide ? `<div class="petit">${aide}</div>` : "");
  for (const g of groupes) {
    const l = m[g] || [];
    if (groupes.length > 1) h += `<div class="sous-titre">${esc(g === "Legacy" ? L("Héritage", "Legacy") : nomSpec(g))} <span class="petit">${l.length}/${MAX_MES}</span></div>`;
    l.forEach((b, i) => {
      const pareil = b.plan.length === plan.length && b.plan.every((x, j) => x === plan[j]);
      h += `<div class="mon-build${ouvert === b.id && pareil ? " actif" : ""}" data-g="${esc(g)}" data-i="${i}">`
        + `<button class="mb-charger" title="${L("Mettre ce build dans le plan", "Load this build into the plan")}"><b>${esc(b.nom)}</b><small>${b.plan.length} pts${ouvert === b.id && !pareil ? L(" · modifié", " · edited") : ""}</small></button>`
        + `<button class="mb-renommer" title="${L("Renommer", "Rename")}">✎</button><button class="mb-suppr" title="${L("Supprimer", "Delete")}">✕</button></div>`;
    });
  }
  return h + `<div class="petit mb-message"></div></aside>`;
}
function brancherMesBuilds(arbres, clePlan, maxi, plan, changerPlan) {
  const box = $("vueTalents").querySelector(".mes-builds");
  if (!box) return;
  // message par-dessus la liste (bulle qui s'efface), pour ne pas allonger le panneau et le faire défiler
  // message : écrit quelques secondes à la place du texte du bouton « Enregistrer », pour ne rien cacher ni allonger
  const msg = (t) => {
    const b = box.querySelector(".sauver-build");
    if (!b.dataset.txt) b.dataset.txt = b.textContent;
    b.textContent = t;
    b.classList.add("refus");
    clearTimeout(msg.t);
    msg.t = setTimeout(() => { b.textContent = b.dataset.txt; b.classList.remove("refus"); }, 3500);
  };
  box.querySelector(".sauver-build").onclick = () => {
    const m = mesBuilds(clePlan), g = specDuPlan(arbres, plan, maxi);
    const l = (m[g] ||= []);
    if (l.length >= MAX_MES) return msg(L(`Déjà ${MAX_MES} : supprimes-en un`, `Already ${MAX_MES}: delete one`));
    const id = "mb" + Date.now();
    l.push({ id, nom: `${g === "Legacy" ? L("Héritage", "Legacy") : nomSpec(g)} ${l.length + 1}`, plan: [...plan] });
    garderMes(clePlan, m);
    localStorage.setItem("fr_monbuild_" + clePlan, id);
    dessinerVue(true);
  };
  box.querySelectorAll(".mon-build").forEach((el) => {
    const g = el.dataset.g, i = +el.dataset.i;
    el.querySelector(".mb-charger").onclick = () => {
      const b = mesBuilds(clePlan)[g]?.[i];
      if (!b) return;
      localStorage.removeItem("fr_preset_" + clePlan);
      localStorage.setItem("fr_monbuild_" + clePlan, b.id);
      modeTal = "plan"; localStorage.setItem("fr_modeTal", modeTal);
      changerPlan(b.plan.map(String));
    };
    el.querySelector(".mb-renommer").onclick = () => {
      const b = mesBuilds(clePlan)[g]?.[i];
      if (!b) return;
      const champ = document.createElement("input");
      champ.className = "mb-champ"; champ.value = b.nom; champ.maxLength = 40;
      const bouton = el.querySelector(".mb-charger");
      bouton.replaceWith(champ);
      champ.focus(); champ.select();
      let fini = false;
      const valider = (garder) => {
        if (fini) return; fini = true;
        const m = mesBuilds(clePlan);
        if (garder && champ.value.trim() && m[g]?.[i]) { m[g][i].nom = champ.value.trim(); garderMes(clePlan, m); }
        dessinerVue(true);
      };
      champ.onkeydown = (ev) => { if (ev.key === "Enter") valider(true); if (ev.key === "Escape") valider(false); };
      champ.onblur = () => valider(true);
    };
    const suppr = el.querySelector(".mb-suppr");
    suppr.onclick = () => {
      if (!suppr.classList.contains("sur")) {         // premier clic : demande confirmation sur le bouton lui-même
        suppr.classList.add("sur"); suppr.textContent = L("Supprimer ?", "Delete?");
        setTimeout(() => { if (suppr.isConnected) { suppr.classList.remove("sur"); suppr.textContent = "✕"; } }, 3000);
        return;
      }
      const m = mesBuilds(clePlan);
      m[g]?.splice(i, 1);
      garderMes(clePlan, m);
      dessinerVue(true);
    };
  });
}

// ------------------------------------------------------------------ vérification des sources des builds
// Bouton au-dessus de « Mes builds » : le serveur (builds_verif.py) lit chaque page d'où viennent les presets et dit
// si elle a changé depuis le relevé (date annoncée par la page, ou liens de calculateur de talents différents).
// Pendant la vérification : barre de chargement, pages lues / total et temps écoulé. Ensuite : date de la
// vérification, pages modifiées (avec leurs builds), pages que le site a refusé de montrer.
let VB = null;                     // dernier état reçu de /api/builds/etat
let vbSuivi = 0;                   // minuterie de l'avancement
const vbDate = (iso, heure) => {
  if (!iso) return "";
  const d = new Date(iso.length <= 10 ? iso + "T12:00:00" : iso);
  return d.toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" })
    + (heure ? " " + L("à", "at") + " " + d.toLocaleTimeString(LOCALE, { hour: "2-digit", minute: "2-digit" }) : "");
};
async function vbLire() {
  try { VB = await fetch("/api/builds/etat", { cache: "no-store" }).then((r) => r.json()); } catch { VB = VB || { erreur: true }; }
  return VB;
}
// page modifiée d'un preset (pour l'avertissement dans la liste des presets)
const vbPage = (url) => VB?.dernier?.pages?.[url];
function htmlMajBuilds() {
  const e = VB;
  let h = `<div class="maj-builds" id="majBuilds">`;
  if (e?.en_cours) {
    const pc = e.total ? Math.round((e.fait / e.total) * 100) : 0;
    const s = Math.max(0, Math.round(Date.now() / 1000 - e.debut));
    h += `<button class="mb-verif" disabled><span class="mb-tourne"></span>${L("Vérification en cours…", "Checking…")}</button>`
      + `<div class="mb-barre"><i style="width:${pc}%"></i></div>`
      + `<div class="petit">${L(`${e.fait} pages sur ${e.total} · ${s} s`, `${e.fait} of ${e.total} pages · ${s} s`)}</div>`;
    return h + `</div>`;
  }
  h += `<button class="mb-verif">${L("Vérifier s'il y a des mises à jour des builds", "Check for build updates")}</button>`;
  if (e?.releve) h += `<div class="petit">${L("Builds relevés le", "Builds collected on")} ${vbDate(e.releve)}</div>`;
  if (e?.maj_auto) h += `<div class="petit">${L("Dernière mise à jour automatique le", "Last automatic update on")} ${vbDate(e.maj_auto)}</div>`;
  const d = e?.dernier;
  if (e?.erreur) h += `<div class="petit mb-mal">${L("Farsight ne répond pas : relance-le.", "Farsight is not answering: restart it.")}</div>`;
  else if (!d?.pages) h += `<div class="petit">${L("Jamais vérifié.", "Never checked.")}</div>`;
  else {
    const l = Object.entries(d.pages).filter(([u]) => u !== "_erreur");
    // nom d'un preset d'après sa classe et son id
    const nomPr = (cle, id) => { const pr = (T.builds?.[cle] || []).find((x) => x.id === id); return pr ? L(pr.n, pr.n_en || pr.n) : id; };
    const auto = l.filter(([, p]) => p.auto && p.statut === "ok" && ((p.maj || []).length || (p.nouveaux || []).length));
    const retires = l.filter(([, p]) => (p.retires || []).length);
    const main = l.filter(([, p]) => !p.auto && p.statut === "ok" && p.change);
    const pasLues = l.filter(([, p]) => p.statut !== "ok");
    h += `<div class="petit">${L("Vérifié le", "Checked on")} ${vbDate(d.verifie, true)} · ${l.length} ${L("pages", "pages")}</div>`;
    if (d.pages._erreur) h += `<div class="petit mb-mal">${esc(d.pages._erreur.erreur || "")}</div>`;
    const lien = (u, p) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(p.source)}</a>`;
    if (auto.length) {
      const n = d.maj_auto || auto.reduce((t, [, p]) => t + (p.maj || []).length + (p.nouveaux || []).length, 0);
      h += `<div class="mb-ok">${L(`${n} build${n > 1 ? "s mis" : " mis"} à jour automatiquement :`, `${n} build${n > 1 ? "s" : ""} updated automatically:`)}</div><ul class="mb-liste">`
        + auto.map(([u, p]) => {
          const cle = (id) => (p.ids.find((x) => x[1] === id) || [Object.keys(T.builds || {}).find((c) => (T.builds[c] || []).some((x) => x.id === id))])[0];
          const noms = [...(p.maj || []).map((id) => nomPr(cle(id), id)), ...(p.nouveaux || []).map((id) => `${nomPr(cle(id), id)} (${L("nouveau", "new")})`)];
          return `<li>${lien(u, p)} · ${esc(noms.join(", "))}</li>`;
        }).join("") + `</ul>`;
    }
    if (retires.length) h += `<div class="petit mb-mal">${L("Plus sur la page, gardés quand même :", "No longer on the page, kept anyway:")} ${esc(retires.flatMap(([, p]) => p.retires).join(", "))}</div>`;
    if (main.length) {
      h += `<div class="mb-mal">${L(`${main.length} page${main.length > 1 ? "s ont" : " a"} changé sur un site que Farsight ne sait pas lire seul : à mettre à jour avec Claude.`,
        `${main.length} page${main.length > 1 ? "s have" : " has"} changed on a site Farsight can't read by itself: update with Claude.`)}</div><ul class="mb-liste">`
        + main.map(([u, p]) => `<li>${lien(u, p)} · ${esc([...new Set(p.builds)].slice(0, 3).join(", "))}${p.builds.length > 3 ? "…" : ""}`
          + `<br><span class="petit">${p.modifie && p.raisons?.includes("date") ? L(`page modifiée le ${vbDate(p.modifie)}`, `page edited on ${vbDate(p.modifie)}`) : L("les liens de talents de la page ont changé", "the page's talent links changed")}</span></li>`).join("") + `</ul>`;
    }
    if (!auto.length && !main.length) h += `<div class="mb-ok">${L("Aucun changement : les builds sont à jour.", "No change: the builds are up to date.")}</div>`;
    if (pasLues.length) h += `<div class="petit">${L(`${pasLues.length} page${pasLues.length > 1 ? "s n'ont" : " n'a"} pas pu être lue${pasLues.length > 1 ? "s" : ""} (${[...new Set(pasLues.map(([, p]) => p.source))].join(", ")}).`,
      `${pasLues.length} page${pasLues.length > 1 ? "s" : ""} could not be read (${[...new Set(pasLues.map(([, p]) => p.source))].join(", ")}).`)}</div>`;
  }
  return h + `</div>`;
}
function vbRedessiner() {
  const b = $("majBuilds");
  if (!b) return;
  b.outerHTML = htmlMajBuilds();
  brancherMajBuilds();
}
function brancherMajBuilds() {
  const b = $("majBuilds")?.querySelector(".mb-verif:not([disabled])");
  if (b) b.onclick = async () => {
    await fetch("/api/builds/verifier", { method: "POST", body: "{}" }).catch(() => {});
    VB = { ...(VB || {}), en_cours: true, fait: 0, total: VB?.total || 0, debut: Date.now() / 1000 };
    vbRedessiner();
    vbSuivre();
  };
}
function vbSuivre() {
  clearTimeout(vbSuivi);
  vbSuivi = setTimeout(async () => {
    const avant = VB?.en_cours;
    await vbLire();
    if (VB?.en_cours) { vbRedessiner(); vbSuivre(); }
    else if (avant) {
      // fini : les builds mis à jour sont relus, et la liste des presets redessinée
      T.builds = await fetch("data/presets_builds.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => T.builds);
      dessinerVue(true);
    }
  }, 700);
}
