// Donjons et raids : cartes d'étage (dessins du jeu), boss, objectifs des quêtes de donjon, entrées sur les cartes
// de zone. Données : data/base/donjons.json (base\construire_donjons.py).
"use strict";

const CASES_DJ = { voirObjectifs: true, voirEntrees: true };
let viseQuete = null;            // quête survolée dans la liste : ses objectifs ressortent sur la carte

async function chargerDonjons() {
  D.dj = await fetch("data/base/donjons.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => null);
  if (!D.dj) return;
  for (const [u, c] of Object.entries(D.dj.cartes)) ZONE_NOM[u] = c.e && c.e !== c.n ? `${c.n} · ${c.e}` : c.n;
  // donjon de chaque carte d'instance (en donjon sans position, l'addon envoie 4096 + la carte d'instance)
  D.djParInstance = {};
  for (const [d, dj] of Object.entries(D.dj.donjons)) if (dj.map) D.djParInstance[dj.map] = +d;
  // quêtes de chaque donjon (objectifs sur l'un de ses étages)
  // et objectifs dehors (grottes devant Maraudon...) : D.djDehors[carte de zone] = quêtes de donjon qui y ont un objectif
  // (dehors : seulement sur la zone de l'entrée de son donjon)
  D.djQuetes = {};
  D.djDehors = {};
  const entreeDe = D.djEntree = {};
  for (const e of D.dj.entrees) (entreeDe[e.d] ??= new Set()).add(String(e.carte));
  for (const [q, objs] of Object.entries(D.dj.quetes)) {
    const dj = new Set();
    const rangee = D.dj.rangees?.[q];
    if (rangee) dj.add(rangee);
    for (const [cle] of objs) for (const u of Object.keys(D.dj.pos[cle] || {})) {
      if (D.dj.cartes[u]) dj.add(D.dj.cartes[u].d);
      else if (rangee && (entreeDe[rangee]?.has(u) || D.dj.ailleurs?.[q]?.includes(+u))) (D.djDehors[u] ??= new Set()).add(+q);
    }
    for (const d of dj) if (d && D.dj.donjons[d]) (D.djQuetes[d] ??= []).push(+q);
  }
  // repères de ForeverDungeonJournal : les donneurs dans le donjon deviennent des donneurs comme dehors (« ! » sur
  // l'étage) ; rendus, objets à ramasser ou à utiliser sont dessinés par coucheDonjon pour les quêtes en cours
  D.djPins = {};
  for (const p of D.dj.pinsQ || []) {
    const u = String(p.u), d = D.dj.cartes[u]?.d;
    if (!d) continue;
    for (const [id] of p.q) if (D.quetes[id] && !(D.djQuetes[d] ??= []).includes(id)) D.djQuetes[d].push(id);
    const debuts = p.q.filter(([id, ...a]) => a.includes("start") && D.quetes[id]).map(([id]) => id);
    if (debuts.length) {
      // déjà placé sur cet étage sous ce nom (donjons classiques) : on lui ajoute seulement les quêtes qui manquent
      let cle = Object.keys(D.donneurs).find((k) => D.donneurs[k].n === p.n && D.donneurs[k].pts[u]);
      if (!cle) {
        cle = `fdj:${u}:${p.n}`;
        D.donneurs[cle] ??= { n: p.n, pts: { [u]: [[p.x, p.y]] }, q: [] };
      }
      for (const id of debuts) if (!D.donneurs[cle].q.includes(id)) {
        D.donneurs[cle].q.push(id);
        (D.donneurDe[id] ??= []).push(cle);
      }
    }
    const autres = p.q.filter(([id, ...a]) => D.quetes[id] && a.some((x) => x !== "start"));
    if (autres.length) (D.djPins[u] ??= []).push({ ...p, q: autres });
  }
  for (const [id, def] of Object.entries(CASES_DJ)) {
    $(id).checked = lire("fr_" + id, def);
    $(id).onchange = () => { localStorage.setItem("fr_" + id, JSON.stringify($(id).checked)); dessiner(); };
  }
}

const etageDe = (m) => D.dj?.cartes[m] || null;
// nom d'un monstre ou d'un objet du jeu (jamais sa clé « obj:673933 »)
// nom d'un objet (objet de quête, butin) : en français quand Wowhead en a un (noms_fr.json)
const nomObjetDj = (id, en) => (LANGUE === "fr" && NOMS_FR.item?.[id]) || en || D.dj.objets[id] || D.dj.objetsB?.[id]?.[0] || "";
const nomCle = (c) => D.dj.noms[c] || (c.startsWith("obj:") ? L("objet du décor", "world object") : L("monstre", "creature"));
const premierEtage = (d) => D.dj.donjons[d].cartes[0];
const INSTANCE = 4096;
// donjon où tu es quand le jeu ne donne que le donjon, pas l'étage ni la position
const donjonSansPosition = (m) => (+m >= INSTANCE && D.dj ? D.djParInstance?.[+m - INSTANCE] || null : null);
// étage où tu es : celui envoyé par l'addon, sinon le premier étage du donjon où tu es
function etageJoueur() {
  const j = carteJoueur();
  if (etageDe(j)) return +j;
  const d = donjonSansPosition(j);
  return d ? premierEtage(d) : null;
}
function nomInstance(m) { const d = donjonSansPosition(m); return d ? D.dj.donjons[d].n : null; }

// quêtes d'un donjon pour ce personnage : { id, e, st } (st = etatQuete), sans les cachées par les options
function quetesDuDonjon(d, c) {
  const vues = [];
  for (const id of D.djQuetes?.[d] || []) {
    const e = D.quetes[id];
    if (!e) continue;
    const st = etatQuete(id, e, c);
    if (st) vues.push({ id, e, ...st });
  }
  return vues;
}

// nombre de quêtes de donjon à faire maintenant (pour la liste des zones)
function aFaireDonjon(d, c) {
  return quetesDuDonjon(d, c).filter((q) => q.statut === "ok" || q.statut === "journal").length;
}

// objectif déjà rempli d'après le journal du dernier relevé (« Shadowshard Fragment: 25/25 », quête finie) :
// plus de marque sur la carte. Progression en direct (4e ligne du code), sinon celle du dernier /reload.
function objectifFini(q, genre, objet, cle) {
  if (q.statut === "fait") return true;
  if (q.statut !== "journal") return false;
  const j = journalDirect().quests.find((e) => e.id === q.id);
  if (!j) return false;
  if (j.c) return true;
  const nom = ((genre === "butin" ? D.dj.objets[objet] : D.dj.noms[cle]) || "").toLowerCase();
  const o = nom && (j.o || []).find((o) => (o.t || "").toLowerCase().includes(nom));
  return !!(o && o.f);
}

// objet de quête lâché par presque tous les monstres (sculptures de Twisted Evils) : pas une marque par monstre,
// une ligne dans la liste. Compté sur les étages du donjon d, ou sur la carte de zone m.
const TROP_SOURCES = 8;
function sourcesParObjet(qid, d, m) {
  const nb = {};
  for (const [cle, , objet] of D.dj.quetes[qid] || []) {
    if (!objet) continue;
    const ici = Object.keys(D.dj.pos[cle] || {}).some((u) => d ? D.dj.cartes[u]?.d === d : String(u) === String(m));
    if (ici) nb[objet] = (nb[objet] || 0) + 1;
  }
  return nb;
}

// quêtes de donjon à faire qui ont un objectif sur cette carte de zone (dehors)
function quetesDehors(m, c) {
  const vues = [];
  for (const id of D.djDehors?.[m] || []) {
    const e = D.quetes[id];
    if (!e) continue;
    const st = etatQuete(id, e, c);
    if (st && (st.statut === "ok" || st.statut === "journal")) vues.push({ id, e, ...st });
  }
  return vues;
}

const RANG_ST = { journal: 0, ok: 1, bloque: 2, fait: 3 };
const etagesTxt = (dj) => dj.vide ? L("pas de carte dans le jeu", "no map in the game")
  : dj.cartes.length > 1 ? dj.cartes.length + L(" étages", " floors") : L("1 étage", "1 floor");
const QUOI = LX({ tuer: "à tuer", butin: "lâche", utiliser: "à utiliser" }, { tuer: "kill", butin: "drops", utiliser: "use" });

let marqueursDj = [];
const ZONE_MIN = 4, ZONE_RAYON = 3.2;   // zone d'objectif : dès 4 points ; rayon de chaque point en % de la largeur
function coucheDonjon(c, m, W, H, K) {
  if (!D.dj) return "";
  let svg = "";
  const place = (x, y) => `translate(${(x * W / 100).toFixed(1)},${(y * H / 100).toFixed(1)}) scale(${K})`;
  // entrées de donjon et de raid (sur les cartes de zone, et dans un donjon vers un autre : Cœur du Magma)
  if (coche("voirEntrees")) {
    for (const e of D.dj.entrees) {
      if (String(e.carte) !== String(m)) continue;
      const dj = D.dj.donjons[e.d];
      if (!dj) continue;
      const i = marqueursDj.push({ type: "entree", e, dj }) - 1;
      // quêtes de ce donjon à faire maintenant : leur nombre sur l'entrée
      const n = coche("voirObjectifs") ? aFaireDonjon(e.d, c) : 0;
      svg += `<g class="entree${n ? " a-faire" : ""}" data-dj="${i}" transform="${place(e.x, e.y)}"><circle r="15"/>${image(dj.raid ? "raid" : "donjon", 30)}`
        + (n ? `<g class="nb-quetes" transform="translate(12,-12)"><circle r="8"/><text y="3.8">${n}</text></g>` : "") + `</g>`;
    }
  }
  if (coche("voirEntrees")) {
    for (const n of D.dj.nouveaux || []) {
      if (String(n.carte) !== String(m)) continue;
      const i = marqueursDj.push({ type: "nouveau", n }) - 1;
      svg += `<g class="entree nouv" data-dj="${i}" transform="${place(n.x, n.y)}"><circle r="15"/>${image("donjon", 30)}</g>`;
    }
  }
  const etage = etageDe(m);
  // objectifs regroupés par monstre ou objet : dans un donjon, ceux des quêtes cochées dans la liste de gauche
  // (même pas prises, même faites) ; sur une carte de zone, ceux des quêtes de donjon à faire qui sont dehors
  const parCle = {};
  // dans un donjon, un objet lâché par beaucoup de monstres (Fetish of Hakkar : 17 sortes de trolls) donne une seule
  // zone sur tous ces monstres, au lieu de rien
  const enZone = new Set();
  if (coche("voirObjectifs")) {
    for (const q of etage ? quetesCochees(etage.d, c) : quetesDehors(m, c)) {
      const nb = sourcesParObjet(q.id, etage?.d, m);
      for (const [cle, genre, objet] of D.dj.quetes[q.id] || []) {
        if (!D.dj.pos[cle]?.[m]) continue;
        if (objet && nb[objet] > TROP_SOURCES) {
          if (!etage) continue;
          enZone.add(cle);
        }
        // objectif rempli : dans un donjon il reste, éteint ; dehors il part sauf si la quête est dans le journal
        const fini = objectifFini(q, genre, objet, cle);
        if (fini && !etage && q.statut !== "journal") continue;
        (parCle[cle] ??= []).push({ ...q, genre, objet, fini });
      }
    }
  }
  // état d'un groupe d'objectifs pour sa couleur : le premier pas encore rempli, sinon « fait »
  const etatDe = (qs) => qs.filter((q) => !q.fini).sort((a, b) => RANG_ST[a.statut] - RANG_ST[b.statut])[0]?.statut || "fait";
  const boss = etage ? Object.keys(D.dj.boss).filter((k) => D.dj.pos[k]?.[m]) : [];
  // monstres nombreux (plus de ZONE_MIN points) : une zone bleue par groupe de quêtes, comme les zones d'objectifs
  // du jeu, avec une seule icône au milieu, au lieu d'une tête de mort par monstre
  const zones = new Map();
  for (const [cle, qs] of Object.entries(parCle)) {
    if (cle in D.dj.boss || (D.dj.pos[cle][m].length < ZONE_MIN && !enZone.has(cle))) continue;
    const sig = qs.map((q) => q.id).sort().join(" ");
    const z = zones.get(sig) || { cles: [], qs: [], pts: [] };
    z.cles.push(cle);
    for (const q of qs) if (!z.qs.some((x) => x.id === q.id && x.objet === q.objet && x.genre === q.genre)) z.qs.push({ ...q, cle });
    z.pts.push(...D.dj.pos[cle][m]);
    zones.set(sig, z);
    delete parCle[cle];
  }
  for (const z of zones.values()) {
    const st = etatDe(z.qs);
    const i = marqueursDj.push({ type: "zone", ...z }) - 1;
    const r = (ZONE_RAYON * W / 100).toFixed(1);
    // dans un donjon, la zone prend la couleur de la quête cochée (la première si plusieurs)
    const col = z.qs.find((q) => q.col)?.col;
    svg += `<g class="zonedj${st === "journal" ? " journal" : ""}${st === "fait" && !col ? " fait" : ""}${col ? " coul" : ""}"${col ? ` style="fill:${col}"` : ""} data-dj="${i}" data-q="${z.qs.map((q) => q.id).join(" ")}">`
      + z.pts.map(([x, y, haut]) => `<circle${haut ? ' class="haut"' : ""} cx="${(x * W / 100).toFixed(1)}" cy="${(y * H / 100).toFixed(1)}" r="${r}"/>`).join("") + "</g>";
    // icône sur le point le plus proche du centre de la zone
    const cx = z.pts.reduce((s, p) => s + p[0], 0) / z.pts.length, cy = z.pts.reduce((s, p) => s + p[1], 0) / z.pts.length;
    const [ix, iy] = z.pts.reduce((a, p) => (Math.hypot(p[0] - cx, p[1] - cy) < Math.hypot(a[0] - cx, a[1] - cy) ? p : a));
    const ico = z.qs.some((q) => q.genre === "tuer") ? "obj_tuer" : "obj_butin";
    svg += `<g class="objdj${st === "fait" ? " fait" : " quete"}${st === "journal" ? " journal" : ""}${col ? " coul" : ""}" data-dj="${i}" data-q="${z.qs.map((q) => q.id).join(" ")}" transform="${place(ix, iy)}">`
      + `<circle class="halo" r="14"/>${anneau(z.qs, 14)}${image(ico, 22)}</g>`;
  }
  const cles = new Set([...boss, ...Object.keys(parCle)]);
  for (const cle of cles) {
    const qs = (parCle[cle] || []).sort((a, b) => RANG_ST[a.statut] - RANG_ST[b.statut]);
    const estBoss = cle in D.dj.boss;
    if (!estBoss && !qs.length) continue;
    const st = qs.length ? etatDe(qs) : undefined;
    const ico = estBoss ? "boss" : qs.some((q) => q.genre === "tuer") ? "obj_tuer" : "obj_butin";
    const coul = qs.some((q) => q.col);
    const cls = `objdj${estBoss ? " boss" : ""}${st === "journal" ? " journal" : ""}${st === "fait" && !coul ? " fait" : ""}`
      + `${st === "bloque" ? " bloque" : ""}${qs.length && st !== "fait" && !coul ? " quete" : ""}${coul ? " coul" : ""}`;
    const i = marqueursDj.push({ type: "objectif", cle, qs, estBoss }) - 1;
    const [genre, ident] = cle.split(":");
    const t = estBoss ? 26 : 22;
    // endroit possible (un seul de ces points à la fois) : cercle en pointillés et « ? »
    const poss = D.dj.possibles?.[cle];
    for (const [x, y, haut] of D.dj.pos[cle][m]) {
      svg += `<g class="${cls}${haut ? " haut" : ""}${poss ? " possible" : ""}"${haut ? ' data-haut="1"' : ""} data-dj="${i}" data-cle="${cle}" data-q="${qs.map((q) => q.id).join(" ")}" data-url="${lienWowhead(genre, ident)}" transform="${place(x, y)}">`
        + `<circle class="halo" r="${t / 2 + 3}"/>${poss ? `<circle class="pointille" r="${t / 2 + 6}"/>` : ""}${anneau(qs, t / 2 + 3)}${image(ico, t)}`
        + (poss ? `<g class="poss-badge" transform="translate(${t / 2},${-t / 2})"><circle r="6.5"/><text y="3.6">?</text></g>` : "") + `</g>`;
    }
  }
  // PNJ de service dans le donjon (Annora, maître des enchanteurs d'Uldaman ; marchands) : toujours montrés
  if (etage) for (const [cle, sous] of Object.entries(D.dj.services || {})) {
    for (const [x, y] of D.dj.pos[cle]?.[m] || []) {
      const i = marqueursDj.push({ type: "service", cle, sous }) - 1;
      const ico = /trainer|^master /i.test(sous) ? "formateur_metier" : /repair/i.test(sous) ? "reparation" : "marchand";
      svg += `<g class="objdj service" data-dj="${i}" data-cle="${cle}" data-url="${lienWowhead("npc", cle.split(":")[1])}" transform="${place(x, y)}">`
        + `<circle class="halo" r="14"/>${image(ico, 24)}</g>`;
    }
  }
  // repères de ForeverDungeonJournal pour les quêtes cochées : où la rendre, quoi ramasser, utiliser ou explorer
  if (etage && coche("voirObjectifs")) {
    const cochees = new Map(quetesCochees(etage.d, c).map((q) => [q.id, q]));
    for (const p of D.djPins?.[String(m)] || []) {
      const qs = p.q.filter(([id, ...a]) => cochees.has(id) && a.some((x) => x !== "start"))
        .map(([id, ...a]) => ({ ...cochees.get(id), acts: a.filter((x) => x !== "start") }));
      if (!qs.length) continue;
      const rendre = qs.every((q) => q.acts.every((a) => a === "end"));
      const i = marqueursDj.push({ type: "pin", p, qs }) - 1;
      svg += `<g class="objdj coul" data-dj="${i}" data-q="${qs.map((q) => q.id).join(" ")}" transform="${place(p.x, p.y)}">`
        + `<circle class="halo" r="14"/>${anneau(qs, 14)}${image(rendre ? "quete_rendre" : "obj_butin", 22)}</g>`;
    }
  }
  return svg;
}

// anneau aux couleurs des quêtes cochées d'un repère (une part par quête, au plus 4)
function anneau(qs, r) {
  const cols = [...new Set(qs.map((q) => q.col).filter(Boolean))].slice(0, 4);
  if (!cols.length) return "";
  const contour = `<circle class="contour" r="${r + 3.4}"/>`;
  if (cols.length === 1) return `<circle class="anneau" r="${r}" style="stroke:${cols[0]}"/>${contour}`;
  const tour = 2 * Math.PI * r, part = tour / cols.length;
  return cols.map((c, i) => `<circle class="anneau" r="${r}" style="stroke:${c}" stroke-dasharray="${part.toFixed(1)} ${(tour - part).toFixed(1)}" stroke-dashoffset="${(-i * part).toFixed(1)}"/>`).join("") + contour;
}

const ACTE = LX({ end: "à rendre ici", loot: "à ramasser", use: "à utiliser", explore: "à explorer" },
  { end: "turn in here", loot: "pick up", use: "use", explore: "explore" });

const TXT_HAUT = () => L("À l'étage du haut (balcons et passages au-dessus) : le jeu n'a qu'un dessin pour les deux étages, ces points tombent donc sur les murs du bas.",
  "On the upper level (balconies and walkways above): the game has one drawing for both levels, so these points sit on the lower walls.");
function bulleDonjon(el, k) {
  if (k.type === "zone") {
    const haut = k.pts.some((p) => p[2]);
    bulle(el, `<div class="qui">${k.cles.map((c) => esc(nomCle(c))).join(", ")}</div>`
      + (haut ? `<div class="petit">${L("Cercles en pointillés", "Dotted circles")} · ${TXT_HAUT()}</div>` : "")
      + k.qs.map((q) => {
        const t = teinte(q);
        const quoi = q.genre === "butin" ? `${QUOI.butin} ${esc(nomObjetDj(q.objet) || L("l'objet de quête", "the quest item"))}` : QUOI[q.genre];
        return `<div class="ligne ${t === "bloque" ? q.coul : t}">[${q.e.lv || "?"}] <a class="quete" href="${URL_WH}quest=${q.id}" target="_blank" rel="noopener">${esc(q.e.n)}</a> <span class="petit">· ${quoi}`
          + (q.fini ? L(" (objectif rempli)", " (objective done)") : q.statut === "journal" ? L(" (en cours)", " (in progress)") : q.statut === "bloque" ? ` (${esc(q.raison)})` : "") + `</span></div>`;
      }).join(""));
    return;
  }
  if (k.type === "service") {
    const fr = { "Master Enchanter": "Maître des enchanteurs", "Engineering Supplies": "Fournitures d'ingénierie" };
    bulle(el, `<div class="qui">${esc(nomCle(k.cle))}</div><div class="ligne">${esc(LANGUE === "fr" ? fr[k.sous] || k.sous : k.sous)}</div>`);
    return;
  }
  if (k.type === "pin") {
    bulle(el, `<div class="qui">${esc(k.p.n)}</div>`
      + k.qs.map((q) => `<div class="ligne journal">[${q.e.lv || "?"}] <a class="quete" href="${URL_WH}quest=${q.id}" target="_blank" rel="noopener">${esc(q.e.n)}</a>`
        + ` <span class="petit">· ${q.acts.map((a) => ACTE[a] || a).join(", ")}</span></div>`).join(""));
    return;
  }
  if (k.type === "nouveau") {
    bulle(el, `<div class="qui"><img class="leg" src="icones/donjon.png"> ${esc(k.n.n)}</div>`
      + `<div class="petit">${L("Donjon ajouté par Forever", "Dungeon added by Forever")} · ${k.n.x}, ${k.n.y}</div><div class="detail">${esc(k.n.detail)}</div>`);
    return;
  }
  if (k.type === "entree") {
    const n = aFaireDonjon(k.e.d, contexte());
    bulle(el, `<div class="qui"><img class="leg" src="icones/${k.dj.raid ? "raid" : "donjon"}.png"> ${esc(k.dj.n)}</div>`
      + `<div class="petit">${k.dj.raid ? "Raid" : L("Donjon", "Dungeon")}${k.dj.vide ? L(" ajouté par Forever", " added by Forever") : ""} · ${etagesTxt(k.dj)}`
      + `${n ? L(` · ${n} quête${n > 1 ? "s" : ""} à faire`, ` · ${n} quest${n > 1 ? "s" : ""} to do`) : ""}</div>`
      + (k.e.detail ? `<div class="detail">${esc(k.e.detail)}</div>` : "")
      + quetesDuDonjon(k.e.d, contexte()).filter((q) => q.statut === "ok" || q.statut === "journal")
        .sort((a, b) => RANG_ST[a.statut] - RANG_ST[b.statut] || (a.e.lv || 0) - (b.e.lv || 0))
        .map((q) => `<div class="ligne ${teinte(q)}">[${q.e.lv || "?"}] ${esc(q.e.n)}${q.statut === "journal" ? `<span class="petit">${L(" (en cours)", " (in progress)")}</span>` : ""}</div>`).join("")
      + `<div class="suite"><a href="#" data-aller="${premierEtage(k.e.d)}">${k.dj.vide ? L("Ouvrir le donjon", "Open the dungeon") : L("Ouvrir la carte du donjon", "Open the dungeon map")}</a></div>`);
    return;
  }
  const nom = nomCle(k.cle);
  const poss = D.dj.possibles?.[k.cle];
  const nbPts = Object.values(D.dj.pos[k.cle] || {}).reduce((n, p) => n + p.length, 0);
  bulle(el, `<div class="qui">${esc(nom)}${k.estBoss ? ` <span class="petit">boss</span>` : ""}</div>`
    + (el.dataset.haut ? `<div class="petit">${TXT_HAUT()}</div>` : "")
    + (poss ? `<div class="petit">${L(`Endroit possible : il apparaît à ${poss > 1 ? poss + " de" : "un seul de"} ces ${nbPts} endroits, tiré au hasard (base Classic de cmangos). Regarde à chacun.`,
      `Possible spot: it spawns at ${poss > 1 ? poss + " of" : "only one of"} these ${nbPts} places, picked at random (cmangos Classic database). Check each one.`)}</div>` : "")
    + k.qs.map((q) => {
      const t = teinte(q);
      const quoi = q.genre === "butin" ? `${QUOI.butin} ${esc(nomObjetDj(q.objet) || L("l'objet de quête", "the quest item"))}` : QUOI[q.genre];
      return `<div class="ligne ${t === "bloque" ? q.coul : t}">[${q.e.lv || "?"}] <a class="quete" href="${URL_WH}quest=${q.id}" target="_blank" rel="noopener">${esc(q.e.n)}</a> <span class="petit">· ${quoi}`
        + (q.statut === "fait" ? L(" (fait)", " (done)") : q.fini ? L(" (objectif rempli)", " (objective done)") : q.statut === "journal" ? L(" (en cours)", " (in progress)") : q.statut === "bloque" ? ` (${esc(q.raison)})` : "")
        + `</span></div>`;
    }).join(""));
}

function brancherDonjon() {
  $("couche").querySelectorAll("[data-dj]").forEach((el) => {
    const k = marqueursDj[+el.dataset.dj];
    el.onmouseenter = () => bulleDonjon(el, k);
    el.onmouseleave = cacherBulle;
    if (k.type === "entree") el.onclick = () => allerA(premierEtage(k.e.d));
  });
  marquerQuete();
}

// lien « dehors » d'une quête de donjon : la carte de la zone (mise en page de la carte d'abord), la caméra sur ses
// objectifs (ou sur le point donné : où rendre la quête)
function allerDehors(u, q, pt) {
  const pts = [];
  if (pt) pts.push(pt);
  else {
    for (const [cle] of D.dj.quetes[q] || []) pts.push(...(D.dj.pos[cle]?.[u] || []));
    for (const o of D.obj?.[q] || []) for (const a of o.z?.[u] || []) pts.push(a.c);
  }
  $("bulle").hidden = true;
  if (vue === "donjons") { changerVue("carte"); dessinerVue(true); }
  if (!pts.length) { choisirZone(+u); return; }
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const ecart = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), 6);
  // la caméra montre tous les objectifs, sans zoomer à plus de 3,2
  requestAnimationFrame(() => allerPoint(+u, (Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2, Math.min(3.2, Math.max(1, 60 / ecart))));
}
function brancherDehors(el) {
  el.querySelectorAll("[data-dehors]").forEach((a) => a.onclick = (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    allerDehors(a.dataset.dehors, +a.dataset.q, a.dataset.pt ? a.dataset.pt.split(",").map(Number) : null);
  });
}

