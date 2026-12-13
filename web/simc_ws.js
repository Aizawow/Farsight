// Farsight : Simulation Craft pour toutes les spécialisations, simulées par wowsims/forever (wowsimcli,
// licence MIT) au travers du compagnon (/api/sim, simwow.py). Chargé après simc.js.
//
// Données : data/wowsims/ (base/construire_wowsims.py) : une variante par spécialisation (réglages complets au format
// SIML tirés des préréglages du site wowsims : rotation APL, buffs, consommables, rencontre), la correspondance des
// talents, les objets et enchantements que wowsims connaît, avec leurs sources.
//
// Calcul (bouton « Lancer la simulation ») :
// - réglage de la variante + ton personnage : race, talents relevés par l'addon, équipement porté (une pièce que wowsims
//   ne connaît pas est retirée et signalée), durée du combat ;
// - mesure selon le rôle, comme le site wowsims (spec.ts de chaque spécialisation) : dégâts par seconde, soins par
//   seconde, ou pour un tank une note qui mêle menace et survie avec les proportions de wowsims (guerrier : 0,6 menace
//   + 1,15 TMI ; ours : 0,486 dégâts + 0,173 TMI ; paladin : menace + dégâts subis) ;
// - poids de chaque stat (la liste de stats de la spécialisation sur wowsims, mêmes pas : 10 points, 100 d'armure, 1 %
//   pour un score), mesurés autour de ton équipement sur les mêmes combats (même graine) ;
// - chaque pièce candidate est classée avec ces poids, les meilleures de chaque emplacement (et celles à effet, que
//   les poids ne voient pas) sont simulées à la place de la tienne ; même chose pour les enchantements ;
// - meilleur ensemble : les meilleures pièces simulées posées ensemble, puis une pièce à la fois tant que wowsims
//   trouve mieux.
"use strict";

const WS = { idx: null, tal: null, obj: null, ench: null, textes: {}, pret: null, absent: false };
const WS_FICHIERS = "data/wowsims/";
const WS_GRAINE = 20261208;
// emplacement du jeu → nom de l'emplacement en SIML
const WS_EMPL = { 1: "head", 2: "neck", 3: "shoulder", 15: "back", 5: "chest", 9: "wrist", 10: "hands", 6: "waist", 7: "legs",
  8: "feet", 11: "finger1", 12: "finger2", 13: "trinket1", 14: "trinket2", 16: "main_hand", 17: "off_hand", 18: "ranged" };
const WS_AUTRE = { 11: 12, 12: 11, 13: 14, 14: 13, 16: 17, 17: 16 };
// stats de wowsims (proto Stat) : nom SIML, pas du poids (stat_weight.go : 10 points, 100 pour l'armure et la
// pénétration d'armure, 1 % pour un score), poids au-dessus seulement (toucher, expertise, pénétration des sorts, vie/5 s)
const WS_STATS = {
  0: ["strength", 10], 1: ["agility", 10], 2: ["stamina", 10], 3: ["intellect", 10], 4: ["healing_power", 10], 5: ["spell_damage", 10],
  6: ["arcane_damage", 10], 7: ["fire_damage", 10], 8: ["frost_damage", 10], 9: ["holy_damage", 10], 10: ["nature_damage", 10],
  11: ["shadow_damage", 10], 12: ["spell_piercing", 10, true], 13: ["spirit", 10], 14: ["attack_power", 10], 15: ["ranged_attack_power", 10],
  16: ["feral_attack_power", 10], 17: ["hit_rating", 10, true], 18: ["crit_rating", 14], 19: ["haste_rating", 10], 20: ["armor_penetration", 100],
  21: ["expertise_rating", 10, true], 22: ["defense_rating", 10], 23: ["block_rating", 5], 24: ["block_value", 10], 25: ["dodge_rating", 12],
  26: ["parry_rating", 15], 27: ["armor", 100], 28: ["bonus_armor", 100], 29: ["health", 10], 30: ["mana", 10], 31: ["mp5", 10],
  37: ["physical_damage", 10], 39: ["hp5", 10, true],
};
// dégâts par seconde des armes (pseudo stats 0, 1, 2), pas de 5 comme wowsims
const WS_PSEUDO = { 0: ["main_hand_dps", 5], 1: ["off_hand_dps", 5], 2: ["ranged_dps", 5] };
const WS_NOM_STAT = LX({
  0: "Force", 1: "Agilité", 2: "Endurance", 3: "Intelligence", 4: "Puissance des soins", 5: "Puissance des sorts", 6: "Dégâts des Arcanes",
  7: "Dégâts de Feu", 8: "Dégâts de Givre", 9: "Dégâts du Sacré", 10: "Dégâts de Nature", 11: "Dégâts d'Ombre", 12: "Pénétration des sorts",
  13: "Esprit", 14: "Puissance d'attaque", 15: "Puissance d'attaque à distance", 16: "Puissance d'attaque (formes)", 17: "Score de toucher",
  18: "Score de critique", 19: "Score de hâte", 20: "Pénétration d'armure", 21: "Score d'expertise", 22: "Score de défense",
  23: "Score de blocage", 24: "Valeur de blocage", 25: "Score d'esquive", 26: "Score de parade", 27: "Armure", 28: "Armure bonus",
  29: "Points de vie", 30: "Mana", 31: "Mana/5 s", 37: "Dégâts physiques", 39: "Vie/5 s",
  p0: "DPS de l'arme (main droite)", p1: "DPS de l'arme (main gauche)", p2: "DPS de l'arme à distance",
}, {
  0: "Strength", 1: "Agility", 2: "Stamina", 3: "Intellect", 4: "Healing power", 5: "Spell damage", 6: "Arcane damage", 7: "Fire damage",
  8: "Frost damage", 9: "Holy damage", 10: "Nature damage", 11: "Shadow damage", 12: "Spell penetration", 13: "Spirit", 14: "Attack power",
  15: "Ranged attack power", 16: "Feral attack power", 17: "Hit rating", 18: "Crit rating", 19: "Haste rating", 20: "Armor penetration",
  21: "Expertise rating", 22: "Defense rating", 23: "Block rating", 24: "Block value", 25: "Dodge rating", 26: "Parry rating", 27: "Armor",
  28: "Bonus armor", 29: "Health", 30: "Mana", 31: "Mp5", 37: "Physical damage", 39: "Hp5",
  p0: "Weapon DPS (main hand)", p1: "Weapon DPS (off hand)", p2: "Ranged weapon DPS",
});
// stats pesées par spécialisation : epStats et epPseudoStats du spec.ts de wowsims (armes ajoutées pour la main gauche
// et l'arme à distance quand la classe s'en sert, pour classer les armes), stat de référence (epReferenceStat) et
// proportions des mesures (epRatios : dps, hps, tps, dtps, tmi ; défauts de player.ts sinon), référence des mesures de
// tank (tankRefStat, Armor sans réglage)
const WS_SPECS = {
  "DRUID:0": { st: [3, 5, 6, 10, 12, 17, 18, 19, 31, 13], ref: 5 },
  "DRUID:1d": { st: [0, 1, 14, 37, 17, 21, 18, 19, 20], ps: [0], ref: 0 },
  "DRUID:1t": { st: [2, 39, 1, 0, 14, 27, 28, 25, 22, 17, 18, 19, 21, 37, 20], ps: [0], ref: 0, ratios: { dps: 0.4860504938346992, tmi: 0.1726976328525934 }, refTank: 27 },
  "HUNTER": { st: [1, 0, 3, 13, 31, 14, 15, 20, 17, 19, 18, 21, 37], ps: [2, 0, 1], ref: 1 },
  "MAGE": { st: [3, 13, 5, 6, 8, 7, 12, 17, 18, 19, 30, 31], ref: 5 },
  "PALADIN:0": { st: [3, 13, 4, 18, 19, 31, 30, 5], ref: 4 },
  "PALADIN:1": { st: [2, 39, 0, 5, 9, 1, 14, 17, 19, 18, 20, 21, 22, 23, 24, 25, 26, 27, 28], ps: [0], ref: 0, ratios: { threat: 1, dtps: 1 }, refTank: 27 },
  "PALADIN:2": { st: [0, 1, 3, 5, 9, 12, 14, 20, 17, 19, 18, 21, 31], ps: [0], ref: 14 },
  "PRIEST:0": { st: [3, 13, 4, 18, 19, 31, 30, 5], ref: 4 },
  "PRIEST:1": { st: [3, 13, 4, 18, 19, 31, 30, 5], ref: 4 },
  "DRUID:2": { st: [3, 13, 4, 18, 19, 31, 30, 5], ref: 4 },     // soigneurs Restauration : mêmes stats que le prêtre Sacré
  "SHAMAN:2": { st: [3, 13, 4, 18, 19, 31, 30, 5], ref: 4 },
  "PRIEST:2": { st: [3, 5, 11, 9, 12, 17, 18, 19, 30, 31, 13], ref: 5 },
  "ROGUE": { st: [1, 0, 18, 19, 17, 21, 20, 12, 14, 37], ps: [0, 1], ref: 14 },
  "SHAMAN:0": { st: [3, 13, 5, 7, 10, 12, 17, 18, 19, 31], ref: 5 },
  "SHAMAN:1": { st: [0, 1, 3, 13, 14, 17, 18, 19, 21, 20, 5, 7, 10, 12], ps: [0], ref: 14 },
  "WARLOCK": { st: [2, 3, 13, 5, 11, 7, 17, 18, 19, 12, 31], ref: 5 },
  "WARRIOR:0": { st: [0, 1, 14, 20, 17, 19, 18, 21], ps: [0, 1], ref: 0 },
  "WARRIOR:1": { st: [0, 1, 14, 20, 17, 19, 18, 21], ps: [0, 1], ref: 0 },
  "WARRIOR:2": { st: [2, 39, 0, 1, 14, 17, 19, 18, 20, 21, 22, 23, 24, 25, 26, 27, 28], ps: [0], ref: 0, ratios: { threat: 0.6, tmi: 1.15 }, refTank: 2 },
};
// race du jeu (raceId) → race en SIML
// combat : boss des raids de Forever (type de créature d'après Wowhead, terrain de la zone d'après wowsims), moment de
// la journée, saison, eau. wowsims compte avec eux les objets « contre les bêtes », « doublé la nuit », « en zone
// enneigée »… (encounter : mob_type des cibles, area_types, zone_id, time_of_day, season, in_water)
const WS_TYPES = { beast: ["Bête", "Beast"], dragonkin: ["Draconien", "Dragonkin"], demon: ["Démon", "Demon"],
  elemental: ["Élémentaire", "Elemental"], giant: ["Géant", "Giant"], humanoid: ["Humanoïde", "Humanoid"],
  mechanical: ["Machine", "Mechanical"], undead: ["Mort-vivant", "Undead"] };
