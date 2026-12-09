// Farsight : onglets Métiers, Équipement et Hauts faits (chargé après app.js, dont il utilise
// D, S, snap(), niveau(), $, esc, lire, METIER, ZONE_NOM, lienWowhead, image, bulle, dessiner...).
"use strict";

const MOD = { metiers: null, objets: null, onglet: localStorage.getItem("fr_onglet") || "quetes", cles: {} };
// Simulation Craft est passé à gauche, à côté de Donjons ; l'onglet Équipement est retiré (Simulation Craft montre les up)
// Hauts faits aussi : les défis Legacy ont leur onglet à gauche
if (MOD.onglet === "simc" || MOD.onglet === "equipement" || MOD.onglet === "hautsfaits") MOD.onglet = "quetes";
const NOM_METIER_LONG = { 171: "Alchemy", 164: "Blacksmithing", 185: "Cooking", 333: "Enchanting", 202: "Engineering",
  129: "First Aid", 356: "Fishing", 182: "Herbalism", 165: "Leatherworking", 186: "Mining", 393: "Skinning",
  197: "Tailoring" };
// mots du titre des formateurs de chaque métier (QuestieDB : « Expert Tailor », « Artisan Enchanter »...)
const MOT_FORMATEUR = { 197: /Tailor/i, 333: /Enchant/i, 171: /Alchem/i, 164: /Blacksmith|Armor ?smith|Weaponsmith|Armor Crafter/i,
  165: /Leatherwork/i, 202: /Engineer/i, 182: /Herbalis/i, 186: /Min(er|ing)/i, 393: /Skinn/i, 185: /Cook|Chef/i,
  356: /Fish/i, 129: /First Aid|Trauma|Physician|Surgeon|Doctor/i };

async function chargerModules() {
  const j = (u) => fetch(u, { cache: "no-cache" }).then((r) => r.json()).catch(() => null);
  [MOD.metiers, MOD.objets, MOD.butins] = await Promise.all([j("data/base/metiers.json"), j("data/base/objets.json"),
    j("data/base/butins.json")]);
  document.querySelectorAll("#onglets button").forEach((b) => b.onclick = () => {
    MOD.onglet = b.dataset.o;
    localStorage.setItem("fr_onglet", MOD.onglet);
    MOD.cles = {};
    dessiner();
  });
  for (const [id, def] of [["metVoirConnues", false], ["metCarte", true]]) {
    $(id).checked = lire("fr_" + id, def);
    $(id).onchange = () => { localStorage.setItem("fr_" + id, JSON.stringify($(id).checked)); MOD.cles = {}; dessiner(); };
  }
  $("metierChoisi").onchange = () => { localStorage.setItem("fr_metier", $("metierChoisi").value); MOD.cles = {}; dessiner(); };
  if (typeof chargerAtelier === "function") await chargerAtelier();
}

function dessinerModules(c, m) {
  MOD.dernierC = c;                                   // la vue Simulation Craft (à gauche) s'en sert
  document.querySelectorAll("#onglets button").forEach((b) => b.classList.toggle("actif", b.dataset.o === MOD.onglet));
  document.querySelectorAll(".onglet").forEach((o) => { o.hidden = o.dataset.o !== MOD.onglet; });
  if (MOD.onglet === "metiers") dessinerMetiers(c);
}
// sections repliables des métiers (<details data-pli>) : les repliées sont gardées
function brancherPlisMetiers(el) {
  el.querySelectorAll("details[data-pli]").forEach((d) => d.ontoggle = () => {
    const p = new Set(lire("fr_metier_plis", []));
    if (d.open) p.delete(d.dataset.pli); else p.add(d.dataset.pli);
    localStorage.setItem("fr_metier_plis", JSON.stringify([...p]));
  });
}
// ne redessine un onglet que si ce qu'il montre a changé (la page reçoit l'état deux fois par seconde)
function inchange(nom, cle) {
  if (MOD.cles[nom] === cle) return true;
  MOD.cles[nom] = cle;
  return false;
}