function allerA(carte) {
  if (routerVue(carte)) { $("bulle").hidden = true; dessiner(); return; }
  zoneChoisie = +carte;
  localStorage.setItem("fr_zone", zoneChoisie);
  suivre = false; localStorage.setItem("fr_suivre", "0");
  $("bulle").hidden = true;
  dessiner();
}

// étages du donjon affiché : un bouton par étage
function dessinerEtages(m) {
  const el = $("etages");
  const etage = etageDe(m);
  const cartes = etage ? D.dj.donjons[etage.d].cartes : [];
  el.hidden = cartes.length < 2;
  if (cartes.length < 2) { el.innerHTML = ""; return; }
  // pastille : nombre de quêtes cochées qui ont quelque chose sur cet étage
  const parEtage = {};
  for (const q of quetesCochees(etage.d, contexte())) for (const u of etagesDeQuete(q.id, etage.d)) parEtage[u] = (parEtage[u] || 0) + 1;
  el.innerHTML = cartes.map((u, i) => `<button class="etage${String(u) === String(m) ? " actif" : ""}" data-u="${u}">${i + 1}. ${esc(D.dj.cartes[u].e || D.dj.cartes[u].n)}`
    + `${parEtage[u] ? `<span class="nbq" title="${L("quêtes cochées sur cet étage", "checked quests on this floor")}">${parEtage[u]}</span>` : ""}</button>`).join("");
  el.querySelectorAll("button").forEach((b) => b.onclick = () => allerA(b.dataset.u));
}

