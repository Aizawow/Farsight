// Quêtes à rendre : un petit bouton en haut à gauche de la carte. Déplié, il liste les quêtes finies de ton journal et
// le PNJ où les rendre, dans l'ordre le plus rapide depuis ta position ; chaque arrêt se déplie en étapes guidées
// (va voir tel maître de vol, prends le vol jusqu'à..., marche par la route jusqu'à...), tracées sur la carte du monde.
//
// La méthode et les données sont celles de l'add-on Mapzeroth (MIT, base\construire_trajets.py -> trajets.json) :
// un graphe des maîtres de vol, quais, zeppelins, ascenseurs et portails avec leurs temps, plus les routes tirées du
// terrain du jeu. La marche suit la route : pour choisir le chemin, un yard hors route compte comme 1,8 yard de
// route (le temps reste la vraie longueur), et on prend le plus court en temps (Dijkstra). Un mage (niveau 20 et
// plus) peut partir d'une téléportation de capitale quand elle fait gagner du temps.
// Suppositions : tous les vols de ta faction sont connus, la pierre de foyer n'est pas comptée.
"use strict";

const ROUTE = { ouvert: localStorage.getItem("fr_rendre") === "1", cle: "", arrets: [], sans: [], depart: null,
  zones: new Set(), ordre: new Map(), quetesDe: new Map(), total: 0, html: "", deplies: new Set() };
const TR = { j: null, g: null };
const OFFROAD = 1.8, PENTE = 10, CHARGEMENT = 10, LANCER_TP = 10, CASE = 40;
const ACCROCHE = 54;      // unités de la carte (600 yards, MAX_SNAP de Mapzeroth) : route plus loin pas rejointe
// marcher dans une capitale : détours des rues (PathFactors.lua de Mapzeroth)
const FACTEUR_VILLE = { 1453: 1.5, 1454: 1.5, 1456: 1.5, 1458: 1.9, 1455: 1.98 };

fetch("data/base/trajets.json", { cache: "no-cache" }).then((r) => r.json())
  .then((j) => { TR.j = j; ROUTE.cle = ""; if (ROUTE.ouvert) planifierDessin(); }).catch(() => {});

function pointMonde(z, x, y) {
  const r = MONDE.zones[z];
  return r ? { z: +z, x, y, X: r.x + x / 100 * r.w, Y: r.y + y / 100 * r.h, c: r.c } : null;
}
// un lieu des données ({zone: [[x, y]]}) sur la carte du monde : sa zone plutôt que sa ville (la ville n'est dessinée
// que de près) ; dans un donjon, son entrée (et la place sur le plan du donjon)
function lieuMonde(pts) {
  // (un PNJ au bord de deux zones est relevé sur les deux cartes : celle où il est le plus à l'intérieur)
  const zs = Object.keys(pts).filter((z) => monde(+z));
  const dedans = (k) => { const [x, y] = pts[k][0]; return Math.min(x, 100 - x, y, 100 - y); };
  const zones = zs.filter((k) => !MONDE.zones[k].ville);
  const z = zones.sort((a, b) => dedans(b) - dedans(a))[0] ?? zs[0];
  if (z != null) return { pt: pointMonde(+z, pts[z][0][0], pts[z][0][1]) };
  for (const k of Object.keys(pts)) {
    const dj = D.dj?.cartes?.[k];
    if (!dj) continue;
    const e = (D.dj.entrees || []).find((en) => en.d === dj.d && monde(+en.carte));
    if (e) return { pt: pointMonde(+e.carte, e.x, e.y), dj: { d: dj.d, n: D.dj.donjons?.[dj.d]?.n || dj.n, x: pts[k][0][0], y: pts[k][0][1] } };
  }
  return null;
}
const vitesse = (niv) => (niv >= 60 ? 14 : niv >= 40 ? 11.2 : 7);         // yards par seconde (monture au niveau 40)