// ================================================================== MÉTIERS
function metierChoisi(c) {
  const miens = Object.keys(c.s?.skills || {}).map(Number).filter((id) => NOM_METIER_LONG[id]);
  const garde = +localStorage.getItem("fr_metier");
  return garde || miens.find((id) => id === 197) || miens[0] || 197;
}
function rangMetier(c, id) {
  const l = live();
  if (frais() && enJeu()) {
    if (l.metiers?.[id] != null) return l.metiers[id];      // lu en direct dans le code de l'addon (tous les métiers)
  }
  return c.s?.skills?.[id]?.[0] ?? 0;
}
function recettesConnues(c, id) {
  const r = c.s?.recettes || {};
  const liste = r[String(id)] || r[NOM_METIER_LONG[id]];
  return liste ? new Set(liste) : null;
}
function couleurRecette(r, rang) {
  if (rang < r.jaune) return "orange";
  if (rang < (r.jaune + r.gris) / 2) return "jaune";
  if (rang < r.gris) return "vert";
  return "gris";
}
// où l'apprendre, en une ligne (et les PNJ à placer sur la carte)
function sourceRecette(r, metier) {
  const P = MOD.metiers.pnj;
  const lieu = (id) => {
    const p = P[id];
    if (!p) return "";
    const z = Object.keys(p.pts)[0];
    return `${esc((LANGUE === "fr" && PNJ_FR["npc:" + id]) || p.n)} (${ZONE_NOM[z] || "?"} ${p.pts[z][0].join(", ")})`;
  };
  // chance de butin (ForeverDB : sur 10000) : « 2,5 % »
  const pc = (c) => (c ? ` ${(c / 100).toLocaleString(LOCALE, { maximumFractionDigits: c < 100 ? 2 : 1 })} %` : "");
  return r.src.map(([genre, l, chances]) => {
    if (genre === "formateur") return L(`Formateur de ${METIER[metier]}`, `${METIER[metier]} trainer`);
    if (genre === "vend") return `${L("Patron vendu par", "Pattern sold by")} ${l.slice(0, 3).map(lieu).join(", ")}${l.length > 3 ? "…" : ""}`;
    if (genre === "drop") return chances
      ? `${L("Patron sur", "Pattern from")} ${l.slice(0, 3).map((id, i) => `${esc((LANGUE === "fr" && PNJ_FR["npc:" + id]) || P[id]?.n || id)}${P[id]?.niv ? ` (${L("niv", "lvl")} ${P[id].niv[0]})` : ""}${pc(chances[i])}`).join(", ")}${l.length > 3 ? "…" : ""}`
      : l.length >= 6 ? L("Patron sur des monstres (butin courant)", "Pattern from many monsters (world drop)")
        : `${L("Patron sur", "Pattern from")} ${l.map((id) => `${esc((LANGUE === "fr" && PNJ_FR["npc:" + id]) || P[id]?.n || id)}${P[id]?.niv ? ` (${L("niv", "lvl")} ${P[id].niv[0]})` : ""}`).join(", ")}`;
    if (genre === "quete") return `${L("Récompense de quête :", "Quest reward")} ${l.slice(0, 2).map((q) => L(`« ${esc(D.quetes[q]?.n || q)} »`, `"${esc(D.quetes[q]?.n || q)}"`)).join(", ")}`;
    if (genre === "objet") return L("Patron dans un contenant (coffre, sac…)", "Pattern inside a container (chest, bag…)");
    return `${L("Source à trouver", "Source unknown")} (<a class="wh" href="${lienWowhead("item", r.patron)}" target="_blank" rel="noopener">${L("patron sur Wowhead", "pattern on Wowhead")} ↗</a>)`;
  }).join(" · ");
}

function recettesAMontrer(c) {
  if (!MOD.metiers) return null;
  const id = metierChoisi(c);
  const liste = MOD.metiers.recettes[NOM_METIER_LONG[id]] || [];
  const rang = rangMetier(c, id);
  const connues = recettesConnues(c, id);
  const voirConnues = $("metVoirConnues").checked;
  const maintenant = [], bientot = [], plusTard = [], deja = [];
  for (const r of liste) {
    const connue = connues?.has(r.sp);
    const seuil = r.rang ?? r.jaune;                      // rang pour l'apprendre (patron), sinon le jaune
    if (connue) { if (voirConnues) deja.push(r); continue; }
    if (seuil <= rang) maintenant.push(r);
    else if (seuil <= rang + 40) bientot.push(r);
    else plusTard.push(r);
  }
  return { id, rang, connues, maintenant, bientot, plusTard, deja };
}

