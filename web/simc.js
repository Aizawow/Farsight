// Farsight : onglet Simulation Craft (mage Givre niveau 60 contre un boss de raid).
// Chargé après modules.js, dont il reprend MOD, NOM_EMPL, EMPLACEMENTS, statsTexte, chiffre, FROSTBOLT_FOREVER,
// RANG_FB et MAGE60. Données : data/base/simc.json (base/construire_simc.py, client Forever + ForeverDB).
//
// Modèle (tout vient du relevé de l'addon, /sc en jeu) :
// - on part des valeurs du jeu (puissance des sorts, critique Givre, toucher, Int, Esprit, mana, régénération) et on
//   retire ce que l'équipement porté, ses enchantements, ses bonus de set et les buffs présents au relevé apportent :
//   il reste le personnage « nu » (talents compris), auquel on ajoute l'ensemble testé ;
// - dégâts = des combats joués sort par sort par le moteur (simc_moteur.js) : Frostbolt, Ice Lance sur Fingers of
//   Frost, Cone of Cold à 5 charges de Winter's Chill, Arcane Missiles sur Missile Barrage, Ice Barrier entretenu,
//   chaque jet tiré au hasard, le mana suivi pendant le combat ; N combats (réglage à côté du bouton) ;
// - recherche (comme Top Gear de Raidbots) : un modèle rapide en moyenne (scDegats) trie les milliers d'ensembles
//   possibles, puis les meilleurs, chaque pièce candidate et chaque enchantement sont joués par le moteur sur les mêmes
//   N combats que ton équipement : les gains et leur marge d'erreur viennent du moteur.
"use strict";

const SC = { donnees: null, icones: null, charge: false, res: null, resCle: null, resPerso: null, cle: null, slot: null, calcul: false, ouverts: new Set(), filtres: new Set(),
  replies: new Set((() => { try { return JSON.parse(localStorage.getItem("simc_replies")) || ["conso", "butin"]; } catch { return ["conso", "butin"]; } })()) };
const SC_SLOTS = [1, 2, 3, 15, 5, 9, 10, 6, 7, 8, 11, 12, 13, 14, 16, 17, 18];
const SC_REP = LX(["Haï", "Hostile", "Inamical", "Neutre", "Amical", "Honoré", "Révéré", "Exalté"],
  ["Hated", "Hostile", "Unfriendly", "Neutral", "Friendly", "Honored", "Revered", "Exalted"]);
const SC_DEFAUT = { duree: 180, incant: 85, armure: true, gemmes: true, potion: 13444, evoc: true, innervate: false, coc: true, ib: true, bouclier: 100, iter: 1000,
  src: { donjon: true, quete: true, rep: true, metier: true, vendeur: true, monde: false, jcj: false }, phase: "prebis", raids: {},
  buffs: { 23028: true }, debuffs: {}, conso: {}, hors: {}, lootDonjon: "", lootClasse: true, wsOff: {}, wsSoins: "raid",
  wsVar: 5, wsExec: 20, wsCibles: 1, wsReact: 100, wsBoss: "", wsMoment: "", wsSaison: "", wsEau: false };
// phases du contenu : les raids dont le butin compte pour le meilleur ensemble (noms des raids comme dans les données ;
// Hyjal Summit et Barrow Deeps d'après les hauts faits du jeu, leur butin arrive avec leur ouverture)
const SC_PHASES = [
  { id: "prebis", get n() { return L("Pré-BiS (sans raid)", "Pre-BiS (no raid)"); }, raids: [] },
  { id: "t1", get n() { return `T1 (Onyxia, ${lieu("Hyjal Summit")}, ${lieu("Barrow Deeps")})`; }, raids: ["Onyxia's Lair", "Hyjal Summit", "Barrow Deeps", "Forever raids"] },
];
// « Forever raids » : objets des nouveaux raids dont Wowhead ne donne pas encore le boss (sets de tier...)
const scNomRaid = (n) => n === "Forever raids" ? L("Raids de Forever (source pas encore connue)", "Forever raids (source not known yet)") : lieu(n);
// raids qui ont du butin dans les données (moteur Farsight ou wowsims)
function scRaidsAvecButin() {
  const s = new Set(SC.donnees.raids);
  for (const o of Object.values(WS.obj?.objets || {})) for (const x of o.src || []) if (x.t === "raid") s.add(x.i);
  return s;
}
function scPhase(r) { return SC_PHASES.find((p) => p.id === r.phase) || SC_PHASES[0]; }
// raid compté : dans la phase choisie et pas décoché
function scRaidOk(r, i) { return scPhase(r).raids.includes(i) && r.raids[i] !== false; }

function scReglages() {
  const r = lire("fr_sc", null) || {};
  return { ...SC_DEFAUT, ...r, src: { ...SC_DEFAUT.src, ...(r.src || {}) }, raids: { ...SC_DEFAUT.raids, ...(r.raids || {}) },
    buffs: { ...(r.buffs || SC_DEFAUT.buffs) }, debuffs: { ...(r.debuffs || {}) }, conso: { ...(r.conso || {}) }, hors: { ...(r.hors || {}) }, wsOff: { ...(r.wsOff || {}) } };
}
// réglages qui changent le calcul (le donjon dont on regarde le butin n'en fait pas partie)
function scCleReglages(r) { const { lootDonjon, lootClasse, ...x } = r; return x; }
// ce qui change une simulation : personnage, équipement, talents, réglages, spécialisation et variante choisies
function scCleCalcul(s, r) {
  const spec = scSpecChoisie(s.class), v = typeof wsVarianteChoisie === "function" ? wsVarianteChoisie(s.class, spec) : null;
  return JSON.stringify([persoVu(), s.time, s.equip, s.stats, s.traits, scCleReglages(r), spec?.id, v?.cle]);
}
// donjons de niveau 60 (nouveaux donjons de Forever compris) : niveau requis médian de leur butin, 50 et plus
function scDonjons60() {
  return Object.entries(SC.donnees.donjons || {}).filter(([, n]) => n >= 50).map(([i]) => i).sort();
}
function scDonjonOk(r, i) { return (SC.donnees.donjons?.[i] || 0) >= 50 ? !r.hors[i] : !r.hors._bas; }
// objet qu'un mage peut porter : tissu, divers (cou, anneaux, bijoux, tenu en main), bâton, épée à une main, dague, baguette
function scPourMage(o) {
  if (!o || !(EMPLACEMENTS[o.inv] || []).some((sl) => SC_SLOTS.includes(sl))) return false;
  if (o.cls && !(o.cls & 128)) return false;
  return (o.c === 4 && (o.sc === 0 || o.sc === 1)) || (o.c === 2 && [7, 10, 15, 19].includes(o.sc));
}
// objet ou enchantement sans aucune stat comptée par la simulation (résistances, Endurance, mêlée...)
function scHorsDps(st) { return !SC_CLES.some((k) => st?.[k]); }
function scGarder(r) { localStorage.setItem("fr_sc", JSON.stringify(r)); SC.cle = null; }

// ---------------------------------------------------------------- spécialisation et rôle
// rôle de chaque spécialisation, dans l'ordre des arbres du jeu (les autres classes : DPS partout) ;
// Feral Combat se joue en tank ou en DPS, les deux sont proposés
const SC_ROLES = { WARRIOR: ["dps", "dps", "tank"], PALADIN: ["soin", "tank", "dps"], PRIEST: ["soin", "soin", "dps"],
  SHAMAN: ["dps", "dps", "soin"], DRUID: ["dps", ["tank", "dps"], "soin"] };
// moteurs de combat construits (classe:numéro de spécialisation) ; les autres viennent une spécialisation à la fois
const SC_MOTEURS = { "MAGE:2": true };
const scNomRole = (role) => ({ dps: "DPS", soin: L("Soins", "Healing"), tank: "Tank" }[role] || role);
function scSpecs(classe) {
  const cl = typeof T !== "undefined" ? T.arbres?.classes?.[classe] : null;
  if (!cl) return [];
  const out = [];
  cl.specs.forEach((x, k) => {
    const roles = [].concat(SC_ROLES[classe]?.[k] ?? "dps");
    for (const role of roles) out.push({ id: roles.length > 1 ? `${k}${role[0]}` : `${k}`, k, n: x.n, role, double: roles.length > 1 });
  });
  return out;
}
// par défaut : l'arbre où le personnage a mis le plus de points (relevés par l'addon)
function scSpecDefaut(classe) {
  const l = scSpecs(classe);
  if (!l.length) return null;
  const cl = T.arbres.classes[classe], pts = [0, 0, 0];
  try {
    for (const [nid, rg] of Object.entries(pointsReels([{ arbre: cl.arbre, specs: cl.specs }]).rangs)) {
      const nd = T.arbres.arbres[cl.arbre][nid];
      if (nd) pts[nd.spec] = (pts[nd.spec] || 0) + rg;
    }
  } catch { /* points pas encore relevés */ }
  const max = Math.max(...pts);
  const k = max > 0 ? pts.indexOf(max) : classe === "MAGE" ? 2 : 0;
  return l.find((x) => x.k === k) || l[0];
}
function scSpecChoisie(classe) {
  const id = lire(`fr_sc_spec_${persoVu()}`, null);
  return scSpecs(classe).find((x) => x.id === id) || scSpecDefaut(classe);
}

// ---------------------------------------------------------------- stats
const SC_CLES = ["puiss_sorts", "deg_sorts", "deg_givre", "toucher", "crit", "toucher_sorts_pct", "crit_sorts_pct", "int",
  "esp", "mp5", "mana", "deg_pct", "stats_pct", "hate", "penetration"];
function scAjouter(a, st, k = 1) {
  if (!st) return a;
  for (const c of SC_CLES) if (st[c]) a[c] = (a[c] || 0) + st[c] * k;
  return a;
}
// candidats de la simulation, sinon la base des objets (stats corrigées par l'infobulle Wowhead Forever quand le
// serveur a changé l'objet : base/stats_wowhead.py)
function scObjet(id) {
  const c = SC.donnees.objets[id];
  if (c) return c;
  const o = MOD.objets?.[id], w = SC.donnees.statsW?.[id];
  if (o) return w ? { ...o, st: w } : o;
  return typeof wsObjet === "function" ? wsObjet(id) : null;   // objets de wowsims (simc_ws.js)
}
function scEnchant(id) { return id ? SC.donnees.enchantsParId[id] || (typeof wsEnchant === "function" ? wsEnchant(id) : null) : null; }
// enchantement posable sur l'objet : classe d'objet, emplacements (bits du type d'emplacement), sous-classes
function scEnchantVa(e, o) {
  if (!o || e.cl !== o.c) return false;
  if (e.inv && !(e.inv & (1 << o.inv))) return false;
  if (e.sc && !(e.sc & (1 << o.sc))) return false;
  return true;
}
// bonus de set actifs pour un ensemble d'objets
function scSets(ids) {
  const a = {}, actifs = [], procs = [];
  for (const [sid, s] of Object.entries(SC.donnees.sets)) {
    const n = s.items.filter((i) => ids.includes(i)).length;
    if (!n) continue;
    for (const [seuil, st, , proc] of s.bonus) if (n >= seuil && (Object.keys(st).length || proc)) {
      scAjouter(a, st);
      // bonus à déclenchement (Sorcerer's Regalia 4 pièces : 5 % par sort de rendre 200 mana), joué comme un enchantement
      if (proc) procs.push({ ch: proc.ch, mana: proc.mana || 0, d: 0, st: {} });
      actifs.push({ n: s.n, seuil, st, proc, pieces: s.items.filter((i) => ids.includes(i)) });
    }
  }
  return { a, actifs, procs };
}
// stats apportées par un ensemble { slot: { id, e } }
function scStatsEnsemble(ens) {
  const a = {}, ids = [];
  for (const x of Object.values(ens)) {
    if (!x?.id) continue;
    ids.push(x.id);
    scAjouter(a, scObjet(x.id)?.st);
    scAjouter(a, scEnchant(x.e)?.st);
    const pr = scEnchant(x.e)?.proc;
    if (pr) (a._procs ??= []).push(pr);   // enchantement à déclenchement : compté en moyenne dans scDegats
    const us = SC.donnees.usages?.[x.id];
    if (us) (a._usages ??= []).push(us);  // effet à l'utilisation d'un objet (simc_moteur.js)
    const pd = SC.donnees.procsObjets?.[x.id];
    if (pd) (a._procsDeg ??= []).push(pd); // arme à dégâts déclenchés (Blade of Eternal Darkness, Kindling Stave)
  }
  const sets = scSets(ids);
  scAjouter(a, sets.a);
  for (const pr of sets.procs) (a._procs ??= []).push(pr);
  return a;
}
function scStatsBuffs(r) {
  const a = {};
  for (const b of SC.donnees.buffs) if (r.buffs[b.sp]) scAjouter(a, b.st);
  for (const b of SC.donnees.debuffs || []) if (r.debuffs[b.sp]) scAjouter(a, b.st);
  // un seul élixir de chaque sorte compte : on additionne ce qui est coché, l'utilisateur choisit
  for (const c of SC.donnees.conso) if (r.conso[c.id] && c.g !== "gemme" && c.g !== "potion") scAjouter(a, c.st);
  return a;
}

// personnage « nu » : valeurs du jeu moins l'équipement porté et les buffs présents au relevé
function scBase(s) {
  const t = s.stats;
  const porte = {};
  for (const [slot, id, ench] of s.equip) if (SC_SLOTS.includes(slot)) porte[slot] = { id, e: ench || 0 };
  const a = scStatsEnsemble(porte);
  const auras = new Set((t.auras || []).map(Number));
  const vus = [];
  for (const b of SC.donnees.buffs) if (auras.has(b.sp)) { scAjouter(a, b.st); vus.push(b.n); }
  for (const c of SC.donnees.conso) if (c.g !== "gemme" && c.g !== "potion" && (c.sps || []).some((x) => auras.has(x))) { scAjouter(a, c.st); vus.push(c.n); }
  const parToucher = t.hitRR > 0 && t.hitR > 0 ? t.hitRR / t.hitR : 10;
  const parCrit = t.critR > 0 && t.critRB > 0 ? t.critR / t.critRB : 14;
  const kings = 1 + (a.stats_pct || 0) / 100;
  const int = t.int || 0, spi = t.spi || 0;
  const [base, coef] = FROSTBOLT_FOREVER[t.fb] || FROSTBOLT_FOREVER[10181];
  const esprit = Math.max(0, (t.regenHors || 0) - (a.mp5 || 0) / 5);   // mana/s de l'Esprit hors incantation
  // Esprit : formule de wowsims (EV-0253), calée sur la valeur du jeu au relevé (un bonus caché la multiplierait)
  const fEsp = scEspritFormule(spi);
  const kEsp = fEsp > 0 && esprit > 0 ? Math.max(0.5, Math.min(2, esprit / fEsp)) : 1;
  return {
    kEsp,
    porte, buffsVus: vus, parToucher, parCrit, base, coef,
    intNu: int / kings - (a.int || 0), spiNu: spi / kings - (a.esp || 0),
    spNu: (t.sp || 0) - (a.puiss_sorts || 0) - (a.deg_sorts || 0) - (a.deg_givre || 0),
    hitNu: (t.hitR || 0) + (t.hitM || 0) - (a.toucher || 0) / parToucher - (a.toucher_sorts_pct || 0),
    critNu: (t.crit || 0) - (a.crit || 0) / parCrit - (a.crit_sorts_pct || 0) - int / MAGE60.intParCrit,
    manaNu: (t.mana || 0) - int * MAGE60.manaParInt - (a.mana || 0),
    parEsp: spi > 0 ? esprit / spi : 0,
    cout: t.cout || 0, cast: (t.cast > 0 ? t.cast : 2500) / 1000, mult: t.shards ? 2 : 1.5,
    fof: t.fof ? (t.fofPct ?? null) : 0,
    medit: t.medit ? (t.meditPct ?? 50) : 0, evoc: t.evoc || 0,
    rot: scRotBase(s),
  };
}