// liste « Quêtes de ce donjon » : où les prendre, et leurs objectifs survolables
function listeDonjon(c, m) {
  const etage = etageDe(m);
  if (!etage) return "";
  const qs = quetesDuDonjon(etage.d, c).sort((a, b) => (RANG_ST[a.statut] - RANG_ST[b.statut]) || (a.e.lv - b.e.lv));
  if (!qs.length) return `<div class="vide">${L("Aucune quête de ce donjon avec ces options.", "No quests for this dungeon with these options.")}</div>`;
  return `<div class="petit sous-titre">${L("Quêtes de ce donjon", "Quests for this dungeon")} (${qs.filter((q) => q.statut === "ok" || q.statut === "journal").length} ${L("à faire) :", "to do)")}</div>`
    + qs.map((q) => {
      const t = teinte(q);
      const cle = (D.donneurDe[q.id] || [])[0];
      const g = cle && D.donneurs[cle];
      const zone = g ? Object.keys(g.pts)[0] : null;
      const ou = g ? `${esc(g.n)} · ${esc(ZONE_NOM[zone] || "")} ${g.pts[zone][0].join(", ")}` : (q.e.obj ? L("lancée par un objet", "started by an item") : L("donneur inconnu", "unknown quest giver"));
      const ici = new Set(), dehors = new Set();
      for (const [k, genre, objet] of D.dj.quetes[q.id] || []) {
        if (objectifFini(q, genre, objet, k)) continue;
        for (const u of Object.keys(D.dj.pos[k] || {})) {
          if (D.dj.cartes[u]?.d === etage.d) ici.add(u);
          else if (D.djEntree[etage.d]?.has(u) || D.dj.ailleurs?.[q.id]?.includes(+u)) dehors.add(u);
        }
      }
      const autres = [...ici].filter((u) => String(u) !== String(m)).map((u) => D.dj.cartes[u].e || D.dj.cartes[u].n);
      const nb = sourcesParObjet(q.id, etage.d, m);
      const partout = Object.keys(nb).filter((o) => nb[o] > TROP_SOURCES && !objectifFini(q, "butin", +o, null))
        .map((o) => `${esc(nomObjetDj(o) || L("objet", "item"))}${L(" : sur presque tous les monstres du donjon", ", from almost every monster in the dungeon")}`);
      const ext = [...dehors].map((u) => `<a href="#" data-aller="${u}">${esc(ZONE_NOM[u] || "dehors")}</a>`);
      return `<div class="q qdj" data-q="${q.id}" data-zone="${zone || ""}"><span class="lv ${t === "bloque" ? q.coul : t}">${q.e.lv || "?"}</span>`
        + `<span class="nom ${t === "bloque" ? q.coul : t}">${esc(q.e.n)}${tags(q)} <a class="wh-fleche" href="${lienWowhead("quest", q.id)}" target="_blank" rel="noopener" title="${L("Voir sur Wowhead", "View on Wowhead")}">↗</a></span>`
        + `<span class="det">${L("à prendre :", "pick up at")} ${ou}${autres.length ? ` · ${L("objectifs aussi :", "also")} ${esc(autres.join(", "))}` : ""}`
        + `${ext.length ? ` · objectifs dehors, devant l'entrée : ${ext.join(", ")}` : ""}`
        + `${partout.length ? ` · ${partout.join(" · ")}` : ""}</span></div>`;
    }).join("");
}