function dessinerMetiers(c) {
  const sel = $("metierChoisi");
  const id = metierChoisi(c);
  const miens = new Set(Object.keys(c.s?.skills || {}).map(Number));
  const opts = Object.entries(METIER).sort((a, b) => a[1].localeCompare(b[1]))
    .map(([k, n]) => `<option value="${k}">${n}${miens.has(+k) ? ` (${rangMetier(c, +k)})` : ""}</option>`).join("");
  if (sel.dataset.o !== opts) { sel.innerHTML = opts; sel.dataset.o = opts; }
  sel.value = id;
  const R = recettesAMontrer(c);
  if (!R) { $("metierListe").innerHTML = `<div class="vide">${L("Données des métiers absentes", "Profession data missing")} (base\\construire_metiers.py).</div>`; return; }
  const vue = typeof vueMetiers === "function" ? vueMetiers() : "recettes";
  if (inchange("metiers", JSON.stringify([id, R.rang, R.connues?.size, $("metVoirConnues").checked, persoVu(), vue,
    $("metFormateur")?.checked, typeof AT === "object" ? AT.hvV : 0, c.s?.time, typeof METH === "object" ? Object.keys(METH).length : 0]))) return;
  $("metierRang").textContent = miens.has(id) ? L(`ton rang : ${R.rang}`, `your skill ${R.rang}`) : L("pas appris par ce personnage", "not learned by this character");
  for (const el of document.querySelectorAll("[data-vues]")) el.hidden = !el.dataset.vues.split(" ").includes(vue);
  if (vue !== "recettes") { $("metierNote").innerHTML = ""; dessinerAtelier(c, id, vue); return; }
  $("metierNote").innerHTML = R.connues ? L(`${R.connues.size} recettes connues.`, `${R.connues.size} known recipes.`)
    : L(`Recettes connues pas encore relevées : ouvre une fois ta fenêtre de ${METIER[id]} en jeu, puis /reload.`, `Known recipes not read yet. Open your ${METIER[id]} window once in game, then /reload.`);
  const ligne = (r) => {
    const coul = couleurRecette(r, R.rang);
    return `<div class="rec" data-sp="${r.sp}"><i class="pt ${coul}"></i><span><b class="qual${r.q ?? 1}">${esc(r.nom)}</b>`
      + `${r.forever ? ` <span class="tag nouv">Forever</span>` : ""}`
      + ` <span class="petit">${r.rang != null ? L(`apprise à ${r.rang}`, `learned at ${r.rang}`) : `≈ ${r.jaune}`} · ${L("jaune", "yellow")} ${r.jaune} · ${L("gris", "grey")} ${r.gris}</span></span>`
      + `<span class="src">${sourceRecette(r, id)}</span></div>`;
  };
  // chaque section se replie d'un clic sur son titre ; les sections repliées sont gardées
  const plis = new Set(lire("fr_metier_plis", []));
  const section = (cle, titre, l, max) => l.length ? `<details class="sec-pli" data-pli="${cle}"${plis.has(cle) ? "" : " open"}><summary class="sec">${titre} (${l.length})</summary>`
    + l.slice(0, max).map(ligne).join("") + (l.length > max ? `<div class="petit">… ${L("et", "and")} ${l.length - max} ${L("autres", "more")}</div>` : "") + `</details>` : "";
  $("metierListe").innerHTML = section("maintenant", L("À apprendre maintenant", "Learn now"), R.maintenant, 200)
    + section("bientot", L("Bientôt (jusqu'à 40 points de plus)", "Soon (up to 40 more points)"), R.bientot, 200)
    + section("tard", L("Plus tard", "Later"), R.plusTard, 60) + section("deja", L("Déjà connues", "Already known"), R.deja, 400)
    || `<div class="vide">${L("Rien à afficher.", "Nothing to show.")}</div>`;
  brancherPlisMetiers($("metierListe"));
  $("metierListe").querySelectorAll(".rec").forEach((el) => {
    el.onclick = (ev) => { if (ev.target.closest("a")) return; window.open(`${URL_WH}spell=${el.dataset.sp}`, "_blank", "noopener"); };
  });
}