// ------------------------------------------------------------------ pentes trop raides (Steep.lua de Mapzeroth)
// rangées de cases de 8,33 yards depuis X du monde = origine vers le sud, chaque rangée ses suites de cases raides
// (écart, longueur), nombres en base 32 chiffre faible d'abord, « W-Za-z-_ » = un chiffre avec une suite
const CHIFFRES = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_";
function rangee(c, r) {
  const P = TR.j.pentes, s = P[c];
  if (!s) return false;
  s.lu ??= {};
  if (r in s.lu) return s.lu[r];
  const str = s.rangs[r - s.r0];
  let row = false;
  if (str) {
    const nums = [];
    for (let pos = 0; pos < str.length;) {
      let v = 0, mul = 1;
      for (;;) {
        const d = CHIFFRES.indexOf(str[pos++]);
        if (d >= 32) { v += (d - 32) * mul; mul *= 32; } else { v += d * mul; break; }
      }
      nums.push(v);
    }
    row = [];
    let col = 0;
    for (let i = 0; i + 1 < nums.length; i += 2) { col += nums[i]; row.push(col); col += nums[i + 1]; row.push(col); }
  }
  return (s.lu[r] = row);
}
// part du trait de a à b (unités de la page) sur une pente trop raide : un échantillon par case, 100 au plus
function partRaide(c, ax, ay, bx, by) {
  const k = TR.j.repere?.[c], P = TR.j.pentes;
  if (!k || !P?.[c]) return 0;
  const wx = (Y) => k[0] + k[1] * Y, wy = (X) => k[2] + k[3] * X;
  const AX = wx(ay), AY = wy(ax), BX = wx(by), BY = wy(bx);
  const len = Math.hypot(BX - AX, BY - AY), n = Math.min(Math.ceil(len / P.case), 100);
  if (n < 1) return 0;
  let hits = 0;
  for (let i = 0; i < n; i++) {
    const r = Math.floor((P.origine - (AX + (BX - AX) * (i + 0.5) / n)) / P.case);
    const row = rangee(c, r);
    if (!row || !row.length) continue;
    const col = Math.floor((P.origine - (AY + (BY - AY) * (i + 0.5) / n)) / P.case);
    let lo = 0, hi = row.length / 2 - 1;
    if (col < row[0]) continue;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (row[2 * mid] <= col) lo = mid; else hi = mid - 1; }
    if (col < row[2 * lo + 1]) hits++;
  }
  return hits / n;
}
// un arc hors route : [vers, longueur, 1, null, null, facteur ville, part raide]
const horsRoute = (c, a, b, vers, f) => [vers, Math.hypot(a.X - b.X, a.Y - b.Y), 1, null, null, f, partRaide(c, a.X, a.Y, b.X, b.Y)];