function brancherListeDonjon() {
  $("liste").querySelectorAll(".qdj").forEach((el) => {
    el.onmouseenter = () => { viseQuete = el.dataset.q; marquerQuete(); };
    el.onmouseleave = () => { viseQuete = null; marquerQuete(); };
    el.onclick = (ev) => {
      const a = ev.target.closest("[data-aller]");
      if (a) { ev.preventDefault(); allerA(a.dataset.aller); return; }
      if (ev.target.closest(".wh-fleche")) return;       // la flèche ouvre Wowhead
      // clic sur la quête : la carte va sur ses objectifs (l'étage du donjon), sinon à son donneur, qui clignote
      const d0 = etageDe(carteVue())?.d;
      const ets = d0 ? etagesDeQuete(+el.dataset.q, d0) : [];
      if (ets.length) allerA(ets[0]); else allerAuDonneur(+el.dataset.q);
    };
  });
}

function marquerQuete() {
  $("couche").classList.toggle("dj-vise", !!viseQuete && vue === "donjons");
  document.querySelectorAll("#couche .objdj").forEach((el) => {
    el.classList.toggle("vise", !!viseQuete && el.dataset.q.split(" ").includes(viseQuete));
  });
}

// ================================================================== vue « Donjons » (plein écran)
// À gauche la liste des donjons et des raids, au centre la carte de l'étage, à droite les quêtes du donjon
// (en cours avec leur progression, à prendre, pas encore prenables, faites) et le butin de chaque boss.
let djEtage = +localStorage.getItem("fr_djEtage") || 0;  // étage choisi dans la vue Donjons
let djSuivre = true;                // la vue suit le donjon où tu es
let djAuto = null, vueAvantDj = null;  // donjon où la vue a basculé toute seule, et la vue d'avant
let djRares = lire("fr_djRares", false);  // butin : montrer aussi les objets à moins de 1 %
const djPlies = new Set(lire("fr_djPlies", ["bloque", "fait"]));  // sections et boss repliés
let htmlListeDj = "", htmlPanneauDj = "";