// carte : marchands de patrons et formateurs pour les recettes à apprendre (maintenant et bientôt)
function pnjMetiers(c) {
  const R = recettesAMontrer(c);
  if (!R) return [];
  const pnj = new Map();
  const ajouter = (cle, info, nom) => {
    if (!pnj.has(cle)) pnj.set(cle, { ...info, recettes: [] });
    pnj.get(cle).recettes.push(nom);
  };
  for (const r of [...R.maintenant, ...R.bientot]) {
    for (const [genre, l] of r.src) {
      if (genre === "vend") for (const id of l) ajouter("npc:" + id, { id, ...MOD.metiers.pnj[id], role: "Patrons" }, r.nom);
      if (genre === "formateur") {
        for (const s of D.services.formateur_metier || []) {
          if (MOT_FORMATEUR[R.id]?.test(s.sous || "")) ajouter("npc:" + s.id, { ...s, role: "Formateur" }, r.nom);
        }
      }
    }
  }
  return [...pnj.values()];
}
function coucheModules(c, m, W, H, K) {
  if (MOD.onglet !== "metiers" || !$("metCarte").checked) return "";
  const base = MOD.pnjCarte.length, ici = (MOD.cachePnj?.c === c ? MOD.cachePnj.l : (MOD.cachePnj = { c, l: pnjMetiers(c) }).l).filter((p) => p.pts?.[m]);
  MOD.pnjCarte.push(...ici);
  return ici.map((p, i0) => {
    const i = base + i0;
    const [px, py] = p.pts[m][0];
    return `<g class="service pnjmet" data-pm="${i}" data-url="${lienWowhead("npc", p.id)}" transform="translate(${(px * W / 100).toFixed(1)},${(py * H / 100).toFixed(1)}) scale(${K * 1.2})">`
      + `<circle r="11"/>${image(p.role === "Formateur" ? "formateur_metier" : "composants", 20)}</g>`;
  }).join("");
}
// carte : patrons à acheter chez les marchands, pour les métiers cochés dans le filtre (recettes pas encore connues)
function couchePatrons(c, m, W, H, K) {
  if (!coche("voirPatrons") || !MOD.metiers) return "";
  const P = MOD.metiers.pnj, parPnj = new Map();
  for (const id of c.metiers) {
    const nomM = NOM_METIER_LONG[id];
    if (!nomM) continue;
    const connues = recettesConnues(c, id), rang = rangMetier(c, id) || 0;
    for (const r of MOD.metiers.recettes[nomM] || []) {
      if (connues?.has(r.sp)) continue;
      for (const [genre, l] of r.src) {
        if (genre !== "vend") continue;
        for (const pid of l) {
          const p = P[pid];
          if (!p || !p.pts?.[m]) continue;
          if (!parPnj.has(pid)) parPnj.set(pid, { id: pid, ...p, lignes: [] });
          parPnj.get(pid).lignes.push({ nom: r.nom, metier: nomM, seuil: r.rang ?? r.jaune ?? 0, ok: (r.rang ?? r.jaune ?? 0) <= rang });
        }
      }
    }
  }
  const base = MOD.patronsCarte.length, ici = [...parPnj.values()];
  MOD.patronsCarte.push(...ici);
  return ici.map((p, i) => {
    const [px, py] = p.pts[m][0];
    return `<g class="service patron" data-pat="${base + i}" data-url="${lienWowhead("npc", p.id)}" transform="translate(${(px * W / 100).toFixed(1)},${(py * H / 100).toFixed(1)}) scale(${K * 1.1})">`
      + `<circle r="11"/>${image("composants", 20)}</g>`;
  }).join("");
}
function brancherModules(c, m) {
  document.querySelectorAll("#couche .patron").forEach((el) => {
    const p = MOD.patronsCarte[+el.dataset.pat];
    const l = [...p.lignes].sort((a, b) => (b.ok - a.ok) || (a.seuil - b.seuil));
    el.onmouseenter = () => bulle(el, `<div class="qui">${esc(p.n)}${p.sous ? ` <span class="petit">&lt;${esc(p.sous)}&gt;</span>` : ""}</div>`
      + `<div class="petit">${L("Vend des patrons que tu ne connais pas :", "Sells patterns you don't know")}</div>`
      + l.slice(0, 14).map((x) => `<div class="ligne${x.ok ? " dispo" : ""}">${esc(x.nom)} <span class="petit">· ${esc(x.metier)}, ${L("rang", "skill")} ${x.seuil}${x.ok ? L(" · tu peux l'apprendre", " · you can learn it") : ""}</span></div>`).join("")
      + (l.length > 14 ? `<div class="petit">… ${L("et", "and")} ${l.length - 14} ${L("autres", "more")}</div>` : ""));
    el.onmouseleave = cacherBulle;
    el.onclick = () => window.open(el.dataset.url, "_blank", "noopener");
  });
  document.querySelectorAll("#couche .pnjmet").forEach((el) => {
    const p = MOD.pnjCarte[+el.dataset.pm];
    el.onmouseenter = () => bulle(el, `<div class="qui">${esc(p.n)}${p.sous ? ` <span class="petit">&lt;${esc(p.sous)}&gt;</span>` : ""}</div>`
      + `<div class="petit">${p.role === "Formateur" ? L("Formateur :", "Trainer") : L("Vend les patrons :", "Sells the patterns")}</div>`
      + p.recettes.slice(0, 12).map((n) => `<div class="ligne">${esc(n)}</div>`).join("")
      + (p.recettes.length > 12 ? `<div class="petit">… ${L("et", "and")} ${p.recettes.length - 12} ${L("autres", "more")}</div>` : ""));
    el.onmouseleave = cacherBulle;
    el.onclick = () => window.open(el.dataset.url, "_blank", "noopener");
  });
}

// ================================================================== ÉQUIPEMENT
// Poids des stats du mage Givre en montée de niveau (1 = un point de puissance des sorts). Ordre d'Icy Veins :
// toucher jusqu'au plafond, puissance des sorts / dégâts de Givre, critique, Intelligence, Esprit, Endurance.
const POIDS = { puiss_sorts: 1, deg_givre: 0.95, deg_sorts: 1, toucher: 0.9, crit: 0.7, int: 0.45, esp: 0.35, mp5: 0.6,
  hate: 0.5, end: 0.2, deg_feu: 0.12, deg_arcanes: 0.08, soins: 0.05, penetration: 0.2 };
const EMPLACEMENTS = { 1: [1], 2: [2], 3: [3], 5: [5], 20: [5], 6: [6], 7: [7], 8: [8], 9: [9], 10: [10], 11: [11, 12],
  12: [13, 14], 16: [15], 17: [16], 13: [16], 21: [16], 22: [17], 14: [17], 23: [17], 15: [18], 26: [18], 25: [18], 28: [18] };
const NOM_EMPL = LE({ 1: "Head", 2: "Neck", 3: "Shoulder", 5: "Chest", 6: "Waist", 7: "Legs", 8: "Feet", 9: "Wrist",
  10: "Hands", 11: "Finger 1", 12: "Finger 2", 13: "Trinket 1", 14: "Trinket 2", 15: "Back", 16: "Main hand", 17: "Off hand",
  18: "Ranged" }, { 1: "Tête", 2: "Cou", 3: "Épaules", 5: "Torse", 6: "Taille", 7: "Jambes", 8: "Pieds", 9: "Poignets",
  10: "Mains", 11: "Doigt 1", 12: "Doigt 2", 13: "Bijou 1", 14: "Bijou 2", 15: "Dos", 16: "Main droite", 17: "Main gauche",
  18: "À distance" });