// ------------------------------------------------------------------ le graphe (une fois)
// arcs : [vers, valeur, genre, moyen, faction, facteur] ; genre 0 = route (valeur : longueur), 1 = hors route
// (longueur), 2 = transport (secondes)
function graphe() {
  if (TR.g || !TR.j || !MONDE.pret) return TR.g;
  const j = TR.j, X = [], Y = [], C = [], F = [], adj = [], ids = new Map();
  const nouveau = (x, y, c, f) => { X.push(x); Y.push(y); C.push(c); F.push(f || 1); adj.push([]); return X.length - 1; };
  const sommet = (x, y, c) => { const k = `${c}:${x},${y}`; let i = ids.get(k); if (i == null) { i = nouveau(x, y, c); ids.set(k, i); } return i; };
  for (const [c, lignes] of Object.entries(j.routes)) for (const p of lignes) {
    let a = sommet(p[0], p[1], +c);
    for (let i = 2; i < p.length; i += 2) {
      const b = sommet(p[i], p[i + 1], +c);
      if (b !== a) { const l = Math.hypot(X[a] - X[b], Y[a] - Y[b]); adj[a].push([b, l, 0]); adj[b].push([a, l, 0]); }
      a = b;
    }
  }
  // les sauts entre morceaux de route : hors route
  for (const [c, l] of Object.entries(j.sauts || {})) for (const p of l) {
    const a = sommet(p[0], p[1], +c), b = sommet(p[2], p[3], +c), r = partRaide(+c, p[0], p[1], p[2], p[3]), d = Math.hypot(p[0] - p[2], p[1] - p[3]);
    adj[a].push([b, d, 1, null, null, 1, r]); adj[b].push([a, d, 1, null, null, 1, r]);
  }
  const nR = X.length, grille = new Map();
  for (let i = 0; i < nR; i++) {
    const k = `${C[i]}|${Math.floor(X[i] / CASE)}|${Math.floor(Y[i] / CASE)}`;
    if (!grille.has(k)) grille.set(k, []);
    grille.get(k).push(i);
  }
  const noeud = {}, info = [];
  for (const [id, n] of Object.entries(j.noeuds)) { const i = nouveau(n[0], n[1], n[2], FACTEUR_VILLE[n[3]]); noeud[id] = i; info[i] = { id, n }; }
  const G = { X, Y, C, F, adj, nR, grille, noeud, info, ypu: j.ypu };
  const lesNoeuds = Object.values(noeud);
  // chaque nœud relié à pied aux routes proches et aux nœuds tout près (le maître de vol et la tour des zeppelins...)
  const pt = (i) => ({ X: X[i], Y: Y[i] });
  for (const i of lesNoeuds) {
    for (const [v] of proches(G, X[i], Y[i], C[i], ACCROCHE, 4)) {
      const f = F[i], e = horsRoute(C[i], pt(i), pt(v), v, f);
      adj[i].push(e); adj[v].push([i, e[1], 1, null, null, f, e[6]]);
    }
    for (const k of lesNoeuds) if (k !== i && C[k] === C[i] && Math.hypot(X[i] - X[k], Y[i] - Y[k]) < 90) adj[i].push(horsRoute(C[i], pt(i), pt(k), k, Math.max(F[i], F[k])));
  }
  for (const [a, b, m, s, f, sens, ch] of j.aretes) {
    const A = noeud[a], B = noeud[b], t = s + CHARGEMENT * ch;
    adj[A].push([B, t, 2, m, f]);
    if (!sens) adj[B].push([A, t, 2, m, f]);
  }
  return (TR.g = G);
}
function proches(G, x, y, c, rayon, k) {
  const out = [], r = Math.ceil(rayon / CASE), gx = Math.floor(x / CASE), gy = Math.floor(y / CASE);
  for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const v of G.grille.get(`${c}|${gx + i}|${gy + j}`) || []) {
    const l = Math.hypot(G.X[v] - x, G.Y[v] - y);
    if (l <= rayon) out.push([v, l]);
  }
  out.sort((a, b) => a[1] - b[1]);
  return out.slice(0, k);
}
// les points du calcul (ta position, les PNJ) accrochés au graphe : routes et nœuds proches, et entre eux à vol d'oiseau
function attacher(G, pts) {
  const base = G.X.length, dyn = pts.map(() => []), extra = new Map();
  pts.forEach((p, d) => {
    const f = FACTEUR_VILLE[p.z] || 1;
    const lier = (v) => {
      const e = horsRoute(p.c, p, { X: G.X[v], Y: G.Y[v] }, v, f);
      dyn[d].push(e);
      if (!extra.has(v)) extra.set(v, []);
      extra.get(v).push([base + d, e[1], 1, null, null, f, e[6]]);
    };
    let rs = proches(G, p.X, p.Y, p.c, ACCROCHE, 4);
    if (!rs.length) rs = proches(G, p.X, p.Y, p.c, 300, 2);
    for (const [v] of rs) lier(v);
    for (const v of Object.values(G.noeud)) if (G.C[v] === p.c && Math.hypot(G.X[v] - p.X, G.Y[v] - p.Y) < 90) lier(v);
    pts.forEach((q, e) => { if (e !== d && q.c === p.c) dyn[d].push(horsRoute(p.c, p, q, base + e, Math.max(f, FACTEUR_VILLE[q.z] || 1))); });
  });
  return { base, pts, dyn, extra };
}

