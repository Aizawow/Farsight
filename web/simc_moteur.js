// Farsight : moteur de combat de l'onglet Simulation Craft (mage Givre contre un boss de niveau 63).
// Chargé par la page (simc.js) et par les fils de calcul (simc_worker.js) : aucune dépendance, des nombres en entrée.
//
// Un combat est joué sort par sort, du pull à la fin de la durée réglée, chaque jet tiré au hasard : toucher, critique,
// Fingers of Frost, Winter's Chill, Missile Barrage, déclenchements des objets. Le mana suit le combat (régénération
// continue, règle des 5 secondes, gemmes, potion, Évocation, Innervate). N combats donnent la moyenne et sa marge.
//
// Sources (voir aussi l'en-tête de simc.js) :
// - wowsims/forever (simulateur communautaire de Forever, calé sur des journaux de combat) : sim/core/target.go (17 %
//   de raté contre un boss 3 niveaux au-dessus), sim/core/spell_result.go (pas de raté minimum de 1 % sur Forever, le
//   toucher s'ajoute aux 83 %), sim/core/spell_resistances.go (pas de résistance partielle sans résistance de la
//   cible, ni pour son niveau), sim/core/mana.go et EV-0253 (Esprit : Esprit/4 par seconde jusqu'à 50, 6,25 + Esprit/8
//   au-delà ; régénération continue, règle des 5 secondes), sim/mage/mana_gems.go et sim/core/consumes_potions.go
//   (gemme ou potion prise quand tout son mana tient dans la barre, la meilleure gemme d'abord), sim/mage/evocation.go
//   (Évocation sous 10 % de mana), ui/frost.apl.json (priorités : Cold Snap quand Cone of Cold a 7 s ou plus de
//   recharge, Cone of Cold à 5 charges de Winter's Chill, Ice Lance en file derrière Frostbolt à la dernière charge de
//   Fingers of Frost, Ice Barrier quand Frigid Power a 3 s ou moins), EV-0171 (Ice Lance : 0,115 de la puissance) ;
// - client Forever (tables SpellCooldowns, SpellCategories, SpellEffect, SpellDuration) : Évocation 8 s, +1500 % de
//   régénération et 100 % pendant l'incantation, recharge 8 min ; Cold Snap 10 min hors temps global ; Mage Armor 50 %
//   de régénération pendant l'incantation ; Ice Lance 8 s de recharge (catégorie partagée avec Fire Blast).
// - Arcane Missiles sur Missile Barrage quand il ne reste aucune charge de Fingers of Frost : guide Frost de Wowhead
//   Forever (wowsims ne le lance pas).
"use strict";

// générateur xorshift32 : un flux par usage (toucher, critique, procs de talents, procs d'objets) et par combat. Le
// combat i a les mêmes tirages quel que soit l'équipement : deux ensembles se comparent sur les mêmes combats.
function scAlea(i, flux) {
  let x = ((0x9E3779B9 ^ Math.imul(i + 1, 2654435761) ^ Math.imul(flux + 1, 0x85EBCA6B)) >>> 0) || 1;
  const f = () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4294967296; };
  f(); f(); f();
  return f;
}

// Pénétration des sorts (wowsims/forever, sim/core/spell_resistances.go, EV-0091, EV-0142) : la part moyenne vaut
// pénétration / (pénétration + 8 × niveau + 19), soit / (pén. + 499) au niveau 60, résistance de la cible déduite (0 ici).
// Au-delà de la résistance, elle devient un bonus : chaque coup qui touche (sorts binaires compris depuis le correctif du
// 2026-11-19) tire 0, 1 ou 2 dixièmes de dégâts en plus (chances 1 − 7,5a, 5a, 2,5a jusqu'à a = 10 %). Sous 1 % de part,
// rien. Rend les chances de 0 à 10 dixièmes.
function scChancesPenetration(pen) {
  const a = pen > 0 ? pen / (pen + 8 * 60 + 19) : 0;
  const c = new Array(11).fill(0);
  if (a < 0.01) { c[0] = 1; return c; }
  if (a <= 0.1) { c[0] = 1 - 7.5 * a; c[1] = 5 * a; c[2] = 2.5 * a; return c; }
  // au-delà de 10 % : chaque pas de 10 % à moins de 20 % de a, à 0,5 − 2,5 |x − a|
  for (let k = 0; k <= 10; k++) c[k] = Math.max(0, 0.5 - 2.5 * Math.abs(k / 10 - a));
  const s = c.reduce((x, y) => x + y, 0);
  return c.map((x) => x / s);
}
function scBonusPenetration(c, u) {
  if (!c || c[0] >= 1) return 1;
  let cumul = 0;
  for (let k = 0; k <= 10; k++) { cumul += c[k]; if (u < cumul) return 1 + Math.min(0.75, 0.1 * k); }
  return 1;
}