function changerVue(v) { vue = v; localStorage.setItem("fr_vue", v); }
function poserEtage(u) {
  if (+u !== djEtage) VUE.m = null;   // autre étage : la carte repart en vue d'ensemble
  djEtage = +u; localStorage.setItem("fr_djEtage", djEtage);
  djSuivre = false;
}
// un étage de donjon s'ouvre dans la vue Donjons (vrai : rien d'autre à faire), une carte de zone dans la vue Carte
function routerVue(z) {
  if (!D.dj) return false;
  if (etageDe(z)) { poserEtage(z); if (vue !== "donjons") changerVue("donjons"); return true; }
  if (vue === "donjons") changerVue("carte");
  return false;
}
function carteDonjonVue() {
  const j = etageJoueur();
  if (djSuivre && j) return j;
  if (etageDe(djEtage)) return djEtage;
  return premierEtage(donjonsTries()[0][0]);
}

// tu entres dans un donjon : la vue Donjons s'ouvre sur ton étage ; tu en sors : la vue d'avant revient
function detecterDonjon() {
  if (!D.dj || !frais()) return;
  const et = etageDe(etageJoueur());
  if (et) {
    if (djAuto !== et.d) {
      djAuto = et.d; djSuivre = true;
      if (typeof atFermerRappel === "function") atFermerRappel();
      if (vue !== "donjons") { vueAvantDj = vue; changerVue("donjons"); }
    }
  } else if (djAuto != null) {
    // en sortant : rappel de ce qui reste à faire dedans pour l'onglet Accès
    if (typeof atRappelSortie === "function") atRappelSortie(djAuto);
    djAuto = null;
    if (vue === "donjons" && vueAvantDj) changerVue(vueAvantDj);
    vueAvantDj = null;
  }
}

// niveaux des quêtes d'un donjon (à défaut d'autre chose, ils disent pour quel niveau il est fait)
function niveauxDonjon(d) {
  const lv = (D.djQuetes?.[d] || []).map((q) => D.quetes[q]?.lv).filter((v) => v > 0).sort((a, b) => a - b);
  // sans quête : un raid est toujours de niveau 60
  if (!lv.length) return D.dj.donjons[d]?.raid ? [60, 60] : null;
  // sans les quêtes isolées très loin du gros des quêtes (Rite of Vision niveau 7, remises de niveau 60)
  const mil = lv[Math.floor(lv.length / 2)];
  const gardes = lv.filter((v) => Math.abs(v - mil) <= 10);
  return [gardes[0], gardes[gardes.length - 1]];
}
function donjonsTries() {
  return Object.entries(D.dj.donjons).sort((a, b) => (a[1].raid - b[1].raid)
    || ((niveauxDonjon(+a[0])?.[0] ?? 99) - (niveauxDonjon(+b[0])?.[0] ?? 99)) || a[1].n.localeCompare(b[1].n));
}

const QUALITE = ["q0", "q1", "q2", "q3", "q4", "q5"];
const EMPLACEMENT = LE({ 1: "Head", 2: "Neck", 3: "Shoulder", 4: "Shirt", 5: "Chest", 6: "Waist", 7: "Legs", 8: "Feet",
  9: "Wrist", 10: "Hands", 11: "Finger", 12: "Trinket", 13: "One-hand", 14: "Shield", 15: "Ranged", 16: "Back",
  17: "Two-hand", 18: "Bag", 19: "Tabard", 20: "Chest", 21: "Main hand", 22: "Off hand", 23: "Held in off-hand",
  24: "Ammo", 25: "Thrown", 26: "Ranged", 28: "Relic" }, { 1: "Tête", 2: "Cou", 3: "Épaules", 4: "Chemise", 5: "Torse", 6: "Taille", 7: "Jambes", 8: "Pieds",
  9: "Poignets", 10: "Mains", 11: "Doigt", 12: "Bijou", 13: "Une main", 14: "Bouclier", 15: "Arc", 16: "Dos",
  17: "Deux mains", 18: "Sac", 19: "Tabard", 20: "Torse", 21: "Main droite", 22: "Main gauche", 23: "Main gauche",
  24: "Munitions", 25: "Jet", 26: "Distance", 28: "Relique" });
const ARMURE = LE({ 1: "Cloth", 2: "Leather", 3: "Mail", 4: "Plate" }, { 1: "Tissu", 2: "Cuir", 3: "Mailles", 4: "Plaques" });
const ARME = LE({ 0: "Axe", 1: "Axe", 2: "Bow", 3: "Gun", 4: "Mace", 5: "Mace", 6: "Polearm", 7: "Sword", 8: "Sword",
  10: "Staff", 13: "Fist weapon", 15: "Dagger", 16: "Thrown", 18: "Crossbow", 19: "Wand", 20: "Fishing pole" }, { 0: "Hache", 1: "Hache", 2: "Arc", 3: "Fusil", 4: "Masse", 5: "Masse", 6: "Arme d'hast", 7: "Épée", 8: "Épée",
  10: "Bâton", 13: "Pugilat", 15: "Dague", 16: "Armes de jet", 18: "Arbalète", 19: "Baguette", 20: "Canne à pêche" });
const CLASSE_OBJ = LE({ 0: "Consumable", 1: "Bag", 5: "Reagent", 7: "Trade goods", 9: "Recipe", 12: "Quest", 15: "Miscellaneous" }, { 0: "Consommable", 1: "Sac", 5: "Composant", 7: "Artisanat", 9: "Recette", 12: "Quête", 15: "Divers" });
function genreObjet(o) {
  const [, , , , cl, sc, inv] = o;
  if (cl === 4) return [ARMURE[sc], EMPLACEMENT[inv]].filter(Boolean).join(" · ") || L("Armure", "Armor");
  if (cl === 2) return [ARME[sc], EMPLACEMENT[inv]].filter(Boolean).join(" · ") || L("Arme", "Weapon");
  return CLASSE_OBJ[cl] || "";
}
const pct = (c) => c == null ? "" : c >= 1000 ? Math.round(c / 100) + " %" : (c / 100).toFixed(c >= 100 ? 1 : 2).replace(".", L(",", ".")) + " %";

// objectifs d'une quête du journal : « Shadowshard Fragment » 12 sur 25
function objectifsJournal(id) {
  const j = journalDirect().quests.find((e) => e.id === id);
  if (!j) return [];
  return (j.o || []).filter(Boolean).map((o, i) => {
    // « 3/10 Shadowshard Fragment » (journal du jeu) ou « Shadowshard Fragment: 3/10 »
    const a = /^\s*(\d+)\s*\/\s*(\d+)\s+(.*)$/.exec(o.t || ""), b = /^(.*?):?\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(o.t || "");
    const [nn, rr, tt] = a ? [+a[1], +a[2], a[3]] : b ? [+b[2], +b[3], b[1]] : [o.f ? 1 : 0, 1, o.t];
    const n = o.n ?? nn, r = o.r ?? rr;
    return { t: tt || `${L("Objectif", "Objective")} ${i + 1}`, vide: !tt, n, r, f: !!o.f || n >= r };
  });
}

// qui lâche chaque objet de quête dans ce donjon : [{ nom de l'objet, qui : [noms, boss d'abord] }]
function sourcesObjets(qid, d) {
  const parObjet = new Map();
  for (const [cle, genre, objet] of D.dj.quetes[qid] || []) {
    if (genre !== "butin" || !objet) continue;
    const ici = Object.keys(D.dj.pos[cle] || {}).some((u) => D.dj.cartes[u]?.d === d);
    const s = parObjet.get(objet) || { nom: nomObjetDj(objet), qui: [], ici: [] };
    (ici ? s.ici : s.qui).push(cle);
    parObjet.set(objet, s);
  }
  return [...parObjet.values()].map((s) => {
    const cles = (s.ici.length ? s.ici : s.qui).sort((a, b) => (b in D.dj.boss) - (a in D.dj.boss));
    return { nom: s.nom, qui: cles.map((c) => (nomCle(c)) + (c in D.dj.boss ? " (boss)" : "")) };
  });
}
function texteSources(s) {
  const qui = s.qui.length > 4 ? s.qui.slice(0, 3).join(", ") + L(` et ${s.qui.length - 3} autres (zone bleue sur la carte)`, ` and ${s.qui.length - 3} more (blue area on the map)`) : s.qui.join(", ");
  return qui ? L("lâché par ", "dropped by ") + esc(qui) : "";
}