const NOM_STAT = LE({ puiss_sorts: "spell power", deg_givre: "Frost", deg_sorts: "spell damage", toucher: "hit",
  crit: "crit", int: "Int", esp: "Spi", mp5: "mp5", hate: "haste", end: "Sta", deg_feu: "Fire",
  deg_arcanes: "Arcane", agi: "Agi", for: "Str" }, { puiss_sorts: "puissance des sorts", deg_givre: "Givre", deg_sorts: "dégâts des sorts", toucher: "toucher",
  crit: "critique", int: "Int", esp: "Esp", mp5: "mana/5 s", hate: "hâte", end: "End", deg_feu: "Feu",
  deg_arcanes: "Arcanes", agi: "Agi", for: "For" });

function scoreObjet(o) {
  if (!o?.st) return 0;
  let s = 0;
  for (const [k, v] of Object.entries(o.st)) s += (POIDS[k] || 0) * v;
  return Math.round(s * 10) / 10;
}
// un mage porte du tissu, des bâtons, dagues, épées à une main et baguettes
function portable(o) {
  if (!o || !EMPLACEMENTS[o.inv]) return false;
  if (o.c === 4) return o.sc === 0 || o.sc === 1;
  if (o.c === 2) return [7, 10, 15, 19].includes(o.sc);
  return false;
}
function statsTexte(o) {
  return Object.entries(o?.st || {}).filter(([k]) => NOM_STAT[k]).map(([k, v]) => `+${v} ${NOM_STAT[k]}`).join(", ");
}

// ---------------------------------------------------------------- niveau 60 : dégâts de Frostbolt contre un boss de raid
// Valeurs du personnage lues par l'addon dans le jeu (équipement, enchantements, talents et buffs compris).
// Client Forever (SpellEffect) : Frostbolt rang 10 = 386 de base, rang 9 = 308, coefficient 0,814 ; le rang 11 (475)
// ne s'apprend qu'avec le Tome of Frostbolt XI des boss de Ruins of Ahn'Qiraj (ForeverDB). Ice Shards =
// +100 % du bonus des critiques (×1,5 → ×2). ForeverDB (client 1.60.1) : 17 % de toucher pour ne plus rater un boss
// de raid, 10 de score de toucher = 1 %, 14 de score de critique = 1 %, 59,5 Int = 1 % de critique des sorts,
// 15 mana par point d'Int.
// raids qui n'existent pas sur WoW Forever (l'utilisateur, 2026-12-08), et Onyxia : pas encore ouvert, son butin dans
// les données est celui de Classic, pas forcément celui de Forever
const RAIDS_ABSENTS = new Set(["Naxxramas", "Blackwing Lair", "Zul'Gurub", "Ruins of Ahn'Qiraj", "Temple of Ahn'Qiraj", "Molten Core", "Onyxia's Lair"]);
// rangs 10 et 11 : dégâts moyens au niveau 60 de l'infobulle Wowhead Forever (382,9 à 412,3 et 470,0 à 505,6)
const FROSTBOLT_FOREVER = { 25304: [487.8, 0.814], 10181: [397.6, 0.814], 10180: [308, 0.814], 10179: [244, 0.814] };
const RANG_FB = { 25304: 11, 10181: 10, 10180: 9, 10179: 8 };
const MAGE60 = { toucherMax: 17, intParCrit: 59.5, manaParInt: 15 };
function reglagesMage() {
  return { duree: Math.max(10, +lire("fr_eqDuree", 180) || 180), manaPlus: Math.max(0, +lire("fr_eqMana", 0) || 0) };
}
function etatMage(s, porte) {
  const t = s.stats;
  let mp5 = 0;
  for (const id of Object.values(porte)) mp5 += MOD.objets[id]?.st?.mp5 || 0;
  const regen = t.regen || 0;
  const [base, coef] = FROSTBOLT_FOREVER[t.fb] || FROSTBOLT_FOREVER[10181];
  return {
    sp: t.sp || 0, crit: t.crit || 0, hit: (t.hitR || 0) + (t.hitM || 0), mana: t.mana || 0, regen,
    // part de la régénération en incantation qui vient de l'Esprit, supposée proportionnelle à l'Esprit
    regenParEsp: t.spi > 0 ? Math.max(0, regen - mp5 / 5) / t.spi : 0,
    cout: t.cout || 0, cast: (t.cast > 0 ? t.cast : 2500) / 1000, mult: t.shards ? 2 : 1.5, base, coef,
    parToucher: t.hitRR > 0 && t.hitR > 0 ? t.hitRR / t.hitR : 10,
    parCrit: t.critR > 0 && t.critRB > 0 ? t.critR / t.critRB : 14,
  };
}
// dégâts de Frostbolt sur tout le combat : limités par la durée, ou par le mana s'il manque avant la fin
function degatsMage(m, r) {
  const toucher = Math.min(1, (100 - MAGE60.toucherMax + m.hit) / 100);
  const crit = Math.min(1, Math.max(0, m.crit / 100));
  const parSort = (m.base + m.coef * Math.max(0, m.sp)) * toucher * (1 + crit * (m.mult - 1));
  let n = r.duree / m.cast;
  if (m.cout > 0) n = Math.min(n, (m.mana + m.regen * r.duree + r.manaPlus) / m.cout);
  return n * parSort;
}
function changerObjet(m, sans, avec) {
  const d = (k) => (avec?.st?.[k] || 0) - (sans?.st?.[k] || 0);
  return {
    ...m,
    sp: m.sp + d("puiss_sorts") + d("deg_sorts") + d("deg_givre"),
    hit: m.hit + d("toucher") / m.parToucher + d("toucher_sorts_pct"),
    crit: m.crit + d("crit") / m.parCrit + d("crit_sorts_pct") + d("int") / MAGE60.intParCrit,
    mana: m.mana + d("int") * MAGE60.manaParInt + d("mana"),
    regen: m.regen + d("mp5") / 5 + d("esp") * m.regenParEsp,
  };
}
// gain en % de dégâts et en équivalent puissance des sorts
function gainMage(m, r, sans, avec) {
  const d0 = degatsMage(m, r);
  if (d0 <= 0) return { pct: 0, ps: 0 };
  const d1 = degatsMage(changerObjet(m, sans, avec), r);
  const unPs = degatsMage({ ...m, sp: m.sp + 1 }, r) - d0;
  return { pct: (d1 / d0 - 1) * 100, ps: unPs > 0 ? (d1 - d0) / unPs : 0 };
}
const chiffre = (v, n) => v.toLocaleString(LOCALE, { minimumFractionDigits: n, maximumFractionDigits: n });