const WS_TERRAINS = { forest_grassland: ["forêt et prairie", "forest and grassland"], mountainous: ["montagne", "mountainous"],
  snowy: ["neige", "snowy"], desert: ["désert", "desert"], swamp: ["marais", "swamp"], wasteland: ["terres désolées", "wasteland"],
  haunted: ["hanté", "haunted"], cavernous: ["caverne", "cavernous"], volcanic: ["volcanique", "volcanic"],
  strongholds_cities: ["places fortes et villes", "strongholds and cities"] };
const WS_MOMENTS = { day: ["Jour", "Day"], night: ["Nuit", "Night"] };
const WS_SAISONS = { spring: ["Printemps", "Spring"], summer: ["Été", "Summer"], autumn: ["Automne", "Autumn"], winter: ["Hiver", "Winter"] };
const wsLx = (t) => L(t[0], t[1]);
function wsBossChoisi(r) {
  const [raid, i] = (r.wsBoss || "").split("|");
  const x = WS.obj?.bossRaids?.[raid], b = x?.boss?.[+i];
  return b ? { raid, zone: x.zone, terrain: x.terrain || [], b } : null;
}
// champs du combat dans la carte Réglages
function wsChampsCombat(r) {
  const br = WS.obj?.bossRaids || {};
  const opt = (v, t, sel) => `<option value="${esc(v)}"${sel ? " selected" : ""}>${esc(t)}</option>`;
  const bossOpts = Object.entries(br).map(([raid, x]) => `<optgroup label="${esc(lieu(raid))}">`
    + x.boss.map((b, i) => opt(`${raid}|${i}`, `${pnjFr(b.n)} (${b.type ? wsLx(WS_TYPES[b.type]) : L("type pas connu", "type not known")})`, r.wsBoss === `${raid}|${i}`)).join("")
    + `</optgroup>`).join("");
  const bc = wsBossChoisi(r);
  const terrain = bc ? `<div class="petit sc-plein">${L("Terrain", "Terrain")} (${esc(lieu(bc.raid))}) : ${bc.terrain.map((t) => wsLx(WS_TERRAINS[t] || [t, t])).join(", ") || L("aucun", "none")}`
    + `${bc.b.type ? "" : L(". Type du boss pas encore connu : celui de la cible de la variante.", ". Boss type not known yet: the variant's target type.")}</div>` : "";
  return `<label class="sc-plein" title="${L("Le type du boss compte pour les objets « contre les bêtes, les morts-vivants… » ; son raid donne le terrain (forêt, neige, caverne…)",
    "The boss type counts for items \"against Beasts, Undead…\"; its raid gives the terrain (forest, snow, cave…)")}">${L("Cible", "Target")}</label>`
    + `<select class="sc-plein" data-sc="wsBoss">${opt("", L("Cible de la variante (sans terrain)", "The variant's target (no terrain)"), !bc)}${bossOpts}</select>${terrain}`
    + `<label title="${L("Objets « doublé la nuit / le jour ». Pas compté : aucun bonus de moment.", "\"Doubled at Night / during the Day\" items. Not counted: no time bonus.")}">${L("Moment", "Time of day")}</label>`
    + `<select data-sc="wsMoment">${opt("", L("Pas compté", "Not counted"), !r.wsMoment)}${Object.entries(WS_MOMENTS).map(([k, t]) => opt(k, wsLx(t), r.wsMoment === k)).join("")}</select>`
    + `<label title="${L("Objets qui changent avec la saison (Bulwark of Lost Seasons…)", "Items that change with the season (Bulwark of Lost Seasons…)")}">${L("Saison", "Season")}</label>`
    + `<select data-sc="wsSaison">${opt("", L("Pas comptée", "Not counted"), !r.wsSaison)}${Object.entries(WS_SAISONS).map(([k, t]) => opt(k, wsLx(t), r.wsSaison === k)).join("")}</select>`
    + `<label title="${L("Objets « doublé dans ou sur l'eau »", "\"Doubled while in or on Water\" items")}">${L("Dans l'eau", "In water")}</label>`
    + `<span><input type="checkbox" data-sc="wsEau"${r.wsEau ? " checked" : ""}></span>`;
}
const WS_RACES = { 1: "human", 2: "orc", 3: "dwarf", 4: "night_elf", 5: "undead", 6: "tauren", 7: "gnome", 8: "troll" };
// équipement par classe (capabilities_auto_gen.ts de wowsims) : armure la plus lourde, armes (2 = aussi à deux mains,
// 1 = à une main seulement ; 1 hache, 2 dague, 3 poing, 4 masse, 5 tenu en main gauche, 6 arme d'hast, 7 bouclier,
// 8 bâton, 9 épée), armes à distance (1 arc, 2 arbalète, 3 fusil, 4 de jet, 5 baguette, 6 idole, 7 libram, 8 totem)
const WS_CLASSE = { WARRIOR: 1, PALADIN: 2, HUNTER: 3, ROGUE: 4, PRIEST: 5, SHAMAN: 7, MAGE: 8, WARLOCK: 9, DRUID: 11 };
const WS_ARMURE = { WARRIOR: 4, PALADIN: 4, HUNTER: 3, SHAMAN: 3, ROGUE: 2, DRUID: 2, PRIEST: 1, MAGE: 1, WARLOCK: 1 };
const WS_ARMES = {
  WARRIOR: { 1: 2, 2: 1, 3: 1, 4: 2, 5: 1, 6: 2, 7: 1, 8: 2, 9: 2 }, PALADIN: { 1: 2, 4: 2, 5: 1, 6: 2, 7: 1, 9: 2 },
  HUNTER: { 1: 2, 2: 1, 3: 1, 6: 2, 8: 2, 9: 2 }, ROGUE: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 9: 1 }, PRIEST: { 2: 1, 4: 1, 5: 1, 8: 2 },
  SHAMAN: { 1: 2, 2: 1, 3: 1, 4: 2, 5: 1, 7: 1, 8: 2 }, MAGE: { 2: 1, 5: 1, 8: 2, 9: 1 }, WARLOCK: { 2: 1, 5: 1, 8: 2, 9: 1 },
  DRUID: { 2: 1, 3: 1, 4: 2, 5: 1, 6: 2, 8: 2 },
};
const WS_DISTANCE = { WARRIOR: [1, 2, 3, 4], PALADIN: [7], HUNTER: [1, 2, 3], ROGUE: [1, 2, 3, 4], PRIEST: [5], MAGE: [5], WARLOCK: [5], SHAMAN: [8], DRUID: [6] };
const WS_AMBIDEXTRE = new Set(["HUNTER", "ROGUE", "WARRIOR"]);
// ItemType de wowsims → emplacements du jeu
const WS_SLOTS_TYPE = { 1: [1], 2: [2], 3: [3], 4: [15], 5: [5], 6: [9], 7: [10], 8: [6], 9: [7], 10: [8], 11: [11, 12], 12: [13, 14], 14: [18] };
// variante proposée d'abord quand une spécialisation en a plusieurs
const WS_DEFAUT_VAR = { "MAGE:2": "mage_givre" };