function butinBoss(cle, d) {
  // raid pas encore ouvert : le butin des données est celui de Classic, pas forcément celui de Forever
  const tout = D.dj.donjons[d]?.venir ? [] : D.dj.butin?.[cle] || [];
  const vus = tout.filter(([it, ch]) => djRares || ch == null || ch >= 100 || D.dj.objetsB[it]?.[4] === 12);
  const caches = tout.length - vus.length;
  const etages = Object.keys(D.dj.pos[cle] || {}).filter((u) => D.dj.cartes[u]?.d === d);
  const plie = djPlies.has(cle);
  const nom = nomCle(cle);
  const [genre, ident] = cle.split(":");
  let h = `<div class="boss-b${plie ? " plie" : ""}" data-boss="${cle}"><div class="boss-t" data-plier="${cle}">`
    + `<img src="icones/boss.png" alt=""><span class="bn">${esc(nom)}</span>`
    + (D.dj.donjons[d].cartes.length > 1 && etages[0] ? `<a href="#" class="puce" data-aller="${etages[0]}">${esc(D.dj.cartes[etages[0]].e || "")}</a>` : "")
    + `<span class="petit">${tout.length ? vus.length + L(" objet", " item") + (vus.length > 1 ? "s" : "") : L("butin inconnu", "loot unknown")}</span>`
    + (genre === "enc" ? "" : `<a class="wh-fleche" href="${lienWowhead(genre, ident)}" target="_blank" rel="noopener" title="${L("Voir sur Wowhead", "View on Wowhead")}">↗</a>`) + `</div>`;
  if (!plie && vus.length) {
    h += `<div class="objets">` + vus.map(([it, ch]) => {
      const o = D.dj.objetsB[it] || [L("objet ", "item ") + it, 1, 0, 0, 0, 0, 0, 0];
      return `<a class="objet" href="${lienWowhead("item", it)}" target="_blank" rel="noopener">`
        + `<img class="ico ${QUALITE[o[1] ?? 1]}" src="icones/objets/${o[7]}.png" alt="" onerror="this.style.visibility='hidden'">`
        + `<span class="on ${QUALITE[o[1] ?? 1]}">${esc(nomObjetDj(it, o[0]))}</span>`
        + `<span class="og">${esc(genreObjet(o))}${o[2] > 1 ? ` · ${L("niv.", "lvl")} ${o[2]}` : ""}</span>`
        + `<span class="oc">${pct(ch)}</span></a>`;
    }).join("") + `</div>`;
  }
  if (!plie && caches) h += `<div class="petit rares">+ ${L(`${caches} objet${caches > 1 ? "s" : ""} rare${caches > 1 ? "s" : ""} (moins de 1 %)`, `${caches} rare item${caches > 1 ? "s" : ""} (under 1%)`)}</div>`;
  return h + `</div>`;
}

// ------------------------------------------------------------------ quêtes à cocher (colonne de gauche)
// Chaque quête du donjon se coche : ses objectifs (monstres, objets, zones où tombe l'objet, repères) s'affichent
// sur la carte, dans sa couleur, qu'elle soit prise ou non. Les quêtes de classe sont à part, plus bas.
const PALETTE = ["#ffd23f", "#4dd0ff", "#ff6b9d", "#7dff6b", "#ff9f40", "#b98cff", "#3fffd2", "#ff5a5a", "#d4ff3f", "#ffffff"];
const CLASSES = [[1, "WARRIOR", "Warrior", "#C69B6D"], [2, "PALADIN", "Paladin", "#F48CBA"], [4, "HUNTER", "Hunter", "#AAD372"],
  [8, "ROGUE", "Rogue", "#FFF468"], [16, "PRIEST", "Priest", "#FFFFFF"], [64, "SHAMAN", "Shaman", "#0070DD"],
  [128, "MAGE", "Mage", "#3FC7EB"], [256, "WARLOCK", "Warlock", "#8788EE"], [1024, "DRUID", "Druid", "#FF7C0A"]];
const TOUTES_CLASSES = CLASSES.reduce((s, c) => s | c[0], 0);
let djCoches = lire("fr_djCoches", {});           // {donjon: [quêtes cochées, dans l'ordre où elles l'ont été]}
let djClassesOuvert = lire("fr_djClasses", false); // menu des quêtes de classe déplié

const estClasse = (e) => !!e.classes && (e.classes & TOUTES_CLASSES) !== TOUTES_CLASSES;
function autreFaction(e, c) {
  if (c.horde == null) return false;
  return (e.side === 1 && c.horde) || (e.side === 2 && !c.horde)
    || (e.side == null && !!e.races && !!c.raceBit && ((e.races % 4294967296) & c.raceBit) === 0);
}
// quêtes d'un donjon pour la liste : de ta faction (toutes sans personnage), prises ou non, faites ou non
function listesDonjon(d, c) {
  const tous = [...new Set(D.djQuetes?.[d] || [])].filter((id) => D.quetes[id] && !D.quetes[id].hors && !autreFaction(D.quetes[id], c));
  // variantes d'une même quête qui s'excluent (The Sparklematic 5200! : une par machine, à Gnomeregan, Hurlevent et
  // Forgefer) : une seule ligne, celle que tu as prise ou faite, sinon celle qui se prend dans ce donjon
  const rang = (id) => (c.journal.has(id) || (c.s && c.faites.has(id))) ? 0
    : (D.donneurDe[id] || []).some((k) => Object.keys(D.donneurs[k]?.pts || {}).some((u) => D.dj.cartes[u]?.d === d)) ? 1 : 2;
  const ids = [];
  for (const id of tous) {
    const e = D.quetes[id];
    const i = ids.findIndex((o) => D.quetes[o].n === e.n && ((e.excl || []).includes(o) || (D.quetes[o].excl || []).includes(id)));
    if (i < 0) ids.push(id);
    else if (rang(id) < rang(ids[i])) ids[i] = id;
  }
  const tri = (a, b) => ((D.quetes[a].lv || 0) - (D.quetes[b].lv || 0)) || D.quetes[a].n.localeCompare(D.quetes[b].n) || ordreChaine(a) - ordreChaine(b);
  return { normales: ids.filter((id) => !estClasse(D.quetes[id])).sort(tri), classe: ids.filter((id) => estClasse(D.quetes[id])).sort(tri) };
}
// place d'une quête dans sa suite (quêtes précédentes) : « Unending Torment » a deux étapes au même nom
function ordreChaine(id) {
  let n = 0, q = id;
  const vus = new Set();
  while ((q = D.quetes[q]?.pre?.[0]) && !vus.has(q) && n < 30) { vus.add(q); n++; }
  return n;
}
// « étape 1/2 » quand plusieurs quêtes de la liste ont le même nom
function etapeMemeNom(id, liste) {
  const memes = liste.filter((o) => D.quetes[o].n === D.quetes[id].n);
  if (memes.length < 2) return "";
  memes.sort((a, b) => ordreChaine(a) - ordreChaine(b));
  return `${L("étape", "step")} ${memes.indexOf(id) + 1}/${memes.length}`;
}
// objectifs d'une quête prise dans le donjon mais à faire ailleurs (Vorrel's Revenge : l'alliance est sur Nancy
// Vishas, au bord du lac Lordamere) : les zones de la carte où ils sont (objectifs.json) et où rendre la quête
function ailleursQuete(id) {
  const zones = new Map();
  for (const o of D.obj?.[id] || []) {
    for (const u of Object.keys(o.z || {})) {
      const z = zones.get(u) || new Set();
      z.add(o.src?.length ? `${o.n} (${o.src.slice(0, 2).join(", ")})` : o.n);
      zones.set(u, z);
    }
  }
  const rendus = (D.rendusDe?.[id] || []).map((k) => D.rendus[k]).filter(Boolean)
    .map((r) => ({ n: r.n, us: Object.keys(r.pts || {}), pts: r.pts }));
  return { zones: [...zones].map(([u, ns]) => ({ u, ns: [...ns] })), rendus };
}
function etatSimple(id, c) {
  const e = D.quetes[id];
  const statut = c.s && c.faites.has(id) ? "fait" : c.journal.has(id) ? "journal" : "ok";
  return { id, e, statut, coul: couleur(e.lv || e.req || c.pl, c.pl) };
}
// quêtes cochées de ce donjon, chacune avec sa couleur (dans l'ordre où elles ont été cochées)
function quetesCochees(d, c) {
  const { normales, classe } = listesDonjon(d, c);
  const ok = new Set([...normales, ...classe]);
  return (djCoches[d] || []).filter((id) => ok.has(id)).map((id, i) => ({ ...etatSimple(id, c), col: PALETTE[i % PALETTE.length] }));
}
function cocher(d, ids, on) {
  const l = (djCoches[d] || []).filter((x) => !ids.includes(x));
  djCoches[d] = on ? [...l, ...ids] : l;
  localStorage.setItem("fr_djCoches", JSON.stringify(djCoches));
  dessiner();
}
// étages de ce donjon où la quête a un objectif ou un repère (dans l'ordre des étages)
function etagesDeQuete(id, d) {
  const us = new Set();
  for (const [cle] of D.dj.quetes[id] || []) for (const u of Object.keys(D.dj.pos[cle] || {})) if (D.dj.cartes[u]?.d === d) us.add(+u);
  for (const [u, pins] of Object.entries(D.djPins || {})) {
    if (D.dj.cartes[u]?.d !== d) continue;
    if (pins.some((p) => p.q.some(([q, ...a]) => q === id && a.some((x) => x !== "start")))) us.add(+u);
  }
  const ordre = D.dj.donjons[d].cartes;
  return [...us].sort((a, b) => ordre.indexOf(a) - ordre.indexOf(b));
}
// cartes de zone (devant l'entrée) où la quête a des objectifs dehors
function dehorsDeQuete(id, d) {
  const us = new Set();
  for (const [cle] of D.dj.quetes[id] || []) for (const u of Object.keys(D.dj.pos[cle] || {})) if (!D.dj.cartes[u] && (D.djEntree[d]?.has(u) || D.dj.ailleurs?.[id]?.includes(+u))) us.add(u);
  return [...us];
}
const nomEtage = (u, d) => {
  const i = D.dj.donjons[d].cartes.indexOf(+u);
  const n = D.dj.cartes[u].e || D.dj.cartes[u].n;
  return `${L("Étage", "Floor")} ${i + 1}${n ? " · " + n : ""}`;
};