// p : paramètres numériques (scParams dans simc.js). Joue les combats debut..fin-1.
// Rend le dps de chaque combat et les sommes utiles à l'affichage.
function scMoteur(p, debut, fin) {
  const n = fin - debut;
  const dps = new Float32Array(n);
  const tot = { fb: 0, il: 0, coc: 0, am: 0, armes: 0, sorts: 0, geles: 0, oom: 0, evoc: 0, gemmes: 0, potions: 0, n };
  for (let k = 0; k < n; k++) dps[k] = scCombat(p, debut + k, tot) / p.T;
  return { dps, tot };
}

function scCombat(p, i, tot) {
  const rH = scAlea(i, 0), rC = scAlea(i, 1), rP = scAlea(i, 2), rI = scAlea(i, 3), rR = scAlea(i, 4);
  const T = p.T, GCD = 1.5, MAX = p.manaMax;
  let t = 0, mana = MAX, dg = 0;
  let cinq = -100;                       // dernière dépense de mana (règle des 5 secondes)
  let fof = 0, fofFin = 0, mb = false, mbFin = 0, wc = 0, wcFin = 0;
  let ilPret = 0, cocPret = 0, csPret = p.coldSnap ? 0 : Infinity, ibPret = 0, frigidFin = 0;
  let gemCd = 0, gemI = 0, potCd = 0, evocPret = p.evocDur ? 0 : Infinity, innerv = p.innervate, innervFin = -1;
  const procFin = new Float64Array(p.procs.length);
  // effets à l'utilisation des objets (hors temps global) : lancés dès qu'ils sont prêts ; le mana rendu (d'un coup ou
  // sur quelques secondes), quand il tient entier dans la barre (comme une potion). Un effet a sa fenêtre (usFin) et,
  // pour Mindtap, un contrecoup sur soi plus long (apFin : −60 Intelligence pendant 2 min).
  const usages = p.usages || [], nU = usages.length;
  const usPret = new Float64Array(nU), usFin = new Float64Array(nU).fill(-1), apFin = new Float64Array(nU).fill(-1);
  const procsDeg = p.procsDeg || [];
  // coût d'un sort, réductions des bijoux actives déduites
  const cout = (c) => {
    for (let j = 0; j < nU; j++) if (usages[j].cout && t < usFin[j]) c -= usages[j].cout;
    return Math.max(0, c);
  };
  // somme d'un champ des effets actifs à l'instant u (fenêtre principale, puis contrecoup)
  const actif = (champ, u) => {
    let s = 0;
    for (let j = 0; j < nU; j++) {
      const x = usages[j];
      if (x[champ] && u < usFin[j]) s += x[champ];
      if (x.apres && x.apres[champ] && u < apFin[j]) s += x.apres[champ];
    }
    return s;
  };
  const maxi = () => MAX + actif("maxi", t);
  const critNow = () => p.crit + actif("crit", t);
  // Ice Barrier lancé avant le pull (APL de wowsims) : Frigid Power court déjà
  if (p.ib) { mana -= p.ib.cout; cinq = -GCD; frigidFin = 60 - GCD; ibPret = 30 - GCD; }

  // régénération par seconde à l'instant u
  // (Esprit des effets actifs compris, et mana rendu sur la durée, qui ne suit pas la règle des 5 secondes)
  const taux = (u) => {
    const e = p.esprit + (nU ? actif("regen", u) : 0), plus = p.mp5s + (nU ? actif("manaSec", u) : 0);
    if (u < innervFin) return e * 5 + plus;
    return (u < cinq + 5 ? e * p.part : e) + plus;
  };
  // avance le temps de dt, mana régénéré compris (coupé aux changements de taux)
  const avancer = (dt) => {
    const fin = t + dt;
    while (t < fin - 1e-9) {
      let b = fin;
      if (t < cinq + 5 && cinq + 5 < b) b = cinq + 5;
      if (t < innervFin && innervFin < b) b = innervFin;
      for (let j = 0; j < nU; j++) {
        if (t < usFin[j] && usFin[j] < b) b = usFin[j];
        if (t < apFin[j] && apFin[j] < b) b = apFin[j];
      }
      mana = Math.min(maxi(), mana + taux(t) * (b - t));
      t = b;
    }
    t = fin;
  };
  const depenser = (c) => { mana -= c; cinq = t; };
  // puissance des sorts à l'instant, déclenchements d'objets compris
  const puissance = () => {
    let sp = p.sp;
    for (let j = 0; j < p.procs.length; j++) if (t < procFin[j]) sp += p.procs[j].sp;
    for (let j = 0; j < nU; j++) if (usages[j].sp && t < usFin[j]) sp += usages[j].sp;
    return sp;
  };
  // un sort qui touche : déclenchements des objets (un tirage par objet, toujours). duree : temps d'incantation du
  // sort, au moins 1,5 s (wowsims/forever EV-0025, EV-0219). debut : départ d'Arcane Missiles, qui ne fait tirer que les
  // armes à dégâts (mesuré pour elles, EV-0025).
  const procsObjets = (duree, debut) => {
    if (!debut) for (let j = 0; j < p.procs.length; j++) {
      const pr = p.procs[j], u = rI();
      const ch = pr.ch ? pr.ch : pr.ppm * Math.max(duree, GCD) / 60;
      if (u < ch) { if (pr.d) procFin[j] = t + pr.d; if (pr.mana) mana = Math.min(maxi(), mana + pr.mana); }
    }
    // armes à dégâts (Blade of Eternal Darkness, Kindling Stave) : le sort déclenché tire son toucher et son critique
    // (×1,5, hors Givre), sans puissance des sorts ; le mana rendu l'est même s'il est résisté (EV-0025)
    for (let j = 0; j < procsDeg.length; j++) {
      const pr = procsDeg[j], u = rI(), uh = rI(), uc = rI(), ur = rI();
      if (u >= pr.ppm * Math.max(duree, GCD) / 60) continue;
      if (pr.mana) mana = Math.min(maxi(), mana + pr.mana);
      if (pr.deg && uh < toucherNow()) {
        const x = (uc < critNow() ? pr.deg * 1.5 : pr.deg) * scBonusPenetration(p.penChances, ur);
        dg += x; tot.armes = (tot.armes || 0) + x;
      }
    }
  };
  const givre = () => p.givre * (t < frigidFin ? p.frigid : 1);
  const toucherNow = () => Math.min(1, p.toucher + actif("toucher", t));
  // jet de toucher, de critique et de pénétration d'un sort (trois tirages, toujours)
  const jet = (D, crit, mult) => {
    const uh = rH(), uc = rC(), ur = rR();
    if (uh >= toucherNow()) return -1;
    return (uc < crit ? D * mult : D) * scBonusPenetration(p.penChances, ur);
  };
  // mana des outils (hors temps global) : gemmes, potion, Innervate, puis Évocation sous 10 %
  const outils = () => {
    for (let j = 0; j < nU; j++) {
      const u = usages[j];
      if (t < usPret[j] || T - t < 1) continue;
      // mana d'un coup ou sur quelques secondes (pas Mark of the Dragon Lord, 30 min) : seulement s'il tient entier,
      // contrecoup sur le maximum compris
      const rendu = (u.mana || 0) + (u.manaSec && u.d <= 60 ? u.manaSec * u.d : 0);
      if (rendu && mana + rendu > maxi() + (u.apres?.maxi || 0)) continue;
      if (u.mana) mana += u.mana;
      usFin[j] = t + (u.d || 0); usPret[j] = t + u.cd; tot.usages = (tot.usages || 0) + 1;
      if (u.apres) { apFin[j] = t + u.apres.d; mana = Math.min(mana, maxi()); }
    }
    if (gemI < p.gemmes.length && t >= gemCd && mana + p.gemmes[gemI] <= maxi()) {
      mana += p.gemmes[gemI++]; gemCd = t + p.gemCd; tot.gemmes++;
    }
    if (p.potion && t >= potCd && mana + p.potion <= maxi()) { mana += p.potion; potCd = t + p.potCd; tot.potions++; }
    if (innerv && mana + p.esprit * 4 * 20 <= maxi()) { innerv = false; innervFin = t + 20; }
    if (t >= evocPret && mana < 0.1 * maxi() && T - t > 2) {
      // canalisée : régénération de l'Esprit (×16 pour 12051), entière pendant l'incantation, plus le mana/5 s
      const d = Math.min(p.evocDur, T - t);
      mana = Math.min(maxi(), mana + (p.esprit * p.evocMult + p.mp5s) * d + p.evocPlus * d / p.evocDur);
      t += d; evocPret = t + 480; tot.evoc++;
    }
  };
  // attend d'avoir le mana d'un sort (pas de 0,1 s, comme la barre de mana de wowsims)
  const attendre = (c) => {
    while (mana < c && t < T) { avancer(0.1); tot.oom += 0.1; }
    return mana >= c;
  };
  // temps mort entre deux actions (part du combat passée à autre chose qu'à lancer : réglage « Temps passé à lancer »)
  const pause = (d) => { if (p.pause > 0) avancer(d * p.pause); };
  const expirer = () => {
    if (fof && t >= fofFin) fof = 0;
    if (mb && t >= mbFin) mb = false;
    if (wc && t >= wcFin) wc = 0;
  };

  while (t < T) {
    expirer();
    outils();
    if (t >= T) break;
    // Cold Snap : Cone of Cold remis à zéro quand sa recharge a encore 7 s ou plus (hors temps global)
    if (p.coc && t >= csPret && cocPret - t >= 7) { cocPret = t; csPret = t + 600; }
    // Cone of Cold à 5 charges de Winter's Chill
    if (p.coc && wc >= 5 && t >= cocPret && mana >= cout(p.coc.cout)) {
      depenser(cout(p.coc.cout));
      const gele = fof > 0;
      if (gele) fof--;
      const sp = puissance();
      const D = (p.coc.moy + (p.coc.coef + 0.07 * wc) * sp) * p.coc.amel * (1 + 0.2 * wc) * givre();
      const x = jet(D, Math.min(1, critNow() + (gele ? p.shatter : 0)), p.mult);
      const u = rP(); rP(); rP();
      wc = 0; cocPret = t + 10;
      if (x >= 0) { dg += x; tot.coc += x; procsObjets(GCD); if (p.fofCh && u < p.fofP) { fof = p.fofCh; fofFin = t + 15; } }
      tot.sorts++; if (gele) tot.geles++;
      avancer(GCD); pause(GCD);
      continue;
    }
    // Ice Barrier quand Frigid Power a 3 s ou moins
    if (p.ib && frigidFin - t <= 3 && t >= ibPret) {
      if (!attendre(cout(p.ib.cout))) break;
      depenser(cout(p.ib.cout));
      frigidFin = t + 60; ibPret = t + 30;
      avancer(GCD); pause(GCD);
      continue;
    }
    // Arcane Missiles sur Missile Barrage, sans charge de Fingers of Frost : 5 missiles en 2,5 s, gratuit
    if (mb && fof === 0) {
      mb = false;
      procsObjets(GCD, true);
      for (let m = 0; m < 5; m++) {
        avancer(0.5);
        const x = jet((p.am.moy + p.am.coef * puissance()) * p.arcanes, Math.min(1, critNow()), 1.5);
        if (x >= 0) { dg += x; tot.am += x; procsObjets(0.5); if (fof > 0) fof--; }
      }
      tot.sorts++;
      pause(2.5);
      continue;
    }
    // Frostbolt, et Ice Lance en file juste derrière s'il reste une seule charge de Fingers of Frost
    if (!attendre(cout(p.fb.cout))) break;
    const combo = p.il && fof === 1 && t + p.cast >= ilPret;
    depenser(cout(p.fb.cout));
    avancer(p.cast);
    if (fof && t >= fofFin) fof = 0;
    const gele = fof > 0;
    if (gele) fof--;
    {
      const sp = puissance();
      const x = jet((p.fb.base + p.fb.coef * sp) * givre(), Math.min(1, critNow() + (gele ? p.shatter : 0)), p.mult);
      const u1 = rP(), u2 = rP(), u3 = rP();
      if (x >= 0) {
        dg += x; tot.fb += x;
        procsObjets(p.cast);
        if (u1 < p.wc) { wc = Math.min(5, wc + 1); wcFin = t + 15; }
        if (u2 < p.mb) { mb = true; mbFin = t + 15; }
        if (p.fofCh && u3 < p.fofP) { fof = p.fofCh; fofFin = t + 15; }
      }
      tot.sorts++; if (gele) tot.geles++;
    }
    if (combo && t >= ilPret && mana >= cout(p.il.cout)) {
      depenser(cout(p.il.cout));
      const sp = puissance();
      const x = jet((p.il.moy + p.il.coef * sp) * (gele ? 4 : 1) * givre(), Math.min(1, critNow() + (gele ? p.shatter : 0)), p.mult);
      const u = rP();
      ilPret = t + 8;
      if (x >= 0) { dg += x; tot.il += x; procsObjets(GCD); if (gele && u < p.wc) { wc = Math.min(5, wc + 1); wcFin = t + 15; } }
      tot.sorts++; if (gele) tot.geles++;
      avancer(GCD); pause(p.cast + GCD);
    } else pause(p.cast);
  }
  return dg;
}

if (typeof self !== "undefined" && typeof window === "undefined") {
  // fil de calcul : { id, p, debut, fin } -> { id, dps, tot }
  self.onmessage = (e) => {
    const { id, p, debut, fin } = e.data;
    const r = scMoteur(p, debut, fin);
    self.postMessage({ id, dps: r.dps, tot: r.tot }, [r.dps.buffer]);
  };
}