// ---------------------------------------------------------------- rotation Givre (WoW Forever, patch 1.60.1)
// Sources : client Forever (SpellEffect), Wowhead Forever (infobulles, valeurs des talents par rang), notes de
// développement de Blizzard du 2026-11-02, guide Frost de Wowhead Forever (rotation, mis à jour le 2026-11-02).
// - Fingers of Frost : chance (lue en jeu) à chaque effet de froid qui touche (Frostbolt, Cone of Cold), 1 charge par
//   rang, 15 s ; chaque sort lancé en consomme une, Frostbolt compris, et traite la cible comme gelée (Shatter) ;
// - Shatter : +17/33/50 % de critique sur cible gelée (rangs 1/2/3) ;
// - Ice Lance : instantanée, recharge de 8 s partagée avec Fire Blast, +300 % sur cible gelée ; le guide la lance à la
//   dernière charge, juste après un Frostbolt : les deux profitent de cette charge. 0,115 de la puissance des sorts
//   (wowsims/forever EV-0171, ajusté sur des journaux de combat : le client et Wowhead n'en donnent pas) ;
// - Cold Snap : remet Cone of Cold à zéro quand sa recharge a encore 7 s ou plus (APL Frost de wowsims), 10 min ;
// - Missile Barrage : 10 % par rang à chaque Frostbolt ; Arcane Missiles deux fois plus court (5 missiles en 2,5 s) et
//   gratuit ; lancé quand il ne reste pas de charge de Fingers of Frost ;
// - Winter's Chill : 20 % par rang à chaque Frostbolt ou Ice Lance gelée, 5 charges ; Cone of Cold (recharge 10 s) à
//   5 charges : +20 % de dégâts et +7 % de la puissance des sorts par charge ; Improved Cone of Cold +12/23/35 % ;
// - Ice Barrier : +15 % de dégâts de Givre 1 min après l'avoir lancé, +5 % tant que le bouclier tient ; relancé chaque minute.
const SC_IL = { 1240047: [152, 160], 1240046: [103.5, 120] };      // dégâts moyens au niveau 60, coût de base
const SC_AM = { 25345: [213, 655], 10212: [175, 595] };            // par missile
const SC_COC = { 10161: [347.5, 555] };
const SC_IB_COUT = { 13033: 480 };
const SC_FB_COUT = { 25304: 290, 10181: 260 };
const SC_NOEUDS = { fof: 105764, shatter: 105768, mb: 105809, wc: 105763, icoc: 105765, ib: 105762, il: 105767, cs: 105766 };
function scRotBase(s) {
  const t = s.stats || {};
  const rangs = {};
  for (const a of Object.values(s.traits || {})) for (const [nid, v] of Object.entries(a.n || {})) rangs[nid] = Array.isArray(v) ? v[0] : v;
  const R = {};
  for (const [k, nid] of Object.entries(SC_NOEUDS)) R[k] = rangs[nid] || 0;
  // coût du jeu / coût de base de Frostbolt : la réduction des talents (Frost Channeling), pour les sorts pas encore relevés
  const k = SC_FB_COUT[t.fb] && t.cout > 0 ? t.cout / SC_FB_COUT[t.fb] : 1;
  // rang 8 d'Arcane Missiles (25345) s'apprend dans un livre : le rang 7 (10212, maître de classe) par défaut
  const il = SC_IL[t.il] || SC_IL[1240047], am = SC_AM[t.am] || SC_AM[10212], coc = SC_COC[t.coc] || SC_COC[10161];
  return {
    traits: !!s.traits, il: R.il > 0, cs: R.cs > 0 || !!t.coldsnap, ilMoy: il[0], ilCout: t.ilCout ?? il[1] * k,
    amMoy: am[0], cocMoy: coc[0], cocCout: t.cocCout ?? coc[1] * k, ib: R.ib > 0, ibCout: t.ibCout ?? (SC_IB_COUT[t.ib] || 480) * k,
    fofCh: R.fof, fofP: t.fofPct || 0, shatter: [0, 17, 33, 50][R.shatter] || 0, mb: R.mb * 10, wc: R.wc * 20,
    icoc: [0, 12, 23, 35][R.icoc] || 0,
    // rangs pas encore relevés par l'addon (tape /sc en jeu) : le plus haut rang est pris
    devine: [R.il > 0 && !t.il && "Ice Lance", !t.am && R.mb > 0 && "Arcane Missiles", !t.coc && "Cone of Cold"].filter(Boolean),
  };
}
// Combat type Patchwerk : un boss de niveau 63 immobile, seul, pendant toute la durée réglée. La rotation est jouée sur
// N combats (le nombre d'itérations choisi à côté du bouton), procs tirés au hasard. Chaque combat a ses propres tirages,
// mais ce sont les mêmes d'un équipement à l'autre : deux ensembles se comparent sur les mêmes combats.
// Les sorts lancés ne dépendent que du toucher (les procs demandent un sort qui touche) : ils sont calculés tous les
// 0,5 % de toucher, entre les deux par interpolation. Ordre des nombres gardés par combat (SC_CPT).
const SC_CPT = ["fbN", "fbG", "il", "cocN", "cocG", "am", "ib"];
const SC_ROT = new Map();
function scTempsCast(B, r) {
  const evocT = r.evoc && B.evoc ? scEvocDuree(B) : 0;
  return Math.max(0, r.duree * r.incant / 100 - evocT);
}
// Évocation (client Forever) : 12051 canalisée 8 s, +1500 % de régénération de l'Esprit, entière pendant l'incantation,
// recharge 8 min ; 1303599 (version de Forever) canalisée 6 s, régénération entière, Mana Surge toutes les 0,5 s
// (10 mana d'après le client)
function scEvocDuree(B) { return B.evoc === 12051 ? 8 : 6; }
function scEvocMana(B, esprit, mp5s) {
  return B.evoc === 12051 ? (esprit * 16 + mp5s) * 8 : (esprit + mp5s) * 6 + 12 * 10;
}
const SC_IL_COEF = 0.115;
// Esprit : Esprit/4 mana par seconde jusqu'à 50, 6,25 + Esprit/8 au-delà (wowsims/forever, EV-0253)
function scEspritFormule(spi) { return spi <= 0 ? 0 : spi <= 50 ? spi / 4 : 6.25 + spi / 8; }
function scEspritRegen(B, spi) { return scEspritFormule(spi) * (B.kEsp || 1); }
function scIterations(r) { return Math.max(100, Math.min(10000, Math.round(+r.iter || 1000))); }
function scRotationPas(B, r, h) {
  const R = B.rot;
  const coc = !!r.coc, ib = !!r.ib && R.ib;
  const N = Math.min(300, scIterations(r)), TC = scTempsCast(B, r);   // modèle rapide : 300 combats suffisent pour trier
  const cle = [h, B.cast, coc, ib, R.fofCh, R.fofP, R.mb, R.wc, R.il, N, TC].join("|");
  if (SC_ROT.has(cle)) return SC_ROT.get(cle);
  const GCD = 1.5, K = SC_CPT.length;
  const combats = new Float32Array(N * K);
  const somme = new Array(K).fill(0);
  for (let i = 0; i < N && TC > 0; i++) {
    let x = ((2463534242 ^ Math.imul(i + 1, 2654435761)) >>> 0) || 1;
    const alea = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
    const n = new Array(K).fill(0);
    // Ice Barrier lancé avant le combat (guide) : relancé à la fin de sa minute
    let t = 0, fof = 0, fofFin = 0, mb = false, mbFin = 0, wc = 0, ilPret = 0, cocPret = 0, ibFin = ib ? 60 : 0;
    // un effet de froid qui touche : chance de Fingers of Frost (toutes les charges, 15 s)
    const froid = (u) => { if (R.fofCh && u < R.fofP / 100) { fof = R.fofCh; fofFin = t + 15; } };
    while (t < TC) {
      if (fof && t >= fofFin) fof = 0;
      if (mb && t >= mbFin) mb = false;
      // six tirages par action, toujours : un toucher un peu différent ne décale pas la suite des tirages
      const u1 = alea(), u2 = alea(), u3 = alea(), u4 = alea(), u5 = alea(), u6 = alea();
      if (ib && t >= ibFin) { n[6]++; ibFin = t + 60; t += GCD; continue; }
      if (coc && wc >= 5 && t >= cocPret) {
        const g = fof > 0;
        if (g) fof--;
        n[g ? 4 : 3]++;
        wc = 0; cocPret = t + 10; t += GCD;
        if (u1 < h) froid(u4);
        continue;
      }
      if (mb && fof === 0) { n[5]++; mb = false; t += 2.5; continue; }
      const g = fof > 0;
      const combo = g && fof === 1 && R.il && t + B.cast >= ilPret;
      if (g) fof--;
      t += B.cast;
      n[g ? 1 : 0]++;
      if (u1 < h) {
        if (u2 < R.wc / 100) wc = Math.min(5, wc + 1);
        if (u3 < R.mb / 100) { mb = true; mbFin = t + 15; }
        froid(u4);
      }
      if (combo) {
        n[2]++; ilPret = t + 8; t += GCD;
        if (u5 < h && u6 < R.wc / 100) wc = Math.min(5, wc + 1);
      }
    }
    for (let k = 0; k < K; k++) { combats[i * K + k] = n[k]; somme[k] += n[k]; }
  }
  // sorts lancés par seconde de rotation, en moyenne sur les N combats
  const v = {};
  SC_CPT.forEach((k, j) => { v[k] = TC > 0 ? somme[j] / N / TC : 0; });
  v.fb = v.fbN + v.fbG; v.coc = v.cocN + v.cocG;
  v.sorts = v.fb + v.il + v.coc + v.am;
  const res = { v, combats, N, TC };
  if (SC_ROT.size > 60) SC_ROT.clear();
  SC_ROT.set(cle, res);
  return res;
}
function scRotation(B, r, toucher) {
  const a = Math.floor(toucher * 200) / 200, b = Math.min(1, a + 0.005);
  const ra = scRotationPas(B, r, a), rb = b > a ? scRotationPas(B, r, b) : ra, f = b > a ? (toucher - a) / (b - a) : 0;
  const v = {};
  for (const k of Object.keys(ra.v)) v[k] = ra.v[k] + (rb.v[k] - ra.v[k]) * f;
  v.combats = f < 0.5 ? ra : rb;    // les combats du pas le plus proche, pour la marge d'erreur
  return v;
}
// marge d'erreur du dps (95 %) : écart d'un combat à l'autre (procs) et chance de toucher et de critique de chaque sort
function scErreur(d, T) {
  const c = d.rot.combats;
  if (!c || !d.unite || c.N < 2) return 0;
  const K = SC_CPT.length, { E, V, k } = d.unite;
  let s = 0, s2 = 0, vc = 0;
  for (let i = 0; i < c.N; i++) {
    let dm = 0, vr = 0;
    for (let j = 0; j < K; j++) { const n = c.combats[i * K + j]; dm += n * E[j]; vr += n * V[j]; }
    const dps = k * dm / T;
    s += dps; s2 += dps * dps; vc += k * k * vr / (T * T);
  }
  const m = s / c.N, entre = Math.max(0, s2 / c.N - m * m);
  return 1.96 * Math.sqrt((entre + vc / c.N) / c.N);
}

// mana des consommables sur le combat : une utilisation par recharge de catégorie (client : gemmes 66689, potions 65540)
function scManaConso(r, B, T) {
  const lv = 60;
  const parCat = {};
  if (r.gemmes) for (const c of SC.donnees.conso) if (c.g === "gemme" && c.nr <= lv) (parCat[c.cat] ??= []).push({ m: c.mana, cd: c.cd, n: 1 });
  const p = SC.donnees.conso.find((c) => c.id === +r.potion);
  if (p) (parCat[p.cat] ??= []).push({ m: p.mana, cd: p.cd, n: 99 });
  let total = 0;
  for (const l of Object.values(parCat)) {
    const cd = Math.max(...l.map((x) => x.cd || 120000)) / 1000;
    let k = 1 + Math.floor(Math.max(0, T - 1) / cd);
    for (const x of l.sort((a, b) => b.m - a.m)) { const u = Math.min(k, x.n); total += u * x.m; k -= u; if (!k) break; }
  }
  return total;
}

// dégâts de Frostbolt sur le combat pour l'ensemble testé
function scDegats(B, r, aEns, aBuffs) {
  const a = scAjouter(scAjouter({}, aEns), aBuffs);
  const kings = 1 + (a.stats_pct || 0) / 100;
  const int = (B.intNu + (a.int || 0)) * kings, spi = (B.spiNu + (a.esp || 0)) * kings;
  // effets à l'utilisation, en moyenne : lancés dès qu'ils sont prêts (n fois sur le combat), part du combat couverte
  const usN = (u) => 1 + Math.floor(Math.max(0, r.duree - 1) / u.cd);
  const usCouv = (u, d) => Math.min(r.duree, usN(u) * (d || 0)) / r.duree;
  let hitUse = 0, critUse = 0;
  for (const u of aEns?._usages || []) {
    hitUse += (u.toucher || 0) * usCouv(u, u.d);
    critUse += (u.crit || 0) * usCouv(u, u.d) + (u.apres?.int || 0) * kings / MAGE60.intParCrit * usCouv(u, u.apres?.d);
  }
  const hit = B.hitNu + (a.toucher || 0) / B.parToucher + (a.toucher_sorts_pct || 0) + hitUse;
  const toucher = Math.min(1, (100 - MAGE60.toucherMax + hit) / 100);
  // déclenchements (Grand Sorcerer...) : par sort qui touche (chance connue) ou par minute ; le buff dure d s et se
  // renouvelle, part du combat couverte = 1 - e^(-fréquence × d) ; le mana rendu s'ajoute à chaque déclenchement
  const rot = scRotation(B, r, toucher);
  let spProc = 0, manaProc = 0;
  for (const pr of aEns?._procs || []) {
    const freq = (r.incant / 100) * (pr.ch ? (pr.ch / 100) * toucher * rot.sorts : (pr.ppm || 1.5) / 60);
    const couvert = 1 - Math.exp(-freq * (pr.d || 0));
    spProc += couvert * ((pr.st?.puiss_sorts || 0) + (pr.st?.deg_sorts || 0) + (pr.st?.deg_givre || 0));
    manaProc += freq * r.duree * (pr.mana || 0);
  }
  let spUse = 0, manaUse = 0;
  const esp0 = scEspritRegen(B, spi);
  for (const u of aEns?._usages || []) {
    const n = usN(u);
    spUse += (u.sp || 0) * usCouv(u, u.d);
    manaUse += n * ((u.mana || 0) + (u.manaSec || 0) * Math.min(u.d || 0, r.duree) + (u.cout || 0) * (u.d || 0) * (rot.sorts - rot.am) * (r.incant / 100));
    if (u.esp) manaUse += (scEspritRegen(B, spi + u.esp * kings) - esp0) * usCouv(u, u.d) * r.duree * 0.5;
  }
  // armes à dégâts déclenchés : par sort qui touche, taux par minute rapporté au temps d'incantation (au moins 1,5 s)
  let armesSec = 0;
  for (const x of aEns?._procsDeg || []) {
    const parSec = rot.sorts * toucher * x.ppm * Math.max(1.5, B.cast) / 60;   // par seconde passée à lancer
    armesSec += parSec * (x.deg || 0);
    manaProc += parSec * r.duree * (r.incant / 100) * (x.mana || 0);
  }
  const sp = B.spNu + (a.puiss_sorts || 0) + (a.deg_sorts || 0) + (a.deg_givre || 0) + spProc + spUse;
  const crit = B.critNu + (a.crit || 0) / B.parCrit + (a.crit_sorts_pct || 0) + int / MAGE60.intParCrit + critUse;
  const mana = B.manaNu + int * MAGE60.manaParInt + (a.mana || 0);
  const T = r.duree;
  const esprit = scEspritRegen(B, spi);
  const f = Math.min(1, B.medit / 100 + (r.armure ? 0.5 : 0));
  const regen = esprit * f + (a.mp5 || 0) / 5;
  const evocT = r.evoc && B.evoc ? scEvocDuree(B) : 0;
  const reserve = mana + regen * T + manaProc + manaUse + scManaConso(r, B, T) + (evocT ? scEvocMana(B, esprit, (a.mp5 || 0) / 5) : 0) + (r.innervate ? esprit * (5 - f) * 20 : 0);
  const tCast = scTempsCast(B, r);
  // dégâts par seconde de rotation, sort par sort
  const R = B.rot, P = Math.max(0, sp);
  const c = Math.min(1, Math.max(0, crit / 100)), cG = Math.min(1, c + R.shatter / 100);
  const ib = r.ib && R.ib ? 1.15 * (1 + 0.05 * Math.min(100, Math.max(0, r.bouclier ?? 100)) / 100) : 1;
  // pénétration : bonus moyen de chaque coup (scChancesPenetration, simc_moteur.js)
  const pen = scChancesPenetration(a.penetration || 0).reduce((x, c, k) => x + c * 0.1 * k, 1);
  const givre = (1 + (a.deg_pct || 0) / 100) * ib * pen;
  const fb = (B.base + B.coef * P) * givre, il = (R.ilMoy + SC_IL_COEF * P) * 4 * givre, am = (R.amMoy + 0.286 * P) * pen;
  const coc = (R.cocMoy + (0.129 + 5 * 0.07) * P) * (1 + R.icoc / 100) * (1 + 5 * 0.2) * givre;
  // un sort : dégâts moyens (toucher et critique compris) et leur variance, dans l'ordre de SC_CPT
  const moy = (D, cc, m) => D * toucher * (1 + cc * (m - 1));
  const vari = (D, cc, m) => D * D * toucher * (1 + cc * (m * m - 1)) - moy(D, cc, m) ** 2;
  const sorts = [[fb, c, B.mult], [fb, cG, B.mult], [il, cG, B.mult], [coc, c, B.mult], [coc, cG, B.mult], [am, c, 1.5]];
  const E = [...sorts.map(([D, cc, m], j) => moy(D, cc, m) * (j === 5 ? 5 : 1)), 0];
  const V = [...sorts.map(([D, cc, m], j) => vari(D, cc, m) * (j === 5 ? 5 : 1)), 0];
  const part = { fb: rot.fbN * E[0] + rot.fbG * E[1], il: rot.il * E[2], coc: rot.cocN * E[3] + rot.cocG * E[4], am: rot.am * E[5] };
  const parSec = part.fb + part.il + part.coc + part.am + armesSec * toucher * (1 + c * 0.5) * pen;
  const manaSec = rot.fb * B.cout + rot.il * R.ilCout + rot.coc * R.cocCout + rot.ib * R.ibCout;
  const tUtile = Math.min(tCast, manaSec > 0 ? reserve / manaSec : Infinity);
  const gele = rot.sorts > 0 ? (rot.fbG + rot.il + rot.cocG) / rot.sorts : 0;
  return { dg: tUtile * parSec, n: tUtile * rot.sorts, tCast, sp, hit, crit, int, spi, mana, regen, reserve, gele, rot,
    unite: { E, V, k: tCast > 0 ? tUtile / tCast : 0 },
    part: Object.fromEntries(Object.entries(part).map(([k, v]) => [k, parSec > 0 ? v / parSec : 0])),
    manque: manaSec * tCast > reserve };
}

// ---------------------------------------------------------------- moteur de combat (simc_moteur.js)
// paramètres numériques d'un ensemble pour le moteur : les mêmes stats que scDegats
// effet à l'utilisation en nombres pour le moteur : critique et toucher en fraction, Esprit en mana par seconde (même
// formule que l'Esprit porté), Intelligence en critique et en mana maximum (contrecoup de Mindtap)
function scUsageMoteur(u, B, kings, spi, esprit, sansApres) {
  const int = (u.int || 0) * kings;
  const o = { sp: u.sp || 0, cout: u.cout || 0, mana: u.mana || 0, manaSec: u.manaSec || 0, d: u.d || 0, cd: u.cd,
    crit: (u.crit || 0) / 100 + int / MAGE60.intParCrit / 100, toucher: (u.toucher || 0) / 100,
    regen: u.esp ? scEspritRegen(B, spi + u.esp * kings) - esprit : 0, maxi: int * MAGE60.manaParInt };
  if (u.apres && !sansApres) o.apres = { ...scUsageMoteur(u.apres, B, kings, spi, esprit, true), d: u.apres.d };
  return o;
}
function scParams(B, r, aEns, aBuffs) {
  const a = scAjouter(scAjouter({}, aEns), aBuffs);
  const kings = 1 + (a.stats_pct || 0) / 100;
  const int = (B.intNu + (a.int || 0)) * kings, spi = (B.spiNu + (a.esp || 0)) * kings;
  const hit = B.hitNu + (a.toucher || 0) / B.parToucher + (a.toucher_sorts_pct || 0);
  const sp = B.spNu + (a.puiss_sorts || 0) + (a.deg_sorts || 0) + (a.deg_givre || 0);
  const crit = B.critNu + (a.crit || 0) / B.parCrit + (a.crit_sorts_pct || 0) + int / MAGE60.intParCrit;
  const mana = B.manaNu + int * MAGE60.manaParInt + (a.mana || 0);
  const esprit = scEspritRegen(B, spi), mp5s = (a.mp5 || 0) / 5;
  const part = Math.min(1, B.medit / 100 + (r.armure ? 0.5 : 0));
  const R = B.rot;
  const ib = !!r.ib && R.ib;
  const procs = (aEns?._procs || []).map((pr) => ({ ch: pr.ch ? pr.ch / 100 : 0, ppm: pr.ch ? 0 : pr.ppm || 1.5, d: pr.d || 0,
    sp: (pr.st?.puiss_sorts || 0) + (pr.st?.deg_sorts || 0) + (pr.st?.deg_givre || 0), mana: pr.mana || 0 }));
  const gemmes = r.gemmes ? SC.donnees.conso.filter((c) => c.g === "gemme" && c.nr <= 60).map((c) => c.mana).sort((x, y) => y - x) : [];
  const gemCd = Math.max(120000, ...SC.donnees.conso.filter((c) => c.g === "gemme").map((c) => c.cd || 0)) / 1000;
  const pot = SC.donnees.conso.find((c) => c.id === +r.potion);
  const evoc = r.evoc && B.evoc;
  return {
    T: r.duree, pause: 100 / Math.max(10, Math.min(100, r.incant || 100)) - 1, cast: B.cast,
    sp: Math.max(0, sp), crit: Math.min(1, Math.max(0, crit / 100)), toucher: Math.min(1, Math.max(0, (100 - MAGE60.toucherMax + hit) / 100)),
    shatter: R.shatter / 100, mult: B.mult,
    fb: { base: B.base, coef: B.coef, cout: B.cout },
    il: R.il ? { moy: R.ilMoy, coef: SC_IL_COEF, cout: R.ilCout } : null,
    coc: r.coc ? { moy: R.cocMoy, coef: 0.129, amel: 1 + R.icoc / 100, cout: R.cocCout } : null,
    ib: ib ? { cout: R.ibCout } : null, frigid: ib ? 1.15 : 1,
    givre: (1 + (a.deg_pct || 0) / 100) * (ib ? 1 + 0.05 * Math.min(100, Math.max(0, r.bouclier ?? 100)) / 100 : 1),
    am: { moy: R.amMoy, coef: 0.286 }, arcanes: 1, mb: R.mb / 100, wc: R.wc / 100, fofCh: R.fofCh, fofP: (R.fofP || 0) / 100,
    coldSnap: !!R.cs && !!r.coc,
    manaMax: mana, esprit, part, mp5s, gemmes, gemCd, potion: pot ? pot.mana : 0, potCd: (pot?.cd || 120000) / 1000,
    evocDur: evoc ? scEvocDuree(B) : 0, evocMult: B.evoc === 12051 ? 16 : 1, evocPlus: B.evoc === 12051 ? 0 : 120,
    innervate: !!r.innervate, procs, usages: (aEns?._usages || []).map((u) => scUsageMoteur(u, B, kings, spi, esprit)),
    procsDeg: (aEns?._procsDeg || []).map((x) => ({ ppm: x.ppm, deg: x.deg || 0, mana: x.mana || 0 })),
    penChances: scChancesPenetration(a.penetration || 0),
    aff: { sp, crit, hit, int, spi, mana, regen: esprit * part + mp5s, pen: a.penetration || 0 },
  };
}
// fils de calcul : le moteur tourne à côté de la page, sur plusieurs cœurs
const SC_FILS = { pool: null };
function scFils() {
  if (SC_FILS.pool) return SC_FILS.pool;
  SC_FILS.pool = [];
  try {
    const n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
    for (let i = 0; i < n; i++) SC_FILS.pool.push(new Worker(`simc_moteur.js?v=${SC_MOTEUR_V}`));
  } catch { SC_FILS.pool = []; }
  return SC_FILS.pool;
}
const SC_MOTEUR_V = "20261211a";
// joue chaque jeu de paramètres sur N combats (les mêmes combats pour tous) ; progres(faits, total)
async function scSimuler(liste, N, progres) {
  const res = new Array(liste.length);
  if (!liste.length) return res;
  const pool = scFils();
  if (!pool.length) {
    for (let j = 0; j < liste.length; j++) {
      res[j] = scMoteur(liste[j], 0, N);
      progres?.(j + 1, liste.length);
      if (j % 3 === 2) await new Promise((ok) => setTimeout(ok, 0));
    }
    return res;
  }
  // un travail = un ensemble sur ses N combats
  let suivant = 0, faits = 0;
  await new Promise((ok, ko) => {
    const lancer = (w) => {
      if (suivant >= liste.length) return;
      const j = suivant++;
      w.onmessage = (e) => {
        res[j] = { dps: e.data.dps, tot: e.data.tot };
        faits++;
        progres?.(faits, liste.length);
        if (faits === liste.length) ok(); else lancer(w);
      };
      w.onerror = (e) => { SC_FILS.pool = null; ko(e); };
      w.postMessage({ id: j, p: liste[j], debut: 0, fin: N });
    };
    pool.forEach(lancer);
  });
  return res;
}
// moyenne d'une série de combats et sa marge d'erreur à 95 %
function scMoyenne(a) {
  let s = 0, s2 = 0;
  for (let i = 0; i < a.length; i++) { s += a[i]; s2 += a[i] * a[i]; }
  const m = s / a.length, v = Math.max(0, s2 / a.length - m * m);
  return { m, err: a.length > 1 ? 1.96 * Math.sqrt(v / (a.length - 1)) : 0 };
}
// gain de y sur x, combat par combat (mêmes combats) : écart relatif et sa marge d'erreur à 95 %
function scEcart(x, y) {
  let s = 0, s2 = 0, s0 = 0;
  for (let i = 0; i < x.length; i++) { const d = y[i] - x[i]; s += d; s2 += d * d; s0 += x[i]; }
  const n = x.length, m0 = s0 / n, md = s / n, v = Math.max(0, s2 / n - md * md);
  return { g: m0 > 0 ? md / m0 : 0, err: m0 > 0 && n > 1 ? 1.96 * Math.sqrt(v / (n - 1)) / m0 : 0 };
}
// résultat d'un ensemble pour l'affichage (mêmes champs que scDegats : dg = dégâts sur la durée réglée)
function scResultat(p, x) {
  const { m, err } = scMoyenne(x.dps), t = x.tot;
  const somme = t.fb + t.il + t.coc + t.am + (t.armes || 0);
  return { ...p.aff, dps: m, err, dg: m * p.T, sim: x,
    part: { fb: somme ? t.fb / somme : 0, il: somme ? t.il / somme : 0, coc: somme ? t.coc / somme : 0, am: somme ? t.am / somme : 0, armes: somme ? (t.armes || 0) / somme : 0 },
    gele: t.sorts ? t.geles / t.sorts : 0, oom: t.oom / t.n, evoc: t.evoc / t.n, gemmes: t.gemmes / t.n, potions: t.potions / t.n,
    manque: t.oom / t.n > 2 };   // plus de 2 s par combat à attendre le mana
}