class Tas {
  constructor() { this.k = []; this.v = []; this.n = 0; }
  push(k, v) {
    let i = this.n++;
    while (i > 0) { const p = (i - 1) >> 1; if (this.k[p] <= k) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; }
    this.k[i] = k; this.v[i] = v;
  }
  pop() {
    const k0 = this.k[0], v0 = this.v[0], n = --this.n;
    if (n > 0) {
      const k = this.k[n], v = this.v[n];
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && this.k[c + 1] < this.k[c]) c++;
        if (this.k[c] >= k) break;
        this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c;
      }
      this.k[i] = k; this.v[i] = v;
    }
    return [k0, v0];
  }
}
const facteur = (G, u, e) => e[5] || Math.max(G.F[u] || 1, G.F[e[0]] || 1);
// le plus court (en temps, la route préférée) depuis src vers tout le reste
function dijkstra(G, A, src, P) {
  const N = A.base + A.pts.length, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), par = new Array(N);
  const tas = new Tas();
  dist[src] = 0; tas.push(0, src);
  if (P.mage) for (const [id] of TR.j.tp[P.faction] || []) {
    const v = G.noeud[id], d = LANCER_TP + CHARGEMENT;
    if (v != null && d < dist[v]) { dist[v] = d; prev[v] = src; par[v] = ["tp"]; tas.push(d, v); }
  }
  while (tas.n) {
    const [d, u] = tas.pop();
    if (d > dist[u]) continue;
    for (const liste of u >= A.base ? [A.dyn[u - A.base]] : [G.adj[u], A.extra.get(u)]) {
      if (!liste) continue;
      for (const e of liste) {
        let s;
        if (e[2] === 2) { if (e[4] && e[4] !== P.faction) continue; s = e[1]; }
        else s = e[1] * G.ypu / P.v * (e[2] === 1 ? OFFROAD * facteur(G, u, e) * (1 + (PENTE - 1) * (e[6] || 0)) : 1);
        const nd = d + s;
        if (nd < dist[e[0]]) { dist[e[0]] = nd; prev[e[0]] = u; par[e[0]] = e; tas.push(nd, e[0]); }
      }
    }
  }
  return { dist, prev, par };
}

// ------------------------------------------------------------------ du chemin aux étapes
function arretDe(G, A, v) {
  if (v >= A.base) { const p = A.pts[v - A.base]; return { nom: p.nom, z: p.z, x: p.x, y: p.y, genre: "arret" }; }
  const n = G.info[v]?.n;
  if (!n) return null;
  let nom = n[6];
  if (n[7] === "taxi") { const pnj = maitreDeVol(n[3], n[4], n[5]); nom = pnj ? `${pnj} (${n[6]})` : L(`le maître de vol de ${n[6]}`, `the ${n[6]} flight master`); }
  return { nom, lieu: n[6], z: n[3], x: n[4], y: n[5], genre: n[7] };
}
function maitreDeVol(z, x, y) {
  let best = null, bd = 4;
  for (const e of D.services?.vol || []) {
    const p = e.pts?.[z]?.[0];
    if (!p) continue;
    const d = Math.hypot(p[0] - x, p[1] - y);
    if (d < bd) { bd = d; best = e.n; }
  }
  return best;
}
const ouEst = (a) => (a ? `${ZONE_NOM[a.z] || MONDE.zones[a.z]?.n || ""} ${a.x}, ${a.y}` : "");
function etapesDe(G, A, R, src, cible, P) {
  if (!(R.dist[cible] < Infinity)) return null;
  const arcs = [];
  for (let v = cible; v !== src && v >= 0; v = R.prev[v]) arcs.push([R.prev[v], v, R.par[v]]);
  arcs.reverse();
  const pos = (v) => (v >= A.base ? A.pts[v - A.base] : { X: G.X[v], Y: G.Y[v] });
  const brut = [];
  for (const [u, v, e] of arcs) {
    let type, t;
    if (e[0] === "tp") { type = "tp"; t = LANCER_TP + CHARGEMENT; }
    else if (e[2] === 2 && !(e[3] === "walk" && e[1] <= 1)) {
      const m = e[3];
      type = m === "taxi" ? "vol" : m === "ship" ? "bateau" : m === "zeppelin" ? "zeppelin" : m === "tram" ? "tram" : m === "walk" ? "ascenseur" : "portail";
      t = e[1];
    } else { type = "pied"; t = e[2] === 2 ? 0 : e[1] * G.ypu / P.v * (e[2] === 1 ? facteur(G, u, e) : 1); }
    const der = brut.at(-1), l = e[2] === 2 || e[0] === "tp" ? 0 : e[1];
    if (der && der.type === type && (type === "pied" || type === "vol")) {
      der.vers = v; der.t += t; der.pts.push(pos(v)); der.l += l; if (e[2] === 0) der.route += l;
    } else brut.push({ type, de: u, vers: v, t, pts: [pos(u), pos(v)], l, route: e[2] === 0 ? l : 0 });
  }
  // une marche de quelques secondes ne compte pas, sauf jusqu'à un maître de vol, un quai... (à qui parler)
  const etapes = brut.filter((s, i) => !(s.type === "pied" && s.t < 6 && brut.length > 1 && !(brut[i + 1] && brut[i + 1].type !== "pied")));
  for (const s of etapes) Object.assign(s, texteEtape(s, G, A));
  return etapes;
}
function texteEtape(s, G, A) {
  const a = arretDe(G, A, s.vers), du = "~" + duree(s.t);
  const dest = a ? { z: a.z, x: a.x, y: a.y } : null;
  switch (s.type) {
    case "pied": return { ...dest, txt: a?.genre === "arret" ? L(`Va jusqu'à ${a.nom}`, `Go to ${a.nom}`) : a?.genre === "taxi" ? L(`Va voir ${a.nom}`, `Go to ${a.nom}`) : L(`Va à ${a?.nom}`, `Go to ${a?.nom}`),
      ou: ouEst(a), du: du + (s.route > s.l * 0.5 ? L(" par la route", " by road") : "") };
    case "vol": return { ...dest, txt: L(`Prends le vol jusqu'à ${a?.lieu}`, `Fly to ${a?.lieu}`), ou: ZONE_NOM[a?.z] || "", du };
    case "zeppelin": case "bateau": return { ...dest, txt: s.type === "zeppelin" ? L(`Prends le zeppelin jusqu'à ${a?.nom}`, `Take the zeppelin to ${a?.nom}`) : L(`Prends le bateau jusqu'à ${a?.nom}`, `Take the boat to ${a?.nom}`),
      ou: ouEst(a), du: du + L(" attente comprise", " with the wait") };
    case "tram": return { ...dest, txt: L(`Prends le tram jusqu'à ${a?.nom}`, `Take the tram to ${a?.nom}`), ou: "", du };
    case "ascenseur": return { ...dest, txt: L("Prends l'ascenseur", "Take the elevator"), ou: ouEst(a), du };
    case "portail": return { ...dest, txt: L(`Passe par ${a?.nom}`, `Go through ${a?.nom}`), ou: ouEst(a), du };
    case "tp": return { ...dest, txt: L(`Lance Téléportation : ${a?.nom}`, `Cast Teleport: ${a?.nom}`), ou: L("une rune de téléportation", "one Rune of Teleportation"), du };
  }
  return { txt: "", ou: "", du };
}

