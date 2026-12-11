// Onglet Attune : les suites de quêtes de chaque donjon, les clés et accès, Onyxia, le set de donjon (T0, T0.5) et les
// quêtes de classe. Données : data/base/attune.json (base\construire_attune.py : choix des quêtes d'après l'addon Attune,
// gardées seulement si elles existent dans Forever). Noms, donneurs, objectifs et conseils : les données de Farsight.
// À gauche les catégories (dépliables), à droite la suite choisie, étape par étape ; en vert ce que le personnage a fait.
// Donjons faits : défis Legacy « Novice / Experienced / Master Spelunker » (critères relevés par l'addon).

let ATT = null;
let atChoix = localStorage.getItem("fr_atChoix") || "";
const atPlies = new Set(lire("fr_atPlies", ["t05", "classe"]));
const atOuverts = new Set();               // étapes dont le détail est déplié
let htmlAtListe = "", htmlAtVue = "";

fetch("data/base/attune.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => null).then((j) => {
  ATT = j;
  if (ATT) for (const a of ATT.att) {
    a.par = {};
    for (const e of a.et) a.par[e.i] = e;
    a.succ = {};
    for (const e of a.et) for (const f of e.f || []) (a.succ[f] ??= []).push(e.i);
  }
  if (typeof vue !== "undefined" && vue === "attune") dessinerVue(true);
});
// conseils tirés des commentaires Wowhead (base/preparer_conseils.py), par quête et par étape
let AT_CONSEILS = {}, AT_DG_OK = new Set();   // quêtes relues : leurs alertes de données sont déjà dans les conseils
fetch("data/base/attune_conseils.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => {
  AT_CONSEILS = j?.q || {};
  AT_DG_OK = new Set((j?.dgOk || []).map(String));
  htmlAtVue = "";
  if (typeof vue !== "undefined" && vue === "attune") dessinerVue(true);
});

const AT_CATS = [
  ["donjons", "Préparation de donjon : quêtes à prendre", "Dungeon prep: quests to pick up"],
  ["cles", "Clés, accès et invocations", "Keys, access and summons"],
  ["raids", "Raids", "Raids"],
  ["divers", "Divers", "Misc"],
  ["t0", "Pré-raid : set T0", "Pre-raid: T0 set"],
  ["t05", "Pré-raid : set T0.5", "Pre-raid: T0.5 set"],
  ["classe", "Quêtes de classe", "Class quests"],
];
// boss qui s'invoquent dans un donjon : une note dans la préparation du donjon, avec un bouton vers l'entrée qui explique
// comment l'invoquer
const AT_INVOQUER = {
  16544: ["159", "Un boss secret peut être invoqué ici : Lyn the Ignored, avec le Tome of Dalaran. Il se prépare hors d'ici : le Black Tome est dans le Donjon d'Ombrecroc, sur la table à côté du seigneur Godfrey.",
    "A secret boss can be summoned here: Lyn the Ignored, with the Tome of Dalaran. It is prepared elsewhere: the Black Tome is in Shadowfang Keep, on the table next to Lord Godfrey."],
  1176: ["fs_gahz", "Un boss peut être invoqué ici : Gahz'rilla, avec le Mallet of Zul'Farrak.",
    "A boss can be summoned here: Gahz'rilla, with the Mallet of Zul'Farrak."],
};
const atTxt = (v) => (v ? (LANGUE === "fr" ? v[0] || v[1] : v[1] || v[0]) : "");
const atNomItem = (id) => (LANGUE === "fr" && NOMS_FR?.item?.[id]) || ATT?.noms?.[`item:${id}`] || `#${id}`;
const atNomPnj = (id) => (LANGUE === "fr" && PNJ_FR?.[`npc:${id}`]) || ATT?.noms?.[`npc:${id}`] || D.dj?.noms?.[`npc:${id}`] || `#${id}`;
function atTitre(a) {
  if (a.cat === "classe" && LANGUE === "fr" && /^Quête de classe :/.test(a.n[0])) {
    const q = [...a.et].reverse().find((e) => AT_QUETES.includes(e.k));
    const n = q && D.quetes?.[q.v]?.n;
    if (n) return `Quête de classe : ${n}`;
  }
  return atTxt(a.n);
}
const atNomDj = (d) => (d && (D.dj?.donjons?.[d]?.n || ATT?.zonesDj?.[d])) || "";

// ------------------------------------------------------------------ personnage
function atPerso() {
  const c = contexte();
  const s = c.s;
  // donjons faits : critères des défis Legacy « Spelunker »
  const djFaits = {};
  for (const h of s?.hautsFaits || []) {
    if (!/Spelunker/i.test(h.n || "")) continue;
    for (const [txt, fait] of h.c || []) {
      const parts = String(txt).split(/ or /i);
      for (const part of parts) {
        const [base, aile] = part.split(/:\s*/);
        const d = atDonjonParNom(base);
        if (!d) continue;
        const x = (djFaits[d] ??= { ailes: 0, faites: 0 });
        x.ailes++;
        if (fait && parts.length > 1) x.ou = true;
        else if (fait) x.faites++;
        if (aile) (x.noms ??= []).push([aile, !!fait]);
      }
    }
  }
  return { ...c, classe: s?.class || null, faction: s?.faction || null, sacs: s?.sacs || {}, banque: s?.banque || {}, djFaits, legacyLu: !!(s?.hautsFaits || []).some((h) => /Spelunker/i.test(h.n || "")) };
}
const atNorm = (n) => String(n || "").toLowerCase().replace(/^the /, "").replace(/[^a-z]/g, "");
function atDonjonParNom(n) {
  const k = atNorm(n);
  for (const [d, v] of Object.entries(D.dj?.donjons || {})) {
    const m = atNorm(v.nEn || v.n);
    if (m === k || m.startsWith(k) || k.startsWith(m)) return d;
  }
  return null;
}
function atVisible(a, p) {
  if (p.faction && a.fac !== "Both" && a.fac !== p.faction) return false;
  if (a.cl && p.classe && a.cl !== p.classe) return false;
  if ((a.cat === "classe" || a.cat === "t0" || a.cat === "t05") && !p.classe) return false;
  // plus aucune étape utile une fois retirées celles de l'autre faction ou d'une autre classe
  if (!atEtapes(a, p).et.some((e) => e.k !== "niveau" && e.k !== "fin")) return false;
  return true;
}
// la quête est-elle faite pour ce personnage ? (et le concerne-t-elle : faction, classe)
function atQuetePourMoi(q, p) {
  const e = D.quetes[q];
  if (!e) return false;
  if (p.horde != null && ((e.side === 1 && p.horde) || (e.side === 2 && !p.horde))) return false;
  // sans camp noté : les races qui peuvent la prendre (comme la carte)
  if (e.side == null && e.races && p.raceBit && ((e.races % 4294967296) & p.raceBit) === 0) return false;
  if (e.classes && p.classeBit && (e.classes & p.classeBit) === 0) return false;
  return true;
}

// ------------------------------------------------------------------ étapes pour ce personnage
// les quêtes de l'autre faction ou d'une autre classe sont retirées (avec les étapes qui ne menaient qu'à elles),
// les liens recousus par-dessus et les rangées recalculées
const AT_QUETES = ["q", "prendre", "rendre"];
function atEtapes(a, p) {
  const cle = `${p.horde}|${p.classeBit}`;
  if (a.__vue?.cle === cle) return a.__vue;
  const out = new Set(a.et.filter((e) => AT_QUETES.includes(e.k) && !atQuetePourMoi(e.v, p)).map((e) => e.i));
  let change = true;
  while (change) {
    change = false;
    for (const e of a.et) {
      if (out.has(e.i) || AT_QUETES.includes(e.k) || e.k === "fin" || e.k === "niveau") continue;
      const s = a.succ[e.i] || [];
      if (s.length && s.every((j) => out.has(j))) { out.add(e.i); change = true; }
    }
  }
  const vrais = (i, vus) => (a.par[i]?.f || []).flatMap((j) => vus.has(j) ? [] : (vus.add(j), out.has(j) ? vrais(j, vus) : [j]));
  const et = a.et.filter((e) => !out.has(e.i)).map((e) => ({ ...e, f: [...new Set(vrais(e.i, new Set([e.i])))] }));
  // une quête retirée (pas pour ce personnage) ne doit pas relier « Atteindre le niveau » directement à « Terminé »
  // (Salle des Thanes) : le niveau n'est jamais un « avant » d'une étape qui a déjà d'autres étapes avant elle
  const niv = new Set(a.et.filter((e) => e.k === "niveau").map((e) => e.i));
  for (const e of et) {
    if (e.f.some((j) => niv.has(j)) && (e.k === "fin" || e.f.some((j) => !niv.has(j)))) e.f = e.f.filter((j) => !niv.has(j));
  }
  const par = {}, succ = {};
  for (const e of et) par[e.i] = e;
  for (const e of et) for (const f of e.f) (succ[f] ??= []).push(e.i);
  const prof = {};
  const pr = (i, pile) => {
    if (i in prof) return prof[i];
    if (pile.has(i)) return 1;
    pile.add(i);
    return (prof[i] = 1 + Math.max(0, ...par[i].f.filter((j) => par[j]).map((j) => pr(j, pile))));
  };
  for (const e of et) e.p = pr(e.i, new Set());
  // donjon : une quête lancée par un objet ramassé dans le donjon vient après les quêtes à prendre dehors (on les
  // prend avant d'y entrer), jamais sur la même rangée qu'elles (L'éclat luminescent)
  if (a.dj) {
    const R = Math.max(0, ...et.filter((e) => e.k === "prendre" && atDedans(a, e) === "dehors").map((e) => e.p));
    let bouge = false;
    for (const e of et) {
      const qd = AT_QUETES.includes(e.k) && ATT.qd?.[e.v];
      if (qd?.it && !qd.g.length && atDedans(a, e) !== "dehors" && e.p <= R) { e.p = R + 1; bouge = true; }
    }
    // les étapes d'après redescendent sous elles
    for (let n = 0; bouge && n <= et.length; n++) {
      bouge = false;
      for (const e of et) {
        const m = 1 + Math.max(0, ...e.f.filter((j) => par[j]).map((j) => par[j].p));
        if (e.p < m) { e.p = m; bouge = true; }
      }
    }
  }
  // chaque étape à sa place la plus haute possible (juste sous ce qu'il faut avoir fait avant elle) : une quête
  // qu'on peut prendre dès le début est en haut (L'éradication des déviants), pas repoussée vers la fin ;
  // « Terminé » tout en bas
  const fin = et.find((e) => e.k === "fin");
  if (fin) fin.p = 1 + Math.max(0, ...et.filter((e) => e !== fin).map((e) => e.p));
  return (a.__vue = { cle, et, par, succ });
}