// ---------------------------------------------------------------- données
function wsCharger() {
  WS.pret ??= (async () => {
    const lire = (f) => fetch(WS_FICHIERS + f, { cache: "no-cache" }).then((x) => { if (!x.ok) throw new Error(f); return x.json(); });
    try {
      const [idx, tal, obj] = await Promise.all([lire("index.json"), lire("talents.json"), lire("objets.json")]);
      WS.idx = idx; WS.tal = tal; WS.obj = obj;
      WS.ench = new Map();
      for (const e of obj.enchants) if (!WS.ench.has(e.id)) WS.ench.set(e.id, e);
      WS.ids = new Set(obj.ids); WS.eids = new Set(obj.eids); WS.sfx = new Set(obj.suffixes);
    } catch (e) {
      WS.absent = true;
    }
  })();
  return WS.pret;
}
async function wsTexte(cle) {
  if (!WS.textes[cle]) {
    const f = WS.idx.variantes[cle].fichier;
    const t = await (await fetch(WS_FICHIERS + f, { cache: "no-cache" })).text();
    WS.textes[cle] = wsSections(t);
  }
  return WS.textes[cle];
}
// fiche d'un objet que wowsims connaît (candidat avec ses sources, ou objet seulement portable)
function wsInfo(id) { return WS.obj?.objets[id] || WS.obj?.autres?.[id] || null; }
// objet au format de la page (nom dans la langue choisie, emplacement du jeu, qualité, sources)
function wsObjet(id) {
  const o = wsInfo(id);
  if (!o) return null;
  const fr = LANGUE === "fr" && SC.nomsFr?.item?.[id];
  return { n: fr || o.n, nEn: o.n, q: o.q, il: o.il, inv: o.inv, nr: o.nr, src: o.src || [], st: {}, ws: o };
}
function wsEnchant(id) {
  const e = WS.ench?.get(id);
  if (!e) return null;
  const fr = LANGUE === "fr" && e.sp && SC.nomsFr?.spell?.[e.sp];
  return { ...e, n: fr || e.n };
}

// ---------------------------------------------------------------- spécialisations et variantes
function wsCleSpec(classe, spec) { return spec ? `${classe}:${spec.id}` : null; }
function wsReglesSpec(classe, spec) { return WS_SPECS[`${classe}:${spec.id}`] || WS_SPECS[classe] || null; }
// variantes d'une spécialisation : celles de wowsims (l'ancien moteur Farsight du mage Givre n'est plus proposé)
function wsVariantes(classe, spec) {
  if (!WS.idx || !spec) return [];
  const l = (WS.idx.specs[wsCleSpec(classe, spec)] || []).map((k) => ({ cle: k, ...WS.idx.variantes[k] }));
  const d = WS_DEFAUT_VAR[wsCleSpec(classe, spec)];
  if (d) l.sort((a, b) => (b.cle === d) - (a.cle === d));
  return l;
}
function wsVarianteChoisie(classe, spec) {
  const l = wsVariantes(classe, spec);
  if (!l.length) return null;
  const k = lire(`fr_sc_var_${persoVu()}_${classe}:${spec.id}`, null);
  return l.find((x) => x.cle === k) || l[0];
}
function wsSansMoteur(classe, spec) { return spec ? WS.idx?.sans_moteur?.[`${classe}:${spec.id}`] || null : null; }
function wsNomVar(v) { return v ? L(v.n[0], v.n[1]) : ""; }

// ---------------------------------------------------------------- équipement : qui porte quoi, où
// même pièce : même objet, ou une autre version du même nom (comme les Signet Ring of the Bronze Dragonflight) ;
// jamais portée deux fois, même sans la mention « Unique » dans la base de wowsims
function wsMemePiece(a, b) { return !!a && !!b && (a === b || (!!wsInfo(a)?.n && wsInfo(a).n === wsInfo(b)?.n)); }
function wsPeutPorter(o, cls) {
  if (!o) return false;
  if (o.cl?.length && !o.cl.includes(WS_CLASSE[cls])) return false;
  if (o.t === 13) {
    const a = WS_ARMES[cls]?.[o.w];
    return !!a && !(o.h === 4 && a < 2);
  }
  if (o.t === 14) return (WS_DISTANCE[cls] || []).includes(o.r);
  return !(o.a && o.a > (WS_ARMURE[cls] || 4));
}
function wsSlots(o, cls) {
  if (o.t !== 13) return WS_SLOTS_TYPE[o.t] || [];
  const ambi = WS_AMBIDEXTRE.has(cls);
  if (o.h === 4 || o.h === 1) return [16];
  if (o.h === 2) return ambi ? [16, 17] : [16];
  if (o.h === 3) return o.w === 7 || o.w === 5 || ambi ? [17] : [];
  return [];
}
// enchantement posable (EnchantFits de wowsims, sim/core/itemfit) et permis à la classe
function wsEnchVa(e, o, cls) {
  if (!e || !o) return false;
  if (e.cl?.length && !e.cl.includes(WS_CLASSE[cls])) return false;
  const et = e.et || 0;
  if (et === 1 && o.h !== 4) return false;
  if (et === 4 && o.w !== 8) return false;
  if ((et === 2) !== (o.t === 13 && o.w === 7)) return false;
  if ((et === 5) !== (o.t === 13 && o.w === 5)) return false;
  if (e.t === 14) { if (![1, 2, 3].includes(o.r)) return false; } else if (o.r && o.r !== 5) return false;
  return e.t === o.t || (e.x || []).includes(o.t);
}
function wsEnchantsPour(id, cls) {
  const o = wsInfo(id);
  return o ? [...WS.ench.values()].filter((e) => wsEnchVa(e, o, cls)) : [];
}

// objets des sources cochées que la classe peut porter : { emplacement: [{ id, o, srcs }] }
function wsCandidats(c, r, cls, tous) {
  const s = c.s, faites = c.faites || new Set();
  const camp = s?.faction === "Alliance" ? 1 : s?.faction === "Horde" ? 2 : 0;
  const bit = 1 << ((WS_CLASSE[cls] || 1) - 1);
  const cote = (x) => !(camp && x.side && x.side !== 3 && x.side !== camp);
  const parSlot = {};
  for (const [ids, o] of Object.entries(WS.obj.objets)) {
    if (!tous && !wsPeutPorter(o, cls)) continue;
    if (o.pvp && !r.src.jcj && !tous) continue;   // objet JcJ (rang, champ de bataille) : seulement avec l'option JcJ
    const srcs = (o.src || []).filter((x) => x.t === "raid" ? scRaidOk(r, x.i)
      : x.t === "quete" ? !faites.has(x.q) && !(x.cl && !(x.cl & bit)) && cote(x) && !(x.pvp && !r.src.jcj) && (x.raid ? scRaidOk(r, x.raid) : r.src.quete)
        : x.t === "donjon" ? r.src.donjon && scDonjonOk(r, x.i)
          : x.t === "monde" ? !!r.src.monde
            // fabriqué avec des matériaux de raid (Malleable Essence of Nature...) : seulement avec l'option
            : x.t === "metier" ? r.src.metier && (!x.mr || !!r.src.matRaid) : r.src[x.t] && cote(x));
    if (!srcs.length) continue;
    const id = +ids, ob = wsObjet(id);
    for (const slot of tous ? (WS_SLOTS_TYPE[o.t] || (o.t === 13 ? [16] : [])) : wsSlots(o, cls)) (parSlot[slot] ??= []).push({ id, o: ob, srcs });
  }
  return parSlot;
}