// ------------------------------------------------------------------ l'ordre des arrêts
// exact jusqu'à 11 arrêts (Held-Karp), au-delà le plus proche d'abord puis 2-opt
function ordreOptimal(n, S, M) {
  if (n <= 1) return [...Array(n).keys()];
  if (n <= 11) {
    const N = 1 << n, dp = new Float64Array(N * n).fill(Infinity), par = new Int8Array(N * n).fill(-1);
    for (let j = 0; j < n; j++) dp[(1 << j) * n + j] = S[j];
    for (let m = 1; m < N; m++) for (let j = 0; j < n; j++) {
      const v = dp[m * n + j];
      if (v === Infinity || !(m & (1 << j))) continue;
      for (let k = 0; k < n; k++) {
        if (m & (1 << k)) continue;
        const i2 = (m | (1 << k)) * n + k, w = v + M[j][k];
        if (w < dp[i2]) { dp[i2] = w; par[i2] = j; }
      }
    }
    let m = N - 1, j = 0;
    for (let k = 1; k < n; k++) if (dp[m * n + k] < dp[m * n + j]) j = k;
    const ordre = [];
    while (j >= 0) { ordre.push(j); const p = par[m * n + j]; m &= ~(1 << j); j = p; }
    return ordre.reverse();
  }
  const cout = (o) => S[o[0]] + o.slice(1).reduce((s, k, i) => s + M[o[i]][k], 0);
  let o = [];
  const reste = new Set([...Array(n).keys()]);
  let cur = -1;
  while (reste.size) {
    let bk = null, bv = Infinity;
    for (const k of reste) { const v = cur < 0 ? S[k] : M[cur][k]; if (v < bv) { bv = v; bk = k; } }
    o.push(bk); reste.delete(bk); cur = bk;
  }
  for (let mieux = true; mieux;) {
    mieux = false;
    for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) {
      const o2 = [...o.slice(0, i), ...o.slice(i, j + 1).reverse(), ...o.slice(j + 1)];
      if (cout(o2) < cout(o) - 0.01) { o = o2; mieux = true; }
    }
  }
  return o;
}