// ---------------------------------------------------------------- candidats
function scCandidats(c, r) {
  const faites = c.faites || new Set();
  const camp = c.s?.faction === "Alliance" ? 1 : c.s?.faction === "Horde" ? 2 : 0;
  // quête : pas déjà faite, pour un mage, de ton camp ; une quête de raid suit la case de son raid
  const questeOk = (x) => !faites.has(x.q) && !(x.cl && !(x.cl & 128)) && !(camp && x.side && x.side !== 3 && x.side !== camp)
    && (x.raid ? scRaidOk(r, x.raid) : r.src.quete) && repOk(x.rq);
  // quête qui demande une réputation : atteinte, ou faction déjà rencontrée et case Réputation cochée
  function repOk(rq) {
    if (!rq) return true;
    const rep = (c.s?.reps || []).find((z) => z.id === rq[0]);
    if (!rep) return false;
    return rep.v >= rq[1] || r.src.rep;
  }
  const parSlot = {};
  for (const [ids, o] of Object.entries(SC.donnees.objets)) {
    const id = +ids;
    const srcs = (o.src || []).filter((x) => x.t === "raid" ? scRaidOk(r, x.i) : x.t === "quete" ? questeOk(x)
      : x.t === "donjon" ? r.src.donjon && scDonjonOk(r, x.i) : r.src[x.t] && !(camp && x.side && x.side !== 3 && x.side !== camp));
    if (!srcs.length || (o.nr || 0) > 60 || (o.pvp && !r.src.jcj)) continue;   // o.pvp : demande un rang JcJ, seulement avec l'option JcJ
    for (const slot of EMPLACEMENTS[o.inv] || []) (parSlot[slot] ??= []).push({ id, o, srcs });
  }
  return parSlot;
}
// noms des objets, consommables, buffs et pierres d'enchantement dans la langue choisie : français d'après
// data/base/noms_fr.json (base/noms_fr.py, Wowhead Classic), sinon l'anglais d'origine (gardé dans nEn / srcEn)
function scNomsLangue() {
  const d = SC.donnees, fr = SC.nomsFr || { item: {}, spell: {} };
  if (!d) return;
  const poser = (x, genre, id) => { x.nEn ??= x.n; x.n = (LANGUE === "fr" && fr[genre]?.[id]) || x.nEn; };
  for (const [id, o] of Object.entries(d.objets)) poser(o, "item", id);
  for (const c of d.conso) poser(c, "item", c.id);
  for (const b of [...d.buffs, ...(d.debuffs || [])]) poser(b, "spell", b.lien || b.sp);
  for (const e of d.enchants) if (e.obj && e.src) { e.srcEn ??= e.src; e.src = (LANGUE === "fr" && fr.item?.[e.obj]) || e.srcEn; }
}
const SC_METIERS_FR = { Alchemy: "Alchimie", Blacksmithing: "Forge", Cooking: "Cuisine", Enchanting: "Enchantement",
  Engineering: "Ingénierie", "First Aid": "Secourisme", Fishing: "Pêche", Herbalism: "Herboristerie",
  Leatherworking: "Travail du cuir", Mining: "Minage", Skinning: "Dépeçage", Tailoring: "Couture" };
// noms français des sets (table ItemSet du jeu, base\sets_fr.py)
let SC_SETS_FR = {};
fetch("data/base/sets_fr.json", { cache: "no-cache" }).then((r) => r.json()).then((j) => { SC_SETS_FR = j || {}; }).catch(() => {});
// suite de quêtes de l'onglet Accès qui contient chaque quête (clé, accès, raid, set de donjon, classe, donjon)
let SC_QUETE_ATT = null;
function scSuiteDe(q) {
  if (!SC_QUETE_ATT && typeof ATT !== "undefined" && ATT?.att) {
    SC_QUETE_ATT = {};
    for (const a of ATT.att) for (const e of a.et) if (["q", "prendre", "rendre"].includes(e.k)) SC_QUETE_ATT[e.v] ??= a;
  }
  return SC_QUETE_ATT?.[q] || null;
}
// à quoi sert une quête source : JcJ, pièce de set, classe, métier, raid, événement, suite de l'onglet Accès ;
// sinon la zone où elle commence
function scButQuete(x) {
  const l = [];
  if (x.pvp) l.push(L("quête JcJ", "PvP quest"));
  if (x.set) l.push(L(`pièce du set « ${SC_SETS_FR[x.set] || x.set} »`, `${x.set} set piece`));
  if (x.cl) {
    const cls = Object.entries(CLASSE_BIT).filter(([, b]) => x.cl & b).map(([k]) => CLASSE_NOM[k] ? L(...CLASSE_NOM[k]) : k);
    if (cls.length && cls.length < 9) l.push(L(`quête de classe ${cls.join(" ou ")}`, `${cls.join(" or ")} class quest`));
  }
  if (x.met) l.push(L(`quête de métier ${String(METIER[x.met] || x.met).toLowerCase()}`, `${METIER[x.met] || x.met} quest`));
  if (x.raid) l.push(L(`quête du raid ${lieu(x.raid)}`, `${lieu(x.raid)} raid quest`));
  if (x.evt) l.push(L("quête d'événement", "event quest"));
  const a = scSuiteDe(x.q);
  if (a && !(a.cat === "classe" && x.cl)) {
    if (a.cat === "donjons") l.push(L(`quête du donjon ${atNomDj(a.dj) || atTitre(a)}`, `${atNomDj(a.dj) || atTitre(a)} dungeon quest`));
    else l.push(atTitre(a));
  }
  if (!l.length) {
    const cle = (D.donneurDe?.[x.q] || [])[0], g = cle && D.donneurs[cle], z = g && lieuDe(g.pts);
    if (z?.nom) l.push(L(`quête de ${z.nom}`, `${z.nom} quest`));
  }
  return l;
}
function scSourceTexte(x, s) {
  const pct = (p) => p ? ` ${(p / 100).toLocaleString(LOCALE, { maximumFractionDigits: p < 100 ? 2 : 1 })} %` : "";
  if (x.t === "donjon" || x.t === "raid" || x.t === "monde") return `${esc(x.tk && x.i === "Forever raids" ? L("Raids de Forever", "Forever raids") : scNomRaid(x.i))}${x.m ? L(" : ", ", ") + esc(pnjFr(x.m)) : ""}${pct(x.p)}`
    + (x.tk ? (x.i === "Forever raids"
      ? L(" (jeton, son boss pas encore connu ; à échanger chez Loren Ravenlock, mont Hyjal)", " (token, its boss not known yet; redeemed at Loren Ravenlock, Mount Hyjal)")
      : L(" (lâche le jeton, à échanger chez Loren Ravenlock, mont Hyjal)", " (drops the token, redeemed at Loren Ravenlock, Mount Hyjal)")) : "")
    // pièce T0.5 : le boss lâche la pièce T0 du même emplacement, à donner à Mokvar (Orgrimmar) ou Deliana (Forgefer)
    + (x.ech ? L(` (lâche « ${esc((LANGUE === "fr" && SC.nomsFr?.item?.[x.ech[0]]) || x.ech[1])} », à échanger chez ${(x.chez || []).map((n) => esc(pnjFr(n))).join(" ou ")})`,
      ` (drops "${esc(x.ech[1])}", traded at ${(x.chez || []).map(esc).join(" or ")})`) : "");
  if (x.t === "quete") {
    const but = scButQuete(x);
    let t = `${L("Quête", "Quest")} « ${esc((LANGUE === "fr" && QUETES_FR[x.q]?.[0]) || x.n)} »${but.length ? ` <span class="sc-but">(${but.map(esc).join(", ")})</span>` : ""}`;
    if (x.rq) {
      const rep = (s.reps || []).find((z) => z.id === x.rq[0]);
      const pal = [[42000, 7], [21000, 6], [9000, 5], [3000, 4], [0, 3]].find(([v]) => x.rq[1] >= v)?.[1] ?? 3;
      t += ` (${esc(scFaction(x.rq[0], rep))} ${SC_REP[pal]}${rep && rep.v >= x.rq[1] ? " ✓" : ""})`;
    }
    return t;
  }
  if (x.t === "metier") return `${esc(L(SC_METIERS_FR[x.met] || x.met, x.met))} ${x.rang || ""}`
    + (x.mr ? L(` (matériaux de raid : ${esc(x.mr.join(", "))}, hôtel des ventes)`, ` (raid materials: ${esc(x.mr.join(", "))}, auction house)`) : "");
  if (x.t === "vendeur") return `${L("Vendeur", "Vendor")}${x.pnj?.length ? " " + x.pnj.map((n) => esc(pnjFr(n))).join(", ") : ""}`;
  if (x.t === "porte") return L("Déjà sur toi", "Already yours");
  if (x.t === "rep") {
    const rep = (s.reps || []).find((z) => z.id === x.f);
    const ok = rep && rep.r >= x.r + 1;
    return `${L("Réputation", "Reputation")} ${esc(scFaction(x.f, rep))} ${SC_REP[x.r] || ""}${rep ? ok ? " ✓" : ` (${L("tu es", "you are")} ${SC_REP[rep.r - 1] || "?"})` : ""}`;
  }
  return x.t;
}

// ---------------------------------------------------------------- optimiseur
// même objet (ou plusieurs versions du même nom, comme les Signet Ring of the Bronze Dragonflight) : un seul porté
function memeObjet(a, b) { return !!a && (a === b || scObjet(a)?.n === scObjet(b)?.n); }
function scOptimiser(B, r, depart, parSlot, aBuffs) {
  const deuxMains = (id) => scObjet(id)?.inv === 17;
  const score = (ens) => scDegats(B, r, scStatsEnsemble(ens), aBuffs).dg;
  const enchantsDe = (o) => SC.donnees.enchants.filter((e) => scEnchantVa(e, o));
  const cacheEnch = new Map();
  // meilleur enchantement de l'emplacement, le reste de l'ensemble fixé
  const meilleurEnch = (ens, slot) => {
    const x = ens[slot];
    if (!x?.id) return 0;
    const o = scObjet(x.id);
    let liste = cacheEnch.get(x.id);
    if (!liste) cacheEnch.set(x.id, liste = enchantsDe(o));
    let best = 0, bs = score({ ...ens, [slot]: { id: x.id, e: 0 } });
    for (const e of liste) {
      const v = score({ ...ens, [slot]: { id: x.id, e: e.id } });
      if (v > bs + 1e-9) { bs = v; best = e.id; }
    }
    return best;
  };
  const poser = (ens, slot, id) => {
    const n = { ...ens, [slot]: { id, e: 0 } };
    if (slot === 16 && deuxMains(id)) n[17] = null;
    if (slot === 17 && deuxMains(n[16]?.id)) n[16] = null;
    n[slot].e = meilleurEnch(n, slot);
    return n;
  };
  // complète une main vide (arme à une main sans main gauche, ou l'inverse) avec la meilleure option
  const completer = (ens) => {
    for (const slot of [16, 17]) {
      if (ens[slot]?.id || (slot === 17 && deuxMains(ens[16]?.id))) continue;
      let best = ens, bs = score(ens);
      for (const cd of parSlot[slot] || []) {
        if (slot === 16 && deuxMains(cd.id)) continue;
        const n = poser(ens, slot, cd.id);
        const v = score(n);
        if (v > bs) { bs = v; best = n; }
      }
      ens = best;
    }
    return ens;
  };
  const AUTRE = { 11: 12, 12: 11, 13: 14, 14: 13 };
  // meilleur enchantement de chaque pièce, le reste de l'ensemble posé
  const enchanter = (ens) => {
    let n = { ...ens };
    for (const slot of SC_SLOTS) if (n[slot]?.id) n = { ...n, [slot]: { ...n[slot], e: meilleurEnch(n, slot) } };
    return n;
  };
  // ensembles complets rencontrés, pour les finalistes que le moteur départagera
  const vus = new Map();
  const noter = (ens, sc) => { const k = scCleEns(ens); if (!vus.has(k) || vus.get(k).sc < sc) vus.set(k, { ens, sc }); };
  // ascension : une pièce à la fois, tant qu'un changement fait mieux
  const monter = (ens) => {
    let cur = ens, sc = score(cur);
    noter(cur, sc);
    for (let passe = 0; passe < 10; passe++) {
      let mieux = false;
      for (const slot of SC_SLOTS) {
        const autre = AUTRE[slot];
        for (const cd of parSlot[slot] || []) {
          if (cur[slot]?.id === cd.id || (autre && memeObjet(cur[autre]?.id, cd.id))) continue;
          const n = completer(poser(cur, slot, cd.id));
          const v = score(n);
          if (v > sc * (1 + 1e-7)) { sc = v; cur = n; mieux = true; noter(cur, sc); }
        }
      }
      if (!mieux) break;
    }
    return { ens: cur, sc };
  };
  // remplit les emplacements vides un par un avec la meilleure pièce, ce qui est déjà posé compris
  const remplir = (base) => {
    let cur = { ...base };
    for (const slot of SC_SLOTS) {
      if (cur[slot]?.id || (slot === 17 && deuxMains(cur[16]?.id))) continue;
      const autre = AUTRE[slot];
      let best = cur, bs = score(cur);
      for (const cd of parSlot[slot] || []) {
        if (autre && memeObjet(cur[autre]?.id, cd.id)) continue;
        const n = poser(cur, slot, cd.id);
        const v = score(n);
        if (v > bs) { bs = v; best = n; }
      }
      cur = best;
    }
    return completer(cur);
  };
  // Le meilleur ensemble ne dépend pas de ce que tu portes : plusieurs départs (un ensemble construit à vide, ton
  // équipement, chaque set à bonus de stats avec les pièces disponibles), chacun amélioré pièce par pièce, et le
  // meilleur gardé. Tes pièces portées sont des candidates comme les autres.
  const vide = {};
  for (const slot of SC_SLOTS) vide[slot] = null;
  const departs = [remplir(vide), enchanter({ ...depart })];
  const ouEst = new Map();
  for (const slot of SC_SLOTS) for (const cd of parSlot[slot] || []) {
    if (!ouEst.has(cd.id)) ouEst.set(cd.id, []);
    ouEst.get(cd.id).push(slot);
  }
  const departsSets = [];
  for (const st of Object.values(SC.donnees.sets || {})) {
    if (!st.bonus.some(([, b]) => !scHorsDps(b))) continue;
    const dispo = st.items.filter((i) => ouEst.has(i));
    const seuilMin = Math.min(...st.bonus.filter(([, b]) => !scHorsDps(b)).map(([n]) => n));
    if (dispo.length < Math.max(2, seuilMin)) continue;
    let ens = { ...vide };
    for (const i of dispo) {
      const slot = ouEst.get(i).find((sl) => !ens[sl]?.id && !(AUTRE[sl] && memeObjet(ens[AUTRE[sl]]?.id, i)));
      if (slot) ens = poser(ens, slot, i);
    }
    departsSets.push(ens);
  }
  for (const ens of departsSets.slice(0, 12)) departs.push(remplir(ens));
  let meilleur = null;
  for (const d of departs) {
    const m = monter(d);
    if (!meilleur || m.sc > meilleur.sc) meilleur = m;
  }
  // paires : deux pièces changées ensemble (ce que l'ascension une par une ne voit pas, par exemple deux pièces
  // de toucher qui ne valent le coup qu'ensemble), parmi les 5 meilleures de chaque emplacement
  let { ens: cur, sc } = meilleur;
  for (let tour = 0; tour < 4; tour++) {
    const top = {};
    for (const slot of SC_SLOTS) {
      const autre = AUTRE[slot], l = [];
      for (const cd of parSlot[slot] || []) {
        if (cur[slot]?.id === cd.id || (autre && memeObjet(cur[autre]?.id, cd.id))) continue;
        const n = poser(cur, slot, cd.id);
        l.push({ v: score(n), id: cd.id, e: n[slot].e });
      }
      top[slot] = l.sort((a, b) => b.v - a.v).slice(0, 5);
    }
    let mieux = null, ms = sc * (1 + 1e-7);
    for (let i = 0; i < SC_SLOTS.length; i++) for (let j = i + 1; j < SC_SLOTS.length; j++) {
      const si = SC_SLOTS[i], sj = SC_SLOTS[j];
      for (const a of top[si]) for (const b of top[sj]) {
        if (memeObjet(a.id, b.id)) continue;
        if (AUTRE[si] === sj || AUTRE[sj] === si) { /* les deux anneaux ou les deux bijoux : déjà distincts */ }
        else if ((AUTRE[sj] && memeObjet(cur[AUTRE[sj]]?.id, b.id)) || (AUTRE[si] && memeObjet(cur[AUTRE[si]]?.id, a.id))) continue;
        if (si === 16 && sj === 17 && deuxMains(a.id)) continue;
        // même règle que poser : une arme à deux mains enlève la main gauche, une main gauche enlève l'arme à deux mains
        const poserBrut = (e, sl, x) => {
          const m = { ...e, [sl]: x };
          if (sl === 16 && deuxMains(x.id)) m[17] = null;
          if (sl === 17 && deuxMains(m[16]?.id)) m[16] = null;
          return m;
        };
        const n = poserBrut(poserBrut(cur, si, { id: a.id, e: a.e }), sj, { id: b.id, e: b.e });
        const v = score(n);
        if (v > ms) { ms = v; mieux = n; }
      }
    }
    if (!mieux) break;
    ({ ens: cur, sc } = monter(enchanter(completer(mieux))));
  }
  // une pièce à la place de celle portée, en gardant l'enchantement porté s'il peut aller dessus : le gain est celui
  // de la pièce, pas celui d'un enchantement que tu pourrais aussi mettre sur ta pièce actuelle
  const poserGarde = (ens, slot, id) => {
    const o = scObjet(id), e0 = ens[slot]?.e || 0;
    const n = { ...ens, [slot]: { id, e: e0 && SC.donnees.enchants.some((x) => x.id === e0 && scEnchantVa(x, o)) ? e0 : 0 } };
    if (slot === 16 && deuxMains(id)) n[17] = null;
    if (slot === 17 && deuxMains(n[16]?.id)) n[16] = null;
    return n;
  };
  noter(cur, sc);
  const finalistes = [...vus.values()].sort((a, b) => b.sc - a.sc).slice(0, 12).map((x) => x.ens);
  return { ens: cur, score: sc, poser, poserGarde, completer, meilleurEnch, score_: score, finalistes, AUTRE };
}
function scCleEns(ens) { return SC_SLOTS.map((sl) => ens[sl]?.id ? `${ens[sl].id}:${ens[sl].e || 0}` : "-").join(","); }

