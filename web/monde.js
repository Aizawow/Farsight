// La carte du monde d'un seul tenant, comme OpenMap : toutes les zones assemblées sur une même toile (data/base/monde.json,
// base\construire_monde.py), molette pour zoomer d'une zone à l'autre, plus on zoome plus il y a de détails.
// Les cartes qui n'ont pas de place sur le monde (donjons, champs de bataille...) restent des cartes seules, avec zoom et glisser.

const MONDE = { pret: false, W: 4000, H: 2667, zones: {}, ordre: [], cam: { cx: 2000, cy: 1333, ppu: 0.25 }, sig: "",
  dernierJoueur: null, vol: null };
const monde = (m) => (MONDE.pret && MONDE.zones[m]) || null;
const modeMonde = () => $("carteSvg").classList.contains("monde");
const VUE = { m: null, z: 1, x: 0, y: 0 };            // carte seule : zoom (1 = la carte entière) et coin haut gauche
const ZMAX = 16, PPU_MAX = 6;
const ZOOM_MAX_MONDE = 16;     // au moins 1600 % de la vue d'ensemble, même au-delà du détail des tuiles

// seuils de détail, en pixels d'écran occupés par la largeur d'une zone
const VOIR_QUETES = 300, VOIR_TOUT = 650, VOIR_BAS = 420, VOIR_NOMS = 1000;