// recalculé quand les quêtes finies changent ou que tu t'es déplacé d'un bon bout (4 % de la zone)
function majRendre(c, x, y) {
  const P = { faction: c.horde == null ? "" : c.horde ? "H" : "A", mage: c.s?.class === "MAGE" && (c.pl || 0) >= 20, v: vitesse(c.pl || 0) };
  const jq = journalDirect().quests.filter(finie);
  const pz = carteJoueur();
  const cle = JSON.stringify([jq.map((q) => q.id).sort(), pz, x == null ? null : Math.round(x / 4), y == null ? null : Math.round(y / 4), P, MONDE.pret, !!TR.j]);
  if (cle !== ROUTE.cle) { ROUTE.cle = cle; ROUTE.html = ""; calculer(jq, pz, x, y, P); }
  dessinerPanneau();
}

function calculer(jq, pz, x, y, P) {
  const G = graphe(), pts = [];
  let depart = null;
  if (MONDE.pret && pz) {
    if (x != null && monde(pz)) depart = pointMonde(pz, x, y);
    else { const l = lieuMonde({ [pz]: [[x ?? 50, y ?? 50]] }); if (l) depart = l.pt; }    // dans un donjon : son entrée
  }
  if (depart) { depart.nom = L("ta position", "your position"); pts.push(depart); }
  const cands = new Map(), sans = [], quetes = [], enDonjon = [];
  // remise dans un donjon ou un raid : il faut un groupe, la quête sort du chemin (sauf si tu es déjà dans ce donjon)
  const monDonjon = pz ? D.dj?.cartes?.[pz]?.d : null;
  for (const q of jq) {
    const cs = [];
    for (const k of D.rendusDe?.[q.id] || []) {
      if (!cands.has(k)) {
        const l = MONDE.pret ? lieuMonde(D.rendus[k].pts) : null;
        cands.set(k, l ? { cle: k, r: D.rendus[k], pt: { ...l.pt, nom: D.rendus[k].n }, dj: l.dj } : null);
        if (l) cands.get(k).d = pts.push(cands.get(k).pt) - 1;
      }
      if (cands.get(k)) cs.push(cands.get(k));
    }
    const dehors = cs.filter((c) => !c.dj || c.dj.d === monDonjon);
    if (dehors.length) quetes.push({ q, cs: dehors });
    else if (cs.length) enDonjon.push({ q, n: cs[0].dj.n });
    else sans.push({ q, connu: (D.rendusDe?.[q.id] || []).length > 0 });
  }
  const A = G ? attacher(G, pts) : null;
  const R0 = A && depart ? dijkstra(G, A, A.base, P) : null;
  const fin = (v) => (v < Infinity ? v : 1e7);
  const parCle = new Map();
  for (const { q, cs } of quetes) {
    const choix = R0 ? cs.reduce((a, b) => (fin(R0.dist[A.base + b.d]) < fin(R0.dist[A.base + a.d]) ? b : a)) : cs[0];
    if (!parCle.has(choix.cle)) parCle.set(choix.cle, { ...choix, qs: [] });
    parCle.get(choix.cle).qs.push(q.id);
  }
  const arrets = [...parCle.values()], n = arrets.length;
  const Rs = A ? arrets.map((a) => dijkstra(G, A, A.base + a.d, P)) : [];
  const S = arrets.map((a) => (R0 ? fin(R0.dist[A.base + a.d]) : 0));
  const M = arrets.map((a, i) => arrets.map((b) => (A ? fin(Rs[i].dist[A.base + b.d]) : Math.hypot(a.pt.X - b.pt.X, a.pt.Y - b.pt.Y))));
  const idx = ordreOptimal(n, S, M);
  let prevR = R0, prevSrc = A && depart ? A.base : -1, total = 0;
  const ordre = idx.map((i) => {
    const a = arrets[i];
    a.etapes = prevR ? etapesDe(G, A, prevR, prevSrc, A.base + a.d, P) : null;
    if (a.etapes && a.dj) a.etapes.push({ type: "donjon", txt: L(`Entre dans ${a.dj.n} : ${a.r.n} est au point ${a.dj.x}, ${a.dj.y} du plan du donjon`, `Enter ${a.dj.n}: ${a.r.n} is at ${a.dj.x}, ${a.dj.y} on the dungeon map`), ou: "", du: "", t: 0 });
    a.t = a.etapes ? a.etapes.reduce((s, e) => s + e.t, 0) : null;
    total += a.t || 0;
    prevR = Rs[i]; prevSrc = A ? A.base + a.d : -1;
    return a;
  });
  Object.assign(ROUTE, { arrets: ordre, sans, enDonjon, depart, total, zones: new Set(ordre.map((a) => a.pt.z)),
    ordre: new Map(ordre.map((a, i) => [a.cle, { n: i + 1, pt: a.pt }])), quetesDe: new Map(ordre.map((a) => [a.cle, a.qs])) });
}