// ---------------------------------------------------------------- SIML
function wsSections(txt) {
  const sec = [{ nom: "", tete: "", l: [] }];
  for (const l of txt.split(/\r?\n/)) {
    const m = /^([a-z_]+):(.*)$/.exec(l);
    if (m) sec.push({ nom: m[1], tete: m[2], l: [] }); else sec[sec.length - 1].l.push(l);
  }
  return sec;
}
function wsTexteSections(sec) {
  return sec.map((s) => (s.nom ? [`${s.nom}:${s.tete}`] : []).concat(s.l).join("\n")).join("\n");
}
function wsLigneGear(slot, x) {
  const spec = { id: x.id };
  if (x.sfx) spec.randomSuffix = x.sfx;
  if (x.e) spec.enchant = x.e;
  return `  ${WS_EMPL[slot].padEnd(10)} \`${JSON.stringify(spec)}\``;
}
function wsBonus(bonus) {
  if (!bonus) return null;
  const st = Object.entries(bonus.st || {}).filter(([, v]) => v).map(([k, v]) => `${WS_STATS[k][0]}=${v}`);
  const ps = Object.entries(bonus.ps || {}).filter(([, v]) => v).map(([k, v]) => `${WS_PSEUDO[k][0]}=${v}`);
  if (!st.length && !ps.length) return null;
  return `  bonus_stats(stats(${st.length ? st.join(", ") : "strength=0"})${ps.length ? `, pseudo_stats(${ps.join(", ")})` : ""})`;
}
// buffs et consommables à cocher (index.json « options », base/construire_wowsims.py) ; décochés : r.wsOff["section|nom"]
const WS_OPT_SEC = ["consumables", "buffs", "party_buffs", "raid_buffs", "debuffs"];
const wsOptNom = (v) => v.split(/\s+/)[0].split("=")[0];
function wsOptions(v) { return v && !v.ancien ? WS.idx?.variantes?.[v.cle]?.options || [] : []; }
function wsOptLib(o) {
  const n = o.id ? WS.idx?.noms?.[`${o.g}:${o.id}`] : null;
  const en = n?.[1] || o.n.split("_").map((m) => m.charAt(0).toUpperCase() + m.slice(1)).join(" ");
  return (LANGUE === "fr" && n?.[0]) || en;
}
function wsOff(r) { return new Set(Object.keys(r.wsOff || {}).filter((k) => r.wsOff[k])); }
// retire d'une section les valeurs décochées ; une ligne à 6 espaces continue la précédente (listes « a, b, c »)
function wsFiltrer(x, off) {
  if (!x || !off?.size) return;
  const lignes = (x.tete.trim() ? ["  " + x.tete.trim()] : []).concat(x.l);
  const ent = [];
  for (const l of lignes) {
    if (!l.trim() || l.trim().startsWith("#")) continue;
    const parts = l.split(",").map((p) => p.trim()).filter(Boolean);
    if (/^ {6}/.test(l) && ent.length) ent[ent.length - 1].push(...parts); else ent.push(parts);
  }
  const out = [];
  for (const e of ent) {
    let k = null, vals = e;
    if (x.nom === "consumables") {
      const m = /^(\S+)\s*(.*)$/.exec(e[0]);
      k = m[1]; vals = (m[2] ? [m[2]] : []).concat(e.slice(1));
    }
    const garde = vals.filter((v) => !off.has(`${x.nom}|${wsOptNom(v)}`));
    if (garde.length) out.push("  " + (k ? k + " " : "") + garde.join(", "));
  }
  x.tete = "";
  x.l = out.concat([""]);
}
// réglage complet d'une simulation : la variante, ton personnage, un ensemble et des stats en plus
const wsNb = (v, def) => (v === "" || v == null || !Number.isFinite(+v) ? def : +v);
function wsComposer(ctx, ens, bonus) {
  const sec = ctx.base.map((x) => ({ ...x, l: [...x.l] }));
  const trouver = (n) => sec.find((x) => x.nom === n);
  const tete = sec[0].l;
  if (ctx.talents) {
    const i = tete.findIndex((l) => /^talents /.test(l));
    const ligne = `talents "${ctx.talents}"`;
    if (i >= 0) tete[i] = ligne; else tete.splice(Math.max(0, tete.findIndex((l) => /^spec /.test(l))) + 1, 0, ligne);
  }
  const reg = trouver("settings");
  if (reg && ctx.race) {
    const i = reg.l.findIndex((l) => /^ {2}race \w+/.test(l));
    if (i >= 0) reg.l[i] = `  race ${ctx.race}`; else reg.l.unshift(`  race ${ctx.race}`);
  }
  if (reg && ctx.role === "soin") {
    const i = reg.l.findIndex((l) => /^ {2}healing_settings\(/.test(l));
    const ligne = `  healing_settings(assignment=${ctx.soins}, group_size=10)`;
    if (i >= 0) reg.l[i] = ligne; else reg.l.push(ligne);
  }
  const rb = trouver("raid_buffs");
  if (rb && ctx.role === "soin") {
    const i = rb.l.findIndex((l) => /^ {2}target_dummies /.test(l));
    const ligne = `  target_dummies ${ctx.soins === "raid_healing" ? 9 : 1}`;
    if (i >= 0) rb.l[i] = ligne; else rb.l.unshift(ligne);
  }
  // buffs de groupe, affaiblissements de la cible et consommables de la variante : sans ceux que tu as décochés
  for (const n of WS_OPT_SEC) wsFiltrer(trouver(n), ctx.off);
  const enc = trouver("encounter");
  if (enc) {
    const i = enc.l.findIndex((l) => /^ {2}duration \d/.test(l));
    if (i >= 0) enc.l[i] = `  duration ${ctx.duree}`; else enc.l.unshift(`  duration ${ctx.duree}`);
    const poser = (re, ligne) => { const j = enc.l.findIndex((l) => re.test(l)); if (j >= 0) enc.l[j] = ligne; else enc.l.splice(1, 0, ligne); };
    poser(/^ {2}duration_variation /, `  duration_variation ${ctx.variation}`);
    poser(/^ {2}execute_proportion_20 /, `  execute_proportion_20 ${(ctx.exec / 100).toFixed(2)}`);
    // combat : type du boss sur chaque cible, terrain et zone de son raid, moment, saison, eau
    const retirer = (re) => { for (let j = enc.l.length - 1; j >= 0; j--) if (re.test(enc.l[j])) enc.l.splice(j, 1); };
    if (ctx.boss?.b.type) enc.l = enc.l.map((l) => l.replace(/mob_type=\w+/, `mob_type=${ctx.boss.b.type}`));
    retirer(/^ {2}(area_types|zone_id|time_of_day|season|in_water)\b/);
    const fin = enc.l.length && !enc.l[enc.l.length - 1].trim() ? enc.l.length - 1 : enc.l.length;
    const ajout = [];
    if (ctx.boss?.terrain.length) ajout.push(`  area_types ${ctx.boss.terrain.join(", ")}`);
    if (ctx.boss) ajout.push(`  zone_id ${ctx.boss.zone}`);
    if (ctx.moment) ajout.push(`  time_of_day ${ctx.moment}`);
    if (ctx.saison) ajout.push(`  season ${ctx.saison}`);
    if (ctx.eau) ajout.push("  in_water");
    enc.l.splice(fin, 0, ...ajout);
    // plusieurs cibles : la cible de la variante écrite une fois par cible (une ligne targets(...) par cible)
    const t0 = enc.l.findIndex((l) => /^ {2}targets\(/.test(l));
    if (t0 >= 0 && ctx.cibles > 1) {
      let t1 = t0 + 1;
      while (t1 < enc.l.length && /^ {6}/.test(enc.l[t1])) t1++;
      const bloc = enc.l.slice(t0, t1);
      for (let k = 1; k < ctx.cibles; k++) enc.l.splice(t1, 0, ...bloc);
    }
  }
  if (reg) {
    const j = reg.l.findIndex((l) => /^ {2}reaction_time /.test(l));
    const ligne = `  reaction_time ${ctx.reaction}ms`;
    if (j >= 0) reg.l[j] = ligne; else reg.l.push(ligne);
  }
  let sim = trouver("sim");
  if (!sim) { sim = { nom: "sim", tete: "", l: [] }; sec.push(sim); }
  sim.tete = "";
  sim.l = [`  iterations ${ctx.N}`, `  fixed_rng_seed ${WS_GRAINE}`, ""];
  let gear = trouver("gear");
  if (!gear) { gear = { nom: "gear", tete: "", l: [] }; sec.splice(2, 0, gear); }
  const b = wsBonus(bonus);
  gear.tete = "";
  gear.l = SC_SLOTS.filter((sl) => ens[sl]?.id).map((sl) => wsLigneGear(sl, ens[sl])).concat(b ? [b] : [], [""]);
  return wsTexteSections(sec);
}

// talents relevés en jeu (addon : traits) au format de wowsims, « 0123-…-… » ; null s'ils ne sont pas relevés
function wsTalents(s, classe) {
  const cl = typeof T !== "undefined" ? T.arbres?.classes?.[classe] : null;
  const tr = cl && s.traits?.[cl.arbre], def = WS.tal?.[classe];
  if (!tr || !def) return null;
  const arbres = def.tailles.map((n) => new Array(n).fill(0));
  let total = 0, inconnus = 0;
  for (const [nid, v] of Object.entries(tr.n || {})) {
    const rg = Array.isArray(v) ? v[0] : v, entree = Array.isArray(v) ? v[1] : null;
    if (!rg) continue;
    const m = def.noeuds[`${nid}/${entree}`] || def.noeuds[nid];
    if (!m) { inconnus += rg; continue; }
    arbres[m[0]][m[1]] = Math.min(m[2], rg);
    total += rg;
  }
  if (!total) return null;
  return { txt: arbres.map((a) => a.join("").replace(/0+$/, "")).join("-").replace(/-+$/, ""), total, inconnus };
}

// ---------------------------------------------------------------- simulations
async function wsLot(simls, details) {
  const x = await fetch("/api/sim", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ lot: simls, details }) });
  if (!x.ok) throw new Error(`/api/sim ${x.status}`);
  const j = await x.json();
  if (j.erreur) throw new Error(j.erreur);
  return j.res;
}
// lance les travaux pas encore faits (même ensemble et mêmes stats en plus : une seule fois), par paquets
async function wsCourir(ctx, travaux, lib, progres) {
  const neufs = [];
  for (const t of travaux) {
    t.k ??= JSON.stringify([SC_SLOTS.map((sl) => t.ens[sl]?.id ? `${t.ens[sl].id}:${t.ens[sl].e || 0}:${t.ens[sl].sfx || 0}` : "-"), t.bonus || null]);
    if (!ctx.cache.has(t.k) && !neufs.some((x) => x.k === t.k)) neufs.push(t);
  }
  const PAQUET = 36;
  for (let i = 0; i < neufs.length; i += PAQUET) {
    progres(lib, i, neufs.length);
    const p = neufs.slice(i, i + PAQUET);
    const res = await wsLot(p.map((t) => wsComposer(ctx, t.ens, t.bonus)), false);
    p.forEach((t, j) => ctx.cache.set(t.k, res[j]));
    ctx.nSims += p.length;
  }
  progres(lib, neufs.length, neufs.length);
  return travaux.map((t) => ctx.cache.get(t.k));
}
const wsMoy = (m) => m?.moy ?? 0;