async function chargerMonde() {
  const [j, t] = await Promise.all([
    fetch("data/base/monde.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => null),
    fetch("data/base/monde_tuiles.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => null)]);
  // la mini-carte du jeu, pour le détail de très près (base\construire_minimap.py)
  MONDE.mini = await fetch("data/base/monde_mini.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => null);
  if (!j) return;
  MONDE.W = j.W; MONDE.H = j.H; MONDE.zones = j.zones;
  // les tuiles d'OpenMap (base\construire_monde_openmap.py) : leur repère est la carte d'Azeroth, 1002 x 668 unités
  if (t) {
    MONDE.tu = { ...t, sx: j.W / t.W, sy: j.H / t.H, ok: {} };
    for (const couche of ["fond", "zones"]) for (const [p, l] of Object.entries(t[couche])) MONDE.tu.ok[couche + p] = new Set(l);
  }
  // sous les petites zones, les grandes ; les villes tout en haut
  MONDE.ordre = Object.keys(j.zones).map(Number).sort((a, b) => {
    const A = j.zones[a], B = j.zones[b];
    return (A.ville - B.ville) || (B.w * B.h - A.w * A.h);
  });
  // les limites de la carte : la terre connue, avec une marge de mer
  const zs = Object.values(j.zones);
  MONDE.lim = { x0: Math.min(...zs.map((r) => r.x)) - 150, x1: Math.max(...zs.map((r) => r.x + r.w)) + 150,
    y0: Math.min(...zs.map((r) => r.y)) - 150, y1: Math.max(...zs.map((r) => r.y + r.h)) + 150 };
  // partie propre de l'image du monde : ses bords sont un parchemin déchiré et brûlé (pointes en haut et en bas, coins
  // enroulés), qu'on ne montre jamais, même dézoomé au maximum
  const N = MONDE.net = { x0: MONDE.W * 0.025, x1: MONDE.W * 0.98, y0: MONDE.H * 0.086, y1: MONDE.H * 0.922 };
  const L = MONDE.lim;
  L.x0 = Math.max(L.x0, N.x0); L.x1 = Math.min(L.x1, N.x1); L.y0 = Math.max(L.y0, N.y0); L.y1 = Math.min(L.y1, N.y1);
  MONDE.pret = true;
}

function planifierDessin() {
  if (planifierDessin.f) return;
  planifierDessin.f = true;
  requestAnimationFrame(() => { planifierDessin.f = false; dessiner(); });
}
const tailleSvg = () => { const r = $("carteSvg").getBoundingClientRect(); return [r.width || 1, r.height || 1]; };
// dézoom maximal : toute la terre connue, mais jamais plus large ni plus haut que l'image du fond (sinon une bande vide)
const ppuMin = () => { const [w, h] = tailleSvg(), L = MONDE.lim, N = MONDE.net; return Math.max(Math.min(w / (L.x1 - L.x0), h / (L.y1 - L.y0)), w / (N.x1 - N.x0), h / (N.y1 - N.y0)); };
// jusqu'à 1,6 pixel d'écran par pixel des tuiles les plus fines d'OpenMap (16 par unité) ; avec la mini-carte du
// jeu, bien plus près (1,5 pixel d'écran par pixel de ses tuiles de 512 sur 12 unités : à peu près 64 par unité)
function ppuMax() { return Math.max(MONDE.tu ? (MONDE.mini ? 64 : 16 * 1.6) / MONDE.tu.sx : PPU_MAX, ppuMin() * ZOOM_MAX_MONDE); }
const borne = (v, a, b) => Math.min(Math.max(v, a), b);

// ---------------------------------------------------------------- caméra du monde
function vueMonde() {
  const [w, h] = tailleSvg(), C = MONDE.cam;
  return { x: C.cx - w / C.ppu / 2, y: C.cy - h / C.ppu / 2, w: w / C.ppu, h: h / C.ppu };
}
function appliquerCamera() {
  if (!$("carteSvg").getBoundingClientRect().width) return;       // carte cachée (autre onglet) : rien à cadrer
  const C = MONDE.cam;
  C.ppu = borne(C.ppu, ppuMin(), ppuMax());
  const [w, h] = tailleSvg(), L = MONDE.lim, vw = w / C.ppu, vh = h / C.ppu;
  // vue plus grande que la terre connue : la terre reste entière à l'écran (la vue peut bouger entre ses deux bords),
  // gardée dans la partie propre de l'image (MONDE.net) ; plus petite : la vue reste sur la terre. Les deux cas se
  // rejoignent quand la vue a la taille de la terre : en zoomant, la caméra ne saute plus d'un cas à l'autre
  const N = MONDE.net;
  const cadrer = (c, a0, a1, n0, n1, v) => {
    if (!Number.isFinite(c)) c = (a0 + a1) / 2;
    return v >= a1 - a0 ? borne(borne(c, a1 - v / 2, a0 + v / 2), n0 + v / 2, n1 - v / 2) : borne(c, a0 + v / 2, a1 - v / 2);
  };
  C.cx = cadrer(C.cx, L.x0, L.x1, N.x0, N.x1, vw);
  C.cy = cadrer(C.cy, L.y0, L.y1, N.y0, N.y1, vh);
  const v = vueMonde();
  $("carteSvg").setAttribute("viewBox", `${v.x.toFixed(1)} ${v.y.toFixed(1)} ${v.w.toFixed(1)} ${v.h.toFixed(1)}`);
  montrerZoom(C.ppu / ppuMin());
  majImages(v);
}
// la zone qui occupe le plus l'écran (pour la liste de droite) : la plus petite qui contient le centre de la vue
function zoneAuCentre() { return zoneAuCentreDe(MONDE.cam.cx, MONDE.cam.cy); }
function zoneAuCentre_() {
  const { cx, cy } = MONDE.cam;
  let meilleure = null, aire = Infinity;
  for (const [z, r] of Object.entries(MONDE.zones)) {
    if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h && r.w * r.h < aire) { meilleure = +z; aire = r.w * r.h; }
  }
  return meilleure;
}
function zoneAuCentreDe(cx, cy) {
  let meilleure = null, aire = Infinity;
  for (const [z, r] of Object.entries(MONDE.zones)) {
    if (cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h && r.w * r.h < aire) { meilleure = +z; aire = r.w * r.h; }
  }
  return meilleure;
}
function majFocus() {
  clearTimeout(majFocus.t);
  majFocus.t = setTimeout(() => {
    const z = zoneAuCentre();
    if (z && z !== zoneChoisie && !MONDE.vol && MONDE.zones[z].w * MONDE.cam.ppu >= VOIR_QUETES * 0.8) { zoneChoisie = z; localStorage.setItem("fr_zone", z); dessiner(); }
  }, 150);
}
// garder : un zoom avant (molette, boutons, saisie) garde le suivi du personnage ; un zoom arrière ou un glisser l'arrête
function utilisateurBouge(garder) {
  if (garder && suiviPerso) { MONDE.vol = null; return; }
  MONDE.glisse = null;
  if (suivre) { suivre = false; localStorage.setItem("fr_suivre", "0"); $("suivre").classList.remove("actif"); }
  cibleArmee = false;
  if (suiviPerso) poserSuivi(false);
  MONDE.vol = null;
}

// ---------------------------------------------------------------- bouton cible : recentrer, puis suivre le personnage
// 1er clic : la carte se pose sur le personnage. 2e clic (sans avoir bougé la carte entre les deux) : elle le suit à
// chaque relevé de position (contour sur le bouton). 3e clic : arrêt.
let suiviPerso = localStorage.getItem("fr_suiviPerso") === "1", cibleArmee = false;
function poserSuivi(on) {
  suiviPerso = on; localStorage.setItem("fr_suiviPerso", on ? "1" : "0");
  MONDE.suiviJ = null;                     // le premier relevé suivi pose la caméra sur le personnage
  $("cibleBtn")?.classList.toggle("suivi", on);
  if (on) { suivre = true; localStorage.setItem("fr_suivre", "1"); }
}
function posPerso() {
  const l = live(), pz = carteJoueur();
  const x = frais() ? l.x : S.snapshot?.x, y = frais() ? l.y : S.snapshot?.y;
  return pz && x != null && y != null ? { pz, x, y } : null;
}
// Suivi fluide : les positions arrivent par à-coups (un relevé toutes les ~0,4 s). Entre deux relevés, la caméra
// et le point du joueur glissent en ligne droite à vitesse constante, sur la durée qui sépare les relevés : le
// mouvement reste continu, avec un relevé de retard. Un grand saut (téléport, autre zone) est posé d'un coup.
const GLISSE = { t: 0, ecart: 400 };
function dureeGlisse(nouveau) {
  const now = performance.now();
  if (nouveau) { if (GLISSE.t) GLISSE.ecart = borne(now - GLISSE.t, 120, 1000); GLISSE.t = now; }
  return GLISSE.ecart;
}
function glisserCamera(wx, wy) {
  const C = MONDE.cam, g = MONDE.glisse, j = MONDE.suiviJ;
  if (g && g.ax === wx && g.ay === wy) return;                     // même relevé : le glissement en cours continue
  // le personnage n'a pas bougé depuis le dernier relevé : la caméra reste où elle est (un zoom ou un dessin ne la
  // recentre pas d'un coup, par exemple quand on zoome depuis le dézoom maximal où elle ne pouvait pas être sur lui)
  if (j && j.x === wx && j.y === wy) return;
  MONDE.suiviJ = { x: wx, y: wy };
  if (!g && C.cx === wx && C.cy === wy) return;
  const duree = dureeGlisse(true), v = vueMonde();
  // posé d'un coup seulement au premier relevé ou quand le personnage saute loin (téléport, autre zone) ; sinon la
  // caméra glisse, même si elle était loin de lui
  if (!Number.isFinite(C.cx) || !j || Math.hypot(wx - j.x, wy - j.y) > Math.max(v.w, v.h) * 0.25) {
    MONDE.glisse = null; C.cx = wx; C.cy = wy; return;
  }
  const moi = (MONDE.glisse = { dx: C.cx, dy: C.cy, ax: wx, ay: wy, t0: performance.now(), duree });
  const pas = (t) => {
    if (MONDE.glisse !== moi) return;
    const k = Math.min(1, Math.max(0, (t - moi.t0) / moi.duree));
    C.cx = moi.dx + (moi.ax - moi.dx) * k; C.cy = moi.dy + (moi.ay - moi.dy) * k;
    appliquerCamera();
    if (k < 1) requestAnimationFrame(pas); else MONDE.glisse = null;
  };
  requestAnimationFrame(pas);
}
// le point du joueur : même glissement (appelé par poserCouche quand le point a bougé)
function glisserPoint(pt, x1, y1) {
  const x0 = +pt.getAttribute("cx"), y0 = +pt.getAttribute("cy");
  const moi = (pt._glisse = {});
  if (x0 === x1 && y0 === y1) return;
  if (!Number.isFinite(x0) || !Number.isFinite(y0) || Math.hypot(x1 - x0, y1 - y0) > 80) {
    pt.setAttribute("cx", x1); pt.setAttribute("cy", y1); return;
  }
  const t0 = performance.now(), duree = GLISSE.ecart;
  const pas = (t) => {
    if (pt._glisse !== moi) return;
    const k = Math.min(1, Math.max(0, (t - t0) / duree));
    pt.setAttribute("cx", (x0 + (x1 - x0) * k).toFixed(2)); pt.setAttribute("cy", (y0 + (y1 - y0) * k).toFixed(2));
    if (k < 1) requestAnimationFrame(pas);
  };
  requestAnimationFrame(pas);
}

// anime : vol vers le personnage (clic) ; sinon la caméra glisse jusqu'à lui (suivi, à chaque relevé)
function centrerPerso(anime) {
  const p = posPerso();
  if (!p) return false;
  const r = monde(p.pz);
  zoneChoisie = p.pz; localStorage.setItem("fr_zone", p.pz);
  if (r) {
    const wx = r.x + p.x / 100 * r.w, wy = r.y + p.y / 100 * r.h, C = MONDE.cam;
    MONDE.dernierJoueur = p.pz;
    if (anime) volerVers(wx, wy, Math.max(C.ppu || 0, ppuZone(p.pz) * 1.15));
    else if (!MONDE.vol) glisserCamera(wx, wy);
    return true;
  }
  if (VUE.m !== p.pz) { VUE.m = p.pz; VUE.z = Math.max(VUE.z || 1, 2); }
  VUE.x = p.x / 100 * 1022 - 1022 / VUE.z / 2; VUE.y = p.y / 100 * 668 - 668 / VUE.z / 2;
  return true;
}
function brancherCible() {
  const b = $("cibleBtn");
  if (!b) return;
  b.classList.toggle("suivi", suiviPerso);
  b.onclick = () => {
    if (suiviPerso) { poserSuivi(false); cibleArmee = false; return; }
    if (cibleArmee) { poserSuivi(true); cibleArmee = false; centrerPerso(false); dessiner(); return; }
    if (!posPerso()) { b.title = L("Position du personnage inconnue (lance le jeu, ou fais /reload)", "Character position unknown (start the game, or /reload)"); return; }
    cibleArmee = true;
    centrerPerso(true); dessiner();
    cibleArmee = true;                     // dessiner peut l'avoir remis à zéro : le 2e clic passe au suivi
  };
}

// le pourcentage de zoom : affiché, et modifiable à la main (Entrée ou en quittant le champ)
function montrerZoom(f) {
  const el = $("zoomVal");
  if (el && document.activeElement !== el) el.value = Math.round(f * 100);
}
function poserZoom(pct) {
  const f = pct / 100;
  if (!(f > 0)) return;
  const s = $("carteSvg").getBoundingClientRect(), a = s.left + s.width / 2, b = s.top + s.height / 2;
  utilisateurBouge(modeMonde() ? ppuMin() * f >= MONDE.cam.ppu : f >= VUE.z);   // dézoomer arrête le suivi
  if (modeMonde()) zoomerMonde(ppuMin() * f / MONDE.cam.ppu, a, b);
  else zoomerSimple(borne(f, 1, ZMAX) / VUE.z, a, b);
}

// fonds de carte, comme OpenMap : la carte du monde et des continents, puis les zones peintes qui arrivent en fondu
// quand on zoome (zoom 1 = le monde entier dans la largeur ; un soupçon de 1,8 à 3, entières à 4,5 : Map\Stitch.lua)
const NIV = { fond: [0.5, 1, 2, 4, 8], zones: [2, 4, 8, 16] };
function opaciteZones(zoom) {
  if (zoom <= 1.8) return 0;
  if (zoom <= 3) return 0.3 * (zoom - 1.8) / 1.2;
  return Math.min(1, 0.3 + 0.7 * (zoom - 3) / 1.5);
}
function majImages(v) {
  const C = MONDE.cam, g = $("monde"), U = MONDE.tu;
  if (!U) return;
  const [w] = tailleSvg();
  const zoom = C.ppu * MONDE.W / w;
  const pxu = C.ppu * U.sx * (window.devicePixelRatio || 1);      // pixels d'écran par unité d'OpenMap
  const az = opaciteZones(zoom);
  // les groupes restent en place : seules les tuiles qui entrent dans la vue sont ajoutées, celles déjà chargées
  // restent (tout remplacer à chaque déplacement les faisait toutes recharger, carte noire le temps de les revoir).
  // Dessous, le fond le plus léger (4 tuiles) couvre toujours tout le monde.
  if (!g.querySelector(".tuiles-base")) {
    g.innerHTML = `<g class="tuiles-base"></g><g class="tuiles-fond"></g><g class="tuiles-zones"></g><g class="tuiles-mini"></g><g class="villes"></g>`;
  }
  const tuiles = (couche, niv, toutes) => {
    const nomN = String(niv).replace(".", "_"), ok = U.ok[couche + nomN];
    if (!ok) return [];
    const pas = U.T / niv;                                          // unités d'OpenMap par tuile
    const x0 = toutes ? 0 : Math.max(0, Math.floor(v.x / U.sx / pas)), x1 = toutes ? 99 : Math.floor((v.x + v.w) / U.sx / pas);
    const y0 = toutes ? 0 : Math.max(0, Math.floor(v.y / U.sy / pas)), y1 = toutes ? 99 : Math.floor((v.y + v.h) / U.sy / pas);
    const e = 0.5 / C.ppu;               // un demi-pixel de plus de chaque côté : pas de joint visible entre deux tuiles
    const l = [];
    for (const k of ok) {
      const [x, y] = k.split("_").map(Number);
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      l.push({ href: `monde/${couche}/${nomN}/${k}.webp`, x: x * pas * U.sx - e, y: y * pas * U.sy - e, w: pas * U.sx + 2 * e, h: pas * U.sy + 2 * e });
    }
    return l;
  };
  synchroImages(g.querySelector(".tuiles-base"), tuiles("fond", 0.5, true));
  // les tuiles 4 et 8 du fond sont une autre image, floue (côtes étalées) : la carte peinte nette (niveau 2, et moins)
  // reste affichée jusqu'à ce que les zones peintes soient entièrement opaques (zoom 4,5) et la recouvrent
  const nivF = zoom < 4.5 ? NIV.fond.find((p) => p >= Math.min(pxu * 0.9, 2)) : NIV.fond.find((p) => p >= pxu * 0.9) ?? NIV.fond.at(-1);
  synchroImages(g.querySelector(".tuiles-fond"), nivF === 0.5 ? [] : tuiles("fond", nivF));
  const nivZ = NIV.zones.find((p) => p >= pxu * 0.9) ?? NIV.zones.at(-1);
  const gz = g.querySelector(".tuiles-zones");
  synchroImages(gz, az > 0 ? tuiles("zones", nivZ) : []);
  gz.setAttribute("opacity", az.toFixed(3));
  // de très près : la mini-carte du jeu (arbres, rochers, maisons vues du dessus) fondue par-dessus la carte peinte,
  // comme OpenMap (Map\Close.lua : 45 % quand elle arrive, jusqu'à 85 % au plus près)
  const gm = g.querySelector(".tuiles-mini");
  const tuilePx = MONDE.mini ? MONDE.mini["0"].t[0] * pxu / (window.devicePixelRatio || 1) : 0;   // px d'écran par tuile
  const rampe = (v, a, b) => Math.min(1, Math.max(0, (v - a) / (b - a)));
  const om = 0.45 * rampe(tuilePx, 140, 320) + 0.4 * rampe(tuilePx, 450, 900);
  const lm = [];
  if (om > 0.01) {
    const e = 0.5 / C.ppu;
    for (const [c, m] of Object.entries(MONDE.mini)) {
      const [ox, oy] = m.o, [tw, th] = m.t;
      for (const k of m.k) {
        const [x, y] = k.split("_").map(Number);
        const ux = (ox + x * tw) * U.sx, uy = (oy + y * th) * U.sy, uw = tw * U.sx, uh = th * U.sy;
        if (ux > v.x + v.w || ux + uw < v.x || uy > v.y + v.h || uy + uh < v.y) continue;
        lm.push({ href: `monde/mini/${c}_${k}.webp`, x: ux - e, y: uy - e, w: uw + 2 * e, h: uh + 2 * e });
      }
    }
  }
  synchroImages(gm, lm);
  gm.setAttribute("opacity", om.toFixed(3));
  // villes : leur propre carte par-dessus quand elles remplissent assez la vue (OpenMap : CITY_FADE, plus tôt pour
  // Orgrimmar et Thunder Bluff, que leur zone ne peint qu'en flou)
  const opV = {};
  for (const id of U.villes || []) {
    const r = MONDE.zones[id];
    if (!r || r.x > v.x + v.w || r.x + r.w < v.x || r.y > v.y + v.h || r.y + r.h < v.y) continue;
    const part = r.w * C.ppu / w, [a, b] = VILLE_FONDU[id] || [0.2, 0.4];
    const o = Math.min(1, Math.max(0, (part - a) / (b - a)));
    if (o > 0.003) opV[id] = o;
  }
  synchroImages(g.querySelector(".villes"), Object.entries(opV).map(([id, o]) => {
    const r = MONDE.zones[id];
    return { href: `monde/villes/${id}.webp`, x: r.x, y: r.y, w: r.w, h: r.h, op: o };
  }));
}
// met dans le groupe exactement ces images ; une image déjà là (même fichier) est gardée telle quelle, sans recharger
function synchroImages(grp, liste) {
  const NS = "http://www.w3.org/2000/svg";
  const voulues = new Map(liste.map((i) => [i.href, i]));
  for (const el of [...grp.children]) if (!voulues.has(el.getAttribute("href"))) el.remove();
  const la = new Map([...grp.children].map((el) => [el.getAttribute("href"), el]));
  for (const [href, i] of voulues) {
    let el = la.get(href);
    if (!el) {
      el = document.createElementNS(NS, "image");
      el.setAttribute("href", href);
      el.setAttribute("preserveAspectRatio", "none");
      grp.appendChild(el);
    }
    el.setAttribute("x", i.x.toFixed(2)); el.setAttribute("y", i.y.toFixed(2));
    el.setAttribute("width", i.w.toFixed(2)); el.setAttribute("height", i.h.toFixed(2));
    if (i.op != null) el.setAttribute("opacity", i.op.toFixed(3));
  }
}
const VILLE_FONDU = { 1454: [0.08, 0.25], 1456: [0.08, 0.25] };

// ---------------------------------------------------------------- dessin du monde
function dessinerMonde(c, m, iciZ, parZone, x, y) {
  $("carteSvg").classList.add("monde");
  $("carteImg").style.display = "none";
  const C = MONDE.cam;
  // « suivre ma position » : la caméra va sur le joueur quand il change de zone
  const pz = carteJoueur();
  if (suivre && pz && monde(pz) && MONDE.dernierJoueur !== pz) {
    MONDE.dernierJoueur = pz;
    const r = MONDE.zones[pz], px = x != null ? r.x + x / 100 * r.w : r.x + r.w / 2, py = y != null ? r.y + y / 100 * r.h : r.y + r.h / 2;
    volerVers(px, py, ppuZone(pz) * 1.15, !MONDE.aBouge);
  }
  appliquerCamera();
  const v = vueMonde(), K = (+$("taille").value || 1) / C.ppu;
  // l'itinéraire des quêtes à rendre (rendre.js), sous les marqueurs
  let svg = typeof svgItineraire === "function" ? svgItineraire(K) : "";
  const noms = [];
  const surRoute = (z) => typeof ROUTE !== "undefined" && ROUTE.ouvert && ROUTE.zones.has(z);
  for (const z of MONDE.ordre) {
    const r = MONDE.zones[z];
    if (r.x > v.x + v.w || r.x + r.w < v.x || r.y > v.y + v.h || r.y + r.h < v.y) continue;
    const ecran = r.w * C.ppu;
    REG.ecran[z] = ecran;
    const niveau = ecran >= VOIR_TOUT ? 2 : ecran >= VOIR_QUETES ? 1 : 0;
    // zone de loin : dessinée quand même si elle a un livre de la bibliothèque (marquesZone n'y met alors que les livres)
    if (niveau || carteJoueur() === z || surRoute(z) ||(cible && D.donneurs[cible.cle]?.pts[z]) || (coche("voirLivres") && D.livres.some((b) => b.carte == z))) {
      svg += `<g transform="translate(${r.x},${r.y})" data-zg="${z}">` + marquesZone(c, z, niveau ? (iciZ[z] || []) : [], r.w, r.h, K, niveau, x, y) + `</g>`;
    }
    if (ecran < VOIR_NOMS && (!r.ville || ecran > 110)) noms.push([z, r, ecran]);
  }
  // noms des zones (avec le nombre de quêtes à prendre) et des continents quand on est loin
  const fs = (px) => (px / C.ppu).toFixed(2);
  for (const [z, r, ecran] of coche("voirNomsZones") ? noms : []) {
    if (ecran < (r.ville ? 130 : 80)) continue;
    const n = parZone[z] || 0;
    svg += `<text class="nomzone${r.ville ? " ville" : ""}" x="${(r.x + r.w / 2).toFixed(0)}" y="${(r.y + r.h / 2).toFixed(0)}" style="font-size:${fs(r.ville ? 11 : 13)}px;stroke-width:${fs(3)}px">${esc(r.n)}${n ? ` · ${n}` : ""}</text>`;
  }
  if (C.ppu < ppuMin() * 2.2) {
    for (const [cont, nom] of [[1, "Kalimdor"], [0, "Eastern Kingdoms"]]) {
      const zs = Object.values(MONDE.zones).filter((r) => r.c === cont && !r.ville);
      if (!zs.length) continue;
      const x0 = Math.min(...zs.map((r) => r.x)), x1 = Math.max(...zs.map((r) => r.x + r.w)), y1 = Math.max(...zs.map((r) => r.y + r.h));
      svg += `<text class="nomcont" x="${((x0 + x1) / 2).toFixed(0)}" y="${(y1 + 70 / C.ppu * 0.5).toFixed(0)}" style="font-size:${fs(30)}px;stroke-width:${fs(5)}px">${nom}</text>`;
    }
  }
  REG.kpx = +$("taille").value || 1;
  if (poserCouche(svg)) etiqueter();
}

// Les marqueurs ne sont refaits que si quelque chose a changé. Le compagnon envoie un relevé deux fois par seconde
// quand le jeu tourne : tout refaire à chaque fois remplaçait le marqueur sous la souris (la bulle se fermait et se
// rouvrait, le contour du survol et les noms clignotaient). Le point du joueur, lui, bouge à chaque relevé : il est
// seulement déplacé. Renvoie true si la couche a été refaite (ses noms sont alors à reposer).
function poserCouche(svg) {
  const RE = /<circle class="joueur-pt"[^>]*\/>/;
  const joueur = (svg.match(RE) || [""])[0];
  const reste = svg.replace(RE, "<!--J-->");
  // (la classe « vise » du survol est posée sur place par marquer() : elle ne compte pas)
  const cle = reste.replace(/ vise"/g, '"');
  const couche = $("couche");
  const pt = couche.querySelector(".joueur-pt");
  // (la liste d'un amas ouvert ou refermé compte : poserCouche.ecart est l'amas ouvert dans la couche posée)
  if (cle === poserCouche.der && (ECART.cle || null) === (poserCouche.ecart || null) && couche.firstChild && !!pt === !!joueur) {
    if (pt && joueur) {
      const lit = (a) => joueur.match(new RegExp(` ${a}="([^"]*)"`))?.[1];
      if (lit("r") != null) pt.setAttribute("r", lit("r"));
      const x1 = +lit("cx"), y1 = +lit("cy");
      if (Number.isFinite(x1) && Number.isFinite(y1)) {
        // sans suivi, c'est le point qui mesure l'écart entre deux relevés (en suivi, glisserCamera l'a déjà fait)
        if (!suiviPerso && (x1 !== pt._x || y1 !== pt._y)) dureeGlisse(true);
        pt._x = x1; pt._y = y1;
        glisserPoint(pt, x1, y1);
      }
    }
    return false;
  }
  poserCouche.der = cle;
  poserCouche.ecart = ECART.cle;
  // couche refaite (un marqueur a changé) : le point repart d'où il était, sans sauter
  const avant = pt && pt.parentNode ? [+pt.getAttribute("cx"), +pt.getAttribute("cy"), pt.parentNode.getAttribute("data-zg")] : null;
  couche.innerHTML = svg;
  const neuf = couche.querySelector(".joueur-pt");
  if (neuf && avant && neuf.parentNode?.getAttribute("data-zg") === avant[2]) {
    const x1 = +neuf.getAttribute("cx"), y1 = +neuf.getAttribute("cy");
    neuf._x = x1; neuf._y = y1;
    neuf.setAttribute("cx", avant[0]); neuf.setAttribute("cy", avant[1]);
    glisserPoint(neuf, x1, y1);
  }
  return true;
}

// ---------------------------------------------------------------- noms sous les marqueurs (zoom fort)
// les noms apparaissent quand la zone est assez grande à l'écran ; une ville, bien plus petite que sa zone, plus tôt
// (Orgrimmar plein écran ne faisait que 800 px de large : ses noms ne s'affichaient jamais)
const seuilNoms = (z) => (MONDE.zones[z]?.ville ? VOIR_NOMS * 0.45 : VOIR_NOMS);
function etiqueter() {
  const ajoute = (el, txt, dy, fs) => {
    if (!txt) return;
    el.insertAdjacentHTML("beforeend", `<text class="etiq" style="font-size:${fs.toFixed(2)}px;stroke-width:${(fs / 3.6).toFixed(2)}px" y="${dy}">${esc(txt.length > 28 ? txt.slice(0, 27) + "…" : txt)}</text>`);
  };
  const monde_ = modeMonde();
  const pxK = monde_ ? null : (() => { const K = (+$("taille").value || 1) / Math.pow(VUE.z, 0.72); return K * VUE.z * ($("carteSvg").getBoundingClientRect().width / 1022); })();
  const parZone = {};
  document.querySelectorAll("#couche .donneur, #couche .rendu").forEach((el) => { (parZone[el.dataset.z] ??= []).push(el); });
  for (const [z, els] of Object.entries(parZone)) {
    const ecran = REG.ecran[z] || 0;
    if (ecran < seuilNoms(z)) continue;
    const fs = 12 / (monde_ ? REG.kpx : pxK);
    // (tous : desencombrer ne garde que ceux qui ont la place)
    els.forEach((el) => ajoute(el, (el.classList.contains("rendu") ? REG.rendus.get(z + "|" + el.dataset.cle)?.r : REG.d.get(z + "|" + el.dataset.cle)?.g)?.n, 20, fs));
  }
  const zoneDe = (el) => el.closest("[data-zg]")?.dataset.zg;
  const ecranDe = (el) => (REG.ecran[zoneDe(el)] || 0) * VOIR_NOMS / seuilNoms(zoneDe(el));
  const fsDe = () => 12 / (monde_ ? REG.kpx : pxK);
  document.querySelectorAll("#couche .livre").forEach((el) => { if (ecranDe(el) >= VOIR_NOMS) ajoute(el, el.dataset.livre, 22, fsDe()); });
  document.querySelectorAll("#couche .service").forEach((el) => { if (ecranDe(el) >= VOIR_NOMS) ajoute(el, REG.serv[+el.dataset.s]?.n, 18, fsDe()); });
  document.querySelectorAll("#couche .patron").forEach((el) => { if (ecranDe(el) >= VOIR_NOMS) ajoute(el, MOD.patronsCarte?.[+el.dataset.pat]?.n, 18, fsDe()); });
  document.querySelectorAll("#couche .entree").forEach((el) => {
    if (ecranDe(el) < VOIR_NOMS) return;
    const k = marqueursDj?.[+el.dataset.dj];
    ajoute(el, k && (k.n?.n || k.dj?.n), 26, fsDe());
  });
  desencombrer();
}

// ---------------------------------------------------------------- noms sans chevauchement
// Comme une carte en ligne : chaque nom essaie quatre places autour de son marqueur (dessous, dessus, à droite, à
// gauche) et prend la première qui ne touche ni un autre nom ni l'icône d'un autre marqueur. Les plus importants
// passent d'abord ; un nom sans place est caché (il revient en zoomant, et la bulle du survol le donne toujours).
// Un même nom déjà écrit tout près (« Cortello's Riddle » x 5) n'est pas répété.
function priorite(el) {
  if (el.classList.contains("entree")) return 0;
  const terne = el.classList.contains("bloque") || +getComputedStyle(el).opacity < 0.9;
  if (terne) return 5;
  if (el.classList.contains("donneur") || el.classList.contains("rendu")) return 1;
  if (el.classList.contains("livre")) return 2;
  if (el.classList.contains("patron") || el.classList.contains("pnjmet")) return 4;
  return 3;
}
function desencombrer() {
  const textes = [...document.querySelectorAll("#couche .etiq")];
  if (!textes.length) return;
  // les icônes, mesurées sans leurs noms
  textes.forEach((t) => { t.style.display = "none"; });
  const marqueurs = [...document.querySelectorAll("#couche g[transform]")].filter((g) => !g.hasAttribute("data-zg") && g.getAttribute("transform").includes("translate"));
  const icone = new Map();
  for (const g of marqueurs) {
    const r = g.getBoundingClientRect();
    if (r.width > 0 && r.width < 200) icone.set(g, r);
  }
  const prises = [...icone.entries()].map(([g, r]) => ({ g, l: r.left, t: r.top, r: r.right, b: r.bottom }));
  const touche = (a, g) => prises.some((p) => p.g !== g && a.l < p.r + 1 && a.r > p.l - 1 && a.t < p.b + 1 && a.b > p.t - 1);
  const ecrits = [];
  const liste = textes.map((t, i) => ({ t, g: t.parentNode, i })).filter((e) => icone.has(e.g));
  for (const e of liste) e.p = priorite(e.g);
  liste.sort((a, b) => a.p - b.p || a.i - b.i);
  for (const { t, g } of liste) {
    const R = icone.get(g), m = g.getScreenCTM();
    if (!m) continue;
    const s = m.a, cx = m.e, cy = m.f;                       // px d'écran par unité du marqueur, et son centre
    const txt = t.textContent;
    if (ecrits.some((w) => w.txt === txt && Math.hypot(w.cx - cx, w.cy - cy) < 260)) continue;
    t.style.display = "";
    const fs = parseFloat(t.style.fontSize) || 12;
    const w = t.getComputedTextLength() * s, h = fs * s;
    const places = [
      { l: cx - w / 2, t: R.bottom + 1, x: 0, y: (R.bottom + 1 - cy) / s + 0.82 * fs, a: "middle" },
      { l: cx - w / 2, t: R.top - 1 - h, x: 0, y: (R.top - 1 - cy) / s - 0.2 * fs, a: "middle" },
      { l: R.right + 3, t: cy - h / 2, x: (R.right + 3 - cx) / s, y: 0.32 * fs, a: "start" },
      { l: R.left - 3 - w, t: cy - h / 2, x: (R.left - 3 - cx) / s, y: 0.32 * fs, a: "end" },
    ];
    const ok = places.find((p) => !touche({ l: p.l, t: p.t, r: p.l + w, b: p.t + h }, g));
    if (!ok) { t.style.display = "none"; continue; }
    t.setAttribute("x", ok.x.toFixed(2)); t.setAttribute("y", ok.y.toFixed(2)); t.style.textAnchor = ok.a;
    prises.push({ g: null, l: ok.l, t: ok.t, r: ok.l + w, b: ok.t + h });
    ecrits.push({ txt, cx, cy });
  }
  preparerAmas(icone);
}

// ---------------------------------------------------------------- icônes empilées : écartées au survol
// Des marqueurs dont les icônes se recouvrent forment un amas (Booty Bay, l'auberge d'une ville...). Au survol de
// l'un d'eux, l'amas se range en liste à côté : une ligne par marqueur, le nom à gauche et l'icône à droite, chaque
// icône reliée par un trait à sa vraie place ; nom et icône se survolent et se cliquent comme d'habitude. La liste
// se referme quand la souris en sort. La page se redessine à chaque
// relevé du compagnon : l'amas ouvert est rouvert tel quel tant que la souris est dessus.
const ECART = { cle: null, zone: null };
const cleMarqueur = (g) => (g.getAttribute("class") || "").split(" ")[0] + "|" + (g.closest("[data-zg]")?.dataset.zg || "")
  + "|" + Object.entries(g.dataset).filter(([k]) => k !== "amas").map(([k, v]) => k + "=" + v).join("&");
function nomDe(el) {
  const z = el.closest("[data-zg]")?.dataset.zg;
  if (el.classList.contains("donneur")) return REG.d.get(z + "|" + el.dataset.cle)?.g.n;
  if (el.classList.contains("rendu")) return REG.rendus.get(z + "|" + el.dataset.cle)?.r.n;
  if (el.classList.contains("livre")) return el.dataset.livre;
  if (el.classList.contains("patron")) return MOD.patronsCarte?.[+el.dataset.pat]?.n;
  if (el.classList.contains("pnjmet")) return MOD.pnjCarte?.[+el.dataset.pm]?.n;
  if (el.classList.contains("service")) return REG.serv[+el.dataset.s]?.n;
  if (el.classList.contains("objq")) return nomObjectif(el);
  if (el.dataset.dj != null) { const k = marqueursDj?.[+el.dataset.dj]; return k && (k.n?.n || k.dj?.n || k.g?.n || k.p?.n || (k.cle && D.dj?.noms[k.cle]) || (k.cles && k.cles.map((c) => D.dj?.noms[c]).join(", "))); }
  return null;
}
function preparerAmas(icone) {
  // les marqueurs qu'on peut survoler, et leur centre à l'écran
  const ms = [...icone.entries()].filter(([g]) => g.dataset.url || g.dataset.dj != null)
    .map(([g, r]) => ({ g, x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, d: Math.min(r.width, r.height) }));
  // regroupés tant que deux centres sont plus proches que les deux tiers d'une icône
  const chef = ms.map((_, i) => i);
  const racine = (i) => (chef[i] === i ? i : (chef[i] = racine(chef[i])));
  for (let i = 0; i < ms.length; i++) for (let j = i + 1; j < ms.length; j++) {
    const a = ms[i], b = ms[j];
    if (Math.abs(a.x - b.x) < 30 && Math.hypot(a.x - b.x, a.y - b.y) < 0.66 * Math.min(a.d, b.d)) chef[racine(i)] = racine(j);
  }
  const amas = {};
  ms.forEach((m, i) => (amas[racine(i)] ??= []).push(m));
  let rouvert = false;
  for (const membres of Object.values(amas)) {
    if (membres.length < 2) continue;
    const cle = membres.map((m) => cleMarqueur(m.g)).sort().join("#");
    for (const m of membres) m.g.addEventListener("mouseenter", () => { if (ECART.cle !== cle) ouvrirAmas(membres, cle); });
    if (ECART.cle === cle) { ouvrirAmas(membres, cle); rouvert = true; }
  }
  if (ECART.cle && !rouvert) { ECART.cle = null; poserCouche.ecart = null; }           // l'amas n'existe plus (zoom, autre zone)
}
function ouvrirAmas(membres, cle) {
  const ancien = ECART.cle;
  ECART.cle = cle;
  if (ancien && ancien !== cle) { planifierDessin(); return; }   // un autre amas était ouvert : redessiner d'abord
  poserCouche.ecart = cle;                                          // (la couche posée a maintenant cet amas ouvert)
  const couche = $("couche"), M = couche.getScreenCTM(), S = $("carteSvg").getBoundingClientRect();
  if (!M) return;
  const n = membres.length, d = Math.max(...membres.map((m) => m.d));
  const cx = membres.reduce((s, m) => s + m.x, 0) / n, cy = membres.reduce((s, m) => s + m.y, 0) / n;
  // une ligne par marqueur, rangées de haut en bas : les plus importants d'abord, puis par nom
  const FS = 13, rh = Math.max(d, FS + 4) + 6;
  for (const m of membres) {
    const g = m.g, s = g.getScreenCTM().a, fs = FS / s;
    let t = g.querySelector(":scope > .etiq");
    const nom = t?.textContent || nomDe(g) || "?";
    if (!t) { g.insertAdjacentHTML("beforeend", `<text class="etiq">${esc(nom.length > 34 ? nom.slice(0, 33) + "…" : nom)}</text>`); t = g.querySelector(":scope > .etiq"); }
    t.style.fontSize = fs.toFixed(3) + "px"; t.style.strokeWidth = (fs / 3.6).toFixed(3) + "px"; t.style.display = "";
    Object.assign(m, { t, s, fs, nom, w: t.getComputedTextLength() * s, p: priorite(g) });
  }
  membres.sort((a, b) => a.p - b.p || a.nom.localeCompare(b.nom));
  // à gauche de l'amas (nom à gauche, icône à droite, au plus près de l'amas) ; à droite s'il n'y a pas la place
  const tmax = Math.max(...membres.map((m) => m.w)), ecart = d / 2 + 34, marge = 10;
  const gauche = cx - ecart - d / 2 - 8 - tmax - marge > S.left + 4;
  const ix = gauche ? cx - ecart : cx + ecart;                       // centre des icônes
  const hauteur = n * rh;
  const y0 = Math.min(Math.max(cy - hauteur / 2, S.top + 6), S.bottom - hauteur - 6);
  const pan = gauche ? { l: ix - d / 2 - 8 - tmax - marge, r: ix + d / 2 + 6 } : { l: ix - d / 2 - 6, r: ix + d / 2 + 8 + tmax + marge };
  Object.assign(pan, { t: y0 - 5, b: y0 + hauteur + 5 });
  // fond et traits, sous les marqueurs (coordonnées de #couche)
  const loc = (x, y) => [(x - M.e) / M.a, (y - M.f) / M.d];
  const [pl, pt] = loc(pan.l, pan.t), u = 1 / M.a;
  let fond = `<rect class="amas-fond" x="${pl}" y="${pt}" width="${(pan.r - pan.l) * u}" height="${(pan.b - pan.t) * u}" rx="${7 * u}" style="stroke-width:${u}px"/>`;
  membres.forEach((m, i) => {
    const yi = y0 + i * rh + rh / 2;
    m.place = [ix, yi];
    const [ax, ay] = loc(m.x, m.y), [bx, by] = loc(gauche ? ix + d / 2 + 2 : ix - d / 2 - 2, yi);
    fond += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" class="amas-trait" style="stroke-width:${u}px"/>`;
  });
  membres.forEach((m) => { const [ax, ay] = loc(m.x, m.y); fond += `<circle cx="${ax}" cy="${ay}" r="${2.5 * u}" class="amas-point"/>`; });
  couche.querySelector(".amas")?.remove();
  couche.insertAdjacentHTML("afterbegin", `<g class="amas">${fond}</g>`);
  // ce qui n'est pas de l'amas et tombe sous la liste : caché le temps qu'elle reste ouverte
  const lesMiens = new Set(membres.map((m) => m.g));
  const sous = (r) => r.right > pan.l && r.left < pan.r && r.bottom > pan.t && r.top < pan.b;
  document.querySelectorAll("#couche g[transform]").forEach((g) => {
    if (lesMiens.has(g) || g.hasAttribute("data-zg") || !g.getAttribute("transform").includes("translate")) return;
    if (sous(g.getBoundingClientRect())) g.style.visibility = "hidden";
  });
  // chaque marqueur sur sa ligne
  for (const m of membres) {
    const g = m.g, P = g.parentNode.getScreenCTM();
    const echelle = (g.getAttribute("transform").match(/scale\([^)]*\)/) || [""])[0];
    g.setAttribute("transform", `translate(${((m.place[0] - P.e) / P.a).toFixed(2)},${((m.place[1] - P.f) / P.d).toFixed(2)}) ${echelle}`);
    g.classList.add("ecarte");
    m.t.style.textAnchor = gauche ? "end" : "start";
    m.t.setAttribute("x", ((gauche ? -1 : 1) * (d / 2 + 8) / m.s).toFixed(2));
    m.t.setAttribute("y", (0.36 * m.fs).toFixed(2));
  }
  // la souris peut aller de l'amas à la liste sans la refermer
  ECART.zone = { l: Math.min(pan.l, cx - d) - 22, r: Math.max(pan.r, cx + d) + 22, t: Math.min(pan.t, cy - d) - 22, b: Math.max(pan.b, cy + d) + 22 };
}
// la liste se referme quand la souris en sort (pas quand elle va dans la bulle)
window.addEventListener("mousemove", (ev) => {
  if (!ECART.cle || !ECART.zone || ev.target.closest?.("#bulle")) return;
  const z = ECART.zone;
  if (ev.clientX < z.l || ev.clientX > z.r || ev.clientY < z.t || ev.clientY > z.b) { ECART.cle = null; ECART.zone = null; planifierDessin(); }
});

// ---------------------------------------------------------------- aller quelque part
const ppuZone = (z) => { const r = MONDE.zones[z], [w, h] = tailleSvg(); return Math.min(w / r.w, h / r.h) * 0.96; };
function volerVers(cx, cy, ppu, direct) {
  const C = MONDE.cam;
  ppu = borne(ppu, ppuMin(), ppuMax());
  // caméra pas encore posée (la page s'est ouverte sur un étage de donjon) : pas de vol depuis un zoom nul
  if (direct || !(C.ppu > 0) || !Number.isFinite(C.cx)) { Object.assign(C, { cx, cy, ppu }); MONDE.aBouge = true; if (!direct) { appliquerCamera(); dessiner(); } return; }
  const de = { ...C }, t0 = performance.now(), duree = 450;
  const vol = (MONDE.vol = {});
  const pas = (t) => {
    if (MONDE.vol !== vol) return;
    const k = Math.min(1, (t - t0) / duree), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    // le zoom suit une courbe exponentielle : la vitesse d'agrandissement reste régulière
    C.ppu = de.ppu * Math.pow(ppu / de.ppu, e); C.cx = de.cx + (cx - de.cx) * e; C.cy = de.cy + (cy - de.cy) * e;
    appliquerCamera();
    if (k < 1) requestAnimationFrame(pas); else { MONDE.vol = null; zoneChoisie = zoneAuCentre() || zoneChoisie; dessiner(); }
  };
  requestAnimationFrame(pas);
}
// la caméra sur un point d'une zone (en %), échelle = fois l'ajustement de la zone à l'écran
function allerPoint(z, px, py, echelle) {
  if (typeof routerVue === "function" && routerVue(z)) { dessiner(); return; }
  const r = monde(z);
  if (r) {
    zoneChoisie = z; localStorage.setItem("fr_zone", z);
    suivre = false; localStorage.setItem("fr_suivre", "0"); if (suiviPerso) poserSuivi(false);
    volerVers(r.x + px / 100 * r.w, r.y + py / 100 * r.h, ppuZone(z) * echelle);
    dessiner();
    return;
  }
  zoneChoisie = z; localStorage.setItem("fr_zone", z);
  suivre = false; localStorage.setItem("fr_suivre", "0"); if (suiviPerso) poserSuivi(false);
  Object.assign(VUE, { m: z, z: Math.min(ZMAX, echelle) });
  VUE.x = px / 100 * 1022 - 1022 / VUE.z / 2; VUE.y = py / 100 * 668 - 668 / VUE.z / 2;
  dessiner();
}
// choisir une zone (liste, étape d'une suite...) : la caméra s'y pose, entière
function choisirZone(z) {
  if (typeof routerVue === "function" && routerVue(z)) { dessiner(); return; }
  const r = monde(z);
  zoneChoisie = z; localStorage.setItem("fr_zone", z);
  suivre = false; localStorage.setItem("fr_suivre", "0"); if (suiviPerso) poserSuivi(false);
  if (r) { volerVers(r.x + r.w / 2, r.y + r.h / 2, ppuZone(z)); MONDE.aBouge = true; } else VUE.m = null;
  dessiner();
}
function initialiserCamera() {
  const z = zoneChoisie;
  if (monde(z)) { const r = MONDE.zones[z]; Object.assign(MONDE.cam, { cx: r.x + r.w / 2, cy: r.y + r.h / 2, ppu: ppuZone(z) }); }
  else Object.assign(MONDE.cam, { cx: (MONDE.lim.x0 + MONDE.lim.x1) / 2, cy: (MONDE.lim.y0 + MONDE.lim.y1) / 2, ppu: 0 });
}

// ---------------------------------------------------------------- carte seule : zoom et déplacement
function bornerVue() {
  const w = 1022 / VUE.z, h = 668 / VUE.z;
  VUE.x = borne(VUE.x, 0, 1022 - w); VUE.y = borne(VUE.y, 0, 668 - h);
}
function appliquerVue() {
  bornerVue();
  $("carteSvg").setAttribute("viewBox", `${VUE.x.toFixed(1)} ${VUE.y.toFixed(1)} ${(1022 / VUE.z).toFixed(1)} ${(668 / VUE.z).toFixed(1)}`);
  montrerZoom(VUE.z);
}
function zoomerSimple(f, clientX, clientY) {
  const r = $("carteSvg").getBoundingClientRect();
  const ux = VUE.x + (clientX - r.left) / r.width * 1022 / VUE.z, uy = VUE.y + (clientY - r.top) / r.height * 668 / VUE.z;
  const z0 = VUE.z, z1 = borne(z0 * f, 1, ZMAX);
  if (z1 === z0) return;
  const fx = (ux - VUE.x) / (1022 / z0), fy = (uy - VUE.y) / (668 / z0);
  VUE.z = z1; VUE.x = ux - fx * 1022 / z1; VUE.y = uy - fy * 668 / z1;
  planifierDessin();
}
function zoomerMonde(f, clientX, clientY) {
  const r = $("carteSvg").getBoundingClientRect(), C = MONDE.cam, v = vueMonde();
  const wx = v.x + (clientX - r.left) / C.ppu, wy = v.y + (clientY - r.top) / C.ppu;
  const p1 = borne(C.ppu * f, ppuMin(), ppuMax());
  if (p1 === C.ppu) return;
  C.ppu = p1;
  C.cx = wx - ((clientX - r.left) - r.width / 2) / p1;
  C.cy = wy - ((clientY - r.top) - r.height / 2) / p1;
  appliquerCamera(); planifierDessin(); majFocus();
}

// en suivi : le point de l'écran où est le personnage. Le zoom se fait sur lui sans le déplacer à l'écran (avant, sur
// le centre : dézoomé au maximum, la caméra ne pouvait pas être sur lui, et elle partait d'un coup vers lui en zoomant)
function ecranPerso() {
  const p = posPerso(), r = p && modeMonde() ? monde(p.pz) : null;
  if (!r) return null;
  const s = $("carteSvg").getBoundingClientRect(), v = vueMonde(), C = MONDE.cam;
  return [s.left + (r.x + p.x / 100 * r.w - v.x) * C.ppu, s.top + (r.y + p.y / 100 * r.h - v.y) * C.ppu];
}

function brancherZoom() {
  const s = $("carteSvg");
  s.addEventListener("wheel", (ev) => {
    ev.preventDefault();
    const f = Math.pow(1.0018, -ev.deltaY);
    // zoom avant : le suivi du personnage continue ; zoom arrière (vue d'ensemble) : il s'arrête
    utilisateurBouge(f >= 1);
    // en suivi, on zoome sur le personnage et pas sous la souris
    const r0 = s.getBoundingClientRect(), [zx, zy] = suiviPerso ? ecranPerso() || [r0.left + r0.width / 2, r0.top + r0.height / 2] : [ev.clientX, ev.clientY];
    if (modeMonde()) zoomerMonde(f, zx, zy); else zoomerSimple(f, zx, zy);
  }, { passive: false });
  let glisse = null, bouge = false;
  s.addEventListener("mousedown", (ev) => {
    if (ev.button !== 0) return;
    glisse = { cx: ev.clientX, cy: ev.clientY, x: VUE.x, y: VUE.y, mx: MONDE.cam.cx, my: MONDE.cam.cy }; bouge = false;
  });
  window.addEventListener("mousemove", (ev) => {
    if (!glisse) return;
    const dx = ev.clientX - glisse.cx, dy = ev.clientY - glisse.cy;
    if (!bouge && Math.hypot(dx, dy) < 4) return;
    if (!bouge) utilisateurBouge();
    bouge = true;
    const r = s.getBoundingClientRect();
    if (modeMonde()) { MONDE.cam.cx = glisse.mx - dx / MONDE.cam.ppu; MONDE.cam.cy = glisse.my - dy / MONDE.cam.ppu; appliquerCamera(); }
    else { VUE.x = glisse.x - dx / r.width * 1022 / VUE.z; VUE.y = glisse.y - dy / r.height * 668 / VUE.z; appliquerVue(); }
    $("bulle").hidden = true;
  });
  window.addEventListener("mouseup", () => {
    if (glisse && bouge) { setTimeout(() => { bouge = false; }, 0); if (modeMonde()) { planifierDessin(); majFocus(); } }
    glisse = null;
  });
  // un glisser ne doit pas ouvrir la page Wowhead du marqueur sur lequel il se termine
  s.addEventListener("click", (ev) => {
    if (bouge) { ev.stopPropagation(); ev.preventDefault(); return; }
    // un clic sur le fond d'une zone vue de loin : on s'y pose
    if (modeMonde() && !ev.target.closest("[data-url],[data-dj]")) {
      const r = s.getBoundingClientRect(), v = vueMonde();
      const wx = v.x + (ev.clientX - r.left) / MONDE.cam.ppu, wy = v.y + (ev.clientY - r.top) / MONDE.cam.ppu;
      let z = null, aire = Infinity;
      for (const [k, q] of Object.entries(MONDE.zones)) if (wx >= q.x && wx <= q.x + q.w && wy >= q.y && wy <= q.y + q.h && q.w * q.h < aire && !(q.ville && q.w * MONDE.cam.ppu < 110)) { z = +k; aire = q.w * q.h; }
      if (z && MONDE.zones[z].w * MONDE.cam.ppu < VOIR_TOUT) { utilisateurBouge(); choisirZone(z); }
    }
  }, true);
  const centre = () => { const r = s.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const bouton = (f) => () => { utilisateurBouge(f >= 1); const [a, b] = (suiviPerso && ecranPerso()) || centre(); if (modeMonde()) zoomerMonde(f, a, b); else zoomerSimple(f, a, b); };
  $("zoomPlus").onclick = bouton(1.5);
  $("zoomMoins").onclick = bouton(1 / 1.5);
  const zv = $("zoomVal");
  zv.onkeydown = (ev) => { if (ev.key === "Enter") zv.blur(); if (ev.key === "Escape") { zv.value = ""; zv.blur(); } };
  zv.onfocus = () => zv.select();
  zv.onchange = () => { const v = parseFloat(String(zv.value).replace(",", ".")); if (v > 0) poserZoom(v); };
  zv.onblur = () => { if (!zv.value) dessiner(); };
  brancherCible();
  $("zoomTout").onclick = () => {
    utilisateurBouge();
    if (modeMonde()) volerVers((MONDE.lim.x0 + MONDE.lim.x1) / 2, (MONDE.lim.y0 + MONDE.lim.y1) / 2, 0); else { Object.assign(VUE, { z: 1, x: 0, y: 0 }); dessiner(); }
  };
}