// ------------------------------------------------------------------ état des étapes
function atEtat(a, p, pile = new Set()) {
  if (a.__etat && a.__etat.cle === p.cle) return a.__etat;
  pile.add(a.id);
  const V = atEtapes(a, p);
  const base = {};
  // préparation de donjon : une quête compte dès qu'elle est dans le journal (on la prend avant d'y aller) ;
  // ailleurs (clés, raids, classe, sets) il faut la rendre
  const prep = a.cat === "donjons";
  const prise = (q) => p.faites.has(q) || p.journal.has(q);
  for (const e of V.et) {
    let ok = false;
    // une étape de quête n'est faite qu'une fois la quête rendue (prise seulement : « dans ton journal », pas cochée)
    if (e.k === "q" || e.k === "rendre") ok = p.faites.has(e.v);
    else if (e.k === "prendre") ok = p.faites.has(e.v) || p.journal.has(e.v);
    else if (e.k === "niveau") ok = !!p.pl && p.pl >= e.v;
    else if (e.k === "objet") ok = atParties(e).every((x) => x.k !== "objet" || ((+p.sacs[x.v] || 0) + (+p.banque[x.v] || 0)) >= (x.n || 1));
    else if (e.k === "att") { const b = ATT.att.find((x) => x.id === String(e.v) && atVisible(x, p)) || ATT.att.find((x) => x.id === String(e.v)); ok = b && !pile.has(b.id) ? atEtat(b, p, pile).complet : false; }
    base[e.i] = ok;
  }
  // une étape suivie d'une étape faite est faite aussi (l'objet a été rendu, le monstre tué...)
  const fait = {};
  const voir = (i, vus = new Set()) => {
    if (i in fait) return fait[i];
    if (vus.has(i)) return base[i];
    vus.add(i);
    let v = base[i] || (V.succ[i] || []).some((j) => V.par[j]?.k !== "fin" && voir(j, vus));
    if (V.par[i].k === "fin") { const pre = V.par[i].f || []; v = pre.length > 0 && pre.every((j) => voir(j, vus)); }
    return (fait[i] = v);
  };
  for (const e of V.et) voir(e.i);
  // quêtes de la suite (une fois chacune), pour le compte « 5 sur 6 » ; finSeule (Gahz'rilla) : seul le maillet compte
  const qs = a.finSeule ? [] : [...new Set(V.et.filter((e) => AT_QUETES.includes(e.k) && !e.libre).map((e) => e.v))];
  // une quête d'introduction sautée (la suite a été faite sans elle) compte comme faite
  const sautee = (q) => V.et.filter((e) => e.v === q && AT_QUETES.includes(e.k)).every((e) => fait[e.i]);
  const qRendues = qs.filter((q) => p.faites.has(q) || sautee(q)).length;
  // préparation de donjon : le compte de la liste dit combien sont prises ; l'entrée n'est finie qu'une fois tout rendu
  // le compte d'un donjon : seulement les quêtes à faire dans le donjon (les cartes violettes), pas les pré-quêtes
  // ni les suites d'après (Site de fouilles : 3 quêtes du donjon, pas 4)
  const duDj = (q) => V.et.some((e) => e.v === q && AT_QUETES.includes(e.k)
    && (atDedans(a, e) !== "dehors" || atEtapesObj(a, e).some((x) => atDedans(a, x) !== "dehors")));
  const qsN = prep && a.dj ? qs.filter(duDj) : qs;
  const qFaites = prep ? qsN.filter((q) => prise(q) || sautee(q)).length : qRendues;
  const fin = V.et.find((e) => e.k === "fin");
  const autres = V.et.filter((e) => e.k !== "fin" && !e.libre);
  const complet = qs.length ? qRendues === qs.length : (fin ? fait[fin.i] : autres.length > 0 && autres.every((e) => fait[e.i]));
  if (complet && !prep) for (const e of V.et) if (!e.libre) fait[e.i] = true;
  const dj = a.dj ? p.djFaits[a.dj] : null;
  const courant = {};
  for (const e of V.et) if (!fait[e.i] && !e.libre && (e.f || []).every((j) => fait[j] || !V.par[j])) courant[e.i] = true;
  const qJournal = prep ? qsN.filter((q) => p.journal.has(q) && !p.faites.has(q)).length : 0;
  a.__etat = { cle: p.cle, prep, qJournal, courant, fait, qs, qsN, qFaites, complet, dj, nbObjets: V.et.filter((e) => e.k === "objet").length, objetsFaits: V.et.filter((e) => e.k === "objet" && fait[e.i]).length };
  return a.__etat;
}

// couleur du niveau du donjon selon le personnage : rouge trop bas, jaune dans la fourchette, vert au-dessus
function atCouleurNiveau(lv, pl) {
  if (!lv || !pl) return "";
  const [a, b] = String(lv).split("-").map(Number);
  if (pl < a) return "rouge";
  if (pl <= (b || a)) return "jaune";
  return "vert";
}

// ------------------------------------------------------------------ dessin
let atSel = "";                            // étape choisie (« id:étape »), montrée dans le panneau de droite
function dessinerAttuneVue() {
  const liste = $("atListe"), vueEl = $("atVue");
  if (!ATT || !D.quetes || !D.donneurDe) { liste.innerHTML = `<div class="vide">${L("Chargement…", "Loading…")}</div>`; vueEl.innerHTML = ""; return; }
  const p = atPerso();
  p.cle = JSON.stringify([persoVu(), p.s?.time, p.pl, p.faites.size, p.journal.size, LANGUE]);
  const visibles = ATT.att.filter((a) => atVisible(a, p));
  if (!visibles.some((a) => a.id === atChoix)) atChoix = visibles.find((a) => a.cat === "donjons")?.id || visibles[0]?.id || "";

  // liste de gauche
  let h = `<div class="at-perso petit">${p.s ? L(`Pour ${esc((persoVu() || "").split("-")[0])}`, `For ${esc((persoVu() || "").split("-")[0])}`)
    + (p.pl ? L(` · niveau ${p.pl}`, ` · level ${p.pl}`) : "") + (p.faction ? ` · ${esc(p.faction)}` : "")
    : L("Aucun personnage : les deux factions sont montrées, sans quêtes de classe.", "No character: both factions shown, no class quests.")}</div>`;
  // dans un donjon : ce qui reste à y faire, en tête de liste
  const djIci = frais() && typeof etageJoueur === "function" ? etageDe(etageJoueur())?.d : null;
  const afIci = djIci ? atAFaireDans(djIci) : [];
  if (afIci.length) h += `<div class="dj-af ici"><div class="dj-sous">${L(`Tu es dans ${esc(D.dj.donjons[djIci]?.n || "")} : à faire ici`, `You are in ${esc(D.dj.donjons[djIci]?.n || "")}: to do here`)} <span class="petit">(${afIci.length})</span></div>${atHtmlAFaire(afIci)}</div>`;
  for (const [cat, fr, en] of AT_CATS) {
    let l = visibles.filter((a) => a.cat === cat);
    if (!l.length) continue;
    if (cat === "donjons") l.sort((x, y) => (parseInt(x.lv) || 0) - (parseInt(y.lv) || 0) || atTxt(x.n).localeCompare(atTxt(y.n)));
    const ouvert = !atPlies.has(cat);
    const nbOk = l.filter((a) => atEtat(a, p).complet).length;
    let titre = L(fr, en);
    if (cat === "classe" && p.classe && typeof CLASSE_NOM !== "undefined" && CLASSE_NOM[p.classe]) {
      const [cf, ce] = CLASSE_NOM[p.classe];
      titre = L(`Quêtes de classe ${/^[aeiouyé]/i.test(cf) ? "d'" : "du "}${cf} : sorts, objets, démons et montures`,
        `${ce[0].toUpperCase() + ce.slice(1)} class quests: spells, items, demons and mounts`);
    }
    h += `<div class="at-cat${ouvert ? " ouvert" : ""}"><button class="at-cat-t" data-atcat="${cat}"><span class="at-chev"></span>${esc(titre)}`
      + ` <span class="petit">${nbOk}/${l.length}</span></button>`;
    if (ouvert) h += l.map((a) => ligneAttune(a, p)).join("");
    h += `</div>`;
  }
  if (h !== htmlAtListe) {
    htmlAtListe = h;
    const haut = liste.scrollTop;
    liste.innerHTML = h;
    liste.scrollTop = haut;
    liste.querySelectorAll("[data-atcat]").forEach((b) => b.onclick = () => {
      const k = b.dataset.atcat;
      if (atPlies.has(k)) atPlies.delete(k); else atPlies.add(k);
      localStorage.setItem("fr_atPlies", JSON.stringify([...atPlies]));
      dessinerAttuneVue();
    });
    liste.querySelectorAll("[data-at]").forEach((b) => b.onclick = () => atAller(b.dataset.at));
    atBrancherAFaire(liste);
  }
  const a = ATT.att.find((x) => x.id === atChoix);
  if (a && !atSel.startsWith(a.id + ":")) {
    // à l'ouverture : la première étape pas encore faite
    const V = atEtapes(a, p), et = atEtat(a, p);
    const e = [...V.et].sort((x, y) => x.p - y.p).find((x) => !et.fait[x.i] && x.k !== "niveau") || V.et[0];
    atSel = e ? a.id + ":" + e.i : "";
    atFoc = "";
  }
  const v = a ? vueAttune(a, p) : `<div class="vide">${L("Choisis une entrée à gauche.", "Pick an entry on the left.")}</div>`;
  if (v !== htmlAtVue) {
    htmlAtVue = v;
    const arbre = vueEl.querySelector(".at-arbre");
    const haut = arbre ? [arbre.scrollTop, arbre.scrollLeft] : [0, 0];
    const meme = a && a.id === vueEl.dataset.id;
    vueEl.innerHTML = v;
    vueEl.dataset.id = a?.id || "";
    const arbre2 = vueEl.querySelector(".at-arbre");
    if (arbre2 && meme) [arbre2.scrollTop, arbre2.scrollLeft] = haut;
    if (a) { atTraits(a, p); atAjuster(); atGlisser(vueEl.querySelector(".at-arbre")); }
    vueEl.querySelectorAll("[data-taille]").forEach((b) => b.onclick = () => {
      const f = +b.dataset.taille;
      atTaille = f ? Math.max(0.4, Math.min(2.5, atTaille * (f > 0 ? 1.15 : 1 / 1.15))) : 1;
      localStorage.setItem("fr_atTaille", atTaille);
      atAjuster();
    });
    vueEl.querySelectorAll("[data-sel]").forEach((el) => el.onclick = (ev) => {
      if (ev.target.closest("a")) return;
      ev.stopPropagation();
      atFoc = el.dataset.foc || "";
      atSel = el.dataset.sel;
      chargerTextes().then(() => { htmlAtVue = ""; dessinerAttuneVue(); });
      htmlAtVue = ""; dessinerAttuneVue();
    });
    vueEl.querySelectorAll("[data-at]").forEach((b) => b.onclick = (ev) => { ev.preventDefault(); atAller(b.dataset.at); });
    vueEl.querySelectorAll("[data-zoom]").forEach((c) => c.onclick = () => atZoomer(c));
    atLiensQuetes(vueEl, a, p);
  }
}
function atAller(id) {
  atChoix = id;
  localStorage.setItem("fr_atChoix", atChoix);
  chargerTextes().then(() => { htmlAtVue = ""; dessinerAttuneVue(); });
  dessinerAttuneVue();
}

function etatTexte(a, et) {
  if (et.complet) return `<span class="at-ok">✓</span>`;
  const q = et.qs.length ? (et.prep ? L(`${et.qFaites} quête${et.qFaites > 1 ? "s" : ""} prise${et.qFaites > 1 ? "s" : ""} sur ${et.qsN.length}`, `${et.qFaites} of ${et.qsN.length} quests picked up`)
    : L(`${et.qFaites} quête${et.qFaites > 1 ? "s" : ""} rendue${et.qFaites > 1 ? "s" : ""} sur ${et.qs.length}`, `${et.qFaites} of ${et.qs.length} quests turned in`))
    : et.nbObjets ? L(`${et.objetsFaits} sur ${et.nbObjets}`, `${et.objetsFaits} of ${et.nbObjets}`) : "";
  return q ? `<span class="${et.qFaites || et.objetsFaits ? "at-part" : ""}">${q}</span>` : "";
}
function ligneAttune(a, p) {
  const et = atEtat(a, p);
  const coul = atCouleurNiveau(a.lv, p.pl);
  const djFait = et.dj && et.dj.faites === et.dj.ailes;
  const fac = !p.faction && a.fac !== "Both" ? ` <span class="tag">${a.fac === "Horde" ? "Horde" : "Alliance"}</span>` : "";
  const cl = !p.classe && a.cl ? ` <span class="petit">${esc(a.cl)}</span>` : "";
  // préparation de donjon : quêtes prises sur le total juste après le nom, du rouge (aucune) au vert (toutes) ;
  // donjon terminé (toutes rendues) : le total en vert, ex. 7/7
  const nFait = et.complet ? et.qsN.length : et.qFaites;
  const cpt = et.prep && et.qsN.length
    ? ` <span class="at-cpt" style="color:hsl(${Math.round(120 * nFait / et.qsN.length)},75%,58%)" title="${et.complet ? L("toutes les quêtes sont rendues", "all quests turned in") : L("quêtes du donjon prises sur le total", "dungeon quests picked up out of the total")}">${nFait}/${et.qsN.length}</span>` : "";
  const reste = et.complet ? "" : (djFait ? `<span class="tag at-djf">${L("donjon fait", "dungeon done")}</span> ` : "") + (et.prep ? "" : etatTexte(a, et));
  return `<button class="at-l${a.id === atChoix ? " actif" : ""}" data-at="${a.id}">`
    + `<span class="at-n">${et.complet ? `<span class="at-coche">✓</span> ` : ""}${esc(atTitre(a))}${cpt}${fac}${cl}</span>`
    + (a.lv ? `<span class="at-lv ${coul}">${esc(a.lv)}</span>` : "")
    + (reste ? `<span class="at-etat">${reste}</span>` : "") + `</button>`;
}