// ---------------------------------------------------------------- calcul complet
async function wsCalculer(c, r, progres = () => {}) {
  await wsCharger();
  const s = c.s, cls = s.class;
  const spec = scSpecChoisie(cls), v = wsVarianteChoisie(cls, spec);
  if (!v || v.ancien) throw new Error("pas de variante wowsims");
  const regles = wsReglesSpec(cls, spec) || { st: [], ref: 5 };
  const notes = [];
  const tal = wsTalents(s, cls);
  if (!tal) notes.push(L("Talents pas relevés : ceux du préréglage wowsims de la variante. Tape /sc en jeu.", "Talents not read: the wowsims preset ones of the variant. Type /sc in game."));
  else if (tal.inconnus) notes.push(L(`${tal.inconnus} point(s) de talent sans équivalent dans wowsims, pas comptés.`, `${tal.inconnus} talent point(s) with no wowsims equivalent, not counted.`));
  const race = WS_RACES[s.raceId];
  if (!race) notes.push(L("Race pas reconnue par wowsims : celle du préréglage.", "Race not known to wowsims: the preset one."));
  if ((s.level || 60) < 60) notes.push(L(`Simulé au niveau 60 (wowsims ne simule que le niveau 60), ton personnage est niveau ${s.level}.`, `Simulated at level 60 (wowsims only sims level 60), your character is level ${s.level}.`));
  const ctx = { cls, spec, v, role: v.role, base: await wsTexte(v.cle), talents: tal?.txt || null, race, N: scIterations(r),
    duree: Math.max(20, +r.duree || 180), variation: Math.max(0, wsNb(r.wsVar, 5)), exec: Math.min(100, Math.max(0, wsNb(r.wsExec, 20))),
    cibles: Math.min(10, Math.max(1, +r.wsCibles || 1)), reaction: Math.max(0, wsNb(r.wsReact, 100)), soins: r.wsSoins === "tank" ? "tank_healing" : "raid_healing", off: wsOff(r), cache: new Map(), nSims: 0,
    boss: wsBossChoisi(r), moment: WS_MOMENTS[r.wsMoment] ? r.wsMoment : "", saison: WS_SAISONS[r.wsSaison] ? r.wsSaison : "", eau: !!r.wsEau };
  if (ctx.boss) notes.push(L(`Cible : ${pnjFr(ctx.boss.b.n)} (${ctx.boss.b.type ? wsLx(WS_TYPES[ctx.boss.b.type]) : "type pas connu"}), terrain de ${lieu(ctx.boss.raid)}.`,
    `Target: ${ctx.boss.b.n} (${ctx.boss.b.type ? wsLx(WS_TYPES[ctx.boss.b.type]) : "type not known"}), terrain of ${ctx.boss.raid}.`));

  // ton équipement : seulement ce que wowsims connaît
  const depart = {}, ignores = [];
  for (const [slot, id, ench, sfx] of s.equip || []) {
    if (!WS_EMPL[slot] || !id) continue;
    if (!WS.ids.has(id)) { ignores.push(id); continue; }
    const x = { id, e: 0 };
    if (ench && WS.eids.has(ench)) x.e = ench;
    else if (ench) notes.push(L(`Enchantement ${ench} de ${scObjet(id)?.n || id} inconnu de wowsims : pas compté.`, `Enchant ${ench} on ${scObjet(id)?.n || id} unknown to wowsims: not counted.`));
    if (sfx && WS.sfx.has(sfx)) x.sfx = sfx;
    depart[slot] = x;
  }
  if (ignores.length) notes.push(L(`Pas dans la base de wowsims, retiré de la simulation : ${ignores.map((i) => scObjet(i)?.n || "#" + i).join(", ")}.`,
    `Not in the wowsims database, left out of the simulation: ${ignores.map((i) => scObjet(i)?.n || "#" + i).join(", ")}.`));

  // 1. ton équipement, avec la part de chaque sort
  progres(L("Ton équipement", "Your gear"), 0, 1);
  let r0 = (await wsLot([wsComposer(ctx, depart)], true))[0];
  if (r0.erreur && Object.values(depart).some((x) => x?.sfx)) {
    for (const x of Object.values(depart)) if (x) delete x.sfx;
    notes.push(L("Suffixes aléatoires (« of the … ») refusés par wowsims : objets simulés sans eux.", "Random suffixes (\"of the …\") refused by wowsims: items simulated without them."));
    r0 = (await wsLot([wsComposer(ctx, depart)], true))[0];
  }
  if (r0.erreur) throw new Error(r0.erreur);
  ctx.nSims += 1;

  // 2. échelle et poids : le personnage nu, ton équipement sans chaque pièce, puis chaque stat de la spécialisation
  // en plus et en moins (même graine : les mêmes combats)
  const candidats = wsCandidats(c, r, cls);
  const presentes = new Set();
  const noter = (st) => Object.entries(st || {}).forEach(([k, x]) => { if (x) presentes.add(+k); });
  for (const l of Object.values(candidats)) for (const cd of l) noter(cd.o.ws.st);
  for (const x of Object.values(depart)) { noter(wsInfo(x.id)?.st); noter(WS.ench.get(x.e)?.st); }
  for (const e of WS.ench.values()) noter(e.st);
  const ratios = regles.ratios || (ctx.role === "soin" ? { hps: 1 } : { dps: 1 });
  const refs = { dps: regles.ref, hps: regles.ref, threat: regles.ref, dtps: regles.refTank ?? 27, tmi: regles.refTank ?? 27 };
  const aPeser = [...new Set([...regles.st.filter((k) => presentes.has(k) && WS_STATS[k]), ...Object.keys(ratios).map((m) => refs[m])])];
  const pseudos = (regles.ps || []).filter((p) => p !== 1 || WS_AMBIDEXTRE.has(cls));
  const travaux = [];
  const tNu = { ens: {} };
  const tSans = {};
  for (const sl of SC_SLOTS) if (depart[sl]) tSans[sl] = { ens: { ...depart, [sl]: null } };
  const tPoids = [];
  for (const k of aPeser) {
    const [, pas, dessus] = WS_STATS[k];
    tPoids.push({ k, pas, haut: { ens: depart, bonus: { st: { [k]: pas } } }, bas: dessus ? null : { ens: depart, bonus: { st: { [k]: -pas } } } });
  }
  for (const p of pseudos) {
    const pas = WS_PSEUDO[p][1];
    tPoids.push({ k: "p" + p, p, pas, haut: { ens: depart, bonus: { ps: { [p]: pas } } }, bas: { ens: depart, bonus: { ps: { [p]: -pas } } } });
  }
  travaux.push(tNu, ...Object.values(tSans));
  for (const t of tPoids) travaux.push(t.haut, ...(t.bas ? [t.bas] : []));
  await wsCourir(ctx, travaux, L("Poids des stats", "Stat weights"), progres);
  const res = (t) => ctx.cache.get(t.k);
  // poids de chaque mesure : (avec la stat en plus − avec la stat en moins) / écart, par point
  const poidsM = (t, m) => {
    const h = res(t.haut), b = t.bas ? res(t.bas) : r0;
    if (!h || h.erreur || !b || b.erreur) return 0;
    return (wsMoy(h[m]) - wsMoy(b[m])) / (t.bas ? 2 * t.pas : t.pas);
  };
  // note d'une simulation : somme des mesures × proportion / poids de la stat de référence de la mesure (EP de wowsims)
  const div = {};
  for (const m of Object.keys(ratios)) {
    const t = tPoids.find((x) => x.k === refs[m]);
    const w = t ? poidsM(t, m) : 0;
    if (Math.abs(w) > 1e-9) div[m] = w;
    else notes.push(L(`Mesure ${m.toUpperCase()} laissée de côté : la stat de référence ne la change pas autour de ton équipement.`, `${m.toUpperCase()} measure left out: the reference stat does not change it around your gear.`));
  }
  if (!Object.keys(div).length) { div[ctx.role === "soin" ? "hps" : "dps"] = 1; }
  const note = (x) => x && !x.erreur ? Object.entries(div).reduce((a, [m, w]) => a + (ratios[m] || 1) * wsMoy(x[m]) / w, 0) : null;
  const S0 = note(r0), Snu = note(res(tNu));
  const tank = ctx.role === "tank";
  // gains en part de ta mesure (dps, hps) ; tank : en part de ce que vaut ton équipement (ta note moins celle nu)
  const echelle = tank ? Math.max(1e-9, Math.abs(S0 - (Snu ?? 0))) : Math.max(1e-9, Math.abs(S0));
  const gainDe = (x) => { const n = note(x); return n == null ? null : (n - S0) / echelle; };
  const EP = {}, EPp = {};
  const poids = [];
  for (const t of tPoids) {
    const w = Object.entries(div).reduce((a, [m, d]) => a + (ratios[m] || 1) * poidsM(t, m) / d, 0);
    if (t.p != null) EPp[t.p] = w; else EP[t.k] = w;
    poids.push({ k: t.k, v: w });
  }
  // unité des gains affichés : la mesure du rôle (une note de tank en points d'EP)
  const unite = tank ? L("pts", "pts") : ctx.role === "soin" ? "hps" : "dps";
  const mesure = ctx.role === "soin" ? "hps" : "dps";
  const enUnite = (g) => tank ? g * echelle : g * wsMoy(r0[mesure]);

  // 3. valeur estimée (EP) de chaque pièce et enchantement
  const epObjet = (id, slot) => {
    const o = wsInfo(id);
    if (!o) return 0;
    let v = 0;
    for (const [k, x] of Object.entries(o.st || {})) v += (EP[k] || 0) * x;
    if (o.wd?.[2] > 0) v += ((o.wd[0] + o.wd[1]) / 2 / o.wd[2]) * ((slot === 16 ? EPp[0] : slot === 17 ? EPp[1] : slot === 18 ? EPp[2] : 0) || 0);
    return v;
  };
  const epEnch = (eid, slot) => {
    const e = WS.ench.get(eid);
    if (!e) return 0;
    let v = 0;
    for (const [k, x] of Object.entries(e.st || {})) v += (EP[k] || 0) * x;
    for (const [k, x] of Object.entries(e.ps || {})) if (+k <= 2 && ((+k === 0 && slot === 16) || (+k === 1 && slot === 17) || (+k === 2 && slot === 18))) v += (EPp[k] || 0) * x;
    return v;
  };
  const epEns = (ens) => SC_SLOTS.reduce((a, sl) => a + (ens[sl]?.id ? epObjet(ens[sl].id, sl) + epEnch(ens[sl].e, sl) : 0), 0);

  // candidats : sources cochées, tes pièces portées, ce que tu as dans tes sacs ou ta banque
  const parSlot = {};
  const ajouterC = (slot, id, srcs, sac) => {
    const l = (parSlot[slot] ??= []);
    if (!l.some((x) => x.id === id)) l.push({ id, srcs, sac });
  };
  for (const [sl, l] of Object.entries(candidats)) for (const cd of l) ajouterC(+sl, cd.id, cd.srcs, false);
  for (const id of new Set([...Object.keys(s.sacs || {}), ...Object.keys(s.banque || {})].map(Number))) {
    const o = wsInfo(id);
    if (!o || !WS.ids.has(id) || !wsPeutPorter(o, cls) || (o.nr || 0) > (s.level || 60)) continue;
    for (const sl of wsSlots(o, cls)) ajouterC(sl, id, [{ t: "porte" }], true);
  }
  for (const [sl, x] of Object.entries(depart)) {
    const o = wsInfo(x.id);
    if (o) for (const sl2 of wsSlots(o, cls)) ajouterC(sl2, x.id, [{ t: "porte" }], true);
    ajouterC(+sl, x.id, [{ t: "porte" }], true);
  }
  // meilleure main gauche (estimée) pour accompagner une arme à une main qui remplace une arme à deux mains
  const meilleureMG = (ens) => {
    let best = null;
    for (const cd of parSlot[17] || []) {
      if (wsMemePiece(ens[16]?.id, cd.id)) continue;
      const v = epObjet(cd.id, 17);
      if (!best || v > best.v) best = { id: cd.id, v };
    }
    return best ? { id: best.id, e: 0 } : null;
  };
  // pose une pièce dans un emplacement (enchantement de l'emplacement gardé s'il va dessus) ; null si impossible
  const poser = (ens, slot, id, e) => {
    const o = wsInfo(id);
    if (!o) return null;
    const autre = WS_AUTRE[slot];
    if (autre && wsMemePiece(ens[autre]?.id, id)) return null;   // jamais deux fois la même pièce (anneaux, bijoux, armes)
    // « Unique-Equipped: <catégorie> (1) » (limitCategory du jeu) : une seule pièce de la catégorie portée à la fois,
    // comme les pièces de tier fabriquées (Artisan's Tier) ; sans la 2e pièce, pas de bonus d'ensemble
    if (o.lc && SC_SLOTS.some((sl) => +sl !== +slot && ens[sl]?.id && wsInfo(ens[sl].id)?.lc === o.lc)) return null;
    const n = { ...ens };
    const garde = e ?? (ens[slot]?.e && wsEnchVa(WS.ench.get(ens[slot].e), o, cls) ? ens[slot].e : 0);
    n[slot] = { id, e: garde };
    if (slot === 16 && o.h === 4) n[17] = null;
    if (slot === 17) { const mh = n[16] && wsInfo(n[16].id); if (mh?.h === 4) return null; }
    if (slot === 16 && o.h !== 4 && !n[17] && ens[16] && wsInfo(ens[16].id)?.h === 4) n[17] = meilleureMG(n);
    return n;
  };

  // 4. pièces à essayer à la place des tiennes : les 8 meilleures estimées, 2 à effet (que l'estimation ne voit pas)
  // et 3 de tes sacs, simulées ; enchantements de tes pièces : les 5 meilleurs estimés et 2 à effet
  const ep0 = epEns(depart);
  const essaisSur = {}, enchSur = {}, estim = {};
  const tr2 = [];
  for (const slot of SC_SLOTS) {
    const l = [];
    for (const cd of parSlot[slot] || []) {
      if (depart[slot]?.id === cd.id) continue;
      const n = poser(depart, slot, cd.id);
      if (!n) continue;
      const g = (epEns(n) - ep0) / echelle;
      l.push({ ...cd, n, gEst: g, fx: !!wsInfo(cd.id)?.fx });
      if (!estim[cd.id] || g > estim[cd.id].g) estim[cd.id] = { g, slot };
    }
    l.sort((a, b) => b.gEst - a.gEst);
    const choisis = l.slice(0, 8);
    for (const x of l.filter((y) => y.fx && !choisis.includes(y)).slice(0, 2)) choisis.push(x);
    for (const x of l.filter((y) => y.sac && !choisis.includes(y)).slice(0, 3)) choisis.push(x);
    essaisSur[slot] = choisis.map((x) => ({ ...x, t: { ens: x.n } }));
    for (const x of essaisSur[slot]) tr2.push(x.t);
    const p = depart[slot];
    if (p) {
      const le = wsEnchantsPour(p.id, cls).filter((e) => e.id !== p.e).map((e) => ({ id: e.id, fx: !!e.fx, gEst: (epEnch(e.id, slot) - epEnch(p.e, slot)) / echelle }));
      le.sort((a, b) => b.gEst - a.gEst);
      const ch = le.slice(0, 5);
      for (const x of le.filter((y) => y.fx && !ch.includes(y)).slice(0, 2)) ch.push(x);
      enchSur[slot] = ch.map((x) => ({ ...x, t: { ens: { ...depart, [slot]: { ...p, e: x.id } } } }));
      for (const x of enchSur[slot]) tr2.push(x.t);
    }
  }
  await wsCourir(ctx, tr2, L("Pièces et enchantements", "Items and enchants"), progres);

  // 5. meilleur ensemble : les meilleures pièces simulées ensemble, puis une pièce (ou un enchantement) à la fois
  const noteEns = (ens) => note(ctx.cache.get(JSON.stringify([SC_SLOTS.map((sl) => ens[sl]?.id ? `${ens[sl].id}:${ens[sl].e || 0}:${ens[sl].sfx || 0}` : "-"), null])));
  let bestEns = { ...depart }, bestS = S0;
  for (const slot of SC_SLOTS) {
    const top = (essaisSur[slot] || []).map((x) => ({ x, g: gainDe(res(x.t)) })).filter((y) => y.g != null && y.g > 0).sort((a, b) => b.g - a.g)[0];
    if (top && !(WS_AUTRE[slot] && wsMemePiece(bestEns[WS_AUTRE[slot]]?.id, top.x.id))) {
      const n = poser(bestEns, slot, top.x.id);
      if (n) bestEns = n;
    }
    const te = (enchSur[slot] || []).map((x) => ({ x, g: gainDe(res(x.t)) })).filter((y) => y.g != null && y.g > 0).sort((a, b) => b.g - a.g)[0];
    if (te && bestEns[slot]?.id === depart[slot]?.id) bestEns = { ...bestEns, [slot]: { ...bestEns[slot], e: te.x.id } };
  }
  await wsCourir(ctx, [{ ens: bestEns }], L("Meilleur ensemble", "Best set"), progres);
  const sB = noteEns(bestEns);
  if (sB == null || sB < S0) bestEns = { ...depart }; else bestS = sB;

  // 5b. bonus d'ensemble (set) : une pièce seule n'en montre aucun, il faut porter 2, 3, 5 pièces ensemble. Chaque
  // ensemble dont au moins 2 emplacements ont une pièce candidate est simulé en entier (la meilleure pièce estimée
  // par emplacement), puis en retirant à chaque fois la pièce qui apporte le moins, jusqu'à 2 pièces
  const parSet = {};
  for (const [sl, l] of Object.entries(parSlot)) for (const cd of l) {
    const nom = wsInfo(cd.id)?.set;
    if (nom) ((parSet[nom] ??= {})[sl] ??= []).push(cd.id);
  }
  const essaisSet = [];
  for (const [nom, slots] of Object.entries(parSet)) {
    if (Object.keys(slots).length < 2) continue;
    const epB = epEns(bestEns);
    // meilleure pièce de l'ensemble pour chaque emplacement, la plus utile d'abord
    let pieces = Object.entries(slots).map(([sl, ids]) => {
      const l = ids.map((id) => { const n = poser(bestEns, +sl, id); return n ? { sl: +sl, id, v: epEns(n) - epB } : null; }).filter(Boolean).sort((a, b) => b.v - a.v);
      return l[0];
    }).filter(Boolean).sort((a, b) => b.v - a.v);
    // deux pièces du même ensemble sur les deux anneaux ou les deux bijoux : une seule fois la même pièce
    pieces = pieces.filter((p, i) => !pieces.slice(0, i).some((q) => WS_AUTRE[p.sl] === q.sl && wsMemePiece(q.id, p.id)));
    for (let k = pieces.length; k >= 2; k--) {
      let ens = { ...bestEns }, ok = 0;
      for (const p of pieces.slice(0, k)) {
        if (ens[p.sl]?.id === p.id) { ok++; continue; }
        const n = poser(ens, p.sl, p.id);
        if (n) { ens = n; ok++; }
      }
      if (ok >= 2 && JSON.stringify(ens) !== JSON.stringify(bestEns)) essaisSet.push({ ens, nom, nb: k });   // pas « k » : c'est la clé du cache de wsCourir
    }
  }
  if (essaisSet.length) {
    await wsCourir(ctx, essaisSet, L("Bonus d'ensemble", "Set bonuses"), progres);
    const top = essaisSet.map((t) => ({ t, s: note(res(t)) })).filter((y) => y.s != null && y.s > bestS + 1e-9).sort((a, b) => b.s - a.s)[0];
    if (top) { bestEns = top.t.ens; bestS = top.s; }
  }

  for (let tour = 0; tour < 4; tour++) {
    const essais = [];
    const epB = epEns(bestEns);
    for (const slot of SC_SLOTS) {
      const l = [];
      for (const cd of parSlot[slot] || []) {
        if (bestEns[slot]?.id === cd.id) continue;
        const n = poser(bestEns, slot, cd.id);
        if (n) l.push({ n, v: epEns(n) - epB, fx: !!wsInfo(cd.id)?.fx });
      }
      l.sort((a, b) => b.v - a.v);
      const ch = l.slice(0, 3);
      const fx = l.find((y) => y.fx && !ch.includes(y));
      if (fx) ch.push(fx);
      const p = bestEns[slot];
      if (p) {
        const le = wsEnchantsPour(p.id, cls).filter((e) => e.id !== p.e).map((e) => ({ id: e.id, v: epEnch(e.id, slot) })).sort((a, b) => b.v - a.v).slice(0, 2);
        for (const e of le) ch.push({ n: { ...bestEns, [slot]: { ...p, e: e.id } } });
      }
      for (const x of ch) essais.push({ ens: x.n, slot });
    }
    await wsCourir(ctx, essais, L(`Affinage, passe ${tour + 1}`, `Refining, pass ${tour + 1}`), progres);
    // les changements qui gagnent, chacun seul ; puis tous ensemble (un par emplacement) s'ils font mieux que le meilleur seul
    const gagnants = essais.map((t) => ({ t, s: note(res(t)) })).filter((y) => y.s != null && y.s > bestS + 1e-9).sort((a, b) => b.s - a.s);
    if (!gagnants.length) break;
    let comb = { ...bestEns };
    const pris = new Set();
    for (const y of gagnants) {
      if (pris.has(y.t.slot)) continue;
      const x = y.t.ens[y.t.slot];
      const n = x ? poser(comb, y.t.slot, x.id, x.e) : null;
      if (!n) continue;
      comb = n; pris.add(y.t.slot);
      if (y.t.slot === 16 && wsInfo(x.id)?.h === 4) pris.add(17);
    }
    const tc = { ens: comb };
    await wsCourir(ctx, [tc], L(`Affinage, passe ${tour + 1}`, `Refining, pass ${tour + 1}`), progres);
    const sc = note(res(tc));
    if (sc != null && sc > gagnants[0].s) { bestEns = comb; bestS = sc; } else { bestEns = gagnants[0].t.ens; bestS = gagnants[0].s; }
  }

  // 6. résultat au format de la vue
  const rB = ctx.cache.get(JSON.stringify([SC_SLOTS.map((sl) => bestEns[sl]?.id ? `${bestEns[sl].id}:${bestEns[sl].e || 0}:${bestEns[sl].sfx || 0}` : "-"), null])) || r0;
  const parEmpl = {};
  const gainsSim = new Map();   // objet → [[emplacement, gain]]
  for (const slot of SC_SLOTS) {
    const x = depart[slot];
    const p = { ench: 0, enchG: 0, essais: [], enchs: [] };
    for (const e of enchSur[slot] || []) { const g = gainDe(res(e.t)); if (g != null) p.enchs.push({ id: e.id, g }); }
    if (x?.e) p.enchs.push({ id: x.e, g: 0 });
    p.enchs.sort((a, b) => b.g - a.g);
    const b = p.enchs[0];
    if (b && b.id !== x?.e && b.g > 0) { p.ench = b.id; p.enchG = b.g; }
    for (const e of essaisSur[slot] || []) {
      const g = gainDe(res(e.t));
      if (g == null) continue;
      (gainsSim.has(e.id) ? gainsSim.get(e.id) : gainsSim.set(e.id, []).get(e.id)).push([slot, g]);
      if (g > 0.0001) p.essais.push({ id: e.id, srcs: e.srcs, g, e: e.n[slot]?.e || 0, oh: slot === 16 && e.n[17]?.id !== depart[17]?.id ? e.n[17]?.id || 0 : 0 });
    }
    p.essais.sort((a, b2) => b2.g - a.g);
    p.essais = p.essais.slice(0, 5);
    parEmpl[slot] = p;
  }
  const porteIds = new Set(Object.values(depart).map((x) => x.id));
  const essayer = (id) => {
    if (porteIds.has(id)) return 0;
    const l = gainsSim.get(id);
    if (l?.length) return Math.max(...l.map((x) => x[1]));
    return estim[id] ? estim[id].g : null;
  };
  const apport = {};
  for (const [sl, t] of Object.entries(tSans)) {
    const sSans = note(res(t));
    if (sSans == null) continue;
    const g = (S0 - sSans) / echelle;
    apport[sl] = { dps: enUnite(g), g, e: null };
  }
  const ref = regles.ref;
  const pRef = poids.find((w) => w.k === ref)?.v || 0;
  const errMain = (m) => m ? 1.96 * (m.et || 0) / Math.sqrt(m.n || ctx.N) : 0;
  const d0 = { dps: tank ? S0 : wsMoy(r0[mesure]), err: tank ? 0 : errMain(r0[mesure]), m: r0, S: S0 };
  const dOpt = { dps: tank ? bestS : wsMoy(rB[mesure]), m: rB, S: bestS, gain: { g: (bestS - S0) / echelle } };
  // le meilleur ensemble simulé une fois de plus avec le détail de chaque sort : la part de ses invocations
  // (squelette, dragonnet…) et de ses effets d'objets se voit à côté de celle de ton équipement
  try { const rBd = (await wsLot([wsComposer(ctx, bestEns)], true))[0]; if (!rBd.erreur) { dOpt.actions = rBd.actions; ctx.nSims += 1; } } catch { /* sans détail */ }
  const dNu = { dps: tank ? Snu : wsMoy(res(tNu)?.[mesure]), m: res(tNu), S: Snu };
  return { ws: true, v, role: ctx.role, unite, echelle, enUnite, d0, dOpt, dNu, apport, depart, ens: bestEns, parEmpl, notes,
    essayer, essayerErr: () => undefined, essayerDetail: (id) => (gainsSim.get(id) || []).length > 1 ? gainsSim.get(id).map(([sl, g]) => [sl, g, undefined]) : [],
    estime: (id) => !porteIds.has(id) && !gainsSim.get(id)?.length && !!estim[id],
    poids: poids.map((w) => ({ ...w, rel: pRef ? w.v / pRef : 0 })), ref, ratios, div, N: ctx.N, nSims: ctx.nSims, sets: [],
    talents: ctx.talents, race: ctx.race, duree: ctx.duree, version: WS.idx.version };
}