function duree(s) {
  if (s < 50) return `${Math.max(5, Math.round(s / 5) * 5)} s`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

// ------------------------------------------------------------------ le panneau
const ICONE_ETAPE = { pied: "➜", vol: "✈", zeppelin: "⚓", bateau: "⚓", tram: "⇄", ascenseur: "↕", portail: "◎", tp: "✦", donjon: "▼" };
function dessinerPanneau() {
  const btn = $("rendreBtn"), pan = $("rendrePanneau");
  if (!btn) return;
  const n = ROUTE.arrets.reduce((s, a) => s + a.qs.length, 0) + ROUTE.sans.length + (ROUTE.enDonjon?.length || 0);
  btn.querySelector("span").textContent = n;
  btn.classList.toggle("vide", !n);
  btn.classList.toggle("actif", ROUTE.ouvert);
  pan.hidden = !ROUTE.ouvert;
  if (!ROUTE.ouvert) return;
  const nomQ = (id) => esc(D.quetes[id]?.n || journalDirect().quests.find((q) => q.id === id)?.t || L("quête ", "quest ") + id);
  let h = `<div class="rp-titre">${L("Quêtes à rendre", "Quests to turn in")}`
    + (ROUTE.arrets.length && ROUTE.depart && TR.g ? ` <span class="petit">· ~${duree(ROUTE.total)} ${L("en tout", "in all")}</span>` : "") + `</div>`;
  if (!n) h += `<div class="petit rp-vide">${L("Aucune quête finie dans ton journal pour l'instant.", "No completed quest in your log right now.")}</div>`;
  if (ROUTE.arrets.length) {
    h += `<ol class="rp-arrets">` + ROUTE.arrets.map((a, i) => {
      const ouvert = ROUTE.deplies.has(a.cle);
      return `<li class="${ouvert ? "ouvert" : ""}"><div class="rp-tete" data-i="${i}"><span class="num">${i + 1}</span>`
        + `<span class="rp-qui"><b>${esc(a.r.n)}</b> <span class="petit">${esc(ouEst(a.dj ? { ...a.pt } : a.pt))}</span>`
        + `<span class="rp-q">${a.qs.map(nomQ).join("<br>")}</span></span>`
        + `<span class="petit rp-t">${a.t != null ? "~" + duree(a.t) : ""} ${ouvert ? "▾" : "▸"}</span></div>`
        + (ouvert ? etapesHtmlRendre(a) : "") + `</li>`;
    }).join("") + `</ol>`;
  }
  if (ROUTE.enDonjon?.length) {
    h += `<div class="petit rp-sans">${L("À rendre dans un donjon ou un raid (en groupe, hors du chemin) :", "To turn in inside a dungeon or raid (group, left out of the route):")}<br>`
      + ROUTE.enDonjon.map(({ q, n: nd }) => `${nomQ(q.id)} <span class="petit">(${esc(nd)})</span>`).join("<br>") + `</div>`;
  }
  if (ROUTE.sans.length) {
    h += `<div class="petit rp-sans">${L("Sans lieu de remise connu :", "Turn-in place unknown:")}<br>`
      + ROUTE.sans.map(({ q }) => nomQ(q.id)).join("<br>") + `</div>`;
  }
  if (ROUTE.arrets.length && !TR.g) h += `<div class="petit rp-note">${L("Chargement des routes...", "Loading roads...")}</div>`;
  if (h === ROUTE.html) return;
  ROUTE.html = h;
  const defile = pan.scrollTop;
  pan.innerHTML = h;
  pan.scrollTop = defile;
  pan.querySelectorAll(".rp-tete").forEach((el) => el.onclick = () => {
    const a = ROUTE.arrets[+el.dataset.i];
    if (!a) return;
    if (ROUTE.deplies.has(a.cle)) ROUTE.deplies.delete(a.cle); else ROUTE.deplies.add(a.cle);
    ROUTE.html = "";
    dessiner();
  });
  pan.querySelectorAll(".rp-etape[data-z]").forEach((el) => el.onclick = () => allerPoint(+el.dataset.z, +el.dataset.x, +el.dataset.y, 3.2));
}
function etapesHtmlRendre(a) {
  if (!a.etapes) return `<div class="petit rp-etapes-vide">${TR.g ? (ROUTE.depart ? L("Pas de chemin trouvé jusque-là.", "No way found to there.") : L("Ta position n'est pas connue : pars de l'arrêt précédent.", "Your position is unknown.")) : L("Chargement des routes...", "Loading roads...")}</div>`;
  return `<ol class="rp-etapes">` + a.etapes.map((s) => `<li class="rp-etape ${s.type}"${s.z != null ? ` data-z="${s.z}" data-x="${s.x}" data-y="${s.y}"` : ""}>`
    + `<span class="rp-ico">${ICONE_ETAPE[s.type] || "•"}</span><span>${esc(s.txt)}${s.ou ? ` <span class="petit">${esc(s.ou)}</span>` : ""}`
    + `${s.du ? `<br><span class="petit rp-du">${esc(s.du)}</span>` : ""}</span></li>`).join("") + `</ol>`;
}

// ------------------------------------------------------------------ le trajet sur la carte du monde
// sous les marqueurs : la marche le long de la route (trait plein), les vols (tirets), bateaux et zeppelins (tirets
// bleus), la téléportation (pointillés) ; l'arrêt déplié est tracé plus fort
function svgItineraire(K) {
  if (!ROUTE.ouvert || !ROUTE.arrets.length) return "";
  let s = "", pts = "";
  const ligne = (l) => l.map((p) => `${p.X.toFixed(1)},${p.Y.toFixed(1)}`).join(" ");
  for (const a of ROUTE.arrets) {
    const fort = ROUTE.deplies.has(a.cle) ? " fort" : "";
    for (const e of a.etapes || []) {
      if (!e.pts || e.type === "ascenseur") continue;
      const cls = e.type === "pied" ? "it-pied" : e.type === "vol" ? "it-vol" : e.type === "tp" ? "it-tp" : "it-bateau";
      if (e.type !== "tp") s += `<polyline class="it-ombre${fort}" points="${ligne(e.pts)}"/>`;
      s += `<polyline class="${cls}${fort}" points="${ligne(e.pts)}"/>`;
      if (e.type === "tp") { const b = e.pts.at(-1); pts += `<circle class="it-tp-pt" cx="${b.X.toFixed(1)}" cy="${b.Y.toFixed(1)}" r="${(6 * K).toFixed(2)}"/>`; }
    }
  }
  return `<g class="itineraire">${s}${pts}</g>`;
}

// au dépliage : la carte se cadre sur ta position et tous les arrêts
function cadrerItineraire() {
  if (!modeMonde()) return;
  const pts = [ROUTE.depart, ...ROUTE.arrets.map((a) => a.pt)].filter(Boolean);
  if (!pts.length) return;
  const xs = pts.map((p) => p.X), ys = pts.map((p) => p.Y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const [w, h] = tailleSvg();
  utilisateurBouge();
  volerVers((x0 + x1) / 2, (y0 + y1) / 2, Math.min(w / Math.max(x1 - x0, 60), h / Math.max(y1 - y0, 60)) * 0.8);
}

$("rendreBtn").onclick = () => {
  ROUTE.ouvert = !ROUTE.ouvert;
  localStorage.setItem("fr_rendre", ROUTE.ouvert ? "1" : "0");
  ROUTE.html = "";
  dessiner();
  if (ROUTE.ouvert) cadrerItineraire();
};
