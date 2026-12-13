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
  if (ATT) Object.assign(ATT.noms ||= {}, AT_NOMS_PLUS);
  if (ATT) for (const qd of Object.values(ATT.qd || {})) for (const x of [...(qd.g || []), ...(qd.r || [])]) {
    const b = AT_PNJ_PRES[x.c];
    const ref = b && Object.values(ATT.qd).flatMap((y) => [...(y.g || []), ...(y.r || [])]).find((y) => y.c === b && y.pos?.length);
    if (ref && !x.pos?.length) { x.pres = b; x.pos = ref.pos.slice(0, 1).map((p) => ({ ...p, c: x.c })); }
  }
  if (ATT) for (const a of ATT.att) {
    atScinder(a);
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

// quêtes de donjon montrées en une seule carte (« Faire la quête ») alors qu'une partie se fait dans le donjon : elles sont
// coupées en « prendre » (dehors), l'étape dans le donjon (avec son point sur la carte) et « rendre », comme les autres.
// Les objectifs que nos données n'ont pas (aller à un endroit, escorter, tuer) : relevés sur Wowhead Forever (page de la
// quête, objectifs et commentaires des joueurs, 2026-12-13) ; les points : positions des PNJ dans le donjon (donjons.json).
// dans : étapes faites dans le donjon ; r : qui reçoit la quête quand nos données ne le savent pas ; finDedans : la quête
// se termine dans le donjon sans PNJ connu pour la rendre (pas d'étape « rendre »)
const AT_DANS = {
  92401: { dans: [{ k: "aller", nom: ["Le corps d'Edward Tissecœur", "Edward Heartweaver's body"],
    t: ["Il est dans le cimetière fermé, juste à côté du boss Rath'Mael. Tue d'abord tous les monstres du cimetière, puis tiens-toi tout près du corps : l'objectif se valide tout seul, sans rien cliquer. Le point est celui de Rath'Mael, car Wowhead n'a pas la position exacte du corps.",
      "He lies in the enclosed graveyard, right next to the boss Rath'Mael. Clear every mob in the graveyard first, then stand right next to the body: the objective completes on its own, nothing to click. The pin is Rath'Mael's, as Wowhead has no exact position for the body."],
    pos: [{ m: 8018, x: 46.0, y: 62.2, c: "npc:250657" }] }] },
  96381: { dans: [{ k: "tuer", v: 255995, plus: [{ k: "tuer", v: 255373 }],
    t: ["15 soldats strashaz et 8 enchanteresses strashaz, dans la prison.", "15 Strashaz Soldiers and 8 Strashaz Enchantresses, in the prison."],
    pos: [[35.4, 25], [35.4, 43], [35.4, 61], [30, 71.5], [41, 71.5], [35.4, 85]].map(([x, y]) => ({ m: 8004, x, y, c: "npc:255995" })) }] },
  95262: { finDedans: 1, dans: [{ k: "tuer", v: 255702,
    t: ["D'après Wowhead, l'objectif se valide en tuant Rugiflamme, le dragon de la prison.", "According to Wowhead, the objective completes by killing Blazeroar, the prison's dragon."],
    pos: [{ m: 8005, x: 66.2, y: 71.4, c: "npc:255702" }] }] },
  95309: { finDedans: 1, dans: [{ k: "tuer", v: 257016,
    t: ["D'après Wowhead, l'objectif se valide en tuant Katerina la Nettoyeuse.", "According to Wowhead, the objective completes by killing Katerina the Cleaner."],
    pos: [{ m: 8005, x: 39.0, y: 71.5, c: "npc:257016" }] }] },
  2936: { dans: [{ k: "clic", nom: ["Tablette de Theka", "Tablet of Theka"],
    t: ["Dans la grande salle où patrouille Theka le Martyr (les scarabées y sont neutres : pas de sorts de zone). Clique sur la tablette et lis-la jusqu'au bout. Pas besoin de tuer Theka. Le point est celui de Theka.",
      "In the big room where Theka the Martyr patrols (the scarabs there are neutral: no area spells). Click the tablet and read it to the end. No need to kill Theka. The pin is Theka's."],
    pos: [{ m: 219, x: 55.3, y: 29.7, c: "npc:7272" }] }] },
  3525: { dans: [{ k: "escorte", nom: ["Belnistrasz", "Belnistrasz"],
    t: ["Parle-lui plusieurs fois jusqu'à ce qu'il propose l'escorte, puis protège-le pendant son rituel devant l'idole. À la fin, clique sur le brasero devant l'idole pour rendre la quête.",
      "Talk to him several times until he offers the escort, then protect him during his ritual at the idol. At the end, click the brazier in front of the idol to turn the quest in."],
    pos: [{ m: 300, x: 77.5, y: 15.2, c: "npc:8516" }] }] },
  1144: { dans: [{ k: "escorte", nom: ["Willix l'Importateur", "Willix the Importer"],
    t: ["Reste près de lui jusqu'à la sortie du donjon : s'il est trop loin devant ou derrière toi, la quête échoue. Il accepte la quête tout seul : garde une place libre dans ton journal.",
      "Stay close to him until the dungeon exit: if he gets too far ahead or behind you, the quest fails. The quest is accepted automatically: keep a free slot in your quest log."],
    pos: [{ m: 301, x: 36.3, y: 31.6, c: "npc:4508" }] }] },
  2904: { dans: [{ k: "escorte", nom: ["Kernobee", "Kernobee"],
    t: ["Il est dans une des salles à droite après la Zone propre. Ramène-le jusqu'à l'entrée de devant du donjon, et ne sors pas avant qu'il y soit arrivé, sinon tout est à refaire.",
      "He is in one of the rooms on the right after the Clean Zone. Lead him to the front entrance of the dungeon, and don't leave before he gets there, or you have to start over."],
    pos: [{ m: 227, x: 70.0, y: 81.5, c: "npc:7850" }, { m: 227, x: 83.2, y: 82.0, c: "npc:7850" }, { m: 227, x: 87.1, y: 66.2, c: "npc:7850" }] }] },
  2240: { dans: [{ k: "aller", nom: ["La chambre secrète", "The hidden chamber"],
    t: ["Assemble le Bâton de la préhistoire : le Médaillon de Gni'kiv est dans le coffre à côté de Baelog, la Hampe de Tsol tombe sur Revelosh. Plante le bâton dans la Salle des cartes : la porte de la chambre secrète s'ouvre et Ironaya en sort. Le point est celui d'Ironaya.",
      "Put together the Staff of Prehistoria: the Gni'kiv Medallion is in the chest next to Baelog, the Shaft of Tsol drops from Revelosh. Plant the staff in the Map Room: the hidden chamber's door opens and Ironaya walks out. The pin is Ironaya's."],
    pos: [{ m: 230, x: 37.5, y: 73.8, c: "npc:7228" }] }] },
  // trouver quelqu'un dans le donjon : la quête se rend à lui, dans le donjon
  2398: {}, 2200: {}, 2284: {}, 4241: {}, 3981: {}, 4981: {},
  95772: { r: [{ c: "npc:262465", pos: [], t: ["Dans une tente de la partie Gueule-de-dragon du donjon.", "In a tent in the Dragonmaw part of the dungeon."] }] },
  95647: { r: [{ c: "npc:262681", pres: "npc:260326", pos: [{ m: 8017, x: 32.4, y: 68.7, c: "npc:262681" }] }] },
};
AT_DANS[96332] = AT_DANS[96381];
const AT_NOMS_PLUS = { "npc:255995": "Strashaz Soldier", "npc:255373": "Strashaz Enchantress", "npc:262465": "Daewyn Songblade", "npc:262681": "Ardin Grassman", "npc:7228": "Ironaya", "npc:260326": "Relic Guardian" };
// un PNJ placé sur la carte d'une zone (cartes 1400 à 1459 : Kalimdor et royaumes de l'Est), pas sur celle d'un donjon
const atDehorsPos = (l) => (l || []).some((x) => (x.pos || []).some((p) => p.m >= 1400 && p.m < 1460));
// ordre corrigé d'après les données du jeu (quetes.json : Les patrouilles de Dalaran demande Évasion et Clé de la ville)
const AT_ORDRE = { 226: { 320: ["10"], 430: ["420", "340"] } };
// donjon où il faut une clé pour entrer : la suite de quêtes qui la donne est annoncée en rouge (Wowhead Forever, quêtes
// Clé de la ville « Acquire the Dalaran Sewer Key » et Du sang dans les rues « Grimy Key (Provided) »)
const AT_CLE_DJ = { 226: [["Attention : il faut une clé pour entrer dans le donjon", "Warning: you need a key to enter the dungeon"],
  ["Cette suite de quêtes est indispensable : elle donne la Clé crasseuse, la clé des égouts de Dalaran, sans laquelle on ne peut pas entrer.",
    "This quest chain is required: it gives the Grimy Key, the key to the Dalaran sewers, without which you can't get in."]] };
// PNJ sans position : à côté de quoi (Rixie Pincentime : juste après l'entrée des égouts, derrière une grille pleine d'or,
// commentaire Wowhead ; l'image de l'archimage Modera se tient juste devant cette entrée)
const AT_PNJ_PRES = { "npc:268743": "npc:269127" };
function atScinder(a) {
  for (const e of a.et) if (AT_ORDRE[a.id]?.[e.i]) e.f = AT_ORDRE[a.id][e.i];
  if (!a.dj) return;
  const neuf = [];
  for (const e of a.et) {
    const d = e.k === "q" && AT_DANS[e.v];
    const qd = d && ATT.qd?.[e.v];
    if (!qd) { neuf.push(e); continue; }
    if (d.r && !qd.r.length) qd.r = d.r;
    const base = { v: e.v, dj: e.dj };
    let avant = e.f || [];
    if (qd.g.length) {
      neuf.push({ ...base, i: e.i + "a", k: "prendre", f: avant, lx: atDehorsPos(qd.g) ? "out" : "in" });
      avant = [e.i + "a"];
    }
    (d.dans || []).forEach((x, n) => {
      const fin = d.finDedans && n === d.dans.length - 1;
      neuf.push({ ...x, i: fin ? e.i : e.i + "b" + n, f: avant, lx: "in" });
      avant = [fin ? e.i : e.i + "b" + n];
    });
    if (!d.finDedans) neuf.push({ ...base, i: e.i, k: "rendre", f: avant, lx: atDehorsPos(qd.r) ? "out" : "in" });
  }
  a.et = neuf;
}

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
// ailes des donjons (défis « Spelunker ») en français, d'après l'addon NaowhForever (frFR)
const AT_AILES_FR = { Graveyard: "Cimetière", Library: "Bibliothèque", Armory: "Armurerie", Cathedral: "Cathédrale",
  Live: "Vivants", Dead: "Morts-vivants", East: "Est", North: "Nord", West: "Ouest" };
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
  h = atFrHtml(h);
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
  const v = a ? atFrHtml(vueAttune(a, p)) : `<div class="vide">${L("Choisis une entrée à gauche.", "Pick an entry on the left.")}</div>`;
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
  // clés, accès, raids, sets, classe : quêtes rendues sur le total, même couleur (vert une fois tout fini)
  const cpt = et.qsN.length
    ? ` <span class="at-cpt" style="color:hsl(${Math.round(120 * nFait / et.qsN.length)},75%,58%)" title="${et.complet ? L("toutes les quêtes sont rendues", "all quests turned in") : et.prep ? L("quêtes du donjon prises sur le total", "dungeon quests picked up out of the total") : L("quêtes rendues sur le total", "quests turned in out of the total")}">${nFait}/${et.qsN.length}</span>` : "";
  const reste = et.complet ? "" : (djFait ? `<span class="tag at-djf">${L("donjon fait", "dungeon done")}</span> ` : "") + (et.prep ? "" : etatTexte(a, et));
  return `<button class="at-l${a.id === atChoix ? " actif" : ""}${et.complet ? " fini" : ""}" data-at="${a.id}">`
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
  const boites = [...document.querySelectorAll("#atVue .at-arbre-in")];
  if (!boites.length) return;
  atTraitsAttente = !boites[0].offsetWidth;
  if (atTraitsAttente) { atTraitsObs.observe(boites[0]); return; }
  const et = atEtat(a, p);
  for (const boite of boites) {
    const [sk, sn] = (boite.dataset.sec || "").split(":");
    const sec = sk && atSections(a, p).find((x) => x.k === sk)?.blocs[+sn];
    atTraitsBoite(boite, sec ? sec.V : atEtapes(a, p), sec ? sec.D : null, et, droit);
  }
}
function atTraitsBoite(boite, V, D2, et, droit) {
  const svg = boite.querySelector("svg");
  if (!svg) return;
  const pos = {}, relais = {};
  boite.querySelectorAll("[data-i]").forEach((el) => pos[el.dataset.i] = el);
  boite.querySelectorAll("[data-relais]").forEach((el) => relais[el.dataset.relais] = el);
  D2 ??= atDisposer(V);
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

// ------------------------------------------------------------------ guide de donjon en trois parties
// 1. quêtes à prendre directement (un PNJ les donne, rien à faire avant) ; 2. suites de quêtes avant la quête du
// donjon ; 3. quêtes à prendre dans le donjon. Sous chaque titre, ce qui vaut pour CE donjon (qui donne les quêtes,
// où, comment elles se lancent), jamais une phrase générale. Les quêtes qui se font entièrement hors du donjon
// (Fuite de porto aux docks) sont mises à part, à droite, sous « Se fait hors du donjon ».
// Les quêtes d'un même PNJ sont réunies en une seule étape (Rahoro : une étape « prends les deux », chaque quête sa
// branche, une seule étape pour les rendre si c'est au même PNJ).
// Numéros « 2/4 » : seulement sur une vraie suite (chaque quête débloque la suivante, une seule à la fois), une fois
// par quête, sur sa première étape (pas sur l'étape où on la rend).
let atNumForce = null;                     // numéros de la partie dessinée (null : ceux de toujours)
const AT_SECS = [
  ["direct", "Quêtes à prendre directement", "Quests to pick up right away"],
  ["suite", "Suites de quêtes avant la quête du donjon", "Quest chains before the dungeon quest"],
  ["dedans", "Quêtes à prendre dans le donjon", "Quests picked up inside the dungeon"],
];
const atCleListe = (l) => JSON.stringify([...new Set((l || []).map((x) => x.c))].sort());
const atQnom = (q) => `<span class="at-qn">${esc(D.quetes[q]?.n || `#${q}`)}</span>`;
const atEt = (l) => l.length < 2 ? l.join("") : l.slice(0, -1).join(", ") + ` ${L("et", "and")} ` + l[l.length - 1];
// objectif écrit dans la quête (pour une quête sans objectif dans les données : « Enquêtez sur la disparition
// d'Edward Tissecœur dans les ruines de Lordaeron ») ; jamais le texte anglais dans la page en français
function atObjTexte(q) {
  const tx = TEXTES_Q?.[q];
  return (LANGUE === "fr" ? tx?.o?.[0] || QUETES_FR?.[q]?.[1] : tx?.o?.[1] || tx?.o?.[0]) || "";
}
// l'objectif écrit parle du donjon (son nom, en français ou en anglais) : il se fait dedans
function atObjDedans(a, q) {
  const tx = TEXTES_Q?.[q];
  const t = [tx?.o?.[0], tx?.o?.[1], QUETES_FR?.[q]?.[1]].filter(Boolean).join(" ").toLowerCase();
  const noms = [D.dj?.donjons?.[a.dj]?.n, ...(a.n || [])].filter(Boolean).map((n) => String(n).toLowerCase().replace(/^(la |le |les |l'|the )/, ""));
  return !!t && noms.some((n) => n.length > 3 && t.includes(n));
}
// l'étape touche le donjon : elle s'y fait, ou un de ses objectifs
function atToucheDj(a, e) {
  if (atDedans(a, e) !== "dehors") return true;
  if (e.k === "prendre" && atEtapesObj(a, e).some((x) => atDedans(a, x) !== "dehors")) return true;
  const qd = AT_QUETES.includes(e.k) && ATT.qd?.[e.v];
  if (qd && e.k !== "rendre") {
    if ((qd.o || []).some((o) => o.lx === "in" || o.lx === "mixte")) return true;
    if (qd.it && !qd.g.length) return true;
    if (atPrisDedans(a, qd)) return true;
    if (!(qd.o || []).length && atObjDedans(a, e.v)) return true;
  }
  return false;
}
// morceaux reliés d'une liste d'étapes (les étapes d'une même suite)
function atMorceaux(et, pre) {
  const ids = new Set(et.map((e) => e.i)), voisins = {};
  for (const e of et) voisins[e.i] = new Set();
  for (const e of et) for (const j of pre(e)) if (ids.has(j)) { voisins[e.i].add(j); voisins[j].add(e.i); }
  const vu = new Set(), res = [];
  for (const e of et) {
    if (vu.has(e.i)) continue;
    const l = [], pile = [e.i];
    vu.add(e.i);
    while (pile.length) { const i = pile.pop(); l.push(i); for (const j of voisins[i]) if (!vu.has(j)) { vu.add(j); pile.push(j); } }
    res.push(l);
  }
  return res;
}
// un bloc : ses étapes (quêtes d'un même PNJ réunies), leurs rangées, leur place, leurs numéros
function atBloc(a, V, ids, k) {
  const dans = new Set(ids);
  const qdDe = (e) => (AT_QUETES.includes(e.k) && ATT.qd?.[e.v]) || null;
  let et = ids.map((i) => ({ ...V.par[i], f: V.par[i].f.filter((j) => dans.has(j)) }));
  const succ = {};
  for (const e of et) for (const j of e.f) (succ[j] ??= []).push(e.i);
  const groupes = new Map();
  for (const e of et) {
    const qd = qdDe(e);
    if (!qd) continue;
    let cle = null;
    if (e.k === "prendre" && !e.f.length && qd.g.length && atDedans(a, e) === "dehors") cle = "g" + atCleListe(qd.g);
    else if (e.k === "rendre" && !(succ[e.i] || []).length && qd.r.length) cle = "r" + atCleListe(qd.r);
    if (cle) { if (!groupes.has(cle)) groupes.set(cle, []); groupes.get(cle).push(e); }
  }
  const vers = {};
  for (const l of groupes.values()) {
    if (l.length < 2) continue;
    const gid = `grp:${k}:${l[0].i}`;
    for (const x of l) vers[x.i] = gid;
    et = et.filter((x) => !l.includes(x));
    et.push({ i: gid, k: l[0].k, v: l[0].v, grp: l, f: [...new Set(l.flatMap((x) => x.f))] });
  }
  for (const e of et) e.f = [...new Set(e.f.map((j) => vers[j] || j))];
  const par = {};
  for (const e of et) par[e.i] = e;
  const prof = {};
  const pr = (i, pile) => {
    if (i in prof) return prof[i];
    if (pile.has(i)) return 1;
    pile.add(i);
    return (prof[i] = 1 + Math.max(0, ...par[i].f.filter((j) => par[j]).map((j) => pr(j, pile))));
  };
  for (const e of et) e.p = pr(e.i, new Set());
  const sv = { et, par };
  // suites : graphe des quêtes (la quête B vient après A si une étape de B suit une étape de A) ; une vraie suite est
  // un chemin où chaque quête n'a qu'une suivante et chaque suivante qu'une précédente. Ailleurs, pas de numéro.
  const num = {};
  if (k === "suite") {
    const qDe = (e) => (AT_QUETES.includes(e.k) && !e.grp ? e.v : null);
    const quetes = [...new Set(et.map(qDe).filter((q) => q != null))];
    const avQ = {}, apQ = {};
    for (const q of quetes) { avQ[q] = new Set(); apQ[q] = new Set(); }
    // quêtes d'avant d'une étape : en remontant les étapes qui ne sont pas des quêtes
    const avant = (e, vus = new Set()) => e.f.flatMap((j) => {
      if (vus.has(j) || !par[j]) return [];
      vus.add(j);
      const x = par[j];
      return qDe(x) != null ? [qDe(x)] : x.grp ? x.grp.map((y) => y.v) : avant(x, vus);
    });
    for (const e of et) {
      const q = qDe(e);
      if (q == null) continue;
      for (const b of avant(e)) if (b !== q && avQ[q] && apQ[b]) { avQ[q].add(b); apQ[b].add(q); }
    }
    const lien = (q) => (apQ[q].size === 1 ? [...apQ[q]][0] : null);
    const suites = [];
    for (const q of quetes) {
      const pq = avQ[q].size === 1 ? [...avQ[q]][0] : null;
      if (pq != null && lien(pq) === q && avQ[q].size === 1) continue;    // pas un début de suite
      const l = [q];
      for (let x = lien(q); x != null && avQ[x].size === 1 && !l.includes(x); x = lien(x)) l.push(x);
      if (l.length < 2) continue;
      // le numéro sur la première étape de chaque quête (pas sur « rendre » quand elle a une étape « prendre »)
      suites.push(l);
    }
    // plusieurs suites dans le même cadre : une lettre chacune (A 1/4, B 1/2), jamais deux « 1/x » qu'on confond
    suites.forEach((l, s) => l.forEach((qq, n) => {
      const pas = et.filter((x) => qDe(x) === qq).sort((A, B) => A.p - B.p)[0];
      if (pas) num[pas.i] = [n + 1, l.length, suites.length > 1 ? "ABCDEFGHIJ"[s] : ""];
    }));
  }
  return { V: sv, D: atDisposer(sv), num };
}
// nom d'un PNJ après « à », « chez », « de » : « au Domestique fantomatique », « chez l'apothicaire Renferrel »,
// « au Décapeur 5200 », mais « chez Thrall », « à Kernobee » (un nom propre seul n'a pas d'article)
const AT_TITRES_F = new Set("Gardienne Prêtresse Princesse Reine Dame Sœur Soeur Haute Grande Matriarche Maîtresse Magistrice Forestière Marchande Directrice Bibliothécaire Hydromancienne Archiviste Archidruidesse Sentinelle".split(" "));
const AT_TITRES = new Set(("Apothicaire Grand Gardien Garde Archidruide Capitaine Seigneur Commandant Sergent Magistrat Maître Domestique Ingénieur "
  + "Chef Général Prospecteur Ambassadeur Archimage Magus Docteur Frère Haut Mage Prêtre Sage Traqueur Exécuteur Intendant Historien "
  + "Explorateur Contremaître Conseiller Duc Comte Prince Roi Baron Fantôme Esprit Messager Émissaire Agent Lieutenant Officier "
  + "Patrouilleur Éclaireur Chasseur Druide Chaman Démoniste Guerrier Paladin Voleur Marchand Forgeron Alchimiste Herboriste Ermite "
  + "Vieux Ancien Archevêque Grunt Garde-noir Nécrotraqueur Mekgénieur Arcaniste Archéologue Enquêteur Inquisiteur").split(" "));
function atAvecArt(prep, nom) {
  if (LANGUE !== "fr") return nom;
  let art = nom.match(/^(Le |La |Les |L['’])/)?.[1];
  let reste = art ? nom.slice(art.length) : nom;
  const mot1 = reste.split(/\s+/)[0];
  if (!art) {
    const commun = AT_TITRES.has(mot1) || AT_TITRES_F.has(mot1) || /^\p{Lu}[\p{Ll}'’-]+ (?!(le|la|les|de|du|des)\s|d['’]|l['’])\p{Ll}/u.test(reste);
    if (!commun) return `${prep} ${nom}`;
    art = /^[aeiouyhâàéèêîïôûœAEIOUYHÂÀÉÈÊÎÏÔÛŒ]/.test(reste) ? "L'" : AT_TITRES_F.has(mot1) ? "La " : "Le ";
    if (AT_TITRES.has(mot1) || AT_TITRES_F.has(mot1)) reste = reste[0].toLowerCase() + reste.slice(1);
  }
  const a = art.trim().toLowerCase().replace("’", "'");
  const t = {
    "à": { le: "au ", la: "à la ", les: "aux ", "l'": "à l'" },
    de: { le: "du ", la: "de la ", les: "des ", "l'": "de l'" },
    chez: { le: "chez le ", la: "chez la ", les: "chez les ", "l'": "chez l'" },
    sur: { le: "sur le ", la: "sur la ", les: "sur les ", "l'": "sur l'" },
  }[prep];
  return t ? t[a] + reste : `${prep} ${nom}`;
}
// « Cavernes des lamentations (Les Tarides) » -> « Cavernes des lamentations, Les Tarides » (pas de parenthèses dans des parenthèses)
const atZoneCourte = (z) => (z || "").replace(/\s*\(([^()]+)\)\s*$/, ", $1");
// une suite : chez qui elle commence (ou par quelle quête) et à quelle quête du donjon elle mène
function atSuiteDesc(a, l, V) {
  const qdDe = (e) => (AT_QUETES.includes(e.k) && ATT.qd?.[e.v]) || null;
  const et = l.map((i) => V.par[i]);
  const racines = et.filter((e) => !e.f.some((j) => l.includes(j))).sort((A, B) => A.p - B.p);
  const r = racines.find((e) => qdDe(e));
  const cible = et.filter((e) => AT_QUETES.includes(e.k) && atToucheDj(a, e)).sort((A, B) => A.p - B.p)[0];
  const cibleTxt = cible ? L(`la quête ${atQnom(cible.v)}`, atQnom(cible.v)) : "";
  if (!r) {
    // pas de quête au départ : un objet à trouver, ou un autre accès à faire avant
    const x = racines[0];
    if (!x) return null;
    const autre = x.k === "att" ? ATT.att.find((y) => String(y.id) === String(x.v)) : null;
    const debut = x.k === "objet" ? L(`avec l'objet ${esc(atNomItem(x.v))}`, `with the item ${esc(atNomItem(x.v))}`)
      : autre ? L(`après l'accès « ${esc(autre.n[0])} »`, `after the "${esc(autre.n[1] || autre.n[0])}" access`)
      : (() => { const q = et.filter((e) => qdDe(e)).sort((A, B) => A.p - B.p)[0]; return q ? L(`avec la quête ${atQnom(q.v)}`, atQnom(q.v)) : ""; })();
    return debut ? { debut, cible: cibleTxt } : null;
  }
  const g = qdDe(r)?.g?.[0];
  const z = g ? atZoneCourte(atZone(g.pos?.[0]?.m)) : "";
  const debut = g ? esc(atAvecArt("chez", atNomCle(g.c))) + (z ? ` (${esc(z)})` : "") : L(`avec la quête ${atQnom(r.v)}`, atQnom(r.v));
  return { debut, cible: cibleTxt };
}
function atSuiteTitre(a, l, V, n) {
  const x = atSuiteDesc(a, l, V);
  const t = L(`Suite ${n + 1}`, `Chain ${n + 1}`);
  if (!x) return t;
  return `${t} · ` + L(`commence ${x.debut}${x.cible ? `, mène à ${x.cible}` : ""}`, `starts with ${x.debut}${x.cible ? `, leads to ${x.cible}` : ""}`);
}
// la phrase sous le titre : ce qui vaut pour ce donjon
function atSousTitre(a, k, morceaux, V) {
  const racines = (l) => l.map((i) => V.par[i]).filter((e) => !e.f.some((j) => l.includes(j)));
  const qdDe = (e) => (AT_QUETES.includes(e.k) && ATT.qd?.[e.v]) || null;
  const pnj = (qd, prep) => {
    const g = qd?.g?.[0];
    if (!g) return "";
    const z = atZoneCourte(atZone(g.pos?.[0]?.m));
    return esc(atAvecArt(prep, atNomCle(g.c))) + (z ? ` (${esc(z)})` : "");
  };
  const quete = (q) => L(`la quête ${atQnom(q)}`, atQnom(q));
  if (k === "direct") {
    const v = [...new Set(morceaux.flatMap((l) => racines(l).map((e) => pnj(qdDe(e), "à")).filter(Boolean)))];
    if (!v.length) return "";
    // « va voir à Rahauro » ne se dit pas : « va voir Rahauro », « va voir le domestique »
    const voir = v.map((x) => x.replace(/^à la /, "la ").replace(/^à l'/, "l'").replace(/^au /, "le ").replace(/^aux /, "les ").replace(/^à /, ""));
    return L(`Rien à faire avant : va voir ${atEt(voir)}.`, `Nothing to do first: go to ${atEt(v)}.`);
  }
  if (k === "suite") {
    const ms2 = morceaux.filter((l) => l.some((i) => atToucheDj(a, V.par[i])));
    const l2 = (ms2.length ? ms2 : morceaux).map((l) => atSuiteDesc(a, l, V)).filter(Boolean);
    if (!l2.length) return "";
    if (l2.length === 1) {
      const x = l2[0];
      return L(`La suite commence ${x.debut}${x.cible ? ` et mène à ${x.cible}` : ""}.`, `The chain starts with ${x.debut}${x.cible ? ` and leads to ${x.cible}` : ""}.`);
    }
    const n = ["", "", "Deux", "Trois", "Quatre", "Cinq", "Six"][l2.length] || String(l2.length);
    return L(`${n} suites séparées, une par colonne. Chacune se fait de haut en bas.`, `${l2.length} separate chains, one per column. Each goes from top to bottom.`);
  }
  // dans le donjon : comment chaque quête se lance
  const l3 = [];
  for (const l of morceaux) {
    const et = l.map((i) => V.par[i]).sort((A, B) => A.p - B.p);
    const qe = et.find((e) => qdDe(e));
    if (!qe) continue;
    const qd = qdDe(qe);
    if (qd.it && !qd.g.length) {
      const src = qd.its?.src?.[0];
      const obj = esc(atNomItem(qd.it));
      // l'objet est lui-même par terre (« Écu de Lordaeron ») : on le ramasse, pas « sur » quelqu'un
      const surQui = src && !src.c.startsWith("obj:") && atNomCle(src.c) !== atNomItem(qd.it) ? ` ${esc(atAvecArt("sur", atNomCle(src.c)))}` : "";
      l3.push(L(`en ramassant l'objet ${obj}${surQui}, puis en le cliquant dans tes sacs (${quete(qe.v)})`,
        `by looting ${obj}${surQui ? ` from ${esc(atNomCle(src.c))}` : ""}, then clicking it in your bags (${atQnom(qe.v)})`));
    } else if (qd.g.length) {
      l3.push(L(`en parlant ${esc(atAvecArt("à", atNomCle(qd.g[0].c)))} (${quete(qe.v)})`, `by talking to ${esc(atNomCle(qd.g[0].c))} (${atQnom(qe.v)})`));
    } else {
      l3.push(quete(qe.v));
    }
  }
  if (!l3.length) return "";
  return l3.length === 1 ? L(`Elle se lance une fois à l'intérieur, ${l3[0]}.`, `It starts once inside, ${l3[0]}.`)
    : L(`Elles se lancent une fois à l'intérieur : ${l3.join(" ; ")}.`, `They start once inside: ${l3.join("; ")}.`);
}
function atSections(a, p) {
  const V = atEtapes(a, p);
  if (V.__secs) return V.__secs;
  const garde = V.et.filter((e) => e.k !== "niveau" && e.k !== "fin");
  const ids = new Set(garde.map((e) => e.i));
  const morceaux = atMorceaux(garde, (e) => e.f.filter((j) => ids.has(j)));
  const qdDe = (e) => (AT_QUETES.includes(e.k) && ATT.qd?.[e.v]) || null;
  const debutDedans = (e) => {
    const qd = qdDe(e);
    if (qd && qd.it && !qd.g.length) return true;                  // lancée par un objet ramassé
    if (qd && e.k !== "rendre" && atPrisDedans(a, qd)) return true;  // donneur à l'intérieur
    return atDedans(a, e) !== "dehors";
  };
  const parSec = { direct: [], suite: [], dedans: [] };
  for (const l of morceaux) {
    const et = l.map((i) => V.par[i]);
    const racines = et.filter((e) => !e.f.some((j) => l.includes(j)));
    let k;
    if (racines.some(debutDedans)) k = "dedans";
    else if (racines.every((e) => (e.k === "prendre" || e.k === "q") && atToucheDj(a, e))) k = "direct";
    else k = "suite";
    parSec[k].push(l);
  }
  const res = [];
  for (const [k] of AT_SECS) {
    const ms = parSec[k];
    if (!ms.length) continue;
    // quêtes qui ne touchent jamais le donjon : à part, à droite
    const dehors = k === "dedans" ? [] : ms.filter((l) => !l.some((i) => atToucheDj(a, V.par[i])));
    const dans = ms.filter((l) => !dehors.includes(l));
    const blocs = [];
    if (k === "suite" && dans.length > 1) {
      dans.forEach((l, n) => blocs.push({ ...atBloc(a, V, l, k + n), hors: false, t: atSuiteTitre(a, l, V, n) }));
    } else if (dans.length) blocs.push({ ...atBloc(a, V, dans.flat(), k), hors: false });
    if (dehors.length) blocs.push({ ...atBloc(a, V, dehors.flat(), k + "h"), hors: true });
    res.push({ k, blocs, sous: atSousTitre(a, k, ms, V) });
  }
  return (V.__secs = res);
}
// étape réunie : prendre (ou rendre) plusieurs quêtes chez le même PNJ
function carteGroupe(a, g, et, p, rang, col) {
  const l = g.grp;
  const fait = l.every((x) => et.fait[x.i]);
  et.fait[g.i] = fait;
  const ici = l.some((x) => et.courant?.[x.i]) && !et.complet;
  const prendre = g.k === "prendre";
  const k = a.id + ":" + l[0].i;
  const sous = atSousEtapes(a, l[0], et, p);
  // où aller : la ligne « Va voir … » de la première quête
  const aller = sous.filter((s) => s.role === (prendre ? "g" : "r") && !s.petit && !/at-note/.test(s.txt));
  const lignes = [...aller.map((s) => ({ ...s, fait }))];
  for (const x of l) {
    const ok = prendre ? p.faites.has(x.v) || p.journal.has(x.v) || et.fait[x.i] : p.faites.has(x.v) || et.fait[x.i];
    lignes.push({ txt: (prendre ? L("Prends la quête", "Pick up the quest") : L("Rends la quête", "Turn in the quest")) + ` ${atQnom(x.v)}`, fait: ok, pos: [], role: prendre ? "g" : "r" });
  }
  let ligne = "";
  const touche = prendre && l.some((x) => atToucheDj(a, x));
  if (a.dj) ligne += `<div class="at-ou dehors">${prendre ? L("À prendre hors du donjon", "Picked up outside the dungeon") : L("À rendre hors du donjon", "Turned in outside the dungeon")}</div>`;
  if (ici) ligne = `<div class="at-ici">${L("Tu en es là", "You are here")}</div>` + ligne;
  ligne += atListeSous(lignes);
  const classe = touche ? " cat-dj" : "";
  const quoi = prendre ? L(`Prendre ${l.length} quêtes`, `Pick up ${l.length} quests`) : L(`Rendre ${l.length} quêtes`, `Turn in ${l.length} quests`);
  const choisi = l.some((x) => a.id + ":" + x.i === atSel);
  return `<div class="at-c k-${g.k} grp${fait ? " fait" : ""}${ici ? " ici" : ""}${classe}${choisi ? " choisi" : ""}" data-sel="${k}" data-i="${g.i}" style="grid-row:${rang};grid-column:${col} / span 2">`
    + (classe ? `<i class="at-cat"></i>` : "")
    + `<div class="at-c-h"><span class="at-quoi">${quoi}</span>${fait ? `<span class="at-ok">✓</span>` : ""}</div>`
    + `<div class="at-c-t">${l.map((x) => esc(D.quetes[x.v]?.n || `#${x.v}`)).join(` <span class="at-ou2">${L("et", "and")}</span> `)}</div>`
    + `<div class="at-c-l">${ligne}</div><div class="at-c-b"><span></span></div></div>`;
}
function htmlSections(a, et, p) {
  let h = `<div class="at-secs">`;
  for (const s of atSections(a, p)) {
    const t = AT_SECS.find((x) => x[0] === s.k);
    const cle = s.k === "suite" && AT_CLE_DJ[a.id];
    h += `<section class="at-sec at-sec-${s.k}"><div class="at-sec-t${cle ? " at-sec-cle" : ""}"><span>${esc(cle ? atTxt(cle[0]) : L(t[1], t[2]))}</span></div>`
      + (cle ? `<div class="at-sec-s at-sec-cle">${esc(atTxt(cle[1]))}</div>` : "")
      + (s.sous ? `<div class="at-sec-s">${s.sous}</div>` : "") + `<div class="at-blocs">`;
    s.blocs.forEach((b, n) => {
      h += `<div class="at-bloc${b.hors ? " hors" : ""}">`
        + (b.hors ? `<div class="at-bloc-t">${L("Se fait hors du donjon", "Done outside the dungeon")}</div>` : b.t ? `<div class="at-bloc-t">${b.t}</div>` : "")
        + `<div class="at-arbre-in" data-sec="${s.k}:${n}" style="grid-template-columns: repeat(${b.D.largeur}, var(--at-demi))"><svg class="at-traits"></svg>`;
      atNumForce = b.num;
      b.D.parRang.forEach((l, r) => {
        for (const nd of l) {
          const e = b.V.par[nd.i];
          h += nd.relais ? `<div class="at-relais" data-relais="${nd.i}" style="grid-row:${r + 1};grid-column:${b.D.x[nd.i] + 1} / span 1"></div>`
            : e.grp ? carteGroupe(a, e, et, p, r + 1, b.D.x[nd.i] + 1) : carteEtape(a, e, et, p, r + 1, b.D.x[nd.i] + 1);
        }
      });
      atNumForce = null;
      h += `</div></div>`;
    });
    h += `</div></section>`;
  }
  return h + `</div>`;
}

function vueAttune(a, p) {
  const et = atEtat(a, p);
  const coul = atCouleurNiveau(a.lv, p.pl);
  let h = `<div class="at-tete"><div class="at-titre">${esc(atTitre(a))}</div><div>`
    + [a.lv ? `${L("Niveau", "Level")} <span class="${coul}">${esc(a.lv)}</span>` : "", a.fac !== "Both" ? esc(a.fac) : "", a.cl ? esc(a.cl) : ""].filter(Boolean).join(" · ")
    + ` · ${et.complet ? `<span class="at-ok">✓ ${L("Fait", "Done")}</span>` : etatTexte(a, et)}</div>`;
  if (a.dj) {
    const d = et.dj;
    h += `<div class="at-djl">${!p.legacyLu ? L("Donjon fait : inconnu (fais un /reload en jeu pour relever les défis d'héritage).", "Dungeon done: unknown (do a /reload in game to read the Legacy challenges).")
      : !d ? "" : d.faites === d.ailes ? `<span class="at-ok">✓ ${L("Donjon fait (défi d'héritage)", "Dungeon done (Legacy challenge)")}</span>`
      : d.ou ? L("Défi d'héritage validé par ce donjon ou un autre : on ne sait pas lequel.", "Legacy challenge done by this dungeon or another one: can't tell which.")
      : L(`Donjon pas encore fait (défi d'héritage)`, `Dungeon not done yet (Legacy challenge)`)}`
      + (d?.noms ? " · " + d.noms.map(([n, f]) => `<span class="${f ? "at-ok" : ""}">${esc(L(AT_AILES_FR[n] || n, n))}${f ? " ✓" : ""}</span>`).join(", ") : "") + `</div>`;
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
    + `<div class="at-arbre-taille">`;
  if (a.dj) h += htmlSections(a, et, p);
  else {
    h += `<div class="at-arbre-in" style="grid-template-columns: repeat(${D2.largeur}, var(--at-demi))"><svg class="at-traits"></svg>`;
    D2.parRang.forEach((l, r) => {
      for (const n of l) h += n.relais ? `<div class="at-relais" data-relais="${n.i}" style="grid-row:${r + 1};grid-column:${D2.x[n.i] + 1} / span 1"></div>`
        : carteEtape(a, V.par[n.i], et, p, r + 1, D2.x[n.i] + 1);
    });
    h += `</div>`;
  }
  h += `</div></div>`;
  const sel = V.et.find((e) => a.id + ":" + e.i === atSel);
  h += `<div class="at-detail">${sel ? atDetail(a, sel, et, p) : `<div class="vide">${L("Clique une étape pour voir où aller et quoi faire.", "Click a step to see where to go and what to do.")}</div>`}</div></div>`;
  return h;
}

const AT_QUOI = {
  q: ["Quête", "Quest"], prendre: ["Prendre la quête", "Pick up"], rendre: ["Rendre la quête", "Turn in"], objet: ["Obtenir", "Get"],
  tuer: ["Tuer", "Kill"], parler: ["Parler à", "Talk to"], clic: ["Interagir avec", "Interact with"], aller: ["Aller à", "Go to"], escorte: ["Escorter", "Escort"], tueobj: ["Tuer et récupérer", "Kill and loot"], niveau: ["Niveau", "Level"], or: ["Or", "Gold"],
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
// Page en français : aucun nom anglais. Les textes venus d'ailleurs (notes, conseils, objectifs relevés) gardent parfois
// le nom anglais d'un PNJ, d'un objet, d'une quête ou d'un lieu (« L'Arcane Shard est lâché par Morphaz ») : chaque
// nom anglais connu est remplacé par son nom français. Un nom collé à un autre mot anglais en majuscule n'est pas
// touché (il fait partie d'un nom plus long : « Alcaz Shackle Key » ne devient pas « Alcaz Clé… »).
let atFrDico = null;
const AT_FR_DEBUTS = new Set(("Tue Va Récupère Parle Sur Dans Utilise Clique Prends Rends Le La Les Du De Des Au Aux Un Une Et Ou À Chez Puis "
  + "Avec Pour Ensuite Termine Obtenir Garde Apporte Rapporte Interagis Lis Bats Retourne Ramasse Commence Fais Tuer Prendre Rendre Quête "
  + "Objet Attention Conseil Important Étape Ce Cet Cette Son Sa Ses Il Elle Ils Elles Si Quand Pose Place Ouvre Fouille Trouve Vaincs Donne "
  + "Lieu Près Entre Après Avant Vers Contre Par Même Seul Seule Donc Mais Car Or Ni Lorsque Comme Va-t'en Prendre Remets Montre "
  + "Sans Trouvez Tuez Trouver Escorter Escorte Aidez Suis Terrasser Poursuis Selon Fouillez Détruisez Fouiller Chercher "
  + "Écoutez Explorez Explore Depuis Protéger Injecte Remplis Casse Touche Utilise Cherchez Lire Placer Obtenir Apportez "
  + "Rapportez Parlez Parler Allez Récupérez Ramassez Tue Bats Vaincs Voir Rencontre Rejoins Aide Sauve Libère").split(" "));
function atFrConstruire() {
  const m = new Map();
  const mettre = (en, fr) => { if (en && fr && en !== fr && en.length > 2 && !m.has(en)) m.set(en, fr); };
  for (const [k, en] of Object.entries(ATT?.noms || {})) mettre(en, atNomCle(k));
  for (const [k, en] of Object.entries(D.dj?.noms || {})) mettre(en, atNomCle(k));
  for (const q of Object.values(D.quetes || {})) if (q?.nEn) mettre(q.nEn, q.n);
  for (const [en, fr] of Object.entries(EN_FR_ATT || {})) mettre(en, fr);
  for (const [en, fr] of Object.entries(LIEUX_FR || {})) if (/^[A-Z]/.test(en)) mettre(en, fr);
  // « The Eye of Bhossca » : aussi sans l'article anglais
  for (const [en, fr] of [...m]) if (/^The /.test(en)) mettre(en.slice(4), fr);
  // rangés par premier mot : on ne regarde que les mots en majuscule du texte
  const parMot = new Map();
  for (const en of m.keys()) {
    const w = en.match(/^[^\s,.:;!?()]+/)?.[0];
    if (!w) continue;
    if (!parMot.has(w)) parMot.set(w, []);
    parMot.get(w).push(en);
  }
  for (const l of parMot.values()) l.sort((A, B) => B.length - A.length);
  return { m, parMot };
}
function atFr(t) {
  if (LANGUE !== "fr" || !t || !ATT || !/\p{Lu}/u.test(t)) return t;
  // refait seulement quand une des listes de noms a été rechargée
  if (!atFrDico || atFrDico.a !== ATT || atFrDico.l !== LIEUX_FR || atFrDico.p !== PNJ_FR || atFrDico.q !== D.quetes || atFrDico.e !== EN_FR_ATT) {
    atFrDico = { ...atFrConstruire(), a: ATT, l: LIEUX_FR, p: PNJ_FR, q: D.quetes, e: EN_FR_ATT };
  }
  const { m, parMot } = atFrDico;
  const lettre = (c) => !!c && /[\p{L}\p{N}]/u.test(c);
  const majEn = (w) => /^\p{Lu}/u.test(w) && !AT_FR_DEBUTS.has(w);
  let out = "", i = 0;
  const re = /\p{Lu}[^\s,.:;!?()]*/gu;
  let x;
  while ((x = re.exec(t))) {
    const deb = x.index;
    if (/^[LD]['’]\p{Lu}/u.test(x[0])) { re.lastIndex = deb + 2; continue; }   // « L'Arcane Shard »
    if (deb < i || (deb > 0 && (lettre(t[deb - 1]) || t[deb - 1] === "-"))) continue;
    const cands = parMot.get(x[0]) || parMot.get(x[0].replace(/['’]s$/, "")) || [];
    const nom = cands.find((en) => t.startsWith(en, deb) && !lettre(t[deb + en.length]));
    if (!nom) continue;
    const fin = deb + nom.length;
    const motAvant = t.slice(0, deb).match(/([\p{L}'’-]+)\s+$/u)?.[1] || "";
    const motApres = t.slice(fin).match(/^\s+([\p{L}'’-]+)/u)?.[1] || "";
    if (majEn(motAvant) || majEn(motApres) || /^(of|the|and)$/.test(motApres) || /^['’]s\b/.test(t.slice(fin))) continue;
    let fr = m.get(nom), avant = t.slice(i, deb);
    // « l'Arcane Shard » -> « le Fragment d'arcane » (élision seulement devant une voyelle)
    if (/(^|[^\p{L}])[lLdD]['’]$/u.test(avant) && !/^[aeiouyhâàéèêîïôûAEIOUYHÂÀÉÈÊÎÏÔÛ]/.test(fr)) avant = avant.slice(0, -1) + "e ";
    [avant, fr] = atArticle(avant, fr);
    out += avant + fr;
    i = fin;
    re.lastIndex = fin;
  }
  // « Sombrivage (Darkshore) » devenu « Sombrivage (Sombrivage) » : une seule fois
  return (out + t.slice(i)).replace(/([\p{L}'’-]+(?: [\p{L}'’-]+){0,5}) \(\1\)/gu, "$1");
}
// article du nom français accordé avec ce qui le précède : « dans le Le Grouillement » -> « dans le Grouillement »,
// « du L'Anneau » -> « de l'Anneau », « le Intendant » -> « l'Intendant », « dans Le Grouillement » -> « dans le Grouillement »
function atArticle(avant, fr) {
  const art = fr.match(/^(Le |La |Les |L['’])/)?.[1];
  const reste = art ? fr.slice(art.length) : fr;
  const voy = /^[aeiouyhâàéèêîïôûœAEIOUYHÂÀÉÈÊÎÏÔÛŒ]/.test(reste);
  const milieu = /\S/.test(avant) && !/[.!?:]\s*$/.test(avant);
  const fin = (re) => avant.match(re);
  if (art) {
    const a = art.trim().toLowerCase();
    if (fin(/(^|\s)(le|la|les|l['’])\s?$/i)) return [avant, reste];                       // article déjà là
    if (fin(/(^|\s)du\s$/)) return [avant.replace(/du\s$/, ""), { le: "du ", la: "de la ", les: "des ", "l'": "de l'", "l’": "de l'" }[a] + reste];
    if (fin(/(^|\s)de\s$/)) return [avant.replace(/de\s$/, ""), { le: "du ", la: "de la ", les: "des ", "l'": "de l'", "l’": "de l'" }[a] + reste];
    if (fin(/(^|\s)au\s$/)) return [avant.replace(/au\s$/, ""), { le: "au ", la: "à la ", les: "aux ", "l'": "à l'", "l’": "à l'" }[a] + reste];
    if (fin(/(^|\s)à\s$/)) return [avant.replace(/à\s$/, ""), { le: "au ", la: "à la ", les: "aux ", "l'": "à l'", "l’": "à l'" }[a] + reste];
    if (milieu) return [avant, art.toLowerCase().replace("’", "'") + reste];
    return [avant, fr];
  }
  if (voy) {
    if (fin(/(^|\s)(le|la)\s$/i)) return [avant.replace(/(le|la)\s$/i, (x) => x[0] + "'"), fr];
    if (fin(/(^|\s)de\s$/)) return [avant.replace(/de\s$/, "d'"), fr];
  }
  return [avant, fr];
}
// tout le texte d'un morceau de page (pas les attributs)
const atDesc = (t) => t.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
const atFrHtml = (h) => (LANGUE === "fr" ? h.replace(/>([^<]+)</g, (x, t) => {
  const d = atDesc(t), f = atFr(d);
  return ">" + (f === d ? t : esc(f)) + "<";
}) : h);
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
  if ((e.k === "q" || tout) && !(qd.o || []).length && !(qd.it && !qd.g.length)) {
    const ob = atObjTexte(e.v);
    if (ob) out.push({ txt: `${L("Objectif", "Objective")} : ${typeof texteJeu === "function" ? texteJeu(ob) : atRiche(ob)}` + (a.dj && atObjDedans(a, e.v) ? atOuTag(a, "in") : ""), fait: faite, pos: [], role: "o" });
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
const AT_OBJ = ["objet", "tuer", "parler", "clic", "aller", "escorte"];
// étapes décrites par un nom et un texte (cliquer sur un objet du décor, aller à un endroit, escorter quelqu'un)
const AT_LIBRES = ["clic", "aller", "escorte"];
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
      // quête sans objectif dans les données mais dont le texte parle du donjon (Une requête apeurée) : elle s'y fait
      const objDj = e.k === "q" && lieu === "dehors" && qd && !(qd.o || []).length && atObjDedans(a, e.v);
      const ou = objDj ? "objdj" : lieu !== "dehors" ? lieu : e.lx === "autre" ? "autre" : atApresDonjon(a, p, e) ? "apres"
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
          objdj: ["Se prend dehors, se fait dans le donjon", "Picked up outside, done inside the dungeon"],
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
      ligne += `<div class="at-ou ${pris ? "pris" : ou === "objdj" ? "mixte" : ou}">${pris ? `<i class="at-pris-ic" aria-hidden="true"></i>` : ""}${L(t[0], t[1])}</div>`;
      // couleur de la carte : pré-quête (bleu) ; quête faite dans le donjon (violet)
      const objDedans = e.k === "prendre" && atEtapesObj(a, e).some((x) => atDedans(a, x) !== "dehors");
      if (e.k === "q" && ou === "avant") classe += " cat-pre";
      else if (e.k !== "rendre" && (lieu !== "dehors" || objDedans || ou === "objdj")) classe += " cat-dj";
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
  } else if (AT_LIBRES.includes(e.k)) {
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
  const num = atNumForce ? atNumForce[e.i] : atChaines(a, p)[e.i];
  const numH = num ? `<span class="at-num${num[0] === num[1] ? " der" : ""}${classe.includes("cat-pre") ? " pre" : classe.includes("cat-dj") ? " dj" : ""}" title="${num[2] ? L(`Suite ${num[2]} : étape ${num[0]} sur ${num[1]}`, `Chain ${num[2]}: step ${num[0]} of ${num[1]}`) : L(`Étape ${num[0]} sur ${num[1]} de cette suite`, `Step ${num[0]} of ${num[1]} of this chain`)}">${num[2] ? `${num[2]} ` : ""}${num[0]}/${num[1]}</span>` : "<span></span>";
  return `<div class="at-c k-${e.k}${fait ? " fait" : ""}${ici ? " ici" : ""}${classe}${k === atSel ? " choisi" : ""}" data-sel="${k}" data-i="${e.i}" style="grid-row:${rang};grid-column:${col} / span 2">`
    + (classe.includes("cat-") ? `<i class="at-cat"></i>` : "")
    + `<div class="at-c-h"><span class="at-quoi">${quoi}${e.libre ? L(" · facultatif", " · optional") : ""}</span>${fait ? `<span class="at-ok">✓</span>` : ""}</div>`
    + `<div class="at-c-t">${titre}</div>${ligne ? `<div class="at-c-l">${ligne}</div>` : ""}`
    + `<div class="at-c-b">${numH}${atLienWh(e)}</div></div>`;
}

// ------------------------------------------------------------------ carte : points, point choisi qui clignote, agrandir
// pins : [{ m, x, y, c, role }] ; focus : clé du PNJ / objet mis en avant
// Un PNJ placé sur deux cartes de zone (Magus Wordeen : Montagnes d'Alterac et Contreforts de Hautebrande) : on garde
// celle où il est le plus loin des bords. Un point collé au bord d'une carte (moins de 12 %) est montré sur la carte
// voisine où il est bien dedans (la Clé crasseuse : Hautebrande, pas le bas grisé de la carte d'Alterac). Positions
// sur la toile du monde : data/base/monde.json. AT_CARTE_FORCE : point que la carte de sa zone montre mal (l'image
// de l'archimage Modera, au bord du lac derrière Dalaran : dans la montagne sur la carte des Pins argentés)
const AT_CARTE_FORCE = { "npc:269127": 1416, "npc:268743": 1416, "obj:670427": 1424 };
const atBord = (x, y) => Math.min(x, 100 - x, y, 100 - y);
function atVersCarte(q, m2) {
  const z = MONDE.zones?.[q.m], z2 = MONDE.zones?.[m2];
  if (!z || !z2) return null;
  const wx = z.x + q.x / 100 * z.w, wy = z.y + q.y / 100 * z.h;
  return { ...q, m: m2, x: Math.round((wx - z2.x) / z2.w * 1000) / 10, y: Math.round((wy - z2.y) / z2.h * 1000) / 10 };
}
function atCartesMieux(pins) {
  const zone = (m) => MONDE.zones?.[m] && !MONDE.zones[m].ville ? MONDE.zones[m] : null;
  // un même PNJ sur plusieurs cartes de zone : la meilleure seulement
  const parC = {};
  for (const q of pins) if (q.c && zone(q.m)) (parC[q.c] ??= new Set()).add(q.m);
  const garde = {};
  for (const [c, ms] of Object.entries(parC)) if (ms.size > 1) {
    const moy = (m) => { const l = pins.filter((q) => q.c === c && q.m === m); return l.reduce((s, q) => s + atBord(q.x, q.y), 0) / l.length; };
    garde[c] = [...ms].sort((a, b) => moy(b) - moy(a))[0];
  }
  return pins.filter((q) => !garde[q.c] || q.m === garde[q.c]).map((q) => {
    const z = zone(q.m);
    if (!z) return q;
    if (AT_CARTE_FORCE[q.c] && AT_CARTE_FORCE[q.c] !== q.m) return atVersCarte(q, AT_CARTE_FORCE[q.c]) || q;
    if (atBord(q.x, q.y) >= 12) return q;
    let best = null;
    for (const m2 of Object.keys(MONDE.zones)) {
      if (+m2 === q.m || !zone(m2) || MONDE.zones[m2].c !== z.c) continue;
      const r = atVersCarte(q, +m2);
      if (r && atBord(r.x, r.y) >= 15 && (!best || atBord(r.x, r.y) > atBord(best.x, best.y))) best = r;
    }
    return best || q;
  });
}
function atCarteFoc(pins, focus, defaut) {
  pins = atCartesMieux(pins);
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
  if (AT_LIBRES.includes(x.k)) return `${esc(verbe)} ${esc(atTxt(x.nom) || "")}`;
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
  } else if (AT_LIBRES.includes(e.k)) {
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