// ------------------------------------------------------------------ arbre (comme l'addon Attune)
// chaque étape a une colonne (en demi-cartes) : les suites se placent sous leur étape d'avant, les branches côte à côte
// un lien qui saute des rangées passe par un relais sur chaque rangée traversée (une demi-colonne) : son trait y
// descend au lieu de couper les cartes d'entre deux (sinon on croit lire une suite qui n'existe pas) ; les liens qui
// partent d'une même étape partagent leurs relais, ceux qui arrivent à « Terminé » aussi (une seule voie)
function atDisposer(V) {
  const N = {}, P = {}, S = {}, rel = {};
  for (const e of V.et) { N[e.i] = { i: e.i, p: e.p, w: 2 }; P[e.i] = []; S[e.i] = []; }
  const lier = (a, b) => { if (!S[a].includes(b)) S[a].push(b); if (!P[b].includes(a)) P[b].push(a); };
  for (const e of V.et) for (const f of e.f) {
    if (!N[f]) continue;
    let prec = f;
    const l = [];
    for (let r = N[f].p + 1; r < e.p; r++) {
      const id = e.k === "fin" ? `r:t:${e.i}:${r}` : `r:s:${f}:${r}`;
      if (!N[id]) { N[id] = { i: id, p: r, w: 1, relais: true }; P[id] = []; S[id] = []; }
      lier(prec, id);
      l.push(id); prec = id;
    }
    lier(prec, e.i);
    rel[`${f}|${e.i}`] = l;
  }
  const noeuds = Object.values(N);
  const rangs = [...new Set(noeuds.map((n) => n.p))].sort((a, b) => a - b);
  const parRang = rangs.map((r) => noeuds.filter((n) => n.p === r));
  const x = {};
  const placer = (l, voulu) => {
    const it = l.map((e, n) => ({ e, v: voulu(e), n }));
    it.sort((A, B) => (A.v ?? 1e9) - (B.v ?? 1e9) || A.n - B.n);
    let libre = 0, k = 0;
    while (k < it.length) {
      // les étapes qui visent la même place sont centrées dessous
      let j = k;
      while (j + 1 < it.length && it[j + 1].v != null && it[j + 1].v === it[k].v) j++;
      let W = 0;
      for (let m = k; m <= j; m++) W += it[m].e.w;
      let d = it[k].v == null ? libre : Math.round(it[k].v - W / 2);
      d = Math.max(d, libre);
      for (let m = k; m <= j; m++) { x[it[m].e.i] = d; d += it[m].e.w; }
      libre = d; k = j + 1;
    }
    return libre;
  };
  // milieu des étapes données (en demi-colonnes)
  const moy = (l) => (l.length ? l.reduce((s, j) => s + x[j] + N[j].w / 2, 0) / l.length : null);
  for (const l of parRang) placer(l, (n) => moy(P[n.i].filter((j) => j in x)));
  // puis de bas en haut : chaque étape au-dessus de ses suites
  for (let r = parRang.length - 2; r >= 0; r--) {
    // au-dessus de ses vraies étapes suivantes d'abord (la suite d'une quête juste en dessous d'elle), les traits
    // qui descendent vers « Terminé » se plient ensuite
    placer(parRang[r], (n) => {
      const s = S[n.i].filter((j) => N[j].p === rangs[r + 1]);
      const vraies = s.filter((j) => !N[j].relais);
      return moy(vraies.length ? vraies : s.filter((j) => !j.startsWith("r:t:"))) ?? x[n.i] + n.w / 2;
    });
  }
  // la voie qui descend vers « Terminé » passe tout à droite : elle ne coupe plus les suites des quêtes en deux et
  // ne laisse pas de grand vide entre elles
  const tronc = Object.keys(x).filter((i) => i.startsWith("r:t:"));
  if (tronc.length) {
    const bord = Math.max(...Object.keys(x).filter((i) => !i.startsWith("r:t:")).map((i) => x[i] + N[i].w));
    for (const i of tronc) x[i] = bord;
  }
  // colonnes vides sur toute la hauteur retirées
  const occ = new Set();
  for (const i in x) for (let c = 0; c < N[i].w; c++) occ.add(x[i] + c);
  const cols = [...occ].sort((a, b) => a - b);
  const tasse = {};
  cols.forEach((c, n) => (tasse[c] = n));
  for (const i in x) x[i] = tasse[x[i]];
  const mini = Math.min(...Object.values(x));
  for (const i in x) x[i] -= mini;
  const largeur = Math.max(2, ...Object.keys(x).map((i) => x[i] + N[i].w));
  return { rangs, parRang, x, largeur, rel };
}
// traits entre les étapes, posés une fois les cartes dessinées
// l'arbre entier tient dans la largeur ; le joueur peut grossir ou réduire (fr_atTaille, 1 = ajusté)
let atTaille = +(localStorage.getItem("fr_atTaille") || 1);
function atAjuster() {
  const arbre = document.querySelector("#atVue .at-arbre"), boite = arbre?.querySelector(".at-arbre-taille"), dedans = boite?.firstElementChild;
  if (!dedans) return;
  dedans.style.transform = "";
  const w = dedans.offsetWidth, h = dedans.offsetHeight;
  const dispo = arbre.clientWidth - 16;
  const s = Math.min(1, dispo / w) * atTaille;
  dedans.style.transform = `scale(${s})`;
  boite.style.width = `${Math.ceil(w * s)}px`;
  boite.style.height = `${Math.ceil(h * s)}px`;
}
window.addEventListener("resize", () => { if (typeof vue !== "undefined" && vue === "attune") atAjuster(); });
// clic-glisser sur le fond de l'arbre (hors des cases) pour s'y déplacer, comme une carte
function atGlisser(arbre) {
  if (!arbre) return;
  const fond = (ev) => !ev.target.closest(".at-c, button, a, .at-taille-b");
  let depart = null;
  arbre.addEventListener("pointerdown", (ev) => {
    if (ev.button !== 0 || !fond(ev)) return;
    depart = { x: ev.clientX, y: ev.clientY, l: arbre.scrollLeft, t: arbre.scrollTop };
    arbre.setPointerCapture(ev.pointerId);
    arbre.classList.add("glisse");
    ev.preventDefault();
  });
  arbre.addEventListener("pointermove", (ev) => {
    if (!depart) return;
    arbre.scrollLeft = depart.l - (ev.clientX - depart.x);
    arbre.scrollTop = depart.t - (ev.clientY - depart.y);
  });
  const fin = () => { depart = null; arbre.classList.remove("glisse"); };
  arbre.addEventListener("pointerup", fin);
  arbre.addEventListener("pointercancel", fin);
}
// forme des liens entre étapes : courbes (défaut) ou droits à angles droits, selon le thème (--at-trait-forme: droit)
let atTraitsDernier = null;
window.addEventListener("fs-theme", () => { if (atTraitsDernier) atTraits(...atTraitsDernier); });
// onglet Accès caché (changement de thème depuis un autre onglet) : les étapes n'ont pas de taille,
// le dessin attend que l'arbre s'affiche
let atTraitsAttente = false;
const atTraitsObs = new ResizeObserver(() => { if (atTraitsAttente && atTraitsDernier) atTraits(...atTraitsDernier); });
function atTraits(a, p) {
  atTraitsDernier = [a, p];
  const droit = getComputedStyle(document.documentElement).getPropertyValue("--at-trait-forme").trim() === "droit";
  const boite = document.querySelector("#atVue .at-arbre-in");
  const svg = boite?.querySelector("svg");
  if (!svg) return;
  atTraitsAttente = !boite.offsetWidth;
  if (atTraitsAttente) { atTraitsObs.observe(boite); return; }
  const V = atEtapes(a, p), et = atEtat(a, p);
  const pos = {}, relais = {};
  boite.querySelectorAll("[data-i]").forEach((el) => pos[el.dataset.i] = el);
  boite.querySelectorAll("[data-relais]").forEach((el) => relais[el.dataset.relais] = el);
  const D2 = atDisposer(V);
  svg.setAttribute("width", boite.scrollWidth);
  svg.setAttribute("height", boite.scrollHeight);
  let s = "";
  for (const e of V.et) {
    const b = pos[e.i];
    if (!b) continue;
    for (const f of e.f) {
      const h = pos[f];
      if (!h) continue;
      // bas de l'étape d'avant, chaque relais traversé (haut puis bas, tout droit dans sa colonne), haut de l'étape
      const pts = [[h.offsetLeft + h.offsetWidth / 2, h.offsetTop + h.offsetHeight]];
      for (const id of D2.rel[`${f}|${e.i}`] || []) {
        const r = relais[id];
        if (r) { const cx = r.offsetLeft + r.offsetWidth / 2; pts.push([cx, r.offsetTop], [cx, r.offsetTop + r.offsetHeight]); }
      }
      pts.push([b.offsetLeft + b.offsetWidth / 2, b.offsetTop]);
      let d = `M${pts[0][0]},${pts[0][1]}`;
      for (let k = 0; k + 1 < pts.length; k += 2) {
        const [x1, y1] = pts[k], [x2, y2] = pts[k + 1], m = (y1 + y2) / 2;
        d += droit ? ` V${m} H${x2} V${y2}` : ` C${x1},${m} ${x2},${m} ${x2},${y2}`;
        if (k + 2 < pts.length) d += ` V${pts[k + 2][1]}`;
      }
      // deux tracés par lien : « dessous » (caché par défaut, sert aux thèmes qui dessinent une chaîne) et le trait visible
      s += `<path d="${d}" class="dessous${et.fait[f] ? " fait" : ""}"/><path d="${d}" class="${et.fait[f] ? "fait" : ""}"/>`;
    }
  }
  svg.innerHTML = s;
}

function vueAttune(a, p) {
  const et = atEtat(a, p);
  const coul = atCouleurNiveau(a.lv, p.pl);
  let h = `<div class="at-tete"><div class="at-titre">${esc(atTitre(a))}</div><div>`
    + [a.lv ? `${L("Niveau", "Level")} <span class="${coul}">${esc(a.lv)}</span>` : "", a.fac !== "Both" ? esc(a.fac) : "", a.cl ? esc(a.cl) : ""].filter(Boolean).join(" · ")
    + ` · ${et.complet ? `<span class="at-ok">✓ ${L("Fait", "Done")}</span>` : etatTexte(a, et)}</div>`;
  if (a.dj) {
    const d = et.dj;
    h += `<div class="at-djl">${!p.legacyLu ? L("Donjon fait : inconnu (fais un /reload en jeu pour relever les défis Legacy).", "Dungeon done: unknown (do a /reload in game to read the Legacy challenges).")
      : !d ? "" : d.faites === d.ailes ? `<span class="at-ok">✓ ${L("Donjon fait (défi Legacy)", "Dungeon done (Legacy challenge)")}</span>`
      : d.ou ? L("Défi Legacy validé par ce donjon ou un autre : on ne sait pas lequel.", "Legacy challenge done by this dungeon or another one: can't tell which.")
      : L(`Donjon pas encore fait (défi Legacy)`, `Dungeon not done yet (Legacy challenge)`)}`
      + (d?.noms ? " · " + d.noms.map(([n, f]) => `<span class="${f ? "at-ok" : ""}">${esc(n)}${f ? " ✓" : ""}</span>`).join(", ") : "") + `</div>`;
  }
  const inv = a.cat === "donjons" && AT_INVOQUER[a.dj];
  if (inv) {
    const b = ATT.att.find((x) => x.id === inv[0]);
    h += `<div class="at-invoque"><span>${esc(L(inv[1], inv[2]))}</span>`
      + (b ? ` <button data-at="${b.id}">${L("Voir comment l'invoquer", "How to summon it")} →</button>` : "") + `</div>`;
  }
  if (a.d) h += `<div class="at-desc">${atRiche(atTxt(a.d))}</div>`;
  h += `</div>`;

  const V = atEtapes(a, p);
  const D2 = atDisposer(V);
  h += `<div class="at-legende">${a.dj ? `<span><i class="at-leg-b pre"></i>${L("Barre bleue à gauche de l'étape : prérequis, à faire avant le donjon", "Blue bar on the left of a step: prerequisite, done before the dungeon")}</span><span><i class="at-leg-b dj"></i>${L("Barre violette à gauche de l'étape : quête du donjon", "Purple bar on the left of a step: dungeon quest")}</span>` : ""}`
    + `</div>`;
  h += `<div class="at-corps"><div class="at-arbre"><div class="at-taille-b"><button data-taille="-1" title="${L("Plus petit", "Smaller")}">−</button>`
    + `<button data-taille="0">${L("Ajuster à l'écran", "Fit to screen")}</button><button data-taille="1" title="${L("Plus grand", "Bigger")}">+</button></div>`
    + `<div class="at-arbre-taille"><div class="at-arbre-in" style="grid-template-columns: repeat(${D2.largeur}, var(--at-demi))"><svg class="at-traits"></svg>`;
  D2.parRang.forEach((l, r) => {
    for (const n of l) h += n.relais ? `<div class="at-relais" data-relais="${n.i}" style="grid-row:${r + 1};grid-column:${D2.x[n.i] + 1} / span 1"></div>`
      : carteEtape(a, V.par[n.i], et, p, r + 1, D2.x[n.i] + 1);
  });
  h += `</div></div></div>`;
  const sel = V.et.find((e) => a.id + ":" + e.i === atSel);
  h += `<div class="at-detail">${sel ? atDetail(a, sel, et, p) : `<div class="vide">${L("Clique une étape pour voir où aller et quoi faire.", "Click a step to see where to go and what to do.")}</div>`}</div></div>`;
  return h;
}