// ---------------------------------------------------------------- calcul (bouton « Lancer la simulation »)
async function scCalculer(c, r, progres = () => {}) {
  const s = c.s;
  const B = scBase(s);
  const aBuffs = scStatsBuffs(r);
  const parSlot = scCandidats(c, r);
  const depart = {};
  for (const slot of SC_SLOTS) depart[slot] = B.porte[slot] ? { ...B.porte[slot] } : null;
  // tes pièces portées sont toujours candidates (tu les as déjà), dans chaque emplacement où elles vont
  for (const slot of SC_SLOTS) {
    const id = depart[slot]?.id, o = id && scObjet(id);
    if (!o) continue;
    for (const sl of EMPLACEMENTS[o.inv] || [slot]) {
      if (!SC_SLOTS.includes(sl) || (parSlot[sl] ||= []).some((cd) => cd.id === id)) continue;
      parSlot[sl].push({ id, o, srcs: [{ t: "porte" }] });
    }
  }
  const N = scIterations(r);
  progres(L("Recherche des ensembles", "Searching sets"), 0, 1);
  await new Promise((ok) => setTimeout(ok, 20));
  // 1. recherche avec le modèle rapide : les meilleurs ensembles distincts, les pièces et enchantements à essayer
  const opt = scOptimiser(B, r, depart, parSlot, aBuffs);
  const sur = opt.score_, AUTRE = opt.AUTRE;
  // travaux du moteur : un ensemble (ou ton ensemble plus quelques stats) par travail, sans doublon
  const travaux = [], index = new Map();
  const ajouter = (ens, aMod) => {
    const k = scCleEns(ens) + (aMod ? JSON.stringify(aMod) : "");
    if (index.has(k)) return index.get(k);
    const a = scStatsEnsemble(ens);
    if (aMod) scAjouter(a, aMod);
    travaux.push(scParams(B, r, a, aBuffs));
    index.set(k, travaux.length - 1);
    return travaux.length - 1;
  };
  const j0 = ajouter(depart);
  const jFin = opt.finalistes.map((e) => ajouter(e));
  // pièces de chaque emplacement à la place de la tienne (ton enchantement gardé s'il va dessus) : les 8 meilleures
  const essaisSur = {};
  for (const slot of SC_SLOTS) {
    const x = depart[slot], autre = AUTRE[slot], vusI = new Set(), l = [];
    for (const cd of parSlot[slot] || []) {
      if (vusI.has(cd.id) || cd.id === x?.id || (autre && memeObjet(depart[autre]?.id, cd.id))) continue;
      vusI.add(cd.id);
      const n = opt.completer(opt.poserGarde(depart, slot, cd.id));
      l.push({ id: cd.id, srcs: cd.srcs, n, v: sur(n) });
    }
    essaisSur[slot] = l.sort((a, b) => b.v - a.v).slice(0, 8).map((e) => ({ ...e, j: ajouter(e.n) }));
  }
  // enchantements de chaque pièce portée : les 6 meilleurs
  const enchSur = {};
  for (const slot of SC_SLOTS) {
    const x = depart[slot], o = x && scObjet(x.id);
    if (!o) continue;
    const vusE = new Set(), l = [];
    for (const e of SC.donnees.enchants) {
      if (vusE.has(e.id) || !scEnchantVa(e, o)) continue;
      vusE.add(e.id);
      const n = { ...depart, [slot]: { id: x.id, e: e.id } };
      l.push({ id: e.id, n, v: sur(n) });
    }
    enchSur[slot] = l.sort((a, b) => b.v - a.v).slice(0, 6).map((e) => ({ ...e, j: ajouter(e.n) }));
  }
  // tableau : chaque objet des sources cochées à la place de ta pièce, dans son meilleur emplacement ; un anneau ou un
  // bijou à la place de chacune de tes deux pièces (deux gains)
  const tableSur = new Map();
  const idsT = new Set();
  for (const l of Object.values(parSlot)) for (const cd of l) idsT.add(cd.id);
  for (const id of idsT) {
    const o = scObjet(id);
    if (!o) continue;
    let best = null, porteIci = false;
    const parS = {};
    for (const slot of EMPLACEMENTS[o.inv] || []) {
      if (!SC_SLOTS.includes(slot)) continue;
      if (depart[slot]?.id === id) { porteIci = true; break; }
      const autre = AUTRE[slot];
      if (autre && memeObjet(depart[autre]?.id, id)) continue;
      const n = opt.completer(opt.poserGarde(depart, slot, id));
      const v = sur(n);
      parS[slot] = n;
      if (!best || v > best.v) best = { n, v, slot };
    }
    if (porteIci) tableSur.set(id, { porte: true });
    else if (best && AUTRE[best.slot]) tableSur.set(id, { slots: Object.fromEntries(Object.entries(parS).map(([sl, n]) => [sl, ajouter(n)])) });
    else if (best) tableSur.set(id, { slots: { [best.slot]: ajouter(best.n) } });
  }
  // valeur des stats autour de ton équipement, sur les mêmes combats (comme les « scale factors » de SimulationCraft)
  const POIDS = [["sp", { puiss_sorts: 40 }, 40], ["crit", { crit_sorts_pct: 1 }, 1], ["hit", { toucher_sorts_pct: 1 }, 1],
    ["int", { int: 40 }, 40], ["spi", { esp: 40 }, 40], ["mp5", { mp5: 10 }, 10]];
  const jPoids = POIDS.map(([, d]) => ajouter(depart, d));
  // échelle : le personnage sans aucune pièce, et ton équipement sans chacune de ses pièces (ce que chacune apporte)
  const jNu = ajouter(Object.fromEntries(SC_SLOTS.map((sl) => [sl, null])));
  const jSans = {};
  for (const slot of SC_SLOTS) if (depart[slot]?.id) jSans[slot] = ajouter({ ...depart, [slot]: null });

  // 2. le moteur joue tout ça sur les mêmes N combats
  const sims = [];
  const jouer = async (lib) => {
    const deb = sims.length;
    const r2 = await scSimuler(travaux.slice(deb), N, (f, n) => progres(lib, f, n));
    for (const x of r2) sims.push(x);
  };
  await jouer(L("Ensembles testés", "Sets tested"));   // chacun joué sur les N combats
  const moy = (j) => scMoyenne(sims[j].dps).m;
  // 3. meilleur ensemble : le meilleur finaliste d'après le moteur (ton ensemble compris), puis une pièce à la fois
  // parmi les 3 meilleures de chaque emplacement, gardée si le moteur la trouve meilleure, jusqu'à ce que rien ne change
  let bestJ = j0, bestEns = depart;
  jFin.forEach((j, i) => { if (moy(j) > moy(bestJ)) { bestJ = j; bestEns = opt.finalistes[i]; } });
  for (let tour = 0; tour < 4; tour++) {
    const essais = [];
    for (const slot of SC_SLOTS) {
      const autre = AUTRE[slot], l = [];
      for (const cd of parSlot[slot] || []) {
        if (bestEns[slot]?.id === cd.id || (autre && memeObjet(bestEns[autre]?.id, cd.id))) continue;
        const n = opt.completer(opt.poser(bestEns, slot, cd.id));
        l.push({ n, v: sur(n) });
      }
      for (const e of l.sort((a, b) => b.v - a.v).slice(0, 3)) essais.push({ n: e.n, j: ajouter(e.n) });
    }
    await jouer(L(`Affinage, passe ${tour + 1}`, `Refining, pass ${tour + 1}`));
    let mieux = null;
    for (const e of essais) if (moy(e.j) > moy(mieux ? mieux.j : bestJ)) mieux = e;
    if (!mieux) break;
    bestJ = mieux.j; bestEns = mieux.n;
  }
  const d0 = scResultat(travaux[j0], sims[j0]);
  const dOpt = scResultat(travaux[bestJ], sims[bestJ]);
  dOpt.gain = scEcart(sims[j0].dps, sims[bestJ].dps);
  const ecart = (j) => scEcart(sims[j0].dps, sims[j].dps);
  const parEmpl = {};
  for (const slot of SC_SLOTS) {
    const x = depart[slot];
    const res = { ench: 0, enchG: 0, essais: [], enchs: [] };
    for (const e of enchSur[slot] || []) res.enchs.push({ id: e.id, ...ecart(e.j) });
    if (x?.e && !res.enchs.some((e) => e.id === x.e)) res.enchs.push({ id: x.e, g: 0, err: 0 });
    res.enchs.sort((a, b) => b.g - a.g);
    const b = res.enchs[0];
    if (b && b.id !== x?.e && b.g > 0) { res.ench = b.id; res.enchG = b.g; }
    for (const e of essaisSur[slot] || []) {
      const { g, err } = ecart(e.j);
      if (g > 0.0001) res.essais.push({ id: e.id, srcs: e.srcs, g, err, e: e.n[slot]?.e || 0, oh: slot === 16 && e.n[17]?.id !== depart[17]?.id ? e.n[17]?.id : 0 });
    }
    res.essais.sort((a, b) => b.g - a.g);
    parEmpl[slot] = res;
  }
  for (const slot of SC_SLOTS) parEmpl[slot].essais = parEmpl[slot].essais.slice(0, 5);
  // gains du tableau : [emplacement, gain, marge] par emplacement essayé
  const gainsT = new Map();
  for (const [id, x] of tableSur) gainsT.set(id, x.porte ? [] : Object.entries(x.slots).map(([sl, j]) => [+sl, ecart(j).g, ecart(j).err]).sort((a, b) => a[0] - b[0]));
  const meilleurT = (id) => gainsT.get(id)?.reduce((m, x) => (!m || x[1] > m[1] ? x : m), null);
  const essayer = (id) => !gainsT.has(id) ? null : gainsT.get(id).length ? meilleurT(id)[1] : 0;
  const essayerErr = (id) => meilleurT(id)?.[2] ?? 0;
  const essayerDetail = (id) => gainsT.get(id) || [];
  // dps par point de chaque stat, rapporté à celui d'un point de puissance des sorts
  const parSp = ecart(jPoids[0]).g * d0.dps / 40;
  const poids = POIDS.map(([k, , q], i) => {
    const e = ecart(jPoids[i]);
    return { k, dps: e.g * d0.dps / q, v: parSp > 0 ? e.g * d0.dps / q / parSp : 0, err: parSp > 0 ? e.err * d0.dps / q / parSp : 0 };
  });
  const dNu = scResultat(travaux[jNu], sims[jNu]);
  // apport de chaque pièce portée, en dps : ton dps moins celui sans elle (marge de l'écart apparié)
  const apport = {};
  for (const [slot, j] of Object.entries(jSans)) {
    const e = scEcart(sims[j].dps, sims[j0].dps), sans = scMoyenne(sims[j].dps).m;
    apport[slot] = { dps: e.g * sans, err: e.err * sans, g: e.g, e: e.err };
  }
  const notes = [];
  if (B.fof === null) notes.push(L("Fingers of Frost appris mais sa chance n'a pas été lue : compté à 0.", "Fingers of Frost learned but its chance was not read: counted as 0."));
  if (!B.rot.traits) notes.push(L("Talents pas relevés : rotation réduite au Frostbolt. Tape /sc en jeu.", "Talents not read: rotation reduced to Frostbolt. Type /sc in game."));
  if (B.rot.devine.length) notes.push(L(`Rang pas encore relevé pour ${B.rot.devine.join(", ")} : le plus haut appris chez le maître est pris. Tape /sc en jeu.`, `Rank not read yet for ${B.rot.devine.join(", ")}: the highest trainer rank is used. Type /sc in game.`));
  if (r.evoc && B.evoc && B.evoc !== 12051) notes.push(L("Évocation de Forever (1303599) : 6 s de régénération entière plus Mana Surge à 10 mana toutes les 0,5 s (valeur du client, pas encore vérifiée en jeu).", "Forever Evocation (1303599): 6 s of full regen plus Mana Surge at 10 mana every 0.5 s (client value, not checked in game yet)."));
  if (B.buffsVus.length) notes.push(L(`Buffs présents au relevé, retirés de la base : ${B.buffsVus.map(esc).join(", ")}.`, `Buffs present at the reading, removed from the base: ${B.buffsVus.map(esc).join(", ")}.`));
  return { d0, dOpt, dNu, apport, depart, ens: bestEns, parEmpl, notes, essayer, essayerErr, essayerDetail, poids, N, nSims: travaux.length,
    sets: scSets(SC_SLOTS.map((sl) => bestEns[sl]?.id).filter(Boolean)).actifs };
}

// ---------------------------------------------------------------- vue « Simulation Craft » (à côté de Donjons)
// À gauche la fiche de personnage comme en jeu (touche C) : icônes des emplacements autour du modèle 3D du
// personnage équipé. À droite les réglages, le bouton et les résultats.
const SC_GAUCHE = [1, 2, 3, 15, 5, 4, 19, 9];
const SC_DROITE = [10, 6, 7, 8, 11, 12, 13, 14];
const SC_BAS = [16, 17, 18];
const SC_VIDE = { 1: "Head", 2: "Neck", 3: "Shoulder", 15: "Chest", 5: "Chest", 4: "Shirt", 19: "Tabard", 9: "Wrists",
  10: "Hands", 6: "Waist", 7: "Legs", 8: "Feet", 11: "Finger", 12: "Finger", 13: "Trinket", 14: "Trinket",
  16: "MainHand", 17: "SecondaryHand", 18: "Ranged" };
const SC_NOM4 = LX({ 4: "Chemise", 19: "Tabard" }, { 4: "Shirt", 19: "Tabard" });
const SC_COULEUR = ["#9d9d9d", "#ffffff", "#1eff00", "#0070dd", "#a335ee", "#ff8000"];

function scIcone(id) {
  const f = SC.icones?.[id];
  return f ? `icones/objets/${f}.png` : null;
}
function scPct(g) { return `${g >= 0 ? "+" : ""}${chiffre(g * 100, 2)} %`; }
// dps : 2 décimales sous 1 (un petit gain reste lisible), 1 au-dessus
function scNb(v) { return chiffre(v, Math.abs(v) < 1 ? 2 : 1); }
function scDps(v) { return `${v > 0 ? "+" : v < 0 ? "−" : ""}${scNb(Math.abs(v))} ${SC.unite || "dps"}`; }

// ---------------------------------------------------------------- modèle 3D (visionneuse de Wowhead, comme l'Armory)
// Le compagnon relaie /modelviewer/... depuis wow.zamimg.com (qui refuse les appels d'une autre page) et garde les
// fichiers sur le disque. Objets : [Item.InventoryType, ItemDisplayInfoID] lus dans les tables du client
// (base/exporter_apparences.py). Personnalisation (visage, coiffure…) : l'addon ne peut pas la lire, elle vient de
// data/apparences_persos.json quand elle y est, sinon le modèle garde celle par défaut.
const SC_VISIONNEUSE = "/modelviewer/classicplus/deployment/viewer/35ee72d/viewer.min.js";
// noms affichés des races et des classes (le jeu donne « Scourge » pour les morts-vivants) ; [anglais, français, français au féminin]
const SC_NOMS_RACE = { Human: ["Human", "Humain", "Humaine"], Orc: ["Orc", "Orc", "Orque"], Dwarf: ["Dwarf", "Nain", "Naine"],
  NightElf: ["Night Elf", "Elfe de la nuit", "Elfe de la nuit"], Scourge: ["Undead", "Mort-vivant", "Morte-vivante"],
  Tauren: ["Tauren", "Tauren", "Taurène"], Gnome: ["Gnome", "Gnome", "Gnome"], Troll: ["Troll", "Troll", "Trollesse"],
  Goblin: ["Goblin", "Gobelin", "Gobeline"], BloodElf: ["Blood Elf", "Elfe de sang", "Elfe de sang"], Draenei: ["Draenei", "Draeneï", "Draeneï"] };
const SC_NOMS_CLASSE = { WARRIOR: ["Warrior", "Guerrier", "Guerrière"], PALADIN: ["Paladin", "Paladin", "Paladin"],
  HUNTER: ["Hunter", "Chasseur", "Chasseresse"], ROGUE: ["Rogue", "Voleur", "Voleuse"], PRIEST: ["Priest", "Prêtre", "Prêtresse"],
  SHAMAN: ["Shaman", "Chaman", "Chamane"], MAGE: ["Mage", "Mage", "Mage"], WARLOCK: ["Warlock", "Démoniste", "Démoniste"],
  DRUID: ["Druid", "Druide", "Druidesse"] };
function scNomPerso(table, cle, sexe) {
  const n = table[cle];
  if (!n) return cle || "";
  return LANGUE === "fr" ? n[sexe === 3 ? 2 : 1] : n[0];
}
const SC_RACES = { Human: 1, Orc: 2, Dwarf: 3, NightElf: 4, Scourge: 5, Tauren: 6, Gnome: 7, Troll: 8, Goblin: 9, BloodElf: 10, Draenei: 11 };
const SC_SANS_MODELE = new Set([2, 11, 12, 13, 14, 15, 25, 26, 28]); // cou, anneaux, bijoux, armes à distance, reliques
const SC3D = { pret: null, cur: null };

function scChargerVisionneuse() {
  SC3D.pret ??= (async () => {
    const script = (src) => new Promise((ok, ko) => document.head.append(Object.assign(document.createElement("script"), { src, onload: ok, onerror: ko })));
    if (!document.querySelector("link[data-sc3d]")) {
      const l = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "/modelviewer/viewer/viewer.css" });
      l.dataset.sc3d = "1";
      document.head.append(l);
    }
    if (!window.jQuery) await script("https://cdnjs.cloudflare.com/ajax/libs/jquery/3.7.1/jquery.min.js");
    const WH = (window.WH ??= {});
    WH.debug ??= () => {};
    WH.defaultAnimation ??= "Stand";
    WH.WebP ??= { getImageExtension: () => ".webp" };
    // la visionneuse prend $ pour jQuery, alors que la page s'en sert pour getElementById : on la lance avec son propre $
    const code = await (await fetch(SC_VISIONNEUSE)).text();
    window.ZamModelViewer ??= null;
    new Function("$", code)(window.jQuery);
    if (!window.ZamModelViewer) throw new Error("visionneuse non chargée");
  })();
  SC3D.pret.catch(() => { SC3D.pret = null; }); // nouvel essai au prochain affichage
  return SC3D.pret;
}