function dessinerEquipement(c) {
  const el = $("equipement");
  if (!MOD.objets) { el.innerHTML = `<div class="vide">${L("Données des objets absentes.", "Item data missing.")}</div>`; return; }
  const s = c.s;
  if (!s?.equip) { el.innerHTML = `<div class="vide">${L("Équipement pas encore relevé : fais /reload en jeu avec l'addon Farsight à jour.", "Gear not read yet. Do a /reload in game with the Farsight addon up to date.")}</div>`; return; }
  const pl = c.pl || s.level || 1;
  const reg = reglagesMage();
  if (inchange("equipement", JSON.stringify([persoVu(), pl, s.equip, s.time, s.stats, reg]))) return;
  const porte = {};
  for (const [slot, id] of s.equip) porte[slot] = id;
  // candidats : récompenses des quêtes que tu peux encore faire, objets de tes métiers
  const cands = [];
  for (const [ids, e] of Object.entries(D.quetes)) {
    const id = +ids;
    if (!(e.ch || e.rc) || c.faites.has(id) || !applicable(e, c) || e.hors) continue;
    if ((e.req || 0) > pl + 3) continue;
    for (const it of [...(e.ch || []), ...(e.rc || [])]) cands.push({ it, src: L(`Quête « ${esc(e.n)} »`, `Quest "${esc(e.n)}"`) + (e.req > pl ? ` (${L("niveau", "level")} ${e.req})` : ""), q: id });
  }
  for (const [met, lst] of Object.entries(MOD.metiers?.recettes || {})) {
    const mid = +Object.keys(NOM_METIER_LONG).find((k) => NOM_METIER_LONG[k] === met);
    if (!c.s?.skills?.[mid]) continue;
    const rang = rangMetier(c, mid);
    for (const r of lst) if (r.obj && (r.rang ?? r.jaune) <= rang + 40) cands.push({ it: r.obj, src: `${METIER[mid] || met}${L(" : ", ", ")}${esc(r.nom)}${(r.rang ?? r.jaune) > rang ? ` (${L("rang", "skill")} ${r.rang ?? r.jaune})` : ""}` });
  }
  // butins de donjon : boss jusqu'à 5 niveaux au-dessus de toi
  for (const [it, srcs] of Object.entries(MOD.butins || {})) {
    const s0 = srcs.find(([, niv, inst]) => niv <= pl + 5 && !RAIDS_ABSENTS.has(inst));
    const taux = s0 && s0[3] ? `, ${(s0[3] / 100).toLocaleString(LOCALE, { maximumFractionDigits: s0[3] < 100 ? 2 : 1 })} %` : "";
    if (s0) cands.push({ it: +it, src: `${L("Donjon", "Dungeon")} ${esc(s0[2])}${L(" : ", ", ")}${esc(s0[0])}${s0[1] ? ` (${L("niv", "lvl")} ${s0[1]}${taux})` : taux ? ` (${taux.slice(2)})` : ""}` });
  }
  // niveau 60 avec les valeurs lues en jeu : gain de dégâts réel de chaque échange ; sinon l'ancien score à poids fixes
  const M = pl >= 60 && s.stats?.sp != null ? etatMage(s, porte) : null;
  const parSlot = {};
  for (const cd of cands) {
    const o = MOD.objets[cd.it];
    if (!portable(o) || (o.nr || 0) > pl + 3) continue;
    const sc = M ? 0 : scoreObjet(o);
    for (const slot of EMPLACEMENTS[o.inv]) (parSlot[slot] ??= []).push({ ...cd, o, sc });
  }
  const lignes = [];
  for (const slot of Object.keys(NOM_EMPL).map(Number)) {
    const actuel = MOD.objets[porte[slot]];
    const base = M ? 0 : scoreObjet(actuel);
    const vus = new Set();
    let liste = (parSlot[slot] || []).filter((x) => x.it !== porte[slot] && !vus.has(x.it) && vus.add(x.it));
    // une arme à deux mains remplace aussi l'objet tenu en main gauche
    const retire = (o) => {
      const gauche = MOD.objets[porte[17]];
      if (slot !== 16 || o.inv !== 17 || !gauche) return actuel;
      const st = { ...(actuel?.st || {}) };
      for (const [k, v] of Object.entries(gauche.st || {})) st[k] = (st[k] || 0) + v;
      return { st };
    };
    if (M) liste = liste.map((x) => ({ ...x, g: gainMage(M, reg, retire(x.o), x.o) })).filter((x) => x.g.pct > 0.005);
    else liste = liste.filter((x) => x.sc > base);
    const mieux = liste.sort((a, b) => M ? b.g.pct - a.g.pct : b.sc - a.sc).slice(0, 3);
    const gain = (x) => M
      ? `+${chiffre(x.g.pct, 2)} %</span> <span class="petit">≈ ${x.g.ps >= 0 ? "+" : ""}${chiffre(x.g.ps, 1)} ${L("puissance des sorts", "spell power")}`
      : `+${Math.round((x.sc - base) * 10) / 10}`;
    lignes.push(`<div class="sec">${NOM_EMPL[slot]}</div>`
      + `<div class="rec"><i class="pt gris"></i><span>${actuel ? `<b class="qual${actuel.q}">${esc(actuel.n)}</b> <span class="petit">${statsTexte(actuel)}${M ? "" : ` · score ${base}`}</span>` : `<span class="vide">${L("vide", "empty")}</span>`}</span></div>`
      + mieux.map((x) => `<div class="rec" data-it="${x.it}"><i class="pt jaune"></i><span><b class="qual${x.o.q}">${esc(x.o.n)}</b>`
        + ` <span class="tag nouv">${gain(x)}</span>${x.o.nr > pl ? ` <span class="tag bientot">${L("niveau", "level")} ${x.o.nr}</span>` : ""}</span>`
        + `<span class="src">${statsTexte(x.o)} · ${x.src}</span></div>`).join(""));
  }
  const sources = L(` Sources : récompenses de quêtes encore à faire, objets de tes métiers, butins des donjons et raids `
    + `(ceux de Forever compris, avec le taux de drop quand il est connu).`, ` Sources are quest rewards still to do, items from your professions, `
    + `and dungeon and raid loot (Forever ones included, with the drop rate when known).`);
  let tete;
  if (M) {
    const cape = M.hit >= MAGE60.toucherMax;
    const manaFin = M.cout > 0 && (M.mana + M.regen * reg.duree + reg.manaPlus) < (reg.duree / M.cast) * M.cout;
    tete = `<div class="petit">`
      + L(`Toucher des sorts <b>${chiffre(M.hit, 1)} %</b> sur ${MAGE60.toucherMax} %${cape ? " (plafond atteint : le toucher en plus ne compte plus)" : ""}`
        + ` · critique Givre ${chiffre(M.crit, 1)} % · puissance des sorts Givre ${Math.round(M.sp)} · mana ${Math.round(M.mana)}`
        + ` · Frostbolt rang ${RANG_FB[s.stats.fb] || "?"}, ${chiffre(M.cast, 2)} s, ${Math.round(M.cout)} mana${s.stats.shards ? "" : " · Ice Shards non appris"}`,
        `Spell hit <b>${chiffre(M.hit, 1)}%</b> of ${MAGE60.toucherMax}%${cape ? " (capped: more hit is worth nothing)" : ""}`
        + ` · Frost crit ${chiffre(M.crit, 1)}% · Frost spell power ${Math.round(M.sp)} · mana ${Math.round(M.mana)}`
        + ` · Frostbolt rank ${RANG_FB[s.stats.fb] || "?"}, ${chiffre(M.cast, 2)} s, ${Math.round(M.cout)} mana${s.stats.shards ? "" : " · Ice Shards not learned"}`)
      + `</div><div class="petit eq-reglages"><label>${L("Durée du combat", "Fight length")} <input type="number" id="eqDuree" min="10" step="10" value="${reg.duree}"> s</label>`
      + ` <label>${L("Mana en plus par combat (potions, gemmes, Évocation)", "Extra mana per fight (potions, gems, Evocation)")} <input type="number" id="eqMana" min="0" step="100" value="${reg.manaPlus}"></label>`
      + ` <b>${manaFin ? L("Tu manques de mana avant la fin : Int, mana/5 s et Esprit comptent.", "You run out of mana before the end: Int, mp5 and Spirit count.")
        : L("Assez de mana pour tout le combat : Int, mana/5 s et Esprit ne comptent que pour le critique.", "Enough mana for the whole fight: Int, mp5 and Spirit only count for crit.")}</b></div>`
      + `<div class="petit">` + L(`Gain = dégâts de Frostbolt sur le combat contre un boss de raid (niveau 63), calculés à partir de tes valeurs en jeu `
        + `(talents, enchantements et buffs du moment compris). L'enchantement de l'objet porté est supposé repris sur le nouveau.`,
        `Gain = Frostbolt damage over the fight against a raid boss (level 63), from your in-game values (talents, enchants and current buffs `
        + `included). The enchant on the worn item is assumed to move to the new one.`) + sources + `</div>`;
  } else {
    tete = `<div class="petit">` + (pl >= 60 ? L(`Fais /reload en jeu pour que l'addon relève tes valeurs de sorts : en attendant, score à poids fixes. `,
      `Do a /reload in game so the addon reads your spell values; until then, fixed weights. `) : "")
      + L(`Score = somme des stats × poids du mage Givre (puissance des sorts 1, Givre 0,95, toucher 0,9, `
      + `critique 0,7, mana/5 s 0,6, Int 0,45, Esp 0,35, End 0,2).`, `Score = sum of stats × Frost mage weights (spell power 1, Frost 0.95, hit 0.9, `
      + `crit 0.7, mp5 0.6, Int 0.45, Spi 0.35, Sta 0.2).`) + sources + `</div>`;
  }
  el.innerHTML = tete + lignes.join("");
  el.querySelectorAll(".rec[data-it]").forEach((r) => r.onclick = () => window.open(lienWowhead("item", r.dataset.it), "_blank", "noopener"));
  for (const [id, cle] of [["eqDuree", "fr_eqDuree"], ["eqMana", "fr_eqMana"]]) {
    const i = el.querySelector("#" + id);
    if (i) i.onchange = () => { localStorage.setItem(cle, JSON.stringify(+i.value || 0)); MOD.cles.equipement = null; dessinerEquipement(c); };
  }
}