const AT_QUOI = {
  q: ["Quête", "Quest"], prendre: ["Prendre la quête", "Pick up"], rendre: ["Rendre la quête", "Turn in"], objet: ["Obtenir", "Get"],
  tuer: ["Tuer", "Kill"], parler: ["Parler à", "Talk to"], clic: ["Interagir avec", "Interact with"], tueobj: ["Tuer et récupérer", "Kill and loot"], niveau: ["Niveau", "Level"], or: ["Or", "Gold"],
  rep: ["Réputation", "Reputation"], stat: ["Statistique", "Statistic"], metier: ["Métiers", "Professions"], att: ["D'abord", "First"], fin: ["Fin", "End"],
};
let atFoc = "";                            // PNJ / objet mis en avant sur la carte (son point clignote)
const atNomCle = (c) => {
  const [g, i] = String(c).split(":");
  if (g === "npc") return atNomPnj(+i);
  if (g === "item") return atNomItem(+i);
  return (LANGUE === "fr" && PNJ_FR?.[c]) || ATT?.noms?.[c] || D.dj?.noms?.[c] || `#${i}`;
};
const atZone = (m) => {
  const z = (m && ((ATT?.grottes?.[m] && L(...[].concat(ATT.grottes[m], ATT.grottes[m]).slice(0, 2))) || ZONE_NOM[m] || (typeof nomInstance === "function" && nomInstance(m)))) || "";
  const i = z.indexOf(" · ");
  return i > 0 ? `${z.slice(i + 3)}, ${z.slice(0, i)}` : z;
};
// bouton de lieu : son texte est la zone (et les coordonnées), un clic montre le point sur la carte
const atLieuBtn = (k, pos, xy) => pos?.length
  ? `<button class="at-pnj" data-foc="${pos[0].c}" data-sel="${k}">${esc(atZone(pos[0].m))}${xy ? ` (${pos[0].x}, ${pos[0].y})` : ""}</button>` : "";