// ce que demande la quête, en court : « Eye of Mugg : Overlord Mugg (boss) », « à tuer : ... »
function resumeObjectifs(id, d) {
  const out = [];
  for (const s0 of sourcesObjets(id, d)) {
    // objet ramassé sur un objet du décor du même nom (Blisterweed) : pas « Blisterweed : Blisterweed »
    const s = { ...s0, qui: [...new Set(s0.qui.filter((n) => n !== s0.nom))] };
    if (s.nom) out.push(`${esc(s.nom)}${s.qui.length ? " : " + esc(s.qui.length > 3 ? s.qui.slice(0, 2).join(", ") + L(` et ${s.qui.length - 2} autres`, ` and ${s.qui.length - 2} more`) : s.qui.join(", ")) : ""}`);
  }
  const parGenre = { tuer: [], utiliser: [] };
  for (const [cle, genre] of D.dj.quetes[id] || []) {
    if (!(genre in parGenre)) continue;
    if (!Object.keys(D.dj.pos[cle] || {}).some((u) => D.dj.cartes[u]?.d === d)) continue;
    const n = (nomCle(cle)) + (cle in D.dj.boss ? " (boss)" : "");
    if (!parGenre[genre].includes(n)) parGenre[genre].push(n);
  }
  if (parGenre.tuer.length) out.push(`${QUOI.tuer} : ${esc(parGenre.tuer.join(", "))}`);
  if (parGenre.utiliser.length) out.push(`${QUOI.utiliser} : ${esc(parGenre.utiliser.join(", "))}`);
  return out;
}

function sansPosition(id, d) {
  const noms = new Set();
  for (const [cle] of D.dj.quetes[id] || []) if (!D.dj.pos[cle]) noms.add(nomCle(cle));
  return [...noms].join(", ");
}
function ligneCoche(id, d, c, m, coches, couleurNom, liste = []) {
  const q = etatSimple(id, c);
  const etape = etapeMemeNom(id, liste);
  const i = coches.indexOf(id);
  const on = i >= 0;
  const t = teinte(q);
  const st = q.statut === "fait" ? `<span class="st fait" title="${L("déjà faite", "already done")}">✓</span>`
    : q.statut === "journal" ? `<span class="st journal" title="${L("dans ton journal", "in your quest log")}">●</span>` : "";
  let h = `<div class="djq${on ? " on" : ""}${q.statut === "fait" ? " faite" : ""}" data-q="${id}">`
    + `<label class="djq-l" title="${esc(q.e.n)}"><input type="checkbox" data-coche="${id}"${on ? " checked" : ""}>`
    + `<span class="sw"${on ? ` style="background:${PALETTE[i % PALETTE.length]}"` : ""}></span>`
    + `<span class="lv ${t}">${q.e.lv || "?"}</span>`
    + `<span class="nom"${couleurNom ? ` style="color:${couleurNom}"` : ""}>${esc(q.e.n)}${etape ? ` <span class="petit">· ${etape}</span>` : ""}</span>${st}</label>`
    + `<a class="wh-fleche" href="${lienWowhead("quest", id)}" target="_blank" rel="noopener" title="${L("Voir sur Wowhead", "View on Wowhead")}">↗</a></div>`;
  if (!on) return h;
  // quête cochée : sur quels étages, et quoi y faire
  const etages = etagesDeQuete(id, d), dehors = dehorsDeQuete(id, d);
  const multi = D.dj.donjons[d].cartes.length > 1;
  const puces = [...(multi ? etages.map((u) => `<a href="#" class="puce${String(u) === String(m) ? " ici" : ""}" data-aller="${u}">${esc(nomEtage(u, d))}</a>`) : []),
    ...dehors.map((u) => `<a href="#" class="puce dehors" data-dehors="${u}" data-q="${id}">${L("dehors", "outside")} · ${esc(ZONE_NOM[u] || "")}</a>`)];
  const quoi = resumeObjectifs(id, d);
  const tx = D.dj.textes?.[id];
  h += `<div class="djq-d">`;
  if (puces.length) h += `<div class="puces">${puces.join("")}</div>`;
  if (quoi.length) h += quoi.map((x) => `<div>${x}</div>`).join("");
  if (!etages.length && !dehors.length) {
    const ail = ailleursQuete(id);
    if (ail.zones.length) {
      h += `<div class="sans">${L("Objectifs hors du donjon :", "Objectives outside the dungeon:")}</div>`
        + ail.zones.map((z) => `<div>${esc(z.ns.join(", "))} · <a href="#" class="puce dehors" data-dehors="${z.u}" data-q="${id}">${esc(ZONE_NOM[z.u] || "")}</a></div>`).join("");
    } else if (!sansPosition(id, d)) {
      h += `<div class="sans">${L("Rien de placé sur la carte pour cette quête.", "Nothing placed on the map for this quest.")}</div>`;
    }
    if (tx?.src) h += tx.src.map((s) => `<div>${esc(noteFr(s))}</div>`).join("");
    else if (tx?.o || QUETES_FR[id]?.[1]) h += `<div>${esc(objectifFr(id, tx?.o))}</div>`;
    if (ail.rendus.length) h += `<div>${L("À rendre :", "Turn in:")} ` + ail.rendus.map((r) => `${esc(r.n)}${r.us.map((u) => ` · <a href="#" class="puce dehors" data-dehors="${u}" data-q="${id}" data-pt="${r.pts[u][0].join(",")}">${esc(ZONE_NOM[u] || "")}</a>`).join("")}`).join(", ") + `</div>`;
  }
  const sp = sansPosition(id, d);
  if (sp) h += `<div class="sans">${L("Sans position connue (ni le serveur, ni ForeverDB, ni Wowhead) :", "No known position (not in the server data, ForeverDB or Wowhead):")} ${esc(sp)}</div>`;
  if (tx?.note && (etages.length || dehors.length)) h += `<div class="note">${esc(noteFr(tx.note))}</div>`;
  const conseil = CONSEILS_DJ[id];
  if (conseil) h += `<div class="note conseil"><b>${L("Commentaires Wowhead", "Wowhead comments")}</b> · ${esc(L(...conseil))}</div>`;
  return h + `</div>`;
}