function scModeleDe(s) {
  const race = s.raceId || SC_RACES[s.race] || 2;
  const sexe = s.sexe === 3 ? 1 : 0; // UnitSex : 2 homme, 3 femme
  const items = [];
  for (const [slot, id] of s.equip || []) {
    const o = scObjet(id);
    const d = SC.appar?.objets?.[id];
    const inv = o?.inv;
    if (!d || !inv || SC_SANS_MODELE.has(inv)) continue;
    items.push([inv, d]);
  }
  return { id: SC.appar?.modeles?.[`${race}-${sexe}`] || 3, items, options: SC.apparPersos?.[persoVu()] || [] };
}

function scFermerModele() {
  const x = SC3D.cur;
  if (!x) return;
  SC3D.cur = null;
  try {
    const gl = x.viewer.renderer?.context;
    x.viewer.destroy();
    gl?.getExtension("WEBGL_lose_context")?.loseContext();
  } catch (e) { /* déjà fermée */ }
}

// nom d'une faction dans la langue de la page (le relevé du jeu donne le nom dans la langue du client)
function scFaction(id, rep) {
  return (LANGUE === "fr" && SC.donnees.factions_fr?.[id]) || SC.donnees.factions?.[id] || rep?.n || "#" + id;
}

async function scModele(place, m) {
  const cle = JSON.stringify(m);
  // même personnage, même équipement : on remet le canvas déjà chargé au lieu de tout recharger
  if (SC3D.cur && SC3D.cur.cle === cle) { place.replaceWith(SC3D.cur.el); return; }
  scFermerModele();
  try {
    await scChargerVisionneuse();
    if (!place.isConnected) return;
    // le cadre doit avoir sa taille (sinon « Bad aspect ratio » de la visionneuse) : vue pas encore posée ou onglet
    // caché, on attend qu'il en ait une
    if (!place.clientWidth || !place.clientHeight) {
      const ro = new ResizeObserver(() => {
        if (!place.isConnected) return ro.disconnect();
        if (place.clientWidth && place.clientHeight) { ro.disconnect(); scModele(place, m); }
      });
      ro.observe(place);
      return;
    }
    const bg = [1, 1];
    const viewer = new window.ZamModelViewer({
      type: 2, contentPath: `${location.origin}/modelviewer/classicplus/`, container: window.jQuery(place),
      aspect: place.clientWidth / place.clientHeight, hd: false, items: m.items, models: { id: m.id, type: 16 },
      charCustomization: { options: m.options },
      // fond dessiné dans le canvas (sans lui, les lueurs des objets font des carrés sombres), étiré à sa taille
      background: "../../icones/blackforge/model_stage_plein_512.png", bgScale: bg, // carré : la visionneuse ne prend que 512 x 512
    });
    SC3D.cur = { viewer, el: place, cle };
    // la visionneuse passe en plein écran au double clic : coupé (le double clic s'arrête au cadre du modèle)
    place.addEventListener("dblclick", (e) => { e.stopPropagation(); e.preventDefault(); }, true);
    const armes = () => { // armes en main, sauf à deux mains (le réglage les déplace)
      if (SC3D.cur?.viewer !== viewer) return;
      const a = viewer.renderer?.actors?.[0];
      if (!a?.setSheath || !a.isLoaded?.()) return requestAnimationFrame(armes);
      a.setSheath(-1, -1);
    };
    if (!m.items.some(([inv]) => inv === 17)) armes();
    // caméra au départ : deux crans de molette en arrière (un cran = +1 de vitesse qui s'amortit de 40 % par image,
    // soit 2,5 pas de zoom), posé d'un coup une fois le personnage chargé, sans animation
    const recul = () => {
      if (SC3D.cur?.viewer !== viewer) return;
      const r = viewer.renderer, a = r?.actors?.[0];
      if (!r?.zoom || !a?.isLoaded?.()) return requestAnimationFrame(recul);
      r.zoom.target -= 5;
      r.zoom.current = r.zoom.target;
    };
    recul();
    const ajuster = () => {
      if (SC3D.cur?.viewer !== viewer) return;
      const cv = place.querySelector("canvas");
      if (!cv?.width || !viewer.renderer) return requestAnimationFrame(ajuster);
      const sync = () => { bg[0] = 512 / cv.width; bg[1] = 512 / cv.height; };
      sync();
      new ResizeObserver(sync).observe(cv);
    };
    ajuster();
    place.classList.add("charge");
  } catch (e) {
    console.warn("Modèle 3D indisponible", e);
    // la visionneuse et les modèles viennent de Wowhead (gardés ensuite sur le disque) : un échec de chargement
    // vient du réseau ou de Wowhead
    place.innerHTML = `<div class="petit sc-m-err">${L("Modèle 3D indisponible : la visionneuse de Wowhead n'a pas pu se charger. Réessaie plus tard.", "3D model unavailable: Wowhead's viewer could not load. Try again later.")}</div>`;
  }
}

// bouton EN / FR : noms des objets dans la nouvelle langue, onglet redessiné
window.addEventListener("langue", () => { scNomsLangue(); SC.cle = null; dessinerSimcVue(); });

// équipement d'essai : objets cliqués dans « Objets des sources cochées », posés sur le personnage pour le simuler
// ({ emplacement: objet }, 0 = emplacement vidé) ; gardé par personnage jusqu'à « Remettre mon équipement »
function scEssai() {
  const p = persoVu();
  if (SC.essaiPerso !== p) {
    SC.essaiPerso = p;
    try { SC.essai = JSON.parse(localStorage.getItem(`fr_sc_essai_${p}`) || "{}") || {}; } catch { SC.essai = {}; }
  }
  return SC.essai;
}
function scSauverEssai() {
  try {
    localStorage.setItem(`fr_sc_essai_${persoVu()}`, JSON.stringify(SC.essai || {}));
    localStorage.setItem(`fr_sc_essai_avant_${persoVu()}`, JSON.stringify(SC.essaiAvant ?? null));
  } catch { /* stockage indisponible */ }
}
// équipement d'avant « Équiper cet ensemble » (le bouton « Déséquiper » le remet), par personnage
function scEssaiAvant() {
  scEssai();
  if (SC.essaiAvantPerso !== persoVu()) {
    SC.essaiAvantPerso = persoVu();
    try { SC.essaiAvant = JSON.parse(localStorage.getItem(`fr_sc_essai_avant_${persoVu()}`) || "null"); } catch { SC.essaiAvant = null; }
  }
  return SC.essaiAvant;
}
// pose tout le meilleur ensemble (objets et enchantements) sur le personnage, en gardant l'équipement d'avant
function scEquiperEnsemble(ens, s0) {
  const orig = new Map(s0.equip.map((x) => [x[0], x]));
  if (scEssaiAvant() == null) SC.essaiAvant = { ...scEssai() };
  const e = {};
  for (const [k, y] of Object.entries(ens)) {
    const sl = +k, o = orig.get(sl);
    if (y?.id) { if (!o || o[1] !== y.id || (o[2] || 0) !== (y.e || 0)) e[sl] = [y.id, y.e || 0]; }
    else if (o) e[sl] = 0;
  }
  if (scObjet(ens[16]?.id)?.inv === 17 && orig.has(17)) e[17] = 0;
  SC.essai = e;
  scSauverEssai();
  SC.cle = null;
}
function scDesequiperEnsemble() {
  SC.essai = scEssaiAvant() || {};
  SC.essaiAvant = null;
  scSauverEssai();
  SC.cle = null;
}
function scAvecEssai(c) {
  const e = c?.s?.equip ? scEssai() : null;
  if (!e || !Object.keys(e).length) return c;
  const eq = new Map(c.s.equip.map((x) => [x[0], x]));
  for (const [k, v] of Object.entries(e)) {
    // objet seul (l'enchantement de l'emplacement reste) ou [objet, enchantement] (meilleur ensemble équipé)
    const sl = +k, avant = eq.get(sl), [id, ench] = Array.isArray(v) ? v : [v, null];
    if (id) eq.set(sl, [sl, id, ench ?? (avant?.[2] || 0), 0]);
    else eq.delete(sl);
  }
  return { ...c, s: { ...c.s, equip: [...eq.values()].sort((a, b) => a[0] - b[0]) } };
}
// pose un objet sur le personnage : emplacement choisi sur la fiche, sinon celui où il gagne le plus, sinon la pièce la
// plus faible des deux (anneaux, bijoux) ; une arme à deux mains vide la main gauche
function scEquiperEssai(id, s0, s, res) {
  const o = scObjet(id), sls = EMPLACEMENTS[o?.inv] || [];
  if (!sls.length) return;
  const actuel = new Map(s.equip.map((x) => [x[0], x[1]]));
  let sl = sls.includes(SC.slot) ? SC.slot : null;
  if (!sl && sls.length > 1) {
    const d = res?.essayerDetail?.(id);
    if (d?.length) sl = d.slice().sort((a, b) => b[1] - a[1])[0][0];
    else sl = sls.find((k) => !actuel.get(k)) || sls.slice().sort((a, b) => (scObjet(actuel.get(a))?.il || 0) - (scObjet(actuel.get(b))?.il || 0))[0];
  }
  sl ??= sls[0];
  const e = scEssai(), orig = new Map(s0.equip.map((x) => [x[0], x[1]]));
  if (orig.get(sl) === id) delete e[sl]; else e[sl] = id;
  if (o.inv === 17) e[17] = 0;
  else if (sl === 17 && scObjet(actuel.get(16))?.inv === 17) e[16] = 0;
  else if (sl === 16 && e[17] === 0) delete e[17];
  scSauverEssai();
  SC.cle = null;
}