// nom cliquable : choisit l'étape et fait clignoter son point sur la carte de droite
// texte avec des noms de quêtes marqués [[q:ID|nom]] (base/construire_attune.py) : lien jaune, bulle au survol,
// clic = son étape dans la suite affichée (sinon sa page Wowhead)
function atRiche(txt) {
  return esc(txt || "").replace(/\[\[q:(\d+)\|([^\]]+)\]\]/g, (m, id, n) =>
    `<button class="at-ql" data-q="${id}">${esc(D.quetes?.[id]?.n || n)}</button>`).replace(/\n/g, "<br>");
}
function atBulleQuete(id, p) {
  const q = D.quetes?.[id];
  if (!q) return "";
  const { g, r, lg, lr } = atPnjQuete(+id);
  const etat = p.faites.has(+id) ? L("faite", "done") : p.journal.has(+id) ? L("dans ton journal", "in your quest log") : "";
  const tx = TEXTES_Q?.[id];
  const obj = (LANGUE === "fr" ? tx?.o?.[0] || QUETES_FR[id]?.[1] || tx?.o?.[1] : tx?.o?.[1]) || "";
  return `<div class="qui">${esc(q.n)}${q.lv ? ` <span class="petit">[${q.lv}]</span>` : ""}${etat ? ` <span class="at-ok">${etat}</span>` : ""}</div>`
    + (q.req ? `<div class="ligne">${L(`Niveau ${q.req} requis`, `Requires level ${q.req}`)}</div>` : "")
    + (g ? `<div class="ligne">${L("Se prend", "Starts")} : ${esc(g.n)}${lg?.nom ? ` (${esc(lg.nom)})` : ""}</div>` : "")
    + (r ? `<div class="ligne">${L("Se rend", "Ends")} : ${esc(r.n)}${lr?.nom ? ` (${esc(lr.nom)})` : ""}</div>` : "")
    + (obj ? `<div class="ligne">${typeof texteJeu === "function" ? texteJeu(obj) : esc(obj)}</div>` : "");
}
function atLiensQuetes(racine, a, p) {
  racine.querySelectorAll("[data-q]").forEach((b) => {
    b.onmouseenter = () => { chargerTextes().then(() => { if (b.matches(":hover")) bulle(b, atBulleQuete(b.dataset.q, p)); }); bulle(b, atBulleQuete(b.dataset.q, p)); };
    b.onmouseleave = () => cacherBulle();
    b.onclick = (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      $("bulle").hidden = true;
      const e = a && atEtapes(a, p).et.find((x) => AT_QUETES.includes(x.k) && x.v === +b.dataset.q);
      if (!e) { window.open(`${URL_WH}quest=${b.dataset.q}`, "_blank", "noopener"); return; }
      atSel = a.id + ":" + e.i; atFoc = "";
      htmlAtVue = ""; dessinerAttuneVue();
      const c = document.querySelector(`#atVue .at-c[data-i="${e.i}"]`);
      if (c) { c.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" }); c.classList.add("eclair"); setTimeout(() => c.classList.remove("eclair"), 1600); }
    };
  });
}
function atFinTexte(a) {
  if (a.cat === "donjons") return L("Terminé : toutes les quêtes du donjon sont rendues", "Done: all the dungeon's quests are turned in");
  if (a.cat === "cles" || a.cat === "raids") return L("Terminé : accès obtenu", "Done: access unlocked");
  if (a.cat === "t0") return L("Terminé : set T0 complet", "Done: T0 set complete");
  if (a.cat === "t05") return L("Terminé : pièces T0.5 obtenues", "Done: T0.5 pieces obtained");
  return L("Terminé", "Done");
}
// un nom cliquable montre son point sur la carte ; un objet montre ceux de qui le fait tomber ; sans position connue :
// texte simple (pas un bouton qui ne fait rien)
const atNomBtn = (c, k, pos) => {
  if (!pos?.length) return `<span class="at-nom">${esc(atNomCle(c))}</span>`;
  const f = c.startsWith("item:") ? pos[0].c || c : c;
  return `<button class="at-pnj${f === atFoc && k === atSel ? " foc" : ""}" data-foc="${f}" data-sel="${k}">${esc(atNomCle(c))}</button>`;
};
const atLieuTxt = (pos) => {
  const zs = [...new Set((pos || []).map((q) => atZone(q.m)).filter(Boolean))];
  return zs.length ? ` <span class="at-zn">(${esc(zs.slice(0, 2).join(L(" ou ", " or ")))})</span>` : "";
};
// 100 % : toujours obtenu, rien à afficher
const atPct = (ch) => (ch && ch < 10000 ? ` ${(ch / 100).toLocaleString(LANGUE, { maximumFractionDigits: 1 })} %` : "");

function atPnjQuete(q) {
  const cleD = (D.donneurDe[q] || [])[0], g = cleD && D.donneurs[cleD];
  const cleR = (D.rendusDe?.[q] || [])[0], r = cleR && D.rendus[cleR];
  return { g, r, lg: g && lieuDe(g.pts), lr: r && lieuDe(r.pts) };
}
// une étape qui vient après une quête faite dans le donjon (une de ses étapes d'avant, de proche en proche)
function atApresDonjon(a, p, e) {
  const V = atEtapes(a, p), vus = new Set();
  const pile = [...e.f];
  while (pile.length) {
    const j = pile.pop();
    if (vus.has(j) || !V.par[j]) continue;
    vus.add(j);
    if (atDedans(a, V.par[j]) !== "dehors") return true;
    pile.push(...V.par[j].f);
  }
  return false;
}
// où se fait l'étape : "dedans" (dans l'instance), "mixte" (en partie), "dehors"
// quêtes : d'après où apparaissent leurs objectifs (prendre : le donneur ; rendre : le receveur), calculé par
// construire_attune.py depuis ForeverDB (e.lx) ; la marque « dungeon » d'Attune ne sert que quand on ne sait pas
// (elle se trompe souvent : Trouble at the Docks, Mad Magglish est dans la grotte devant l'instance)
// la quête se prend dans le donjon : son donneur n'a de points que sur les cartes du donjon
function atPrisDedans(a, qd) {
  const pts = (qd?.g || []).flatMap((g) => g.pos || []);
  const cartes = new Set((D.dj?.donjons?.[a.dj]?.cartes || []).map(String));
  return a.dj && cartes.size > 0 && pts.length > 0 && pts.every((q) => cartes.has(String(q.m)));
}
function atDedans(a, e) {
  if (e.lx) return e.lx === "in" ? "dedans" : e.lx === "mixte" ? "mixte" : e.lx === "lance" ? "lance" : "dehors";
  if (!AT_QUETES.includes(e.k)) return e.dj || (e.src || []).some((s) => s[2] == a.dj) ? "dedans" : "dehors";
  return e.dj ? "dedans" : "dehors";
}
// une étape qui mène (de proche en proche) à une étape faite dans le donjon
// étapes qui se suivent une à une (une seule suite, un seul « avant ») : numérotées 1 sur N, 2 sur N...
function atChaines(a, p) {
  const V = atEtapes(a, p);
  if (V.__ch) return V.__ch;
  const ok = (e) => e && e.k !== "niveau" && e.k !== "fin"
    && (!a.dj || (atDedans(a, e) === "dehors" && atAvantDonjon(a, p, e) && !atApresDonjon(a, p, e)));
  const av = (e) => e.f.map((j) => V.par[j]).filter(ok);
  const ap = (e) => (V.succ[e.i] || []).map((j) => V.par[j]).filter(ok);
  const lien = (e) => { const s = ap(e); return s.length === 1 && av(s[0]).length === 1 ? s[0] : null; };
  const res = {};
  for (const e of V.et.filter(ok)) {
    const pr = av(e);
    if (pr.length === 1 && lien(pr[0]) === e) continue;      // pas un début de chaîne
    const l = [e];
    for (let x = lien(e); x && !l.includes(x); x = lien(x)) l.push(x);
    if (l.length > 1) l.forEach((x, n) => (res[x.i] = [n + 1, l.length]));
  }
  return (V.__ch = res);
}
// rang d'une pré-quête dans la chaîne qui mène à la première quête du donjon qu'elle débloque : [rang, total]
function atPreNum(a, p, e) {
  const V = atEtapes(a, p);
  const vus = new Set(), file = [...(V.succ[e.i] || [])];
  let cible = null;
  while (file.length && !cible) {
    const j = file.shift();
    if (vus.has(j) || !V.par[j]) continue;
    vus.add(j);
    if (V.par[j].k !== "fin" && atDedans(a, V.par[j]) !== "dehors") cible = V.par[j];
    else file.push(...(V.succ[j] || []));
  }
  if (!cible) return null;
  const pre = new Map(), pile = [...cible.f], vus2 = new Set();
  while (pile.length) {
    const j = pile.pop();
    if (vus2.has(j) || !V.par[j]) continue;
    vus2.add(j);
    const x = V.par[j];
    if ((x.k === "q" || x.k === "prendre") && x.v !== cible.v && !pre.has(x.v)) pre.set(x.v, x.p);
    pile.push(...x.f);
  }
  const l = [...pre.entries()].sort((A, B) => A[1] - B[1]).map((z) => z[0]);
  const n = l.indexOf(e.v);
  return n < 0 ? null : [n + 1, l.length];
}
function atAvantDonjon(a, p, e) {
  const V = atEtapes(a, p), vus = new Set();
  const pile = [...(V.succ[e.i] || [])];
  while (pile.length) {
    const j = pile.pop();
    if (vus.has(j) || !V.par[j]) continue;
    vus.add(j);
    if (atDedans(a, V.par[j]) !== "dehors") return true;
    pile.push(...(V.succ[j] || []));
  }
  return false;
}
function atLienWh(e) {
  const t = AT_QUETES.includes(e.k) ? "quest" : e.k === "objet" ? "item" : e.k === "tuer" || e.k === "parler" ? "npc" : "";
  return t && typeof e.v === "number" ? `<a class="at-wh" href="${URL_WH}${t}=${e.v}" target="_blank" rel="noopener">Wowhead ↗</a>` : "";
}

// une étape « quête » d'Attune découpée en vraies étapes : aller voir, prendre, chaque objectif, revenir, rendre
// [{ txt (html), fait, pos: [{m, x, y, c}], role: "g" | "o" | "r" }]
// où se fait un objectif (construire_attune.py : o.lx, o.gr) ou une étape objectif (e.lx) : petite étiquette
function atOuTag(a, lx, gr) {
  if (!a.dj || !lx) return "";
  const t = lx === "in" ? ["dans le donjon", "inside the dungeon", "in"]
    : lx === "mixte" ? (gr ? ["dans le donjon et dans la grotte devant l'entrée", "inside the dungeon and in the cave in front of it", "mixte"]
      : ["dans le donjon et dehors", "inside the dungeon and outside", "mixte"])
    : gr ? ["dehors, dans la grotte devant l'entrée", "outside, in the cave in front of the entrance", "out"]
      : ["hors du donjon", "outside the dungeon", "out"];
  return ` <span class="at-tag ${t[2]}">${L(t[0], t[1])}</span>`;
}
// étape objectif : où elle se fait (son objectif dans la quête si on le trouve, sinon e.lx)
function atOuEtape(a, e) {
  if (e.plus?.length) return [...new Set(atParties(e).map((x) => atOuEtape(a, { ...x, plus: null })))].join("");
  const q = atQueteDe(a, e);
  const o = q && (ATT.qd?.[q]?.o || []).find((x) => (e.k === "objet" ? x.i === e.v : x.c === `npc:${e.v}`));
  const t = atOuTag(a, o?.lx || e.lx, o?.gr);
  return t ? `<div class="at-ou-l">${t}</div>` : "";
}
function atSousEtapes(a, e, et, p, tout) {
  const k = a.id + ":" + e.v;
  const kk = a.id + ":" + e.i;
  const qd = ATT.qd?.[e.v] || { g: [], r: [], o: [] };
  const faite = p.faites.has(e.v) || (e.k !== "prendre" && et.fait[e.i]);
  const prise = faite || p.journal.has(e.v) || (e.k === "prendre" && et.fait[e.i]);
  const out = [];
  const qui = (l, verbeNpc, verbeObj) => {
    if (!l.length) return null;
    const objs = l.every((s) => s.c.startsWith("obj:"));
    const vu = new Map();
    for (const s of l) {
      const n = atNomCle(s.c);
      if (vu.has(n)) vu.get(n).pos = [...vu.get(n).pos, ...(s.pos || []).map((q) => ({ ...q, c: vu.get(n).c }))];
      else vu.set(n, { ...s, pos: s.pos || [] });
    }
    l = [...vu.values()];
    // pas de position mais un endroit connu (« dans la Prison d'Alcaz, une fois que tu l'as libéré »)
    const ici = (s) => s.pres ? ` <span class="at-zn">(${L("près de", "near")} ${esc(atNomCle(s.pres))}${s.lieu ? `, ${esc(L(...s.lieu))}` : ""}${s.pr ? `, ${esc(L(...s.pr))}` : ""})</span>`
      : !s.pos?.length && s.lieu ? ` <span class="at-zn">(${esc(L(...s.lieu))}${s.pr ? `, ${esc(L(...s.pr))}` : ""})</span>` : "";
    const noms = l.map((s) => atNomBtn(s.c, kk, s.pos) + (s.pres ? "" : atLieuTxt(s.pos)) + ici(s)).join(` <span class="at-ou2">${L("ou", "or")}</span> `);
    return `${objs ? verbeObj : verbeNpc} ${noms}${objs ? ` <span class="at-zn">${L("(objet au sol, à cliquer)", "(object on the ground, click it)")}</span>` : ""}`;
  };
  const posDe = (l) => l.flatMap((s) => s.pos);
  const avant = (e.f || []).map((j) => a.et.find((x) => x.i === j)).filter((x) => x && (x.k === "q" || x.k === "rendre"));
  const suite = qd.g.length > 0 && avant.some((x) => (ATT.qd?.[x.v]?.r || []).some((r) => qd.g.some((g) => g.c === r.c)));
  if (e.k !== "rendre" || tout) {
    if (qd.note) out.push({ txt: `<span class="at-note">${atRiche(atTxt(qd.note))}</span>`, fait: prise, pos: [], role: "g", petit: 1 });
    if (qd.it && !qd.g.length) {
      // quête lancée par un objet : d'abord l'obtenir (qui le fait tomber, où), puis le cliquer
      const its = qd.its;
      if (its?.src?.length) {
        // pas de taux : les relevés comptent aussi les joueurs qui ont déjà fait la quête (pour eux l'objet ne tombe
        // pas), le chiffre est donc faux pour qui ne l'a pas faite (Abominable Head : 8 sur 20, Glowing Shard : 0 sur 21)
        const src = its.src.slice(0, 3).map((s) => `${s.boss ? "☠ " : ""}${atNomBtn(s.c, kk, its.pos.filter((q) => q.c === s.c))}`).join(", ");
        out.push({ txt: L("Récupère", "Get") + ` ${atNomBtn(`item:${qd.it}`, kk, its.pos)} : ${its.src[0].c.startsWith("obj:") ? L("dans", "in") : L("sur", "from")} ${src}` + atLieuTxt(its.pos), fait: prise, pos: its.pos, role: "g" });
      }
      const nq = `<span class="at-qn">${esc(D.quetes[e.v]?.n || `#${e.v}`)}</span>`;
      out.push({ txt: L(`Clique ${atNomBtn(`item:${qd.it}`, kk, its?.pos)} dans tes sacs : la quête ${nq} se lance.`, `Click ${atNomBtn(`item:${qd.it}`, kk, its?.pos)} in your bags: the quest ${nq} starts.`)
        + (its?.src?.length ? "" : ` <span class="at-zn">${L("(d'où il vient : pas dans les données de Forever)", "(where it comes from: not in Forever's data)")}</span> <a class="at-wh" href="${URL_WH}item=${qd.it}" target="_blank" rel="noopener">Wowhead ↗</a>`), fait: prise, pos: [], role: "g" });
    } else if (!suite && !qd.g.length && qd.suiteDe) {
      // pas de donneur : elle se débloque en finissant la quête d'avant
      const nq = `<span class="at-qn">${esc(D.quetes[qd.suiteDe]?.n || `#${qd.suiteDe}`)}</span>`;
      out.push({ txt: L(`Elle se débloque quand tu finis ${nq}`, `It unlocks when you finish ${nq}`), fait: prise, pos: [], role: "g" });
    } else if (!suite) {
      const t = qui(qd.g, L("Va voir", "Go to"), L("Trouve", "Find"));
      out.push({ txt: t || L("Donneur inconnu dans les données", "Giver unknown in the data"), fait: prise, pos: posDe(qd.g), role: "g" });
    }
    // la quête d'avant se rend au même PNJ : on y est déjà, il propose la suite
    if (!(qd.it && !qd.g.length)) out.push({ txt: (suite ? L(`Prends la suite`, `Pick up the follow-up`) : L(`Prends la quête`, `Pick up the quest`)) + ` <span class="at-qn">${esc(D.quetes[e.v]?.n || `#${e.v}`)}</span>`
      + (suite ? ` ${L("chez", "from")} ${qd.g.map((g) => atNomBtn(g.c, kk, g.pos)).join(` ${L("ou", "or")} `)}` : ""), fait: prise, pos: suite ? posDe(qd.g) : [], role: "g", petit: suite ? 0 : 1 });
  }
  if (e.k === "q" || tout) {
    for (const o of qd.o || []) {
      let txt = "";
      if (o.t === "tuer") txt = L("Tue", "Kill") + " " + atNomBtn(o.c, kk, o.pos) + atLieuTxt(o.pos);
      else if (o.t === "parler") txt = L("Parle à", "Talk to") + " " + atNomBtn(o.c, kk, o.pos) + atLieuTxt(o.pos);
      else if (o.t === "objet") txt = L("Clique sur", "Click") + " " + atNomBtn(o.c, kk, o.pos) + atLieuTxt(o.pos);
      else if (o.t === "butin") {
        const src = (o.src || []).slice(0, 3).map((s) => `${s.boss ? "☠ " : ""}${atNomBtn(s.c, kk, o.pos.filter((q) => q.c === s.c))}${atPct(s.ch)}`).join(", ");
        txt = L("Récupère", "Get") + ` ${atNomBtn(`item:${o.i}`, kk, o.pos)}` + (src ? ` : ${s0(o) ? L("dans", "in") : L("sur", "from")} ${src}` : "") + atLieuTxt(o.pos);
      } else txt = L("Va à l'endroit", "Go to the spot") + (o.n ? ` : ${esc(o.n)}` : "") + atLieuTxt(o.pos);
      // ce qu'on fait vraiment : « Utilise Ronce de Yeh'kinya sur Hurleur des vallées (Féralas) »
      if (o.via?.length) {
        const sur = o.via.map((v) => atNomBtn(v.c, kk, v.pos) + atLieuTxt(v.pos)).join(` ${L("ou", "or")} `);
        txt = (o.avec ? `${L("Utilise", "Use")} ${atNomBtn(`item:${o.avec}`, kk, [])} ${L("sur", "on")} ${sur}` : `${L("Sur", "On")} ${sur}`)
          + ` ${L("pour", "for")} ${txt.replace(/^\S+ /, "")}`;
      }
      out.push({ txt: txt + atOuTag(a, o.lx, o.gr), fait: faite, pos: o.pos, role: "o" });
    }
  }
  if (e.k !== "prendre" || tout) {
    const memes = qd.r.length && qd.r.every((r) => qd.g.some((g) => g.c === r.c));
    const t = qui(qd.r, memes && e.k === "q" ? L("Retourne voir", "Go back to") : L("Va voir", "Go to"), L("Trouve", "Find"));
    // pas de PNJ où la rendre dans les données, mais une suite qui se débloque en la finissant
    const ens = !t && (qd.ensuite || Object.entries(ATT.qd || {}).find(([, d]) => d.suiteDe === e.v)?.[0]);
    const nqs = ens ? `<span class="at-qn">${esc(D.quetes[ens]?.n || `#${ens}`)}</span>` : "";
    out.push({ txt: t || (ens ? L(`Quand tu la finis, la suite ${nqs} se débloque`, `When you finish it, the follow-up ${nqs} unlocks`)
      : L("Preneur inconnu dans les données", "Turn-in NPC unknown in the data")), fait: faite, pos: posDe(qd.r), role: "r" });
    out.push({ txt: L("Rends la quête", "Turn in the quest"), fait: faite, pos: [], role: "r", petit: 1 });
  }
  return out;
}
const s0 = (o) => (o.src || [])[0]?.c?.startsWith("obj:");

function atListeSous(l) {
  return `<ol class="at-sous">${l.map((s) => `<li class="${s.fait ? "fait" : ""}${s.petit ? " petit2" : ""} r-${s.role}">${s.txt}`
    + (s.conseils || []).map((c) => atTip(c)).join("") + `</li>`).join("")}</ol>`;
}
// range les conseils d'une quête sous ses étapes : g après « prends », o après le dernier objectif, r après « rends »
// un conseil : « Attention » en orange quand c'est un danger ou un piège (d = 1), sinon « Conseil »
// i = 1 : simple information (où est quelqu'un), montrée sans l'étiquette « Conseil »
// un « conseil » qui dit quoi faire (« Va…, utilise…, puis… ») n'en est pas un : ce sont les étapes de la quête,
// montrées en liste numérotée sous « Comment faire »
const AT_VERBES = /(^|[,:;.]\s*|\bet\s+)(va|utilise|tue|remplis|lis|monte|pose|plante|parle|suis|injecte|fouille|cherche|prends|trouve|passe|longe|reste|écoute|écoutez|mets|agite|touche|interagis|ouvre|clique|rapporte|affaiblis|vaincs|saute|nettoie|réactivez|réutilisez|sers-t'en|capture|tue-le|tue-la|tue-les)\b/i;
function atFaire(c) {
  if (c.d || c.i || !["o", "q"].includes(c.s) || !AT_VERBES.test(c.fr)) return "";
  const t = atTxt([c.fr, c.en]);
  const l = t.split(/(?<=\.)\s+|,\s*(?:puis|then)\s+|\s+(?:puis|then)\s+|\s*;\s*/).map((x) => x.trim().replace(/\.$/, "")).filter(Boolean)
    .map((x) => x[0].toUpperCase() + x.slice(1) + ".");
  return `<div class="at-faire"><b>${L("Comment faire", "How to do it")}</b><ol>${l.map((x) => `<li>${atRiche(x)}</li>`).join("")}</ol></div>`;
}
const atTip = (c) => atFaire(c) || (c.d ? `<div class="at-danger"><b>${L("Attention", "Warning")}</b> ${atRiche(atTxt([c.fr, c.en]))}</div>`
  : c.i ? `<div class="at-info">${atRiche(atTxt([c.fr, c.en]))}</div>`
  : `<div class="at-tip"><b>${L("Conseil", "Tip")}</b> ${atRiche(atTxt([c.fr, c.en]))}</div>`);
// étapes « objectif » d'une quête prise à part : obtenir / tuer / parler / cliquer, juste après « prendre »
const AT_OBJ = ["objet", "tuer", "parler", "clic"];
// où est une cible (tuer / parler) : près de quel boss dans le donjon ; la zone seulement quand c'est dehors (le nom du
// donjon dont c'est le guide n'apprend rien)
function atOuCible(a, e, x) {
  if (x.pres) return `<div class="at-pres">${L("Près de", "Near")} ${atNomBtn(x.pres, a.id + ":" + e.i, x.presPos)}</div>`;
  if (a.dj && (e.lx === "in" || (x.pos || []).every((q) => atZone(q.m) === atNomDj(a.dj)))) return "";
  const b = atLieuBtn(a.id + ":" + e.i, x.pos);
  const t = b || (x.lieu ? esc(atTxt(x.lieu)) : "");
  return t ? `<div>${L("Où", "Where")} : ${t}</div>` : "";
}
// l'étape et les objectifs de la même quête rangés avec elle (construire_attune.py : e.plus)
const atParties = (e) => [e, ...(e.plus || []).map((x) => ({ ...e, plus: null, t: null, lieu: null, srcO: null, src: null, pos: null, n: null, ...x }))];
const atEtapesObj = (a, e) => e.k === "prendre" ? a.et.filter((x) => AT_OBJ.includes(x.k) && (x.f || []).includes(e.i)) : [];
const atQueteDe = (a, e) => AT_OBJ.includes(e.k) ? a.et.find((x) => x.k === "prendre" && (e.f || []).includes(x.i))?.v : null;
// dangers des données + conseils « objectifs » de la quête, à poser sur l'étape objectif
function atAvisObjectif(q) {
  const qd = ATT.qd?.[q];
  return (AT_DG_OK.has(String(q)) ? [] : qd?.dg || []).map((t) => `<div class="at-danger"><b>${L("Attention", "Warning")}</b> ${esc(L(t[0], t[1]))}</div>`).join("")
    + (AT_CONSEILS[q] || []).filter((c) => c.s === "o").map((c) => atTip(c)).join("");
}
// k : genre de la carte ; « prendre » ne montre que ce qui sert à prendre (g, et q/o si la quête n'a pas d'étape
// objectif à part), « rendre » que ce qui sert à rendre (r) ; une quête entière montre tout
function atPoserConseils(q, l, sansObj, k) {
  const ok = k === "rendre" ? ["r"] : k === "prendre" ? (sansObj ? ["g", "q"] : ["g", "q", "o"]) : ["g", "o", "r", "q"];
  const cs = (AT_CONSEILS[q] || []).filter((c) => ok.includes(c.s));
  const dernier = (role) => [...l].reverse().find((s) => s.role === role);
  const gen = [];
  for (const c of cs) {
    const cible = c.s === "q" ? null : c.s === "o" ? dernier("o") || dernier("g") : dernier(c.s);
    if (cible) (cible.conseils ??= []).push(c); else gen.push(c);
  }
  return gen;
}

function carteEtape(a, e, et, p, rang, col) {
  const k = a.id + ":" + e.i;
  const fait = et.fait[e.i];
  const quoi = L(...(AT_QUOI[e.tue ? "tueobj" : e.k] || [e.k, e.k]));
  let titre = "", ligne = "", classe = "";
  if (AT_QUETES.includes(e.k)) {
    const q = D.quetes[e.v];
    const pourMoi = atQuetePourMoi(e.v, p);
    const enJournal = p.journal.has(e.v) && !p.faites.has(e.v);
    classe = !pourMoi ? " autre" : enJournal ? " journal" : "";
    titre = `${esc(q?.n || `#${e.v}`)}${q?.lv ? ` <span class="at-niv ${couleur(q.lv, p.pl)}">[${q.lv}]</span>` : ""}`;
    const qd = ATT.qd?.[e.v];
    // dangers tirés des données (construire_attune.py : élites dehors, grotte devant l'entrée, endroits d'apparition)
    if (qd?.dg && !AT_DG_OK.has(String(e.v)) && e.k !== "rendre" && !atEtapesObj(a, e).length) ligne += qd.dg.map((t) => `<div class="at-danger"><b>${L("Attention", "Warning")}</b> ${esc(L(t[0], t[1]))}</div>`).join("");
    if (qd?.req && e.k !== "rendre") ligne += `<div class="at-req"><b>${L("Important", "Important")}</b> ${esc(atTxt(qd.req[0]))} <a class="at-wh" href="${URL_WH}item=${qd.req[1]}" target="_blank" rel="noopener">${esc(atNomItem(qd.req[1]))} ↗</a></div>`;
    if (a.dj) {
      // dans le donjon ; en partie ; dans un autre donjon ; après une quête du donjon (suite rendue ailleurs, à la
      // capitale...) ; avant (mène au donjon) ; sinon simplement dehors
      const lieu = atDedans(a, e);
      const ou = lieu !== "dehors" ? lieu : e.lx === "autre" ? "autre" : atApresDonjon(a, p, e) ? "apres"
        : atAvantDonjon(a, p, e) ? "avant" : "dehors";
      const dj2 = e.ailleurs ? atNomDj(e.ailleurs) : "";
      const T = {
        q: {
          dedans: ["Se fait dans le donjon", "Done inside the dungeon"],
          mixte: ["Se fait en partie dans le donjon, en partie dehors", "Partly inside the dungeon, partly outside"],
          lance: ["Se prend dans le donjon : un objet sur un boss la lance", "Picked up inside the dungeon: an item from a boss starts it"],
          autre: [`Se fait dans un autre donjon : ${dj2}`, `Done in another dungeon: ${dj2}`],
          apres: ["Suite : hors du donjon, après le donjon", "Follow-up: outside, after the dungeon"],
          avant: ["Pré-quête : dehors, avant le donjon", "Pre-quest: outside, before the dungeon"],
          dehors: ["Se fait hors du donjon", "Done outside the dungeon"] },
        prendre: {
          dedans: ["À prendre dans le donjon", "Picked up inside the dungeon"],
          apres: ["À prendre hors du donjon, après le donjon", "Picked up outside, after the dungeon"],
          avant: ["À prendre dehors, avant le donjon", "Picked up outside, before the dungeon"],
          dehors: ["À prendre hors du donjon", "Picked up outside the dungeon"] },
        rendre: {
          dedans: ["À rendre dans le donjon", "Turned in inside the dungeon"],
          apres: ["À rendre hors du donjon, après le donjon", "Turned in outside, after the dungeon"],
          avant: ["À rendre dehors, avant le donjon", "Turned in outside, before the dungeon"],
          dehors: ["À rendre hors du donjon", "Turned in outside the dungeon"] },
      }[e.k];
      let t = T[ou] || T[lieu] || T.dehors;
      // donneur à l'intérieur du donjon (tous ses points sur les cartes du donjon) : la quête se prend dedans, on ne
      // l'a pas avant d'y entrer (L'homme aux chaînes de fer : Mason Connery, près de Rugiflamme)
      const pris = e.k !== "rendre" && lieu !== "lance" && atPrisDedans(a, qd);
      if (pris) t = e.k === "q" && lieu === "dehors" ? ["Se prend dans le donjon, se fait dehors", "Picked up inside the dungeon, done outside"]
        : ["Se prend dans le donjon", "Picked up inside the dungeon"];
      ligne += `<div class="at-ou ${pris ? "pris" : ou}">${pris ? `<i class="at-pris-ic" aria-hidden="true"></i>` : ""}${L(t[0], t[1])}</div>`;
      // couleur de la carte : pré-quête (bleu) ; quête faite dans le donjon (violet)
      const objDedans = e.k === "prendre" && atEtapesObj(a, e).some((x) => atDedans(a, x) !== "dehors");
      if (e.k === "q" && ou === "avant") classe += " cat-pre";
      else if (e.k !== "rendre" && (lieu !== "dehors" || objDedans)) classe += " cat-dj";
    }
    if (!pourMoi) ligne += `<div>${L("Pas pour ce personnage", "Not for this character")}</div>`;
    else if (enJournal) ligne += `<div class="at-jr">${L("Dans ton journal", "In your quest log")}</div>`;
    else if (!fait && q?.req && p.pl && p.pl < q.req) ligne += `<div class="rouge">${L(`Niveau ${q.req} requis`, `Requires level ${q.req}`)}</div>`;
    const sous = atSousEtapes(a, e, et, p);
    const gen = atPoserConseils(e.v, sous, atEtapesObj(a, e).length > 0, e.k);
    if (gen.length) ligne += gen.map((c) => atTip(c)).join("");
    ligne += atListeSous(sous);
  } else if (e.k === "objet" || e.k === "tuer" || e.k === "parler") {
    // plusieurs objectifs de la même quête sur une seule carte (Tuer Bazzalan et Jergosh)
    const parts = atParties(e);
    const tit = (x) => x.k === "objet" ? `${esc(atNomItem(x.v))}${x.n > 1 ? ` × ${x.n}` : ""}` : atNomBtn(`npc:${x.v}`, k, x.pos);
    titre = parts.map(tit).join(` <span class="at-ou2">${L("et", "and")}</span> `);
    for (const x of parts) {
      if (parts.length > 1) ligne += `<div class="at-part">${tit(x)}</div>`;
      if (x.k === "objet") {
        const n = (+p.sacs[x.v] || 0) + (+p.banque[x.v] || 0);
        if (n) ligne += `<div class="at-jr">${L(`Tu en as ${n}`, `You have ${n}`)}</div>`;
        if (x.t) ligne += `<div>${atRiche(atTxt(x.t))}</div>`;
        const sous = [];
        if (x.ramasse) sous.push(`${L("Ramasse-le", "Pick it up")}${x.pos?.length ? ` ${L("ici", "here")} : ${atLieuBtn(k, x.pos)}` : ""}`);
        else for (const [o, ch] of x.srcO || []) sous.push(`${L("Dans", "In")} ${atNomBtn(`obj:${o}`, k, (x.pos || []).filter((q) => q.c === `obj:${o}`))}${atPct(ch)}${atLieuTxt((x.pos || []).filter((q) => q.c === `obj:${o}`))}`);
        for (const [npc, ch, dj, boss] of (x.src || []).slice(0, 4)) {
          const pos = (x.pos || []).filter((q) => q.c === `npc:${npc}`);
          sous.push(x.tue === npc ? `${L("Tue", "Kill")} ${boss ? "☠ " : ""}${atNomBtn(`npc:${npc}`, k, pos)}${L(" : il le laisse tomber", ": it drops it")}${atPct(ch)}`
            : `${boss ? "☠ " : ""}${L("Sur", "From")} ${atNomBtn(`npc:${npc}`, k, pos)}${atPct(ch)}${dj && dj != a.dj ? ` <span class="at-zn">(${esc(atNomDj(dj))})</span>` : dj ? "" : atLieuTxt(pos)}`);
        }
        if (x.focus) ligne += `<div>${(x.focus ? `${x.avec ? `${L("Utilise", "Use")} ${atNomBtn(`item:${x.avec}`, k, [])} ${L("à", "at")}` : L("À faire à", "Done at")} ${atNomBtn(`obj:${x.focus[0]}`, k, x.pos)} : ${atLieuBtn(k, x.pos, true)}` : "")}</div>`;
        if (x.fab) ligne += `<div>${L("Se fabrique avec un métier, ou s'achète à l'hôtel des ventes.", "Made with a profession, or bought at the auction house.")}</div>`;
        if (sous.length) ligne += `<ol class="at-sous">${sous.map((s) => `<li class="${fait ? "fait" : ""} r-o">${s}</li>`).join("")}</ol>`;
        else if (!x.t && x.lieu) ligne += `<div>${esc(atTxt(x.lieu))}</div>`;
      } else {
        ligne += atOuCible(a, e, x);
        if (x.t) ligne += `<div>${atRiche(atTxt(x.t))}</div>`;
        if (x.donne) ligne += `<div>${L("Accepte la quête", "Accept the quest")} <span class="at-qn">${esc(D.quetes[x.donne]?.n || `#${x.donne}`)}</span></div>`;
      }
    }
  } else if (e.k === "clic") {
    titre = esc(atTxt(e.nom) || atTxt(e.t) || "");
    if (e.nom && e.t) ligne += `<div>${atRiche(atTxt(e.t))}</div>`;
    if (e.pos?.length) ligne += `<div>${atLieuBtn(k, e.pos, true)}</div>`;
  } else if (e.k === "niveau") {
    titre = L(`Atteindre le niveau ${e.v}`, `Reach level ${e.v}`);
  } else if (e.k === "or") {
    titre = `${Math.round(e.v / 10000)} ${L("po", "g")}`;
  } else if (e.k === "att") {
    const b = ATT.att.find((x) => x.id === String(e.v) && atVisible(x, p)) || ATT.att.find((x) => x.id === String(e.v));
    titre = b ? `<a href="#" data-at="${b.id}">${esc(atTxt(b.n))}</a>` : esc(atTxt(e.t));
    ligne += `<div>${L("Fais d'abord cette suite (clique son nom).", "Do this chain first (click its name).")}</div>`;
  } else if (e.k === "fin") {
    titre = esc(atTxt(e.t) || atFinTexte(a));
  } else {
    titre = esc(atTxt(e.t) || "");
    if (e.lieu) ligne += `<div>${esc(atTxt(e.lieu))}</div>`;
  }
  if (AT_OBJ.includes(e.k)) ligne = atOuEtape(a, e) + ligne;
  if (AT_OBJ.includes(e.k) && atQueteDe(a, e)) ligne += atAvisObjectif(atQueteDe(a, e));
  const ici = et.courant?.[e.i] && !et.complet;
  if (ici) ligne = `<div class="at-ici">${AT_QUETES.includes(e.k) && p.journal.has(e.v) ? L("Tu en es là : cette quête est dans ton journal", "You are here: this quest is in your log") : L("Tu en es là", "You are here")}</div>` + ligne;
  const num = atChaines(a, p)[e.i];
  const numH = num ? `<span class="at-num${num[0] === num[1] ? " der" : ""}${classe.includes("cat-pre") ? " pre" : classe.includes("cat-dj") ? " dj" : ""}" title="${L(`Étape ${num[0]} sur ${num[1]} de cette suite`, `Step ${num[0]} of ${num[1]} of this chain`)}">${num[0]}/${num[1]}</span>` : "<span></span>";
  return `<div class="at-c k-${e.k}${fait ? " fait" : ""}${ici ? " ici" : ""}${classe}${k === atSel ? " choisi" : ""}" data-sel="${k}" data-i="${e.i}" style="grid-row:${rang};grid-column:${col} / span 2">`
    + (classe.includes("cat-") ? `<i class="at-cat"></i>` : "")
    + `<div class="at-c-h"><span class="at-quoi">${quoi}${e.libre ? L(" · facultatif", " · optional") : ""}</span>${fait ? `<span class="at-ok">✓</span>` : ""}</div>`
    + `<div class="at-c-t">${titre}</div>${ligne ? `<div class="at-c-l">${ligne}</div>` : ""}`
    + `<div class="at-c-b">${numH}${atLienWh(e)}</div></div>`;
}

// ------------------------------------------------------------------ carte : points, point choisi qui clignote, agrandir
// pins : [{ m, x, y, c, role }] ; focus : clé du PNJ / objet mis en avant
function atCarteFoc(pins, focus, defaut) {
  const par = {};
  for (const q of pins) if (q.m) (par[q.m] ??= []).push(q);
  const cartes = Object.keys(par);
  if (!cartes.length) return "";
  let m = focus && pins.find((q) => q.c === focus)?.m;
  if (!m) m = defaut && pins.find((q) => q.c === defaut)?.m;
  if (!m) m = +cartes.sort((x, y) => par[y].length - par[x].length)[0];
  const l = par[m];
  const autres = cartes.filter((x) => +x !== +m);
  return `<div class="at-carte-b"><div class="at-carte-l"><b>${esc(atZone(m))}</b>${focus && l.some((q) => q.c === focus) ? ` · ${esc(atNomCle(focus))}` : ""}</div>`
    + `<div class="at-carte" data-zoom="${m}" title="${L("Clique pour agrandir", "Click to enlarge")}"><img src="maps/${m}.jpg?v=20261208a" alt="" onerror="this.closest('.at-carte-b').hidden=true">`
    + l.slice(0, 40).map((q) => `<i class="r-${q.role || "o"}${q.c && q.c === focus ? " foc" : ""}" style="left:${q.x}%;top:${q.y}%" data-c="${q.c || ""}" title="${esc(q.c ? atNomCle(q.c) : "")}"></i>`).join("")
    + `<span class="at-agr">${L("Agrandir", "Enlarge")}</span></div>`
    + (autres.length ? `<div class="at-autres">${L("Autres cartes", "Other maps")} : ${autres.map((x) => `<button class="at-pnj" data-foc="${par[x][0].c}" data-sel="${atSel}">${esc(atZone(+x))}</button>`).join(" ")}</div>` : "")
    + `<div class="at-leg"><span><i class="r-g"></i>${L("prendre", "pick up")}</span><span><i class="r-o"></i>${L("objectif", "objective")}</span><span><i class="r-r"></i>${L("rendre", "turn in")}</span></div></div>`;
}
// grande carte par-dessus la page : entière, centrée, à la taille de la fenêtre ; Fermer au-dessus, Échap ou clic à côté
function atZoomer(carteEl) {
  document.querySelector(".at-zoom")?.remove();
  const z = document.createElement("div");
  z.className = "at-zoom";
  const titre = carteEl.closest(".at-carte-b")?.querySelector(".at-carte-l")?.textContent || "";
  z.innerHTML = `<div class="at-zoom-boite"><div class="at-zoom-barre"><b>${esc(titre)}</b><button class="at-zoom-x" title="${L("Fermer (Échap)", "Close (Esc)")}">✕</button></div>`
    + `<div class="at-zoom-in">${carteEl.innerHTML.replace(/<span class="at-agr">.*?<\/span>/, "")}</div></div>`;
  document.body.appendChild(z);
  const boite = z.querySelector(".at-zoom-in");
  const taille = () => {
    const barre = z.querySelector(".at-zoom-barre").offsetHeight + 40;
    const w = Math.min(window.innerWidth - 40, (window.innerHeight - barre) * 1022 / 668);
    z.querySelector(".at-zoom-boite").style.width = `${Math.floor(w)}px`;
  };
  taille();
  const fermer = () => { z.remove(); document.removeEventListener("keydown", touche); window.removeEventListener("resize", taille); };
  const touche = (ev) => { if (ev.key === "Escape") fermer(); };
  document.addEventListener("keydown", touche);
  window.addEventListener("resize", taille);
  z.querySelector(".at-zoom-x").onclick = fermer;
  z.addEventListener("click", (ev) => { if (ev.target === z) fermer(); });
}

// nom court d'une étape (panneau : « Débloquée par », « Ensuite »)
function atNomEtape(x) {
  const verbe = L(...(AT_QUOI[x.k] || [x.k, x.k]));
  // une quête entière (« Quête ») se dit « Faire la quête », comme « Prendre la quête » / « Rendre la quête »
  if (AT_QUETES.includes(x.k)) return `${esc(x.k === "q" ? L("Faire la quête", "Do the quest") : verbe)} <span class="at-qn">${esc(D.quetes[x.v]?.n || `#${x.v}`)}</span>`;
  if (x.k === "objet") return `${esc(x.tue ? L("Tuer", "Kill") + " " + atNomPnj(x.tue) + " " + L("et récupérer", "and loot") : verbe)} ${atParties(x).map((y) => esc(atNomItem(y.v))).join(` ${L("et", "and")} `)}`;
  if (x.k === "tuer" || x.k === "parler") return `${esc(verbe)} ${atParties(x).map((y) => esc(atNomPnj(y.v))).join(` ${L("et", "and")} `)}`;
  if (x.k === "clic") return `${esc(verbe)} ${esc(atTxt(x.nom) || "")}`;
  return esc(atTxt(x.t) || verbe);
}
function atDetail(a, e, et, p) {
  const k = a.id + ":" + e.i;
  const fait = et.fait[e.i];
  const quoi = L(...(AT_QUOI[e.tue ? "tueobj" : e.k] || [e.k, e.k]));
  let h = `<div class="at-d-h">${quoi}${fait ? ` <span class="at-ok">✓ ${L("fait", "done")}</span>` : ""}</div>`;
  if (AT_QUETES.includes(e.k)) {
    const q = D.quetes[e.v];
    const qd = ATT.qd?.[e.v] || { g: [], r: [], o: [] };
    h += `<div class="at-d-t">${esc(q?.n || `#${e.v}`)}${q?.lv ? ` <span class="${couleur(q.lv, p.pl)}">[${q.lv}]</span>` : ""}</div>`;
    // chaque étape a son panneau : Prendre = où et comment la prendre, ce qu'elle demande ; Rendre = où la rendre ;
    // Quête = tout ; avant / ensuite : les étapes voisines (clic = leur panneau)
    const V = atEtapes(a, p);
    const voisins = (ids) => ids.map((j) => V.par[j]).filter((x) => x && x.k !== "niveau")
      .map((x) => `<div><button class="at-pnj" data-sel="${a.id}:${x.i}">${atNomEtape(x)}</button></div>`).join("");
    if (e.k !== "rendre") {
      if (q?.req) h += `<div class="${p.pl && p.pl < q.req ? "rouge" : ""}">${L(`Niveau ${q.req} requis pour la prendre`, `Requires level ${q.req} to pick up`)}</div>`;
      if (qd.req) h += `<div class="at-req"><b>${L("Important", "Important")}</b> ${esc(atTxt(qd.req[0]))} <a class="at-wh" href="${URL_WH}item=${qd.req[1]}" target="_blank" rel="noopener">${esc(atNomItem(qd.req[1]))} ↗</a></div>`;
    }
    const av = voisins(e.f || []);
    if (av) h += `<div class="at-d-s"><b>${e.k === "rendre" ? L("Avant", "Before") : L("Débloquée par", "Unlocked by")}</b><div>${av}</div></div>`;
    const sous = atSousEtapes(a, e, et, p, e.k === "q");
    const gen = atPoserConseils(e.v, sous, e.k === "prendre" && atEtapesObj(a, e).length > 0, e.k === "q" ? "q" : e.k);
    const titreSous = e.k === "prendre" ? L("Où et comment la prendre", "Where and how to pick it up") : e.k === "rendre" ? L("Où la rendre", "Where to turn it in") : L("Étapes", "Steps");
    h += `<div class="at-d-s"><b>${titreSous}</b>${atListeSous(sous)}</div>`;
    if (e.k !== "rendre") {
      const tx = TEXTES_Q?.[e.v];
      const obj = (LANGUE === "fr" ? tx?.o?.[0] || QUETES_FR[e.v]?.[1] || tx?.o?.[1] : tx?.o?.[1]) || "";
      if (obj) h += `<div class="at-d-s"><b>${e.k === "prendre" ? L("Ce qu'elle demande", "What it asks") : L("Objectif", "Objective")}</b><div>${typeof texteJeu === "function" ? texteJeu(obj) : esc(obj)}</div></div>`;
      else if (!TEXTES_Q) h += `<div>${L("Chargement du texte…", "Loading text…")}</div>`;
      if (CONSEILS_DJ?.[e.v]) h += `<div class="at-d-s at-conseil"><b>${L("Conseil (Wowhead)", "Tip (Wowhead)")}</b><div>${esc(atTxt(CONSEILS_DJ[e.v]))}</div></div>`;
      const note = D.dj?.textes?.[e.v]?.note;
      if (note) h += `<div class="at-d-s at-conseil">${esc(typeof noteFr === "function" ? noteFr(note) : note)}</div>`;
    }
    // les étapes (« Comment faire ») d'abord, puis les vrais conseils et les mises en garde
    const faire = gen.filter((c) => atFaire(c)), autres = gen.filter((c) => !atFaire(c));
    if (faire.length) h += `<div class="at-d-s">${faire.map((c) => atFaire(c)).join("")}</div>`;
    if (autres.length) h += `<div class="at-d-s at-conseil"><b>${L("Conseils des joueurs", "Players' tips")}</b>${autres.map((c) => atTip(c)).join("")}</div>`;
    const ap = voisins((V.succ[e.i] || []).filter((j) => V.par[j]?.k !== "fin"));
    if (ap) h += `<div class="at-d-s"><b>${L("Ensuite", "Next")}</b><div>${ap}</div></div>`;
    const pins = sous.flatMap((s) => s.pos.map((x) => ({ ...x, role: s.role })));
    const premier = sous.find((s) => !s.fait && s.pos.length) || sous.find((s) => s.pos.length);
    h += atCarteFoc(pins, atFoc, premier?.pos[0]?.c);
  } else if (e.k === "objet" || e.k === "tuer" || e.k === "parler") {
    const parts = atParties(e);
    const nom = (x) => `${esc(x.k === "objet" ? atNomItem(x.v) : atNomPnj(x.v))}${x.n > 1 ? ` × ${x.n}` : ""}`;
    h += `<div class="at-d-t">${parts.map(nom).join(` ${L("et", "and")} `)}</div>`;
    if (atQueteDe(a, e)) h += atAvisObjectif(atQueteDe(a, e));
    for (const x of parts) {
      if (parts.length > 1) h += `<div class="at-part">${nom(x)}</div>`;
      if (x.k === "objet") {
        const n = (+p.sacs[x.v] || 0) + (+p.banque[x.v] || 0);
        if (n) h += `<div class="at-jr">${L(`Tu en as ${n} (sacs, trousseau ou banque)`, `You have ${n} (bags, keyring or bank)`)}</div>`;
        else if (!fait) h += `<div>${L("Tu ne l'as pas encore", "You don't have it yet")}</div>`;
      }
      if (x.t) h += `<div class="at-d-s"><b>${L("Comment", "How")}</b><div>${atRiche(atTxt(x.t))}</div></div>`;
      h += atOuEtape(a, x);
      const lignes = [];
      if (x.ramasse) lignes.push(`${L("Ramasse-le", "Pick it up")}${x.pos?.length ? ` ${L("ici", "here")} : ${atLieuBtn(k, x.pos)}` : ""}`);
      else for (const [o, ch] of x.srcO || []) lignes.push(`${L("Dans", "In")} ${atNomBtn(`obj:${o}`, k, (x.pos || []).filter((q) => q.c === `obj:${o}`))}${atPct(ch)}${atLieuTxt((x.pos || []).filter((q) => q.c === `obj:${o}`))}`);
      for (const [npc, ch, dj, boss] of x.src || []) {
        const pos = (x.pos || []).filter((q) => q.c === `npc:${npc}`);
        lignes.push(x.tue === npc ? `${L("Tue", "Kill")} ${boss ? "☠ " : ""}${atNomBtn(`npc:${npc}`, k, pos)}${L(" : il le laisse tomber", ": it drops it")}${atPct(ch)}`
          : `${boss ? "☠ " : ""}${L("Sur", "From")} ${atNomBtn(`npc:${npc}`, k, pos)}${atPct(ch)}${dj && dj != a.dj ? ` <span class="at-zn">(${esc(atNomDj(dj))})</span>` : dj ? "" : atLieuTxt(pos)}`);
      }
      if (x.donne) h += `<div class="at-d-s">${L("Accepte la quête", "Accept the quest")} <span class="at-qn">${esc(D.quetes[x.donne]?.n || `#${x.donne}`)}</span></div>`;
      if (x.k !== "objet") lignes.push(`${x.k === "tuer" ? L("Tue", "Kill") : L("Parle à", "Talk to")} ${atNomBtn(`npc:${x.v}`, k, x.pos)}${x.pres ? `, ${L("près de", "near")} ${atNomBtn(x.pres, k, x.presPos)}` : atLieuTxt(x.pos)}`);
      if (lignes.length) h += `<div class="at-d-s"><b>${x.k === "objet" ? L("Où le trouver", "Where to get it") : L("Où", "Where")}</b><ol class="at-sous">${lignes.map((x) => `<li class="r-o">${x}</li>`).join("")}</ol></div>`;
      else if (x.focus) h += `<div class="at-d-s"><b>${L("Où", "Where")}</b><div>${(x.focus ? `${x.avec ? `${L("Utilise", "Use")} ${atNomBtn(`item:${x.avec}`, k, [])} ${L("à", "at")}` : L("À faire à", "Done at")} ${atNomBtn(`obj:${x.focus[0]}`, k, x.pos)} : ${atLieuBtn(k, x.pos, true)}` : "")}</div></div>`;
      else if (x.fab) h += `<div class="at-d-s">${L("Se fabrique avec un métier, ou s'achète à l'hôtel des ventes.", "Made with a profession, or bought at the auction house.")}</div>`;
      else if (x.k === "objet" && !x.t) h += `<div class="at-d-s">${x.lieu ? esc(atTxt(x.lieu)) : L("Pas de source connue dans les données de Forever : regarde Wowhead.", "No known source in Forever's data: check Wowhead.")}</div>`;
    }
    const tousPos = parts.flatMap((x) => [...(x.pos || []), ...(x.presPos || [])]);
    h += atCarteFoc(tousPos.map((x) => ({ ...x, role: "o" })), atFoc, tousPos[0]?.c);
  } else if (e.k === "clic") {
    h += `<div class="at-d-t">${esc(atTxt(e.nom) || atTxt(e.t) || "")}</div>`;
    if (e.nom && e.t) h += `<div class="at-d-s"><b>${L("Comment", "How")}</b><div>${atRiche(atTxt(e.t))}</div></div>`;
    if (e.pos?.length) h += `<div class="at-d-s"><b>${L("Où", "Where")}</b><div>${atLieuBtn(k, e.pos, true)}</div></div>` + atCarteFoc(e.pos.map((x) => ({ ...x, role: "o" })), atFoc, e.pos[0].c);
  } else if (e.k === "niveau") {
    h += `<div class="at-d-t">${L(`Atteindre le niveau ${e.v}`, `Reach level ${e.v}`)}</div>`;
  } else if (e.k === "att") {
    const b = ATT.att.find((x) => x.id === String(e.v) && atVisible(x, p)) || ATT.att.find((x) => x.id === String(e.v));
    h += `<div class="at-d-t">${b ? `<a href="#" data-at="${b.id}">${esc(atTxt(b.n))} →</a>` : esc(atTxt(e.t))}</div>`;
  } else {
    h += `<div class="at-d-t">${esc(atTxt(e.t) || (e.k === "fin" ? atFinTexte(a) : ""))}</div>`;
    if (e.lieu) h += `<div>${esc(atTxt(e.lieu))}</div>`;
  }
  // les autres étapes aussi : ce qui vient avant et ce qui suit (clic = leur panneau) ; niveau : où tu en es
  if (!AT_QUETES.includes(e.k)) {
    const V = atEtapes(a, p);
    const voisins = (ids) => ids.map((j) => V.par[j]).filter((x) => x && x.k !== "niveau" && x.k !== "fin")
      .map((x) => `<div><button class="at-pnj" data-sel="${a.id}:${x.i}">${atNomEtape(x)}</button></div>`).join("");
    if (e.k === "niveau" && p.pl) h += `<div class="${p.pl >= e.v ? "" : "rouge"}">${L(`Ton personnage est niveau ${p.pl}`, `Your character is level ${p.pl}`)}</div>`;
    const av = voisins(e.f || []), ap = voisins(V.succ[e.i] || []);
    if (av) h += `<div class="at-d-s"><b>${e.k === "fin" ? L("Dernières étapes", "Last steps") : L("Avant", "Before")}</b><div>${av}</div></div>`;
    if (ap) h += `<div class="at-d-s"><b>${e.k === "niveau" ? L("Ensuite tu peux faire", "Then you can do") : L("Ensuite", "Next")}</b><div>${ap}</div></div>`;
  }
  const wh = atLienWh(e);
  return h + (wh ? `<div class="at-c-b">${wh}</div>` : "");
}

// ------------------------------------------------------------------ à faire dans un donjon
// quêtes de ton journal (pas encore rendues) de l'onglet Accès dont un objectif, un donneur ou un preneur est sur un étage
// du donjon d : la liste « à faire ici » de l'onglet Donjons, le bandeau de l'onglet Accès et le rappel en sortant
let atIciCache = { cle: "", l: [] };
function atAFaireDans(d) {
  if (!ATT || !D.dj || !D.quetes || !D.donneurDe || !d) return [];
  const p = atPerso();
  p.cle = JSON.stringify([persoVu(), p.s?.time, p.pl, p.faites.size, p.journal.size, LANGUE]);
  const cle = d + "|" + p.cle;
  if (atIciCache.cle === cle) return atIciCache.l;
  const dedans = (pos) => (pos || []).some((q) => +D.dj.cartes[q.m]?.d === +d);
  const brut = (h) => { const t = document.createElement("div"); t.innerHTML = h; return t.textContent.replace(/\s+/g, " ").trim(); };
  const out = [], vus = new Map();
  for (const a of ATT.att) {
    if (!atVisible(a, p)) continue;
    const V = atEtapes(a, p);
    for (const e of V.et) {
      const id = (AT_QUETES.includes(e.k) ? "q:" : e.k + ":") + e.v;
      if (e.libre) continue;
      let titre = "", lignes = [];
      if (AT_QUETES.includes(e.k)) {
        // seulement les quêtes que tu as dans ton journal (pas encore rendues)
        if (p.faites.has(e.v) || !p.journal.has(e.v)) continue;
        titre = D.quetes[e.v]?.n || `#${e.v}`;
        lignes = atSousEtapes(a, e, { fait: {} }, p).filter((s) => !s.fait && dedans(s.pos)).map((s) => brut(s.txt));
      } else continue;
      if (!lignes.length) continue;
      // une même quête (prise puis faite, ou dans deux suites) : une seule ligne, ses consignes réunies
      const deja = vus.get(id);
      if (deja) { for (const t of lignes) if (!deja.lignes.includes(t)) deja.lignes.push(t); continue; }
      vus.set(id, null);
      const x = { a, e, k: a.id + ":" + e.i, titre, lignes, journal: AT_QUETES.includes(e.k) && p.journal.has(e.v) };
      vus.set(id, x);
      out.push(x);
    }
  }
  atIciCache = { cle, l: out };
  return out;
}
// ouvre l'étape dans l'onglet Accès
function atOuvrirEtape(k) {
  const [id] = k.split(":");
  atChoix = id; atSel = k; atFoc = "";
  localStorage.setItem("fr_atChoix", atChoix);
  htmlAtVue = "";
  changerVue("attune");
  dessinerVue(true);
  chargerTextes().then(() => { htmlAtVue = ""; dessinerAttuneVue(); });
}
// liste « à faire ici » (HTML) : une ligne par étape, cliquable
function atHtmlAFaire(l, max = 99) {
  return l.slice(0, max).map((x) => `<button class="at-af" data-atk="${x.k}"><b>${esc(x.titre)}</b>`
    + ` <span class="petit">· ${esc(atTitre(x.a))}</span>`
    + x.lignes.map((t) => `<div class="at-af-l">${esc(t)}</div>`).join("") + `</button>`).join("")
    + (l.length > max ? `<div class="petit">${L(`et ${l.length - max} de plus`, `and ${l.length - max} more`)}</div>` : "");
}
function atBrancherAFaire(el) {
  el.querySelectorAll("[data-atk]").forEach((b) => b.onclick = () => { atFermerRappel(); atOuvrirEtape(b.dataset.atk); });
}

// rappel en sortant d'un donjon : ce qui y reste à faire (fermé à la main, ou en rentrant dans un donjon)
function atRappelSortie(d) {
  const l = atAFaireDans(d);
  if (!l.length) return;
  let el = $("djRappel");
  if (!el) { el = document.createElement("div"); el.id = "djRappel"; document.body.appendChild(el); }
  el.innerHTML = `<button class="at-zoom-x" data-fermer title="${L("Fermer", "Close")}">✕</button>`
    + `<div class="dj-rap-t">${L(`Tu es sorti de ${esc(D.dj.donjons[d]?.n || "")}`, `You left ${esc(D.dj.donjons[d]?.n || "")}`)}</div>`
    + `<div class="petit">${L(`Il y reste ${l.length} chose${l.length > 1 ? "s" : ""} à faire (onglet Accès) :`, `${l.length} thing${l.length > 1 ? "s" : ""} left to do there (Attune tab):`)}</div>`
    + atHtmlAFaire(l, 6);
  el.hidden = false;
  el.querySelector("[data-fermer]").onclick = atFermerRappel;
  atBrancherAFaire(el);
}
function atFermerRappel() { const el = $("djRappel"); if (el) el.hidden = true; }