function dessinerDonjonsVue() {
  if (!D.dj) return;
  const c = contexte();
  const m = carteVue();
  const et = etageDe(m);
  const d = et?.d;
  const ici = etageDe(etageJoueur())?.d;
  // colonne de gauche : choix du donjon, ses quêtes à cocher, puis les quêtes de classe
  let opts = "", raid = null;
  for (const [id, dj] of donjonsTries()) {
    if (dj.raid !== raid) { if (raid !== null) opts += "</optgroup>"; raid = dj.raid; opts += `<optgroup label="${raid ? "Raids" : L("Donjons", "Dungeons")}">`; }
    const lv = niveauxDonjon(+id);
    opts += `<option value="${id}"${+id === d ? " selected" : ""}>${esc(dj.n)}${lv ? ` (${lv[0] === lv[1] ? lv[0] : lv[0] + "-" + lv[1]})` : ""}${+id === ici ? L(" · tu es ici", " · you are here") : ""}</option>`;
  }
  opts += "</optgroup>";
  let h = `<select id="djChoix" class="dj-choix">${opts}</select>`;
  if (d) {
    const { normales, classe } = listesDonjon(d, c);
    const coches = djCoches[d] || [];
    const nbOn = normales.filter((q) => coches.includes(q)).length;
    h += `<div class="djq-t"><span>${L("Quêtes", "Quests")} <span class="petit">(${normales.length})</span></span>`
      + `<span class="djq-b"><button data-tout="n">${L("tout", "all")}</button><button data-rien="n"${nbOn ? "" : " disabled"}>${L("aucune", "none")}</button></span></div>`;
    h += normales.length ? normales.map((id) => ligneCoche(id, d, c, m, coches, null, normales)).join("")
      : `<div class="vide">${L("Aucune quête connue pour ce donjon.", "No known quests for this dungeon.")}</div>`;
    if (classe.length) {
      // les quêtes de classe, par classe (la tienne d'abord), dans un menu déroulant
      const miens = CLASSES.filter((k) => k[0] === c.classeBit);
      const groupes = [...miens, ...CLASSES.filter((k) => k[0] !== c.classeBit)]
        .map((k) => [k, classe.filter((id) => D.quetes[id].classes & k[0])]).filter(([, ids]) => ids.length);
      const nbClasseOn = classe.filter((q) => coches.includes(q)).length;
      h += `<details class="djcl"${djClassesOuvert ? " open" : ""}><summary>${L("Quêtes de classe", "Class quests")} <span class="petit">(${classe.length}${nbClasseOn ? L(`, ${nbClasseOn} cochée${nbClasseOn > 1 ? "s" : ""}`, `, ${nbClasseOn} checked`) : ""})</span></summary>`
        + groupes.map(([[, , nom, col], ids]) => `<div class="djcl-g" style="--cl:${col}"><div class="djcl-n">${nom}</div>`
          + ids.map((id) => ligneCoche(id, d, c, m, coches, col, ids)).join("") + `</div>`).join("")
        + `</details>`;
    }
  }
  if (h !== htmlListeDj) {
    htmlListeDj = h;
    const el = $("djListe");
    const haut = el.scrollTop;
    el.innerHTML = h;
    el.scrollTop = haut;
    $("djChoix").onchange = (ev) => {
      const dd = +ev.target.value;
      if (dd === ici) { djSuivre = true; VUE.m = null; dessiner(); } else allerA(premierEtage(dd));
    };
    // cocher une quête à la main : la carte passe sur l'étage où sont ses objectifs (s'ils ne sont pas sur celui-ci)
    el.querySelectorAll("[data-coche]").forEach((i) => i.onchange = () => {
      const id = +i.dataset.coche;
      const ets = i.checked ? etagesDeQuete(id, d) : [];
      if (ets.length && !ets.some((u) => String(u) === String(m))) { poserEtage(ets[0]); VUE.m = null; }
      cocher(d, [id], i.checked);
    });
    el.querySelector("[data-tout]")?.addEventListener("click", () => cocher(d, listesDonjon(d, contexte()).normales, true));
    el.querySelector("[data-rien]")?.addEventListener("click", () => cocher(d, listesDonjon(d, contexte()).normales, false));
    el.querySelector(".djcl")?.addEventListener("toggle", (ev) => { djClassesOuvert = ev.target.open; localStorage.setItem("fr_djClasses", JSON.stringify(djClassesOuvert)); });
    el.querySelectorAll("[data-aller]").forEach((a) => a.onclick = (ev) => { ev.preventDefault(); allerA(a.dataset.aller); });
    brancherDehors(el);
    el.querySelectorAll(".djq").forEach((q) => {
      q.onmouseenter = () => { viseQuete = q.dataset.q; marquerQuete(); };
      q.onmouseleave = () => { viseQuete = null; marquerQuete(); };
    });
  }
  if (!d) { $("djPanneau").innerHTML = ""; htmlPanneauDj = ""; return; }
  // panneau de droite : en-tête et butin des boss
  const dj = D.dj.donjons[d];
  const lv = niveauxDonjon(d);
  const etageBoss = (k) => Math.min(...Object.keys(D.dj.pos[k] || {}).map((u) => dj.cartes.indexOf(+u)).filter((i) => i >= 0), 99);
  const bosses = (D.dj.ordreBoss?.[d] || Object.keys(D.dj.boss).filter((k) => D.dj.boss[k] === d))
    .map((k, i) => [k, etageBoss(k), i]).sort((a, b) => (a[1] - b[1]) || (a[2] - b[2])).map((e) => e[0]);
  let p = `<div class="dj-tete"><div class="dj-nom">${esc(dj.n)}</div><div class="petit">${dj.raid ? "Raid" : L("Donjon", "Dungeon")}`
    + ` · ${etagesTxt(dj)}${lv ? (dj.raid && lv[0] === 60 && lv[1] === 60 ? L(` · niveau ${lv[0]}`, ` · level ${lv[0]}`)
      : L(` · quêtes niveau ${lv[0]} à ${lv[1]}`, ` · quests level ${lv[0]} to ${lv[1]}`)) : ""}`
    + ` · ${bosses.length} boss</div>`
    + (dj.venir ? `<div class="petit">${(dj.vide ? L("Annoncé pour Forever, pas encore ouvert. Boss d'après les hauts faits du jeu ; carte, quêtes et butin à leur sortie.", "Announced for Forever, not open yet. Bosses from the game's achievements; map, quests and loot on release.")
      : L("Annoncé pour Forever, pas encore ouvert. Boss d'après Classic ; butin inconnu jusqu'à sa sortie (celui de Classic n'est pas forcément le même).", "Announced for Forever, not open yet. Bosses from Classic; loot unknown until release (Classic's may differ)."))}</div>` : "")
    + (ici === d ? `<div class="petit suit">${L("Tu es dans ce donjon.", "You are in this dungeon.")}</div>` : "")
    + (ici && ici !== d ? `<button class="dj-suivre" data-ici="1">${L("Revenir au donjon où tu es", "Back to the dungeon you're in")}</button>` : "") + `</div>`;
  p += `<div class="dj-sous">${L("Butin des boss", "Boss loot")} <label class="case petit"><input type="checkbox" id="djRares"${djRares ? " checked" : ""}> ${L("objets rares aussi", "rare items too")}</label></div>`
    + bosses.map((k) => butinBoss(k, d)).join("");
  if (p === htmlPanneauDj) return;
  htmlPanneauDj = p;
  const pan = $("djPanneau");
  pan.innerHTML = p;
  pan.querySelector("[data-ici]")?.addEventListener("click", () => { djSuivre = true; VUE.m = null; dessiner(); });
  if (typeof atBrancherAFaire === "function") atBrancherAFaire(pan);
  pan.querySelector("#djRares").onchange = (ev) => { djRares = ev.target.checked; localStorage.setItem("fr_djRares", JSON.stringify(djRares)); dessiner(); };
  pan.querySelectorAll("[data-plier]").forEach((el) => el.onclick = (ev) => {
    if (ev.target.closest("a")) return;
    const k = el.dataset.plier;
    if (djPlies.has(k)) djPlies.delete(k); else djPlies.add(k);
    localStorage.setItem("fr_djPlies", JSON.stringify([...djPlies]));
    dessiner();
  });
  pan.querySelectorAll("[data-aller]").forEach((a) => a.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); allerA(a.dataset.aller); });
  pan.querySelectorAll(".boss-b").forEach((el) => {
    const cle = el.dataset.boss;
    const viser = (on) => document.querySelectorAll("#couche .objdj").forEach((g) => g.classList.toggle("vise", on && g.dataset.cle === cle));
    el.onmouseenter = () => viser(true);
    el.onmouseleave = () => { viser(false); marquerQuete(); };
  });
}