function dessinerSimcVue() {
  const el = $("vueSimc");
  const c0 = MOD.dernierC;
  const c = scAvecEssai(c0);
  if (!SC.donnees) {
    if (!SC.charge) {
      SC.charge = true;
      const lire = (f, defaut) => fetch(f, { cache: "no-cache" }).then((x) => x.json()).catch(() => defaut);
      Promise.all([fetch("data/base/simc.json", { cache: "no-cache" }).then((x) => x.json()),
        lire("data/base/icones_objets.json", {}), lire("data/base/apparences.json", {}), lire("data/apparences_persos.json", {}),
        lire("data/base/noms_fr.json", { item: {}, spell: {} }), wsCharger()])
        .then(([d, ic, ap, app, fr]) => {
          SC.donnees = d; SC.icones = ic; SC.appar = ap; SC.apparPersos = app; SC.nomsFr = fr; SC.cle = null;
          scNomsLangue(); dessinerSimcVue();
        })
        .catch(() => { el.innerHTML = `<div class="vide">${L("Données absentes : lance base/construire_simc.py.", "Data missing: run base/construire_simc.py.")}</div>`; });
    }
    return;
  }
  const s = c?.s;
  if (!s?.equip) {
    el.innerHTML = `<div class="vide">${L("Choisis un personnage en haut, puis tape /sc en jeu : l'addon relève ton personnage et recharge l'interface.", "Pick a character at the top, then type /sc in game: the addon reads your character and reloads the UI.")}</div>`;
    return;
  }
  const r = scReglages();
  // spécialisation choisie : le moteur de combat, les réglages et la mesure (dégâts, soins, survie) en dépendent
  const specs = scSpecs(s.class);
  const spec = scSpecChoisie(s.class);
  // moteur : wowsims (simc_ws.js) pour la variante choisie, ou le moteur Farsight du mage Givre
  const vars = wsVariantes(s.class, spec);
  const varWs = wsVarianteChoisie(s.class, spec);
  const wsOn = !!varWs && !varWs.ancien;
  const ancien = !wsOn && (spec ? spec.role === "dps" && !!SC_MOTEURS[`${s.class}:${spec.k}`] : s.class === "MAGE");
  const moteur = wsOn || ancien;
  // wowsims et le moteur Farsight ne simulent que le niveau 60 : sous ce niveau, pas de chiffre (il serait celui d'un
  // personnage 60) sauf si on le demande
  const sousNiv = (s.level || 60) < 60 && SC.forcer60 !== persoVu();
  const cleCalc = scCleCalcul(s, r);
  const cle = JSON.stringify([cleCalc, SC.resCle, SC.slot, SC.calcul, LANGUE, sousNiv, r.lootDonjon, r.lootClasse, SC.tri, [...SC.filtres], spec?.id, varWs?.cle, specs.length, SC.erreur]);
  if (SC.cle === cle) return;
  SC.cle = cle;
  const res = moteur && !sousNiv && SC.res && SC.resPerso === persoVu() && !!SC.res.ws === wsOn ? SC.res : null;
  const perime = res && SC.resCle !== cleCalc;
  SC.unite = res?.ws ? res.unite : "dps";
  const porte = {};
  for (const [slot, id, ench] of s.equip) porte[slot] = { id, e: ench || 0 };

  const nomO = (id) => { const o = scObjet(id); return o ? `<b class="qual${o.q}">${esc(o.n)}</b>` : `#${id}`; };
  const nomE = (id) => esc(scEnchant(id)?.n || "");
  const srcE = (id) => [...new Set(SC.donnees.enchants.filter((e) => e.id === id).map((e) => e.src))].join(L(" ou ", " or ")) || WS.ench?.get(id)?.src || "";
  // enchantements possibles sur une pièce : ceux de wowsims pour son moteur, sinon ceux du mage
  const enchPossible = (id, o) => wsOn ? wsEnchantsPour(id, s.class).length > 0 : SC.donnees.enchants.some((e) => scEnchantVa(e, o));
  const icone = (id, taille) => {
    const o = scObjet(id), f = scIcone(id);
    return `<span class="sc-ic" style="width:${taille}px;height:${taille}px;border-color:${SC_COULEUR[o?.q ?? 1]}">${f ? `<img src="${f}" alt="">` : ""}</span>`;
  };
  const possede = (id) => (s.sacs?.[id] || s.banque?.[id]) ? ` <span class="tag">${L("dans tes sacs", "in your bags")}</span>` : "";
  const sansEnchant = (x, o) => o && !x.e && enchPossible(x.id, o);

  // --- un emplacement de la fiche : icône et nom de l'emplacement ; le détail s'affiche sous le personnage
  const caseSlot = (slot, cote) => {
    const x = porte[slot];
    const o = x && scObjet(x.id);
    const p = res?.parEmpl[slot];
    const best = p?.essais[0];
    const titre = [o ? o.n : "", x?.e ? nomE(x.e) : "", sansEnchant(x, o) ? L("Pas d'enchantement", "No enchant") : "",
      best ? `▲ ${scPct(best.g)} ${scObjet(best.id)?.n || ""}` : ""].filter(Boolean).join("\n");
    const ic = o ? `<a class="sc-wh" href="${lienWowhead("item", x.id)}"${x.e ? ` data-wowhead="ench=${x.e}"` : ""} target="_blank" rel="noopener">${icone(x.id, 42)}</a>`
      : `<span class="sc-ic vide"><img src="icones/emplacements/${SC_VIDE[slot]}.png" alt=""></span>`;
    return `<div class="sc-slot ${cote}${SC.slot === slot ? " choisi" : ""}${SC_SLOTS.includes(slot) ? "" : " inerte"}" data-slot="${slot}"${titre && !o ? ` title="${esc(titre)}"` : ""}>`
      + `<span class="sc-case${o ? " qual" : ""}"${o ? ` style="--q:${SC_COULEUR[o.q ?? scObjetNiv(x.id)?.q ?? 1] || SC_COULEUR[1]}"` : ""}>${ic}${best ? `<span class="sc-up-m"></span>` : ""}${sansEnchant(x, o) ? `<span class="sc-ench-m"></span>` : ""}</span>`
      + `<span class="sc-lib">${NOM_EMPL[slot] || SC_NOM4[slot] || ""}</span></div>`;
  };

  // --- réglages : interrupteurs partout, cartes toujours dépliées (la fenêtre est assez large pour tout montrer)
  const bascule = (id, on, ic, txt, sous) => `<label class="sc-bascule">${ic ? `<img src="icones/simc/${ic}.png" alt="">` : ""}`
    + `<span>${txt}${sous ? `<small>${sous}</small>` : ""}</span><input type="checkbox" data-sc="${id}"${on ? " checked" : ""}><i></i></label>`;
  const carte = (cle, titre, corps, cls = "", resume = "") => `<details class="sc-carte sc-volet${cls ? " " + cls : ""}" data-pli="${cle}"${SC.replies.has(cle) ? "" : " open"}>`
    + `<summary class="sc-h">${titre}${resume ? ` <span class="sc-resume">${resume}</span>` : ""}</summary>${corps}</details>`;
  const actifs = (n) => n ? `${n} ${L(n > 1 ? "actifs" : "actif", "on")}` : "";
  // phase : quel meilleur ensemble calculer ; ses raids en interrupteurs (un raid sans butin dans les données le dit)
  const phase = scPhase(r);
  const avecButin = scRaidsAvecButin();
  const raids =`<div class="sc-champs"><label class="sc-plein">${L("Meilleur ensemble pour", "Best set for")}</label><select class="sc-plein" data-sc="phase">`
    + SC_PHASES.map((p) => `<option value="${p.id}"${p === phase ? " selected" : ""}>${esc(p.n)}</option>`).join("") + `</select></div>`
    + (phase.raids.map((n) => bascule("raid:" + n, r.raids[n] !== false, "", esc(scNomRaid(n)),
      avecButin.has(n) ? "" : L("butin pas encore dans les données", "loot not in the data yet"))).join("")
      || `<span class="petit">${L("Aucun butin de raid dans cette phase.", "No raid loot in this phase.")}</span>`);
  const coulClasse = (c) => `<span style="color:${SC_COULEURS_CLASSES[c] || "inherit"}">${esc(c)}</span>`;
  const plus = (t) => `<span class="sc-plus">${t}</span>`;
  // nom en lien Wowhead : l'infobulle du sort ou de l'objet au survol ; le clic actionne l'interrupteur (voir plus bas)
  const tip = (genre, id, n, cls = "") => `<a class="sc-tip${cls ? " " + cls : ""}" href="${lienWowhead(genre, id)}" target="_blank" rel="noopener">${esc(n)}</a>`;
  const buffs = SC.donnees.buffs.map((b) => bascule("buff:" + b.sp, r.buffs[b.sp], "", tip("spell", b.lien || b.sp, b.n), `${coulClasse(b.classe)} · ${plus(statsCourtes(b.st))}`)).join("")
    + (SC.donnees.debuffs || []).map((b) => bascule("debuff:" + b.sp, r.debuffs[b.sp], "", tip("spell", b.sp, b.n), `${coulClasse(b.classe)} · ${plus(`+${b.st.deg_pct} % ${L("dégâts de Givre subis", "Frost damage taken")}`)}`)).join("");
  const consos = SC.donnees.conso.filter((x) => x.g === "buff" || x.g === "huile")
    .map((x) => bascule("conso:" + x.id, r.conso[x.id], "", tip("item", x.id, x.n, "sc-nom"),
      `<span${x.alt ? ` title="${esc(`${L("ou", "or")} ${x.alt.join(", ")}`)}"` : ""}>${plus(statsCourtes(x.st))}</span>`)).join("");
  const potions = SC.donnees.conso.filter((x) => x.g === "potion" && x.cat === 65540)
    .map((x) => `<option value="${x.id}"${+r.potion === x.id ? " selected" : ""}>${esc(x.n)} (${x.mana})</option>`).join("");
  // spécialisation sans moteur : ce qui sera mesuré pour son rôle (les réglages viennent avec le moteur)
  const nomSp = spec ? (typeof nomSpec === "function" ? nomSpec(spec.n) : spec.n) : "";
  const mesureRole = {
    dps: L("La mesure sera les dégâts par seconde, avec les réglages propres à la spécialisation (ses sorts, sa régénération, ses buffs).",
      "The measure will be damage per second, with the settings of the spec (its spells, its regeneration, its buffs)."),
    soin: L("Pour un soigneur, la mesure ne sera pas les dégâts mais les soins : soins par seconde utiles, temps avant d'être à court de mana, régénération (Esprit, mana toutes les 5 s) et puissance des soins. Un objet sera classé sur ce qu'il apporte aux soins.",
      "For a healer, the measure will not be damage but healing: useful healing per second, time before running out of mana, regeneration (Spirit, mana every 5 s) and healing power. An item will be ranked on what it brings to healing."),
    tank: L("Pour un tank, la mesure ne sera pas les dégâts mais la survie et la menace : dégâts évités (armure, esquive, parade, blocage, défense), points de vie et menace générée. Les stats qui comptent changent d'une classe à l'autre (le blocage avec un bouclier pour un guerrier ou un paladin, l'armure et l'esquive pour un druide en forme d'ours).",
      "For a tank, the measure will not be damage but survival and threat: damage avoided (armor, dodge, parry, block, defense), health and threat generated. The stats that matter change from one class to another (block with a shield for a warrior or a paladin, armor and dodge for a druid in bear form)."),
  }[spec?.role || "dps"];
  const noteMoteur = `<div class="sc-note-moteur"><b>${L(`Le moteur de ${esc(nomSp)} n'est pas encore construit.`, `The ${esc(nomSp)} engine is not built yet.`)}</b>`
    + `<p>${mesureRole}</p><p>${L("Les moteurs arrivent une spécialisation à la fois, à partir de mécaniques sourcées (wowsims/forever, journaux de combat) : le poids de chaque stat sera tiré des sources, pas deviné.",
      "Engines come one spec at a time, from sourced mechanics (wowsims/forever, combat logs): the weight of each stat will come from the sources, not guessed.")}</p>`
    + `<p>${L("En attendant, la fiche et le tableau des objets restent là pour voir ton équipement et les sources.", "Meanwhile, the sheet and the item table stay here to see your gear and the sources.")}</p></div>`;
  // spécialisation que wowsims ne sait pas simuler (pas de sorts de soin) : dit avec la source
  const sansWs = wsSansMoteur(s.class, spec);
  const noteSans = sansWs ? `<div class="sc-note-moteur"><b>${L(`Pas de simulation pour ${esc(nomSp)}.`, `No simulation for ${esc(nomSp)}.`)}</b>`
    + `<p>${L(`Le moteur de wowsims/forever ne contient pas encore les sorts de soin de cette spécialisation (${esc(sansWs)}). Farsight ne devine pas de formule à la place : la simulation arrivera quand wowsims l'ajoutera.`,
      `The wowsims/forever engine does not have the healing spells of this spec yet. Farsight does not guess a formula instead: the simulation will come when wowsims adds it.`)}</p>`
    + `<p>${L("La fiche et le tableau des objets restent là pour voir ton équipement et les sources.", "The sheet and the item table stay here to see your gear and the sources.")}</p></div>` : "";
  const reglagesWs = carte("reg", L("Réglages", "Settings"), `<div class="sc-champs"><label>${L("Durée du combat", "Fight length")}</label><span><input type="number" data-sc="duree" min="20" step="10" value="${r.duree}"> s</span>`
    + `<label title="${L("Chaque combat dure entre la durée moins et plus cet écart", "Each fight lasts the length minus or plus this spread")}">${L("Variation de durée", "Length variation")}</label><span>± <input type="number" data-sc="wsVar" min="0" max="120" step="5" value="${r.wsVar}"> s</span>`
    + `<label title="${L("Part du combat où la cible a moins de 20 % de vie (Execute, Hammer of Wrath…)", "Share of the fight with the target under 20% health (Execute, Hammer of Wrath…)")}">${L("Phase d'exécution", "Execute phase")}</label><span><input type="number" data-sc="wsExec" min="0" max="100" step="5" value="${r.wsExec}"> %</span>`
    + `<label title="${L("Les rotations de la variante changent à partir de 2 cibles (sorts de zone)", "The variant's rotations change from 2 targets (area spells)")}">${L("Nombre de cibles", "Number of targets")}</label><span><input type="number" data-sc="wsCibles" min="1" max="10" step="1" value="${r.wsCibles}"></span>`
    + `<label title="${L("Délai avant de réagir à un effet (proc, fin d'incantation)", "Delay before reacting to an effect (proc, end of cast)")}">${L("Temps de réaction", "Reaction time")}</label><span><input type="number" data-sc="wsReact" min="0" max="1000" step="50" value="${r.wsReact}"> ms</span>`
    + wsChampsCombat(r)
    + (spec?.role === "soin" ? `<label class="sc-plein">${L("Soins à faire", "Healing to do")}</label><select class="sc-plein" data-sc="wsSoins">`
      + `<option value="raid"${r.wsSoins !== "tank" ? " selected" : ""}>${L("Soins de raid (9 cibles)", "Raid healing (9 targets)")}</option>`
      + `<option value="tank"${r.wsSoins === "tank" ? " selected" : ""}>${L("Soins du tank (1 cible)", "Tank healing (1 target)")}</option></select>` : "")
    + `</div><div class="petit">${L("Rotation et cible : celles de la variante sur le site wowsims/forever. Buffs et consommables : ceux de la variante, à cocher dans leurs cartes. Race, talents et équipement : les tiens.",
      "Rotation and target: those of the variant on the wowsims/forever site. Buffs and consumables: the variant's, to tick in their cards. Race, talents and gear: yours.")}</div>`);
  const reglages = wsOn ? reglagesWs : !moteur ? carte("reg", L("Réglages", "Settings"), noteSans || noteMoteur) : carte("reg", L("Réglages", "Settings"), `<div class="sc-champs"><label>${L("Durée du combat", "Fight length")}</label><span><input type="number" data-sc="duree" min="20" step="10" value="${r.duree}"> s</span>`
    + `<label>${L("Temps passé à lancer", "Time spent casting")}</label><span><input type="number" data-sc="incant" min="10" max="100" step="5" value="${r.incant}"> %</span>`
    + `<label title="${L("Part du combat où le bouclier d'Ice Barrier tient (+5 % de dégâts de Givre)", "Share of the fight the Ice Barrier shield holds (+5% Frost damage)")}">${L("Bouclier tenu", "Shield held")}</label><span><input type="number" data-sc="bouclier" min="0" max="100" step="10" value="${r.bouclier ?? 100}"> %</span>`
    + `<label class="sc-plein">${L("Potion de mana", "Mana potion")}</label><select class="sc-plein" data-sc="potion"><option value="0">${L("Aucune", "None")}</option>${potions}</select></div>`
    + `<div class="sc-bascules">${bascule("armure", r.armure, "armure", "Mage Armor")}`
    + bascule("gemmes", r.gemmes, "gemme", L("Gemmes de mana", "Mana gems"))
    + bascule("evoc", r.evoc, "evocation", L("Évocation", "Evocation"))
    + bascule("innervate", r.innervate, "innervate", "Innervate")
    + bascule("coc", r.coc, "", "Cone of Cold", L("au contact, à 5 charges de Winter's Chill", "in melee, at 5 Winter's Chill stacks"))
    + bascule("ib", r.ib, "", "Ice Barrier", L("relancé chaque minute", "recast every minute")) + `</div>`);
  const djPlie = localStorage.getItem("fr_sc_djPlie") === "1";
  const sources = carte("src", L("Sources des objets", "Item sources"), `<div class="sc-bascules">`
    // la flèche à côté de « Donjons » replie la liste des donjons sans toucher à l'interrupteur
    + bascule("src:donjon", r.src.donjon, "", L("Donjons", "Dungeons") + (r.src.donjon ? ` <button type="button" class="sc-pli-dj${djPlie ? " plie" : ""}" title="${L("Replier ou déplier la liste des donjons", "Fold or unfold the dungeon list")}">▾</button>` : ""))
    + (r.src.donjon ? `<div class="sc-sous-liste"${djPlie ? " hidden" : ""}>${scDonjons60().map((i) => bascule("hors:" + i, !r.hors[i], "", esc(lieu(i)))).join("")}`
      + bascule("hors:_bas", !r.hors._bas, "", L("Donjons de plus bas niveau", "Lower level dungeons")) + `</div>` : "")
    + bascule("src:quete", r.src.quete, "", L("Quêtes pas encore faites", "Quests not done yet"))
    + bascule("src:rep", r.src.rep, "", L("Réputation", "Reputation")) + bascule("src:metier", r.src.metier, "", L("Métiers", "Professions"))
    + (wsOn && r.src.metier ? `<div class="sc-sous-liste">${bascule("src:matRaid", !!r.src.matRaid, "", L("Avec matériaux de raid", "With raid materials"),
      L("objets fabriqués avec des composants de raid achetés à l'hôtel des ventes (Malleable Essence of Nature, Scale of Onyxia)",
        "items crafted with raid reagents bought at the auction house (Malleable Essence of Nature, Scale of Onyxia)"))}</div>` : "")
    + bascule("src:vendeur", r.src.vendeur, "", L("Vendeurs", "Vendors"))
    + (wsOn ? bascule("src:monde", !!r.src.monde, "", L("Butin du monde", "World drops"), L("objets lâchés au hasard hors des donjons", "random drops outside dungeons")) : "")
    + bascule("src:jcj", !!r.src.jcj, "", L("JcJ", "PvP"), L("rangs JcJ, champs de bataille et leurs intendants", "PvP ranks, battlegrounds and their quartermasters"))
    + `<div class="sc-mini">Raids</div>${raids}</div>`);
  const nBuffs = SC.donnees.buffs.filter((b) => r.buffs[b.sp]).length + (SC.donnees.debuffs || []).filter((b) => r.debuffs[b.sp]).length;
  const nConsos = SC.donnees.conso.filter((x) => (x.g === "buff" || x.g === "huile") && r.conso[x.id]).length;
  // wowsims : les buffs et consommables de la variante, chacun à cocher (décochés : r.wsOff["section|nom"])
  const wsOpts = wsOn ? wsOptions(varWs) : [];
  const wsCase = (o, sous) => bascule(`wsoff:${o.s}|${o.n}`, !r.wsOff[`${o.s}|${o.n}`], "", o.id ? tip(o.g, o.id, wsOptLib(o), "sc-nom") : esc(wsOptLib(o)), sous);
  const WS_LIB_SEC = { buffs: L("Bénédictions et buffs", "Blessings and buffs"), party_buffs: L("Buffs de groupe", "Party buffs"),
    raid_buffs: L("Buffs de raid", "Raid buffs"), debuffs: L("Affaiblissements de la cible", "Target debuffs") };
  const WS_LIB_CONSO = { flask: L("Flacon", "Flask"), food: L("Nourriture", "Food"), elixir: L("Élixir", "Elixir"), extra: L("En plus", "Extra"),
    conjured: L("Rune ou objet invoqué", "Rune or conjured item"), explosive: L("Explosif", "Explosive"),
    mh_imbue: L("Arme principale", "Main hand"), mh_weapon_imbue: L("Arme principale", "Main hand"), oh_imbue: L("Main gauche", "Off hand"),
    oh_weapon_imbue: L("Main gauche", "Off hand"), swap_mh_imbue: L("Arme de rechange", "Swap weapon"), resource_pot: L("Potion de ressource", "Resource potion"),
    offensive_pot: L("Potion offensive", "Offensive potion"), defensive_pot: L("Potion défensive", "Defensive potion") };
  const nOn = (l) => l.filter((o) => !r.wsOff[`${o.s}|${o.n}`]).length;
  const wsB = wsOpts.filter((o) => o.s !== "consumables"), wsC = wsOpts.filter((o) => o.s === "consumables");
  const wsBuffsHtml = Object.keys(WS_LIB_SEC).map((sec) => { const l = wsB.filter((o) => o.s === sec); return l.length ? `<div class="sc-mini">${WS_LIB_SEC[sec]}</div>` + l.map((o) => wsCase(o)).join("") : ""; }).join("")
    || `<span class="petit">${L("Aucun buff dans cette variante.", "No buff in this variant.")}</span>`;
  const wsConsoHtml = wsC.map((o) => wsCase(o, WS_LIB_CONSO[o.k] || o.k)).join("") || `<span class="petit">${L("Aucun consommable dans cette variante.", "No consumable in this variant.")}</span>`;
  const reglagesB = wsOn ? carte("buffs", L("Buffs et affaiblissements", "Buffs and debuffs"), `<div class="sc-bascules">${wsBuffsHtml}</div>`, "", actifs(nOn(wsB)))
    : carte("buffs", L("Buffs et affaiblissements", "Buffs and debuffs"), `<div class="sc-bascules">${buffs}</div>`, "", actifs(nBuffs));
  const reglagesC = wsOn ? carte("conso", L("Consommables", "Consumables"), `<div class="sc-bascules sc-compact">${wsConsoHtml}</div>`, "", actifs(nOn(wsC)))
    : carte("conso", L("Consommables", "Consumables"), `<div class="sc-bascules sc-compact">${consos}</div>`, "", actifs(nConsos));

  // --- fiche de gauche
  const t = s.stats || {};
  const classe = scNomPerso(SC_NOMS_CLASSE, s.class, s.sexe);
  // pastille : le nom de la stat au-dessus de sa valeur (les quatre tiennent sur une ligne)
  const puce = (ic, cls, lib, val, titre) => `<span class="sc-puce ${cls}"${titre ? ` title="${titre}"` : ""}><img src="icones/blackforge/stat_${ic}.png" alt=""><span class="sc-puce-t"><small>${lib}</small><b>${val}</b></span></span>`;
  const fiche = `<div class="sc-fiche"><div class="sc-modele" id="scModele"></div><div class="sc-entete"><div class="sc-titre"><span class="sc-nom">${esc(s.name || persoVu() || "")}${scPastilleNiveau(s, res)}</span></div>`
    + `<div class="sc-sous">${L("Niveau", "Level")} ${s.level || "?"} ${esc(scNomPerso(SC_NOMS_RACE, s.race, s.sexe))} ${esc(classe)}</div></div>`
    + `<div class="sc-corps"><div class="sc-col g">${SC_GAUCHE.map((sl) => caseSlot(sl, "g")).join("")}</div>`
    + `<div class="sc-centre"></div>`
    + `<div class="sc-col d">${SC_DROITE.map((sl) => caseSlot(sl, "d")).join("")}</div></div>`
    + `<div class="sc-bas">${SC_BAS.map((sl) => caseSlot(sl, "b")).join("")}</div>`
    + (t.sp != null ? `<div class="sc-puces">${puce("spellpower", "violet", L("Puissance", "Spell power"), Math.round(t.sp), L("Puissance des sorts", ""))}`
      + puce("crit", "orange", L("Critique", "Crit"), `${chiffre(t.crit || 0, 1)} %`)
      + puce("hit", "vert", L("Toucher", "Hit"), `${chiffre((t.hitR || 0) + (t.hitM || 0), 1)} %`)
      + puce("mana", "bleu", "Mana", Math.round(t.mana || 0)) + `</div>` : "")
    + `</div>`;

  // --- sous le personnage : l'emplacement cliqué, sinon le meilleur ensemble
  // noms seuls, en liens Wowhead : l'infobulle de Wowhead donne les stats au survol
  const lienO = (id) => { const o = scObjet(id); return `<a class="sc-lien qual${o?.q ?? 1}" href="${lienWowhead("item", id)}" target="_blank" rel="noopener">${esc(o?.n || "#" + id)}</a>`; };
  const lienE = (id) => { const sp = SC.donnees.enchants.find((e) => e.id === id)?.sp ?? WS.ench?.get(id)?.sp; const n = esc(scEnchant(id)?.n || "#" + id);
    return sp ? `<a class="sc-lien sc-ench" href="${lienWowhead("spell", sp)}" target="_blank" rel="noopener" title="${esc(srcE(id))}">${n}</a>` : `<span title="${esc(srcE(id))}">${n}</span>`; };
  const horsDps = `<span class="sc-nul" title="${L("Ne change pas les dégâts : la simulation ne compte que les dégâts sur le boss (résistances, Endurance, stats de mêlée n'y entrent pas).",
    "Does not change damage: the simulation only counts damage on the boss (resistances, Stamina, melee stats are not part of it).")}">${L("hors DPS", "no DPS")}</span>`;
  // effet de l'objet (utilisation, équipement, chance au toucher) que wowsims ne simule pas : dit, pas deviné
  const fxNon = (id) => wsInfo(id)?.fxn ? ` <span class="sc-nul" title="${L("wowsims ne simule pas encore l'effet de cet objet (souvent un taux de déclenchement que le jeu ne donne pas) : seules ses stats comptent.",
    "wowsims does not simulate this item's effect yet (often a proc rate the game does not give): only its stats count.")}">${L("effet pas simulé", "effect not simulated")}</span>` : "";
  const ouObtenir = (id, srcs) => {
    const l = srcs || (scObjet(id)?.src?.length ? scObjet(id).src : wsInfo(id)?.src) || [];
    return (l.length ? `<span class="sc-src">${l.slice(0, 2).map((x) => scSourceTexte(x, s)).join(" · ")}${l.length > 2 ? " …" : ""}</span>` : "") + fxNon(id);
  };
  // gain joué par le moteur, avec sa marge d'erreur à 95 % (mêmes combats que ton équipement)
  // en pourcentage de tes dégâts actuels (le up que donne la pièce à cet endroit) ; l'équivalent en dps au survol
  // (wowsims : la mesure du rôle ; pour un tank, ce que vaut ton équipement en points de note)
  const dps0 = res ? (res.ws && res.role === "tank" ? res.echelle : res.d0.dps) : 0;
  const marge = (err) => err != null ? ` <small class="sc-err" title="${L("Marge d'erreur à 95 %", "95% error margin")}">± ${chiffre(err * 100, 2)}</small>` : "";
  const gain = (g, st, err, estime) => !wsOn && st && scHorsDps(st) && Math.abs(g) < 1e-6 ? horsDps
    : `<span class="${g > 1e-6 ? "sc-gain" : g < -1e-6 ? "sc-nul sc-moins" : "sc-nul"}" title="${scDps(g * dps0)}${estime ? ` · ${L("estimé avec la valeur des stats, pas simulé", "estimated from stat values, not simulated")}` : ""}">${estime ? "≈ " : ""}${scPct(g)}${marge(err)}</span>`;
  let dessous;
  const slot = SC.slot;
  if (slot) {
    const x = porte[slot];
    const o = x && scObjet(x.id);
    const p = res?.parEmpl[slot];
    let ench = "";
    if (o && enchPossible(x.id, o)) {
      ench = `<div class="sc-mini">${L("Les 5 meilleurs enchantements", "Top 5 enchants")}</div>`
        + (!p ? `<div class="petit">${L("Lance la simulation pour les classer.", "Run the simulation to rank them.")}</div>`
          : `<div class="sc-liste">${scTop5(p.enchs, x.e).map((e) => `<div class="sc-ligne${e.id === x.e ? " porte" : ""}"><span class="sc-l-txt">${lienE(e.id)}${e.id === x.e ? ` <span class="tag">${L("porté", "worn")}</span>` : ""}</span>${e.id === x.e ? "" : gain(e.g, scEnchant(e.id)?.st, e.err)}</div>`).join("")}</div>`);
    }
    const gauche = `<div class="sc-porte"><div class="sc-mini">${NOM_EMPL[slot] || SC_NOM4[slot] || ""}</div>`
      + (o ? `<div class="sc-gros">${icone(x.id, 44)}<span>${lienO(x.id)}${ouObtenir(x.id)}`
        + (x.e ? `<br><span class="petit sc-ench">${nomE(x.e) || "#" + x.e}</span>` : sansEnchant(x, o) ? `<br><span class="petit sc-manque">${L("Pas d'enchantement", "No enchant")}</span>` : "") + `</span></div>`
        + (res?.apport?.[slot] ? `<div class="sc-apport" title="${L("Tes dégâts avec cette pièce, comparés à ceux sans elle (emplacement vide), sur les mêmes combats.", "Your damage with this piece, compared with the damage without it (empty slot), on the same fights.")}">${L("Elle t'apporte", "It gives you")} <span class="sc-gain" title="${scDps(res.apport[slot].dps)}">${scPct(res.apport[slot].g)}${res.apport[slot].e != null ? ` <small class="sc-err">± ${chiffre(res.apport[slot].e * 100, 2)}</small>` : ""}</span></div>` : "")
        : `<div class="petit">${L("Rien de porté ici.", "Nothing worn here.")}</div>`)
      + ench + `</div>`;
    const liste = !p ? `<div class="petit">${L("Lance la simulation pour voir les pièces qui font mieux.", "Run the simulation to see the pieces that do better.")}</div>`
      : p.essais.length ? `<div class="sc-liste">${p.essais.map((e) => `<div class="sc-ligne">${icone(e.id, 26)}<span class="sc-l-txt">${lienO(e.id)}${possede(e.id)}${e.oh ? ` <span class="petit">+ ${lienO(e.oh)}</span>` : ""}${ouObtenir(e.id, e.srcs)}</span>${gain(e.g, null, e.err)}</div>`).join("")}</div>`
      : `<div class="petit">${L("Rien de mieux dans les sources cochées.", "Nothing better in the ticked sources.")}</div>`;
    dessous = carte("sel", L("Objet sélectionné", "Selected item"),
      `<div class="sc-detail-corps">${gauche}<div class="sc-mieux"><div class="sc-mini">${L("Les 5 meilleurs objets", "Top 5 items")}</div>${liste}</div></div>`, "sc-detail");
  } else if (res) {
    const dO = res.dOpt, d0 = res.d0;
    const gO = dO.gain?.g ?? dO.dg / d0.dg - 1;
    dessous = carte("ens", `${L("Meilleur ensemble", "Best set")} <span class="sc-gain" title="${scDps(gO * dps0)}">${scPct(gO)}${dO.gain?.err != null ? ` <small class="sc-err">± ${chiffre(dO.gain.err * 100, 2)}</small>` : ""}</span>`,
      `<div class="sc-ens-btns"><button class="sc-essai-raz" id="scEnsEquiper" title="${L("Met tous ces objets et leurs enchantements sur ton personnage, pour le simuler avec", "Puts all these items and their enchants on your character, to simulate with them")}">${L("Équiper cet ensemble", "Equip this set")}</button>`
      + `<button class="sc-essai-raz" id="scEnsDeseq"${scEssaiAvant() == null ? " disabled" : ""} title="${L("Remet l'équipement que tu avais avant d'équiper cet ensemble", "Puts back the gear you had before equipping this set")}">${L("Déséquiper", "Unequip")}</button></div>`
      + `<div class="sc-ens">${SC_SLOTS.filter((sl) => res.ens[sl]?.id).map((sl) => {
        const y = res.ens[sl];
        const change = y.id !== res.depart[sl]?.id;
        // à droite de l'icône : l'emplacement, puis le nom de l'objet sur la ligne de l'icône, enchantement et source dessous
        // enchantement et source sur une ligne (le texte entier au survol)
        const det = [y.e ? `<span class="sc-ench">${nomE(y.e)}</span>` : "", change ? ouObtenir(y.id) : ""].filter(Boolean).join(" · ");
        return `<div class="sc-ens-el${change ? "" : " deja"}"><div class="sc-ligne">${icone(y.id, 26)}<span class="sc-l-txt"><span class="sc-mini">${NOM_EMPL[sl]}</span>`
          + `<span class="sc-ens-nom">${lienO(y.id)}</span>${det ? `<span class="sc-ens-det" title="${esc(det.replace(/<[^>]+>/g, ""))}">${det}</span>` : ""}</span></div></div>`;
      }).join("")}</div>`
      // bonus de set du meilleur ensemble : le set, les pièces qui le donnent, ce qu'il apporte
      + res.sets.map((b) => `<div class="petit sc-set">${L("Bonus de set", "Set bonus")} ${esc(b.n)}, ${b.seuil} ${L("pièces", "pieces")} (${b.pieces.map((i) => esc(scObjet(i)?.n || "#" + i)).join(", ")}) : `
        + `<span class="sc-ench">${[Object.keys(b.st).length ? scTexteBonus(b.st) : "", b.proc ? L(`${b.proc.ch} % par sort de rendre ${b.proc.mana} mana`, `${b.proc.ch}% per spell to restore ${b.proc.mana} mana`) : ""].filter(Boolean).join(", ")}</span></div>`).join(""), "sc-detail");
  } else {
    dessous = `<div class="sc-carte sc-detail petit">${L("Clique un emplacement de la fiche pour voir l'objet porté, ou lance la simulation pour voir le meilleur ensemble.", "Click a slot of the sheet to see the worn item, or run the simulation to see the best set.")}</div>`;
  }

  // --- tableau sous les fenêtres (comme les listes d'objets de Wowhead) : tous les objets des sources cochées, avec
  // le gain de chacun à la place de ta pièce ; un clic sur un titre de colonne trie
  const djs = r.src.donjon ? scDonjons60().filter((i) => !r.hors[i] && SC.donnees.butinDonjons?.[i]) : [];
  const parSlotT = wsOn ? wsCandidats(c, r, s.class) : scCandidats(c, r);
  const lignesT = new Map();
  for (const l of Object.values(parSlotT)) for (const cd of l) if (!lignesT.has(cd.id)) lignesT.set(cd.id, { id: cd.id, o: cd.o, srcs: cd.srcs });
  // butin des donjons pour toutes les classes quand « Seulement pour ta classe » est décoché
  if (!r.lootClasse) for (const dj of djs) for (const [mob, l] of SC.donnees.butinDonjons[dj]) for (const [id, pc] of l) {
    const o = scObjet(id);
    if (o && !lignesT.has(id)) lignesT.set(id, { id, o, srcs: [{ t: "donjon", i: dj, m: mob, p: pc }] });
  }
  const porteIds = new Set(Object.values(porte).map((x) => x.id));
  const nEssai = Object.values(scEssai()).filter(Boolean).length;
  const emplGen = (sl) => sl === 11 || sl === 12 ? L("Doigt", "Finger") : sl === 13 || sl === 14 ? L("Bijou", "Trinket") : NOM_EMPL[sl] || "";
  const toutes = [...lignesT.values()].map((x) => ({ ...x, empl: emplGen((EMPLACEMENTS[x.o.inv] || [])[0]),
    src: scSourceTexte(x.srcs[0], s).replace(/<[^>]+>/g, ""), g: porteIds.has(x.id) ? 0 : res?.essayer ? res.essayer(x.id) : null }));
  // emplacements cochés en haut du tableau (aucun coché : tout)
  const emplsDispo = [...new Set([...SC_SLOTS, 18].map(emplGen))].filter((e) => e && toutes.some((x) => x.empl === e));
  const filtres = new Set([...SC.filtres].filter((e) => emplsDispo.includes(e)));
  const lignes = filtres.size ? toutes.filter((x) => filtres.has(x.empl)) : toutes;
  const tri = SC.tri || { c: "g", d: -1 };
  const val = { n: (x) => x.o.n, e: (x) => x.empl, il: (x) => x.o.il || 0, src: (x) => x.src, g: (x) => x.g ?? -9 };
  lignes.sort((a, b) => { const u = val[tri.c](a), v = val[tri.c](b); return (typeof u === "string" ? u.localeCompare(v) : u - v) * tri.d || a.o.n.localeCompare(b.o.n); });
  const th = (k, lib, cls = "") => `<th class="${cls}${tri.c === k ? (tri.d > 0 ? " tri asc" : " tri") : ""}" data-tri="${k}">${lib}</th>`;
  const gainT = (x) => porteIds.has(x.id) ? `<span class="tag">${L("porté", "worn")}</span>` : !res ? ""
    : x.g === null ? (!wsOn && scHorsDps(x.o.st) ? horsDps : `<span class="sc-nul" title="${L("Pas dans la simulation (objet que tu ne peux pas porter, ou de niveau trop bas).", "Not in the simulation (an item you cannot wear, or too low level).")}">—</span>`)
    : res.essayerDetail?.(x.id).length > 1
      ? `<span class="sc-g2">${res.essayerDetail(x.id).map(([sl, g, err]) => `<span><small>${NOM_EMPL[sl]}</small>${gain(g, x.o.st, err)}</span>`).join("")}</span>`
      : gain(x.g, x.o.st, res.essayerErr?.(x.id), res.estime?.(x.id));
  const tableau = carte("tab", `${L("Objets des sources cochées", "Items from the ticked sources")}`,
    `<div class="sc-tab-tete">${bascule("lootClasse", r.lootClasse, "", L("Butin des donjons : seulement pour ta classe", "Dungeon loot: only for your class"))}`
    + (!res ? `<span class="petit">${L("Lance la simulation pour voir le gain de chaque objet.", "Run the simulation to see the gain of each item.")}</span>` : "")
    + `<span class="petit">${L("Clique un objet pour l'équiper sur ton personnage.", "Click an item to equip it on your character.")}</span></div>`
    + (nEssai ? `<div class="sc-essai">${L(`Équipement d'essai : ${nEssai} pièce${nEssai > 1 ? "s" : ""} changée${nEssai > 1 ? "s" : ""}. Lance la simulation pour voir ton résultat avec.`,
      `Test gear: ${nEssai} piece${nEssai > 1 ? "s" : ""} changed. Run the simulation to see your result with it.`)}`
      + ` <button class="sc-essai-raz" id="scEssaiRaz">${L("Remettre mon équipement", "Put my gear back")}</button></div>` : "")
    + `<div class="sc-filtres"><button class="sc-filtre${filtres.size ? "" : " on"}" data-empl="">${L("Tous", "All")}</button>`
    + emplsDispo.map((e) => `<button class="sc-filtre${filtres.has(e) ? " on" : ""}" data-empl="${esc(e)}">${esc(e)}</button>`).join("") + `</div>`
    + `<table class="sc-table${res ? " avec-gain" : ""}"><thead><tr>${th("n", L("Objet", "Item"))}${th("e", L("Emplacement", "Slot"))}${th("il", L("Niveau", "Level"), "num")}`
    + `${th("src", L("Source", "Source"))}${th("g", L("Gain", "Gain"), "num")}<th class="sc-wh">Wowhead</th></tr></thead><tbody>`
    + lignes.map((x) => `<tr class="sc-equiper" data-equiper="${x.id}" title="${L("Clique pour l'équiper sur ton personnage", "Click to equip it on your character")}">`
      + `<td><span class="sc-ligne">${icone(x.id, 22)}${lienO(x.id)}${possede(x.id)}${fxNon(x.id)}</span></td><td>${esc(x.empl)}</td><td class="num">${x.o.il || ""}</td>`
      + `<td class="sc-tab-src" title="${esc(x.srcs.map((y) => scSourceTexte(y, s).replace(/<[^>]+>/g, "")).join(" · "))}">${esc(x.src)}${x.srcs.length > 1 ? ` <span class="petit">+${x.srcs.length - 1}</span>` : ""}</td>`
      + `<td class="num">${gainT(x)}</td><td class="sc-wh"><a class="sc-wh-lien" href="${lienWowhead("item", x.id)}" target="_blank" rel="noopener" title="${L("Ouvrir sur Wowhead", "Open on Wowhead")}">Wowhead ↗</a></td></tr>`).join("")
    + `</tbody></table>`, "sc-tableau", `${lignes.length}`);

  // --- colonne de droite : bouton, résultat, réglages
  // choix de la spécialisation (par personnage) ; son rôle à côté
  const choixSpec = specs.length ? `<div class="sc-spec-ligne"><label for="scSpec">${L("Spécialisation", "Specialization")}</label><select id="scSpec">`
    + specs.map((x) => `<option value="${x.id}"${x.id === spec?.id ? " selected" : ""}>${esc(typeof nomSpec === "function" ? nomSpec(x.n) : x.n)}${x.double ? ` (${scNomRole(x.role)})` : ""}${wsVariantes(s.class, x).length || (SC_MOTEURS[`${s.class}:${x.k}`] && x.role === "dps") ? "" : " · " + (wsSansMoteur(s.class, x) ? L("pas de simulation", "no simulation") : L("bientôt", "soon"))}</option>`).join("")
    + `</select><span class="sc-role role-${spec?.role || "dps"}">${scNomRole(spec?.role || "dps")}</span></div>` : "";
  // variante de la spécialisation (préréglages de wowsims : rotation, construction) quand il y en a plusieurs
  const choixVar = vars.length > 1 ? `<div class="sc-spec-ligne"><label for="scVar">${L("Variante", "Variant")}</label><select id="scVar">`
    + vars.map((x) => `<option value="${x.cle}"${x.cle === varWs?.cle ? " selected" : ""}>${esc(wsNomVar(x))}</option>`).join("") + `</select></div>` : "";
  let droite = choixSpec + choixVar + `<div class="sc-lancer-ligne">` + `<button class="sc-lancer${perime ? " relancer" : ""}${SC.calcul ? " calcul" : ""}" id="scLancer"${SC.progres ? ` style="--prog:${SC.progres.pct}%"` : ""}${perime ? ` title="${L("Ton équipement ou les réglages ont changé depuis la dernière simulation.", "Your gear or the settings changed since the last simulation.")}"` : ""}${(ancien && t.sp == null) || !moteur || sousNiv ? " disabled" : ""}>${SC.calcul ? SC.progres?.txt || L("Calcul…", "Computing…") : perime ? L("Relancer la simulation", "Run the simulation again") : L("Lancer la simulation", "Run the simulation")}</button>`
    + `<label class="sc-iter" title="${L("Nombre de combats simulés : plus il y en a, plus le résultat est précis (et plus c'est long)", "Number of simulated fights: more is more precise (and slower)")}"><input type="number" data-sc="iter" min="100" max="10000" step="100" value="${scIterations(r)}"> ${L("combats", "fights")}</label></div>`
    // barre de progression de l'étape en cours, sous le bouton (pleine, couleur du thème, pourcentage écrit)
    + (SC.calcul ? `<div class="sc-prog" id="scProg"><i style="width:${SC.progres?.pct || 0}%"></i><span>${SC.progres?.pct || 0} %</span></div>` : "")
    + (sousNiv ? `<div class="sc-alerte sc-sousniv">${L(`Ton personnage est niveau ${s.level}. La simulation ne sait simuler que le niveau 60 (sorts, talents et stats d'un personnage 60) : un chiffre maintenant serait celui d'un personnage 60, pas le tien.`,
      `Your character is level ${s.level}. The simulation can only sim level 60 (spells, talents and stats of a level 60 character): a number now would be a level 60 character's, not yours.`)}`
      + ` <button id="scForcer" class="sc-forcer">${L("Simuler quand même au niveau 60", "Sim at level 60 anyway")}</button></div>` : "")
    + (t.sp == null && ancien ? `<div class="petit sc-centre-txt">${L("Tape /sc en jeu pour relever tes valeurs de sorts.", "Type /sc in game to read your spell values.")}</div>` : "");
  let resultat = "";
  if (SC.erreur && !SC.calcul) resultat += `<div class="sc-alerte">${L("La simulation a échoué", "The simulation failed")} (${esc(SC.erreur)}).</div>`;
  if (res?.ws) {
    resultat += wsCarteResultat(res, r);
  } else if (res) {
    const d0 = res.d0, dO = res.dOpt, T = r.duree;
    const err = d0.err ?? scErreur(d0, T);
    resultat += `<div class="sc-dps"><img src="icones/simc/givre.png" alt="">${L("Givre", "Frost")} <b>${Math.round(d0.dg / T)}</b> ${L("dégâts par seconde", "damage per second")}`
      + `${err ? ` <span class="sc-err" title="${L("Marge d'erreur à 95 % : plus il y a de combats simulés, plus elle est petite", "95% error margin: the more fights simulated, the smaller it is")}">± ${chiffre(err, 1)}</span>` : ""}</div>`
      + `<div class="sc-barre" title="${L("Ton équipement par rapport au meilleur ensemble", "Your gear compared with the best set")}"><i style="width:${Math.min(100, d0.dg / dO.dg * 100).toFixed(1)}%;background-size:${(100 / Math.max(0.01, Math.min(1, d0.dg / dO.dg))).toFixed(1)}% 100%"></i></div>`
      + scTotaux(d0, dO)
      + (res.dNu ? scBloc(L("Ce que vaut l'équipement", "What the gear is worth"),
        L("Dégâts simulés sur les mêmes combats,\nsans aucune pièce, avec ton équipement,\net avec le meilleur ensemble trouvé.\nLes gains des objets sont en % de tes dégâts actuels.",
          "Damage simulated on the same fights,\nwith no gear at all, with your gear,\nand with the best set found.\nItem gains are in % of your current damage."),
        [[L("Sans équipement", "No gear"), `${Math.round(res.dNu.dps)} dps`],
          [L("Ton équipement", "Your gear"), `${Math.round(d0.dps)} dps <small class="sc-plus">+${Math.round(d0.dps - res.dNu.dps)}</small>`],
          [L("Meilleur ensemble", "Best set"), `${Math.round(dO.dps)} dps <small class="sc-plus">+${Math.round(dO.dps - d0.dps)}</small>`]]) : "")
      // deux blocs courts (part des dégâts, valeur des stats) ; tout le reste est dans le ⓘ du titre
      + scBloc(L("Part des dégâts", "Damage share"), "", [["fb", "Frostbolt"], ["il", "Ice Lance"], ["coc", "Cone of Cold"], ["am", "Arcane Missiles"], ["armes", L("Arme (déclenchement)", "Weapon proc")]]
        .filter(([k]) => d0.part[k] > 0.0005).map(([k, n]) => [n, `${chiffre(d0.part[k] * 100, 1)} %`]))
      + (res.poids ? scBloc(L("Valeur des stats", "Stat values"),
        L("Ce que rapporte un point de chaque stat,\ncomparé à un point de puissance des sorts.\nCalculé autour de ton équipement,\nsur les mêmes combats.",
          "What one point of each stat is worth,\ncompared with one point of spell power.\nWorked out around your gear,\non the same fights."),
        res.poids.map((w) => [{ sp: L("Puissance", "Spell power"), crit: L("1 % critique", "1% crit"), hit: L("1 % toucher", "1% hit"), int: L("Intelligence", "Intellect"), spi: L("Esprit", "Spirit"), mp5: L("Mana/5 s", "Mp5") }[w.k], chiffre(w.v, 2)])) : "")
      + (d0.manque ? `<div class="sc-alerte">${L(`À court de mana : ${chiffre(d0.oom, 1)} s par combat à attendre.`, `Out of mana: ${chiffre(d0.oom, 1)} s per fight spent waiting.`)}</div>` : "");
  } else if (!moteur) {
    resultat += `<div class="petit">${L("Pas encore de simulation pour cette spécialisation.", "No simulation for this spec yet.")}</div>`;
  } else {
    resultat += `<div class="petit">${wsOn && spec?.role === "soin" ? L("Lance la simulation pour voir tes soins et le meilleur ensemble.", "Run the simulation to see your healing and the best set.")
      : wsOn && spec?.role === "tank" ? L("Lance la simulation pour voir ta menace, ta survie et le meilleur ensemble.", "Run the simulation to see your threat, survival and the best set.")
        : L("Lance la simulation pour voir tes dégâts et le meilleur ensemble.", "Run the simulation to see your damage and the best set.")}</div>`;
  }
  // ⓘ du résultat : comment la simulation a été faite, ce qui n'est pas compté, les remarques ; une idée par ligne
  const lignesInfo = [];
  if (wsOn) {
    if (res) lignesInfo.push(...wsLignesInfo(res));
    else lignesInfo.push(L("SIMULATION", "SIMULATION"), L(`• wowsims/forever, variante « ${wsNomVar(varWs)} ».`, `• wowsims/forever, variant "${wsNomVar(varWs)}".`));
  } else if (res) {
    const d0 = res.d0;
    lignesInfo.push(L("SIMULATION", "SIMULATION"),
      L(`• ${res.N} combats de ${r.duree} s contre un boss de niveau 63 immobile (type Patchwerk).`, `• ${res.N} fights of ${r.duree} s against a stationary level 63 boss (Patchwerk style).`),
      L(`• ${res.nSims} ensembles joués sort par sort, sur les mêmes combats que ton équipement.`, `• ${res.nSims} sets played spell by spell, on the same fights as your gear.`),
      L("• Le ± après un résultat est sa marge d'erreur à 95 %.", "• The ± after a result is its 95% error margin."),
      "", L("TON COMBAT MOYEN", "YOUR AVERAGE FIGHT"),
      L(`• ${chiffre(d0.gele * 100, 1)} % des sorts lancés sous Fingers of Frost.`, `• ${chiffre(d0.gele * 100, 1)}% of casts under Fingers of Frost.`),
      L(`• ${chiffre(d0.gemmes, 1)} gemme(s), ${chiffre(d0.potions, 1)} potion(s) et ${chiffre(d0.evoc, 2)} Évocation.`, `• ${chiffre(d0.gemmes, 1)} gem(s), ${chiffre(d0.potions, 1)} potion(s) and ${chiffre(d0.evoc, 2)} Evocation.`));
    if (d0.oom > 0.05) lignesInfo.push(L(`• ${chiffre(d0.oom, 1)} s à attendre le mana.`, `• ${chiffre(d0.oom, 1)} s waiting for mana.`));
    lignesInfo.push("");
  }
  if (!wsOn) lignesInfo.push(L("PAS COMPTÉ", "NOT COUNTED"),
    L("• La hâte (Mind Quickening Gem) et le temps de vol de Frostbolt.", "• Haste (Mind Quickening Gem) and Frostbolt travel time."),
    L("• Les effets à l'utilisation canalisés (Circle of Flame) et les déclenchements sur coup d'arme ou de baguette (Mana Channeling Wand).", "• Channeled use effects (Circle of Flame) and procs on weapon or wand hits (Mana Channeling Wand)."),
    L("• La cible n'a aucune résistance au Givre, donc aucune résistance partielle.", "• The target has no Frost resistance, so no partial resists."));
  if (res?.notes.length) lignesInfo.push("", L("À SAVOIR", "GOOD TO KNOW"), ...res.notes.map((n) => "• " + n.replace(/<[^>]+>/g, "")));
  const info = `<span class="sc-info" title="${esc(lignesInfo.join("\n"))}">ⓘ</span>`;
  const resume = !res ? "" : !res.ws ? `${Math.round(res.d0.dg / r.duree)} dps`
    : res.role === "tank" ? `${Math.round(wsMoy(res.d0.m.threat))} ${L("menace/s", "tps")}` : `${Math.round(res.d0.dps)} ${res.unite}`;
  const cRes = carte("res", `${L("Résultat", "Result")} ${info}`, resultat, "", resume);

  // six colonnes : la fiche ; les réglages ; le résultat et le meilleur ensemble ; les buffs ; les consommables ; les
  // sources. Dessous, sur toute la largeur, le tableau des objets (chaque fenêtre se replie avec sa flèche)
  // réglages et résultat côte à côte, de même hauteur ; meilleur ensemble (ou objet choisi) dessous, sur les deux
  el.innerHTML = `<div class="sc-vue"><div class="sc-gauche">${fiche}${droite}</div>`
    + `<div class="sc-milieu"><div class="sc-milieu-haut">${reglages}${cRes}</div>${dessous}</div>`
    + (ancien || wsOn ? `<div class="sc-droite2">${reglagesB}</div><div class="sc-droite3">${reglagesC}</div>` : "")
    + `<div class="sc-droite4">${sources}</div>${tableau}</div>`;
  scModele(el.querySelector("#scModele"), scModeleDe(s));

  // filtre du tableau : plusieurs emplacements à la fois ; « Tous » enlève le filtre
  // nom d'un buff ou d'un consommable : un lien (pour l'infobulle), mais le clic coche ou décoche comme le reste de la ligne
  el.querySelectorAll(".sc-bascule .sc-tip").forEach((a) => a.onclick = (ev) => {
    ev.preventDefault();
    const inp = a.closest(".sc-bascule").querySelector("input");
    inp.checked = !inp.checked;
    inp.dispatchEvent(new Event("change", { bubbles: true }));
  });
  el.querySelectorAll(".sc-filtre[data-empl]").forEach((x) => x.onclick = () => {
    const e = x.dataset.empl;
    if (!e) SC.filtres.clear(); else if (SC.filtres.has(e)) SC.filtres.delete(e); else SC.filtres.add(e);
    dessinerSimcVue();
  });
  // clic sur une ligne d'objet : équipé sur le personnage (le lien Wowhead garde son infobulle au survol, il s'ouvre par
  // la dernière colonne)
  el.querySelectorAll(".sc-table tr[data-equiper]").forEach((x) => x.onclick = (ev) => {
    if (ev.target.closest(".sc-wh-lien")) return;
    ev.preventDefault();
    if (SC.calcul) return;
    scEquiperEssai(+x.dataset.equiper, c0.s, s, res);
    dessinerSimcVue();
  });
  const raz = el.querySelector("#scEssaiRaz");
  if (raz) raz.onclick = () => { SC.essai = {}; SC.essaiAvant = null; scSauverEssai(); SC.cle = null; dessinerSimcVue(); };
  const ensEq = el.querySelector("#scEnsEquiper");
  if (ensEq) ensEq.onclick = () => { if (!SC.calcul && res?.ens) { scEquiperEnsemble(res.ens, c0.s); dessinerSimcVue(); } };
  const ensDe = el.querySelector("#scEnsDeseq");
  if (ensDe) ensDe.onclick = () => { if (!SC.calcul) { scDesequiperEnsemble(); dessinerSimcVue(); } };
  el.querySelectorAll(".sc-table th[data-tri]").forEach((x) => x.onclick = () => {
    const k = x.dataset.tri, t0 = SC.tri || { c: "g", d: -1 };
    SC.tri = { c: k, d: t0.c === k ? -t0.d : (k === "g" || k === "il" ? -1 : 1) };
    dessinerSimcVue();
  });
  el.querySelectorAll("details[data-pli]").forEach((d) => d.ontoggle = () => {
    if (d.open) SC.replies.delete(d.dataset.pli); else SC.replies.add(d.dataset.pli);
    try { localStorage.setItem("simc_replies", JSON.stringify([...SC.replies])); } catch { /* stockage indisponible */ }
  });
  el.querySelectorAll("details[data-acc]").forEach((d) => d.ontoggle = () => {
    if (d.open) SC.ouverts.add(d.dataset.acc); else SC.ouverts.delete(d.dataset.acc);
  });
  el.querySelectorAll(".sc-slot[data-slot]:not(.inerte)").forEach((x) => x.onclick = (ev) => {
    ev.preventDefault(); // l'icône est un lien Wowhead (infobulle au survol) : le clic choisit l'emplacement
    const sl = +x.dataset.slot;
    SC.slot = SC.slot === sl ? null : sl;
    dessinerSimcVue();
  });
  const selSpec = el.querySelector("#scSpec");
  if (selSpec) selSpec.onchange = () => {
    localStorage.setItem(`fr_sc_spec_${persoVu()}`, JSON.stringify(selSpec.value));
    SC.cle = null; SC.erreur = null;
    dessinerSimcVue();
  };
  const selVar = el.querySelector("#scVar");
  if (selVar) selVar.onchange = () => {
    localStorage.setItem(`fr_sc_var_${persoVu()}_${s.class}:${spec.id}`, JSON.stringify(selVar.value));
    SC.cle = null; SC.erreur = null;
    dessinerSimcVue();
  };
  el.querySelectorAll(".rec[data-it]").forEach((x) => x.onclick = () => window.open(lienWowhead("item", x.dataset.it), "_blank", "noopener"));
  const pliDj = el.querySelector(".sc-pli-dj");
  if (pliDj) pliDj.onclick = (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    const liste = pliDj.closest(".sc-bascule").nextElementSibling;
    const plie = !pliDj.classList.contains("plie");
    pliDj.classList.toggle("plie", plie);
    if (liste?.classList.contains("sc-sous-liste")) liste.hidden = plie;
    localStorage.setItem("fr_sc_djPlie", plie ? "1" : "0");
  };
  const forcer = el.querySelector("#scForcer");
  if (forcer) forcer.onclick = () => { SC.forcer60 = persoVu(); SC.cle = null; dessinerSimcVue(); };
  const btn = el.querySelector("#scLancer");
  if (btn) btn.onclick = async () => {
    if (SC.calcul) return;
    SC.calcul = true;
    SC.progres = { txt: L("Calcul…", "Computing…"), pct: 0 };
    dessinerSimcVue();
    // avancement sur le bouton lui-même (le reste de la page n'est pas redessiné pendant le calcul)
    const maj = (lib, f, n) => {
      SC.progres = { txt: `${lib}${n > 1 ? ` ${f}/${n}` : "…"}`, pct: n > 0 ? Math.round(f / n * 100) : 0 };
      const b = document.getElementById("scLancer");
      if (b) { b.textContent = SC.progres.txt; b.style.setProperty("--prog", SC.progres.pct + "%"); }
      const pb = document.getElementById("scProg");
      if (pb) { pb.querySelector("i").style.width = SC.progres.pct + "%"; pb.querySelector("span").textContent = SC.progres.pct + " %"; }
    };
    SC.erreur = null;
    try {
      SC.res = wsOn ? await wsCalculer(c, scReglages(), maj) : await scCalculer(c, scReglages(), maj);
      SC.resCle = scCleCalcul(s, scReglages());
      SC.resPerso = persoVu();
    } catch (e) {
      console.error(e);
      SC.erreur = e?.message || String(e);
    } finally {
      SC.calcul = false;
      SC.progres = null;
      SC.cle = null;
      dessinerSimcVue();
    }
  };
  el.querySelectorAll("[data-sc]").forEach((i) => i.onchange = () => {
    const n = scReglages();
    const k = i.dataset.sc;
    const v = i.type === "checkbox" ? i.checked : k === "lootDonjon" || k === "phase" || k === "wsSoins" || k === "wsBoss" || k === "wsMoment" || k === "wsSaison" ? i.value : i.tagName === "SELECT" ? +i.value : Math.max(+i.min || 0, +i.value || 0);
    const [grp, id] = k.split(":");
    if (id === undefined) n[k] = v;
    else if (grp === "raid") n.raids[id] = v;
    else if (grp === "src") n.src[id] = v;
    else if (grp === "buff") n.buffs[id] = v;
    else if (grp === "debuff") n.debuffs[id] = v;
    else if (grp === "conso") n.conso[id] = v;
    else if (grp === "hors") n.hors[id] = !v;
    else if (grp === "wsoff") { if (v) delete n.wsOff[id]; else n.wsOff[id] = true; }
    scGarder(n);
    dessinerSimcVue();
  });
}
// niveau d'objet moyen de l'équipement porté : 17 emplacements (chemise et tabard à part), une arme à deux mains sans
// main gauche compte deux fois
const SC_EMPL_NIV = [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18];
function scObjetNiv(id) { return MOD.objets?.[id] || SC.donnees?.objets?.[id] || null; }
function scNiveauMoyen(equip) {
  const par = {};
  for (const [slot, id] of equip || []) par[slot] = scObjetNiv(id);
  let total = 0;
  for (const sl of SC_EMPL_NIV) total += par[sl]?.il || 0;
  if (par[16]?.inv === 17 && !par[17]) total += par[16].il || 0;
  return total / SC_EMPL_NIV.length;
}
// couleur : la qualité dont les objets de ton niveau ont ce niveau d'objet (médiane des objets de qualité Inhabituelle,
// Rare, Épique, Légendaire demandant entre ton niveau − 5 et ton niveau), plus sombre en bas de la plage, plus claire en haut
const SC_QUALITES = [[1, "Commun", "Common", 0, 0, 100], [2, "Inhabituel", "Uncommon", 115, 100, 50], [3, "Rare", "Rare", 211, 100, 43],
  [4, "Épique", "Epic", 283, 84, 57], [5, "Légendaire", "Legendary", 30, 100, 50]];