// ================================================================== HAUTS FAITS
function dessinerHautsFaits(c) {
  const el = $("hautsfaits");
  const hf = c.s?.hautsFaits;
  if (!hf) { el.innerHTML = `<div class="vide">${L("Hauts faits pas encore relevés : fais /reload en jeu avec l'addon Farsight à jour.", "Achievements not read yet. Do a /reload in game with the Farsight addon up to date.")}</div>`; return; }
  if (inchange("hautsfaits", JSON.stringify([persoVu(), c.s.time]))) return;
  const avance = (a) => {
    if (!a.c.length) return a.f ? 1 : 0;
    let tot = 0, fait = 0;
    for (const [, ok, q, req] of a.c) {
      if (req > 1) { tot += 1; fait += Math.min(1, q / req); } else { tot += 1; fait += ok ? 1 : 0; }
    }
    return tot ? fait / tot : 0;
  };
  const faits = hf.filter((a) => a.f);
  const reste = hf.filter((a) => !a.f).map((a) => ({ ...a, av: avance(a) })).sort((a, b) => b.av - a.av);
  const pts = faits.reduce((s, a) => s + (a.p || 0), 0);
  el.innerHTML = `<div class="petit">${L(`${faits.length} faits sur ${hf.length} · ${pts} points. Les plus proches d'abord.`, `${faits.length} of ${hf.length} done · ${pts} points. Closest first.`)}</div>`
    + `<div class="sec">${L("À faire", "To do")} (${reste.length})</div>`
    + reste.map((a) => `<div class="rec" data-hf="${a.id}"><i class="pt ${a.av >= 0.66 ? "jaune" : a.av > 0 ? "orange" : "gris"}"></i>`
      + `<span><b>${esc(a.n)}</b> <span class="petit">${Math.round(a.av * 100)} %${a.p ? ` · ${a.p} pts` : ""}</span></span>`
      + `<span class="src">${a.c.filter(([, ok]) => !ok).slice(0, 6).map(([t, , q, req]) => esc(t) + (req > 1 ? ` (${q}/${req})` : "")).join(" · ")}`
      + `${a.c.filter(([, ok]) => !ok).length > 6 ? " …" : ""}</span></div>`).join("")
    + `<div class="sec">${L("Faits", "Done")} (${faits.length})</div>`
    + faits.map((a) => `<div class="rec" data-hf="${a.id}"><img class="leg" src="icones/fait.png"><span>${esc(a.n)}</span></div>`).join("");
  el.querySelectorAll(".rec[data-hf]").forEach((r) => r.onclick = () => window.open(`${URL_WH}achievement=${r.dataset.hf}`, "_blank", "noopener"));
}