// ---------------------------------------------------------------- affichage du résultat
function wsNomAction(a) {
  const id = a.id || {};
  let n;
  if (id.spellId) n = (LANGUE === "fr" && SC.nomsFr?.spell?.[id.spellId]) || WS.obj.sorts[id.spellId] || `#${id.spellId}`;
  else if (id.itemId) n = scObjet(id.itemId)?.n || WS.obj.nomsObjets?.[id.itemId] || `#${id.itemId}`;
  else if (id.otherId) n = ({ OtherActionAttack: L("Attaque auto", "Auto attack"), OtherActionShoot: L("Tir", "Shoot"), OtherActionPet: L("Familier", "Pet"),
    OtherActionManaRegen: L("Régénération de mana", "Mana regen"), OtherActionHealingModel: L("Soins reçus", "Healing received") }[id.otherId]) || id.otherId.replace(/^OtherAction/, "");
  else n = "?";
  return a.fam ? `${a.fam} : ${n}` : n;
}
// part de chaque sort dans la mesure du rôle (dégâts, soins, menace), les sorts de même nom ensemble
function wsParts(res, actions = res.d0.m.actions) {
  const champ = res.role === "soin" ? "soin" : res.role === "tank" && res.ratios.threat ? "menace" : "deg";
  const par = new Map();
  let total = 0;
  for (const a of actions || []) {
    const v = a[champ] || 0;
    if (v <= 0) continue;
    const n = wsNomAction(a);
    par.set(n, (par.get(n) || 0) + v);
    total += v;
  }
  const l = [...par.entries()].sort((a, b) => b[1] - a[1]);
  const top = l.slice(0, 9).map(([n, v]) => [esc(n), `${chiffre(v / total * 100, 1)} %`]);
  const reste = l.slice(9).reduce((a, [, v]) => a + v, 0);
  if (reste > 0) top.push([L("Autres", "Others"), `${chiffre(reste / total * 100, 1)} %`]);
  return { champ, top: total > 0 ? top : [] };
}
function wsCarteResultat(res, r) {
  const d0 = res.d0, dO = res.dOpt, m0 = d0.m, mO = dO.m;
  const role = res.role;
  const nb = (x) => chiffre(x, Math.abs(x) < 10 ? 1 : 0);
  const mesureNom = role === "soin" ? L("soins par seconde", "healing per second") : L("dégâts par seconde", "damage per second");
  let h = "";
  if (role === "tank") {
    h += `<div class="sc-dps">${L("Menace", "Threat")} <b>${Math.round(wsMoy(m0.threat))}</b> ${L("par seconde", "per second")}</div>`
      + `<div class="petit">${L("Note de tank", "Tank score")} ${nb(d0.S)} · ${L("dégâts subis", "damage taken")} ${Math.round(wsMoy(m0.dtps))}/s · TMI ${chiffre(wsMoy(m0.tmi), 1)} · ${L("mort", "death")} ${chiffre((m0.mort || 0) * 100, 1)} %</div>`;
  } else {
    h += `<div class="sc-dps"><b>${Math.round(d0.dps)}</b> ${mesureNom}`
      + (d0.err ? ` <span class="sc-err" title="${L("Marge d'erreur à 95 %", "95% error margin")}">± ${chiffre(d0.err, 1)}</span>` : "") + `</div>`;
  }
  const rap = dO.S > 0 && d0.S > 0 ? d0.S / dO.S : 1;
  h += `<div class="sc-barre" title="${L("Ton équipement par rapport au meilleur ensemble", "Your gear compared with the best set")}"><i style="width:${Math.min(100, rap * 100).toFixed(1)}%;background-size:${(100 / Math.max(0.01, Math.min(1, rap))).toFixed(1)}% 100%"></i></div>`;
  // ce que vaut l'équipement : nu, toi, le meilleur ensemble
  const val = (d) => role === "tank" ? `${nb(d.S ?? 0)} ${L("pts", "pts")}` : `${Math.round(d.dps || 0)} ${res.unite}`;
  const plus = (a, b) => { const x = role === "tank" ? (b.S ?? 0) - (a.S ?? 0) : (b.dps || 0) - (a.dps || 0); return ` <small class="${x >= 0 ? "sc-plus" : "sc-moins"}">${x >= 0 ? "+" : "−"}${nb(Math.abs(x))}</small>`; };
  h += scBloc(L("Ce que vaut l'équipement", "What the gear is worth"),
    L("Simulé sur les mêmes combats,\nsans aucune pièce, avec ton équipement,\net avec le meilleur ensemble trouvé.", "Simulated on the same fights,\nwith no gear, with your gear,\nand with the best set found."),
    [[L("Sans équipement", "No gear"), val(res.dNu)], [L("Ton équipement", "Your gear"), val(d0) + plus(res.dNu, d0)], [L("Meilleur ensemble", "Best set"), val(dO) + plus(d0, dO)]]);
  if (role === "tank") {
    h += scBloc(L("Survie et menace", "Survival and threat"), L("Toi, puis le meilleur ensemble.", "You, then the best set."),
      [[L("Menace/s", "Threat/s"), `${Math.round(wsMoy(m0.threat))} → ${Math.round(wsMoy(mO.threat))}`],
        [L("Dégâts subis/s", "Damage taken/s"), `${Math.round(wsMoy(m0.dtps))} → ${Math.round(wsMoy(mO.dtps))}`],
        ["TMI", `${chiffre(wsMoy(m0.tmi), 1)} → ${chiffre(wsMoy(mO.tmi), 1)}`],
        [L("Chance de mort", "Chance of death"), `${chiffre((m0.mort || 0) * 100, 1)} → ${chiffre((mO.mort || 0) * 100, 1)} %`],
        [L("Dégâts/s", "DPS"), `${Math.round(wsMoy(m0.dps))} → ${Math.round(wsMoy(mO.dps))}`]]);
  }
  const parts = wsParts(res);
  h += scBloc(parts.champ === "soin" ? L("Part des soins", "Healing share") : parts.champ === "menace" ? L("Part de la menace", "Threat share") : L("Part des dégâts", "Damage share"), "", parts.top);
  if (dO.actions) {
    const pB = wsParts(res, dO.actions);
    h += scBloc(pB.champ === "soin" ? L("Part des soins, meilleur ensemble", "Healing share, best set") : pB.champ === "menace" ? L("Part de la menace, meilleur ensemble", "Threat share, best set") : L("Part des dégâts, meilleur ensemble", "Damage share, best set"),
      L("Avec ses invocations (nom de la créature devant ses attaques)\net les effets de ses objets.", "With its summons (creature name before its attacks)\nand its item effects."), pB.top);
  }
  // valeur des stats : EP de wowsims, rapportée à la stat de référence de la spécialisation
  const poids = res.poids.filter((w) => Math.abs(w.v) > 1e-9).sort((a, b) => b.v - a.v);
  if (poids.length) h += scBloc(L("Valeur des stats", "Stat values"),
    role === "tank" ? L("Note de tank gagnée par point de chaque stat,\nautour de ton équipement, sur les mêmes combats\n(méthode et proportions de wowsims).", "Tank score gained per point of each stat,\naround your gear, on the same fights\n(wowsims method and ratios).")
      : L(`Ce que rapporte un point de chaque stat,\ncomparé à un point de ${WS_NOM_STAT[res.ref]}.\nCalculé autour de ton équipement, sur les mêmes combats.`, `What one point of each stat is worth,\ncompared with one point of ${WS_NOM_STAT[res.ref]}.\nWorked out around your gear, on the same fights.`),
    poids.map((w) => [esc(WS_NOM_STAT[w.k] || w.k), chiffre(role === "tank" ? w.v : w.rel, 2)]));
  if ((m0.oom || 0) > 2) h += `<div class="sc-alerte">${L(`À court de mana : ${chiffre(m0.oom, 1)} s par combat.`, `Out of mana: ${chiffre(m0.oom, 1)} s per fight.`)}</div>`;
  return h;
}
function wsLignesInfo(res) {
  const l = [L("SIMULATION", "SIMULATION"),
    L(`• wowsims/forever ${res.version || ""}, variante « ${wsNomVar(res.v)} » (rotation du préréglage, buffs et consommables cochés).`, `• wowsims/forever ${res.version || ""}, variant "${wsNomVar(res.v)}" (preset rotation, ticked buffs and consumables).`),
    L(`• ${res.N} combats de ${res.duree} s par simulation, ${res.nSims} simulations, toutes sur les mêmes combats (même graine).`, `• ${res.N} fights of ${res.duree} s per simulation, ${res.nSims} simulations, all on the same fights (same seed).`),
    L(`• Talents ${res.talents ? "relevés en jeu" : "du préréglage"}${res.race ? `, race ${res.race}` : ""}.`, `• Talents ${res.talents ? "read in game" : "from the preset"}${res.race ? `, race ${res.race}` : ""}.`)];
  if (res.role === "tank") l.push(L(`• Note de tank : ${Object.keys(res.div).map((m) => `${res.ratios[m]} × ${m.toUpperCase()}`).join(" + ")}, chaque mesure rapportée au poids de sa stat de référence (méthode de wowsims).`,
    `• Tank score: ${Object.keys(res.div).map((m) => `${res.ratios[m]} × ${m.toUpperCase()}`).join(" + ")}, each measure over the weight of its reference stat (wowsims method).`));
  l.push(L("• Un gain marqué ≈ est estimé avec la valeur des stats (pièce pas simulée).", "• A gain marked ≈ is estimated from the stat values (item not simulated)."));
  return l;
}