const SC_PLAGES = new Map();
function scPlagesNiveau(niv) {
  if (SC_PLAGES.has(niv)) return SC_PLAGES.get(niv);
  const par = {};
  for (const o of Object.values(MOD.objets || SC.donnees?.objets || {})) {
    if (!o?.il || !o.inv || o.inv === 4 || o.inv === 19 || (o.c !== 2 && o.c !== 4)) continue;
    if ((o.nr || 0) > niv || (o.nr || 0) < niv - 5) continue;
    (par[o.q] ||= []).push(o.il);
  }
  const med = (l) => { l.sort((a, b) => a - b); return l[Math.floor(l.length / 2)]; };
  const debuts = SC_QUALITES.map(([q]) => (par[q]?.length ? med(par[q]) : null));
  // une qualité sans objet à ce niveau, ou plus basse que la précédente, reprend le début de la précédente
  for (let i = 1; i < debuts.length; i++) if (debuts[i] == null || debuts[i] < debuts[i - 1]) debuts[i] = debuts[i - 1];
  SC_PLAGES.set(niv, debuts);
  return debuts;
}
function scPastilleNiveau(s, res) {
  if (!s.equip?.length) return "";
  const moy = scNiveauMoyen(s.equip);
  const debuts = scPlagesNiveau(s.level || 60);
  let i = 0;
  while (i + 1 < debuts.length && debuts[i + 1] != null && moy >= debuts[i + 1] && debuts[i + 1] > debuts[i]) i++;
  const [, nFr, nEn, h, sat, lum] = SC_QUALITES[i];
  const bas = debuts[i] ?? 0, haut = i + 1 < debuts.length && debuts[i + 1] > bas ? debuts[i + 1] : bas + 15;
  const f = Math.max(0, Math.min(1, (moy - bas) / Math.max(1, haut - bas)));
  // Commun : du gris au blanc ; les autres : de la teinte sombre à la teinte claire
  const l = i === 0 ? 55 + 45 * f : lum - 18 + 30 * f;
  const coul = `hsl(${h} ${sat}% ${Math.min(92, l).toFixed(0)}%)`;
  const best = res?.ens ? scNiveauMoyen(SC_SLOTS.map((sl) => [sl, res.ens[sl]?.id]).filter(([, id]) => id)) : null;
  const titre = L(`Niveau d'objet moyen ${chiffre(moy, 1)} (${SC_EMPL_NIV.length} emplacements). Couleur ${nFr} : les objets ${nFr.toLowerCase()}s de ton niveau sont autour de ${bas}${best ? `. Meilleur ensemble : ${chiffre(best, 1)}` : ""}.`,
    `Average item level ${chiffre(moy, 1)} (${SC_EMPL_NIV.length} slots). ${nEn} color: ${nEn.toLowerCase()} items of your level are around ${bas}${best ? `. Best set: ${chiffre(best, 1)}` : ""}.`);
  return `<span class="sc-niv" style="--c:${coul}" title="${esc(titre)}"><small>${L("iLvl", "iLvl")}</small>${Math.round(moy)}</span>`;
}
// couleurs des classes (celles du jeu, RAID_CLASS_COLORS)
const SC_COULEURS_CLASSES = { Druide: "#FF7D0A", Druid: "#FF7D0A", Chasseur: "#ABD473", Hunter: "#ABD473", Mage: "#69CCF0",
  Paladin: "#F58CBA", "Prêtre": "#FFFFFF", Priest: "#FFFFFF", Voleur: "#FFF569", Rogue: "#FFF569", Chaman: "#0070DE",
  Shaman: "#0070DE", "Démoniste": "#9482C9", Warlock: "#9482C9", Guerrier: "#C79C6E", Warrior: "#C79C6E" };
// ce que le meilleur ensemble donne au total, comparé à ton équipement (buffs et réglages compris)
function scTotaux(d0, dO) {
  const ligne = (lib, v0, v1, dec, unite = "") => {
    // écart entre les valeurs affichées (arrondies), pour qu'il tombe juste avec les deux colonnes
    const k = Math.pow(10, dec);
    const dv = (Math.round(v1 * k) - Math.round(v0 * k)) / k;
    const d = !dv ? "" : ` <span class="${dv > 0 ? "sc-plus" : "sc-moins"}">${dv > 0 ? "+" : "−"}${chiffre(Math.abs(dv), dec)}${unite}</span>`;
    return `<div class="sc-tot"><span>${lib}</span><i>${chiffre(v0, dec)}${unite}</i><b>${chiffre(v1, dec)}${unite}</b><em>${d}</em></div>`;
  };
  const note = L("Les deux colonnes comptent les buffs et consommables cochés, la fiche du personnage montre tes stats relevées en jeu.", "Both columns include the ticked buffs and consumables, the character sheet shows your stats as read in game.");
  const tete = `<div class="sc-tot sc-tot-t"><span></span><i title="${note}">${L("Toi", "You")} ⓘ</i><b>${L("Meilleur", "Best")}</b><em></em></div>`;
  return `<div class="sc-totaux">${tete}${tete}`
    + ligne(L("Puissance", "Spell power"), d0.sp, dO.sp, 0)
    + ligne(L("Critique", "Crit"), d0.crit, dO.crit, 1, " %")
    + ligne(L("Toucher", "Hit"), d0.hit, dO.hit, 1, " %")
    + ligne("Mana", d0.mana, dO.mana, 0)
    + ligne(L("Intelligence", "Intellect"), d0.int, dO.int, 0)
    + ligne(L("Esprit", "Spirit"), d0.spi, dO.spi, 0)
    + ligne(`<span title="${L("Mana rendu toutes les 5 secondes pendant que tu lances des sorts", "Mana regained every 5 seconds while casting")}">${L("Mana/5 s", "Mp5")}</span>`, d0.regen * 5, dO.regen * 5, 0)
    + ligne(L("Dégâts/s", "DPS"), d0.dg / SC_DUREE(), dO.dg / SC_DUREE(), 0)
    + `</div>`;
}
// petit bloc du résultat : un titre doré (et son ⓘ), puis des paires nom / valeur
function scBloc(titre, aide, paires) {
  if (!paires.length) return "";
  return `<div class="sc-bloc"><div class="sc-bloc-t">${titre}${aide ? ` <span class="sc-info" title="${esc(aide)}">ⓘ</span>` : ""}</div>`
    + `<div class="sc-bloc-l">${paires.map(([n, v]) => `<span><small>${n}</small><b>${v}</b></span>`).join("")}</div></div>`;
}
function SC_DUREE() { return scReglages().duree || 180; }
// les 5 premiers d'une liste classée, plus l'enchantement porté s'il est plus loin
function scTop5(l, porte) {
  const top = l.slice(0, 5);
  const p = porte && l.find((e) => e.id === porte);
  if (p && !top.includes(p)) top.push(p);
  return top;
}
// texte d'un bonus de set : « +8 à toutes les résistances » quand les cinq écoles ont la même valeur
function scTexteBonus(st) {
  const res = ["res_feu", "res_nature", "res_givre", "res_ombre", "res_arcanes"];
  const x = { ...st };
  const parts = [];
  if (res.every((k) => x[k] && x[k] === x.res_feu)) {
    parts.push(`+${x.res_feu} ${L("à toutes les résistances", "all resistances")}`);
    res.forEach((k) => delete x[k]);
  }
  if (x.soins && x.puiss_sorts) delete x.soins;
  const r = statsCourtes(x);
  return [...parts, r].filter(Boolean).join(", ");
}
function statsCourtes(st) {
  return Object.entries(st || {}).map(([k, v]) => k === "stats_pct" ? `+${v} % ${L("stats", "stats")}` : k.endsWith("_pct") ? `+${v} % ${NOM_STAT[k.replace("_sorts_pct", "")] || k}` : `+${v} ${NOM_STAT[k] || k}`).join(", ");
}
