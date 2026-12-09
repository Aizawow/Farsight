// Farsight : atelier de l'onglet Métiers (chargé après modules.js).
//  - Plan de montée : à chaque point de métier, la recette qui coûte le moins pour gagner ce point, en prenant
//    d'abord ce que tu as dans tes sacs et ta banque, puis le moins cher entre le marchand et l'hôtel des ventes.
//  - Sacs et banque : ce qui sert au plan, ce qui sert plus tard, et le reste à vendre (marchand ou HV).
// Prix : data/base/prix.json (marchands, tirés du jeu) et /api/hv (tes scans d'HV relevés par NaowhForever).
"use strict";

const AT = { prix: null, hv: null, hvV: 0 };
const METIERS_ARTISANAT = [197, 333, 171, 164, 165, 202, 185, 129];
const COUPE_HV = 0.95;                 // l'HV garde 5 % de la vente

async function chargerAtelier() {
  AT.prix = await fetch("data/base/prix.json?v=20261127a").then((r) => r.json()).catch(() => null);
  await lireHv();
  setInterval(lireHv, 60000);
  const vue = localStorage.getItem("fr_metVue") || "recettes";
  document.querySelectorAll("#metVues button").forEach((b) => {
    b.classList.toggle("actif", b.dataset.v === vue);
    b.onclick = () => {
      localStorage.setItem("fr_metVue", b.dataset.v);
      document.querySelectorAll("#metVues button").forEach((x) => x.classList.toggle("actif", x === b));
      MOD.cles = {};
      dessiner();
    };
  });
  $("metFormateur").checked = lire("fr_metFormateur", true);
  $("metFormateur").onchange = () => { localStorage.setItem("fr_metFormateur", JSON.stringify($("metFormateur").checked)); MOD.cles = {}; dessiner(); };
}
async function lireHv() {
  try {
    const r = await fetch("/api/hv", { cache: "no-store" });
    AT.hv = r.ok ? await r.json() : null;
  } catch { AT.hv = null; }
  AT.hvV++;
}
const vueMetiers = () => localStorage.getItem("fr_metVue") || "recettes";

// ------------------------------------------------------------------ prix
// les prix relevés pour ton royaume et ta faction (sinon le relevé le plus fourni de ta faction)
function royaumeHv(c) {
  const R = AT.hv?.royaumes || {};
  const fac = c.s?.faction || "Horde";
  if (c.s?.realm && R[`${c.s.realm}-${fac}`]) return { cle: `${c.s.realm}-${fac}`, ...R[`${c.s.realm}-${fac}`] };
  let mieux = null;
  for (const [cle, d] of Object.entries(R)) {
    if (cle.endsWith("-" + fac) && (!mieux || Object.keys(d.p).length > Object.keys(mieux.p).length)) mieux = { cle, ...d };
  }
  return mieux;
}
const venteMarchand = (id) => AT.prix?.o?.[id]?.[0] || 0;
const achatMarchand = (id) => AT.prix?.o?.[id]?.[1] || 0;
const prixHv = (H, id) => H?.p?.[id] || 0;
// acheter une unité : le moins cher entre un marchand et l'HV
function achat(H, id) {
  const m = achatMarchand(id), h = prixHv(H, id);
  if (m && (!h || m <= h)) return { u: m, src: "marchand" };
  if (h) return { u: h, src: "HV" };
  return null;
}
function argent(cuivre, net) {
  cuivre = Math.round(cuivre || 0);
  if (!cuivre) return net ? "0" : "—";
  const neg = cuivre < 0 ? "−" : "";
  cuivre = Math.abs(cuivre);
  const po = Math.floor(cuivre / 10000), pa = Math.floor(cuivre / 100) % 100, pc = cuivre % 100;
  return neg + [po && `<span class="po">${po.toLocaleString(LOCALE)} ${L("po", "g")}</span>`, pa && `<span class="pa">${pa} ${L("pa", "s")}</span>`,
    !po && pc && `<span class="pc">${pc} ${L("pc", "c")}</span>`].filter(Boolean).join(" ");
}
const dateScan = (t) => t ? new Date(t * 1000).toLocaleDateString(LOCALE, { day: "numeric", month: "short" }) : "";

// ------------------------------------------------------------------ ce que tu as
function stockPerso(c) {
  const sacs = {}, banque = {};
  for (const [id, n] of Object.entries(c.s?.sacs || {})) sacs[id] = n;
  let srcBanque = null;
  if (c.s?.banque && Object.keys(c.s.banque).length) {
    Object.assign(banque, c.s.banque);
    srcBanque = c.s.banqueLue ? L(`relevée le ${dateScan(c.s.banqueLue)}`, `read on ${dateScan(c.s.banqueLue)}`) : L("relevée par l'addon Farsight", "read by the Farsight addon");
  } else {
    // banque vue par NaowhForever (tant que l'addon Farsight ne l'a pas encore relevée)
    const nom = (persoVu() || "").replace("-", " ");
    const B = AT.hv?.banques || {};
    const cle = (c.s?.realm && `${c.s.realm}-${c.s.faction || "Horde"}`) || royaumeHv(c)?.cle;
    const b = B[cle]?.[nom] || Object.values(B).find((p) => p[nom])?.[nom];
    if (b) { Object.assign(banque, b); srcBanque = L("vue par NaowhForever", "seen by NaowhForever"); }
  }
  const total = { ...sacs };
  for (const [id, n] of Object.entries(banque)) total[id] = (total[id] || 0) + n;
  return { sacs, banque, total, srcBanque };
}

// ------------------------------------------------------------------ plan de montée
// chance de gagner un point (formule du jeu : 100 % en orange, puis (gris − rang) / (gris − jaune))
function chancePoint(r, rang) {
  if (rang >= r.gris) return 0;
  if (rang < r.jaune || r.gris <= r.jaune) return 1;
  return (r.gris - rang) / (r.gris - r.jaune);
}
const estFormateur = (r) => r.src?.some((s) => s[0] === "formateur");
// rang pour apprendre une recette : celui du patron, sinon (formateur : donnée du serveur, absente du client) son
// rang jaune, au plus tard ; le plan ne propose donc jamais une recette que tu ne peux pas encore apprendre
const rangApprentissage = (r) => r.rang ?? r.jaune ?? 1;

function planMontee(c, metier, avecFormateur, reste) {
  const liste = MOD.metiers?.recettes?.[NOM_METIER_LONG[metier]] || [];
  const connues = recettesConnues(c, metier) || new Set();
  const rang0 = rangMetier(c, metier);
  const cap = c.s?.skills?.[metier]?.[1] || 300;
  const H = royaumeHv(c);
  // les doublons de Forever (même nom, autre sort) ne comptent pas comme une recette à apprendre
  const nomsConnus = new Set(liste.filter((r) => connues.has(r.sp)).map((r) => r.nom));
  const vus = new Set();
  const cand = liste.filter((r) => {
    if (connues.has(r.sp)) return true;
    if (!avecFormateur || !estFormateur(r) || nomsConnus.has(r.nom) || vus.has(r.nom)) return false;
    vus.add(r.nom);
    return true;
  });
  // objets que tu sais fabriquer toi-même (étoffes, baguettes runiques...) : fabriqués si c'est moins cher
  const fab = {};
  for (const r of cand) if (r.obj && connues.has(r.sp) && !fab[r.obj]) fab[r.obj] = r;
  const bilan = { stock: {}, achats: {}, fabs: {}, sansPrix: new Set() };

  // coût de q unités de l'objet i : ton stock d'abord (gratuit), puis l'achat ou la fabrication
  const couter = (i, q, prof, garder) => {
    const pris = Math.min(q, Math.max(0, reste[i] || 0));
    if (garder && pris > 0) { reste[i] -= pris; bilan.stock[i] = (bilan.stock[i] || 0) + pris; }
    const manque = q - pris;
    if (manque <= 1e-9) return 0;
    const a = achat(H, i);
    const r = prof < 2 ? fab[i] : null;
    let viaFab = Infinity;
    if (r) viaFab = r.comp.reduce((t, [ci, cq]) => t + couter(ci, cq * manque, prof + 1, false), 0);
    if (a && a.u * manque <= viaFab) {
      if (garder) { const b = bilan.achats[i] ||= { q: 0, src: a.src, u: a.u }; b.q += manque; }
      return a.u * manque;
    }
    if (viaFab < Infinity) {
      if (garder) {
        bilan.fabs[r.sp] = (bilan.fabs[r.sp] || 0) + manque;
        for (const [ci, cq] of r.comp) couter(ci, cq * manque, prof + 1, true);
      }
      return viaFab;
    }
    if (!garder) bilan.sansPrix.add(i);
    return Infinity;
  };

  const etapes = [];
  let rang = rang0;
  let arret = null;
  while (rang < cap) {
    let mieux = null;
    for (const r of cand) {
      if (!connues.has(r.sp) && rangApprentissage(r) > rang) continue;
      const p = chancePoint(r, rang);
      if (p <= 0) continue;
      const n = 1 / p;
      let cout = 0;
      for (const [i, q] of r.comp) { cout += couter(i, q * n, 0, false); if (cout === Infinity) break; }
      if (cout === Infinity) continue;
      const revente = r.obj ? venteMarchand(r.obj) * n : 0;
      const score = cout - revente + n * 0.01;                  // à coût égal : moins de fabrications
      if (!mieux || score < mieux.score) mieux = { r, n, cout, revente, score };
    }
    if (!mieux) { arret = rang; break; }
    for (const [i, q] of mieux.r.comp) couter(i, q * mieux.n, 0, true);
    if (mieux.r.obj) reste[mieux.r.obj] = (reste[mieux.r.obj] || 0) + mieux.n;   // l'objet fabriqué peut resservir
    const der = etapes[etapes.length - 1];
    if (der && der.r === mieux.r) { der.fin = rang + 1; der.n += mieux.n; der.cout += mieux.cout; der.revente += mieux.revente; }
    else etapes.push({ r: mieux.r, debut: rang, fin: rang + 1, n: mieux.n, cout: mieux.cout, revente: mieux.revente });
    rang++;
  }
  const aApprendre = [...new Set(etapes.filter((e) => !connues.has(e.r.sp)).map((e) => e.r))];
  return { metier, rang0, cap, rangFin: rang, arret, etapes, bilan, aApprendre, H, connues };
}

// ------------------------------------------------------------------ affichage : plan
const nomObjet = (id) => MOD.objets?.[id]?.n || `${L("objet", "item")} ${id}`;
const lienObjet = (id, txt) => `<a class="wh qual${MOD.objets?.[id]?.q ?? 1}" href="${lienWowhead("item", id)}" target="_blank" rel="noopener">${esc(txt ?? nomObjet(id))}</a>`;
function marchandProche(id, c) {
  const l = AT.prix?.v?.[id];
  if (!l) return "";
  const fac = c.s?.faction === "Alliance" ? "A" : "H";
  const amis = l.map((n) => [n, AT.prix.pnj[n]]).filter(([, p]) => p && (!p.f || p.f.includes(fac)));
  const ici = carteJoueur();
  const p = (amis.find(([, p]) => p.pts[ici]) || amis[0])?.[1];
  if (!p) return "";
  const z = p.pts[ici] ? ici : Object.keys(p.pts)[0];
  return ` <span class="petit">· ${esc(p.n)}, ${ZONE_NOM[z] || "?"} ${p.pts[z].map(Math.round).join(", ")}</span>`;
}

function htmlPlan(c, P) {
  const nom = METIER[P.metier] || NOM_METIER_LONG[P.metier];
  if (!c.s?.skills?.[P.metier]) return `<div class="vide">${L(`Ce personnage n'a pas appris ${nom}.`, `This character hasn't learned ${nom}.`)}</div>`;
  if (!P.connues.size) return `<div class="vide">${L(`Recettes connues pas encore relevées : ouvre une fois ta fenêtre de ${nom} en jeu, puis /reload.`, `Known recipes not read yet. Open your ${nom} window once in game, then /reload.`)}</div>`;
  const B = P.bilan;
  const achats = Object.entries(B.achats).map(([i, a]) => ({ i, q: Math.ceil(a.q - 1e-6), src: a.src, u: a.u }));
  const coutAchats = achats.reduce((t, a) => t + a.q * a.u, 0);
  const revente = P.etapes.reduce((t, e) => t + e.revente, 0);
  const valStock = Object.entries(B.stock).reduce((t, [i, q]) => t + Math.max(venteMarchand(i), prixHv(P.H, i) * COUPE_HV) * q, 0);
  let h = `<div class="resume">`;
  h += P.etapes.length
    ? `<div><b>${nom} ${P.rang0} → ${P.rangFin}</b>${P.rangFin >= P.cap ? L(" (plafond de ton rang actuel)", " (cap of your current rank)") : ""}</div>`
      + `<div>${L("À acheter :", "To buy")} <b>${argent(coutAchats, true)}</b>${revente ? ` · ${L("revente des objets faits au marchand :", "selling the crafted items to a vendor")} ${argent(revente)}` : ""}</div>`
      + `<div class="petit">${L("Pris dans tes sacs et ta banque :", "Taken from your bags and bank,")} ${Object.keys(B.stock).length} ${L("composants (valeur", "reagents (worth")} ${argent(valStock, true)}).</div>`
    : `<div><b>${nom} ${P.rang0}</b> ${L(": aucune recette ne fait monter d'un point avec les prix connus.", "no recipe gives a skill point with the known prices.")}</div>`;
  if (P.rangFin < P.cap && P.arret != null) {
    const sp = [...B.sansPrix].slice(0, 6).map((i) => lienObjet(i)).join(", ");
    h += `<div class="petit attention">${L(`Arrêt à ${P.arret} : plus de recette jaune ou verte${sp ? `, ou composants sans prix connu (${sp} : scanne-les à l'HV)` : ""}. Regarde « Recettes » pour la suivante à apprendre.`, `Stops at ${P.arret}, no more yellow or green recipe${sp ? `, or reagents with no known price (${sp}, scan them at the AH)` : ""}. Check "Recipes" for the next one to learn.`)}</div>`;
  }
  if (P.cap < 300 && P.rangFin >= P.cap) h += `<div class="petit">${L(`Pour dépasser ${P.cap}, apprends le rang suivant chez ton formateur.`, `To go past ${P.cap}, learn the next rank from your trainer.`)}</div>`;
  const H = P.H;
  h += `<div class="petit">${L("Prix de l'HV :", "AH prices,")} ${H ? `${L("tes scans NaowhForever", "your NaowhForever scans")} (${Object.keys(H.p).length} ${L("objets", "items")}${H.t ? `, ${L("scan complet du", "full scan on")} ${dateScan(H.t)}` : ""})` : L("aucun relevé (lance le compagnon, puis scanne l'HV avec NaowhForever)", "none read (start the companion, then scan the AH with NaowhForever)")}. ${L("Coût du formateur non compté.", "Trainer costs not counted.")}</div></div>`;

  if (P.aApprendre.length) {
    h += `<div class="sec">${L("À apprendre au formateur", "Learn from the trainer")} (${P.aApprendre.length})</div>`
      + P.aApprendre.map((r) => `<div class="ligne-at"><span>${esc(r.nom)}</span><span class="petit">${r.rang != null ? L(`dès ${r.rang}`, `at ${r.rang}`) : L(`au plus tard dès ${rangApprentissage(r)}`, `by ${rangApprentissage(r)} at the latest`)}</span></div>`).join("");
  }
  h += `<div class="sec">${L("Étapes", "Steps")}</div>`;
  for (const e of P.etapes) {
    const coul = couleurRecette(e.r, e.debut);
    const comp = e.r.comp.map(([i, q]) => `${q}× ${lienObjet(i)}`).join(", ");
    h += `<div class="etape"><span class="rg">${e.debut} → ${e.fin}</span><span><i class="pt ${coul}"></i> <b>${esc(e.r.nom)}</b>`
      + ` × ${Math.ceil(e.n - 1e-6)}${connuOuNon(P, e.r)}<div class="petit">${comp}</div></span>`
      + `<span class="cout">${e.cout < 0.5 ? `<span class="petit">${L("ton stock", "your stock")}</span>` : argent(e.cout - e.revente, true)}</span></div>`;
  }
  const fabs = Object.entries(B.fabs);
  if (fabs.length) {
    const rec = Object.fromEntries((MOD.metiers.recettes[NOM_METIER_LONG[P.metier]] || []).map((r) => [r.sp, r]));
    h += `<div class="sec">${L("À fabriquer d'abord", "Craft first")}</div>` + fabs.map(([sp, n]) => `<div class="ligne-at"><span>${esc(rec[sp]?.nom || sp)} × ${Math.ceil(n - 1e-6)}</span><span class="petit">${L("moins cher que de l'acheter", "cheaper than buying it")}</span></div>`).join("");
  }
  if (achats.length) {
    h += `<div class="sec">${L("Liste de courses", "Shopping list")}</div>` + achats.sort((a, b) => b.q * b.u - a.q * a.u).map((a) =>
      `<div class="ligne-at"><span>${a.q}× ${lienObjet(a.i)} <span class="tag ${a.src === "HV" ? "hv" : "marchand"}">${a.src === "HV" ? L("HV", "AH") : L("marchand", "vendor")}</span>`
      + `${a.src === "marchand" ? marchandProche(a.i, c) : ""}</span><span class="cout">${argent(a.q * a.u)}</span></div>`).join("");
  }
  const st = Object.entries(B.stock);
  if (st.length) {
    h += `<div class="sec">${L("Pris dans tes sacs et ta banque", "Taken from your bags and bank")}</div>` + st.map(([i, q]) =>
      `<div class="ligne-at"><span>${Math.ceil(q - 1e-6)}× ${lienObjet(i)}</span><span class="petit">${L("sur", "of")} ${stockPerso(c).total[i] || 0}</span></div>`).join("");
  }
  return h;
}
const connuOuNon = (P, r) => P.connues.has(r.sp) ? "" : ` <span class="tag met">${L("à apprendre", "to learn")}</span>`;

// ------------------------------------------------------------------ affichage : sacs et banque
function htmlSacs(c, plans) {
  const S = stockPerso(c);
  const H = royaumeHv(c);
  if (!Object.keys(S.total).length) return `<div class="vide">${L("Sacs pas encore relevés : /reload en jeu.", "Bags not read yet, do a /reload in game.")}</div>`;
  const miens = METIERS_ARTISANAT.filter((m) => c.s?.skills?.[m]);
  const enchanteur = !!c.s?.skills?.[333];
  // composants encore utiles plus tard : recettes de tes métiers pas encore grises
  // (et ceux de recettes que tu n'as pas : juste signalés, ils restent à vendre)
  const plusTard = {}, sansRecette = {};
  for (const m of miens) {
    const rang = rangMetier(c, m);
    const connues = recettesConnues(c, m) || new Set();
    for (const r of MOD.metiers?.recettes?.[NOM_METIER_LONG[m]] || []) {
      if (r.gris <= rang) continue;
      const cible = connues.has(r.sp) || estFormateur(r) ? plusTard : sansRecette;
      for (const [i] of r.comp || []) (cible[i] ||= new Set()).add(METIER[m]);
    }
  }
  const livres = new Set((D.livres || []).map((b) => String(b.obj)));
  const pourPlan = {};
  for (const P of plans) for (const [i, q] of Object.entries(P.bilan.stock)) (pourPlan[i] ||= []).push([METIER[P.metier], q]);
  const groupes = { plan: [], garder: [], hv: [], marchand: [], desench: [], quete: [], rien: [] };
  for (const [id, n] of Object.entries(S.total)) {
    const o = MOD.objets?.[id] || {};
    const v = venteMarchand(id) * n, hv = prixHv(H, id) * n * COUPE_HV;
    const ligne = { id, n, o, v, hv, sacs: S.sacs[id] || 0, banque: S.banque[id] || 0 };
    if (pourPlan[id]) { ligne.note = pourPlan[id].map(([m, q]) => `${Math.ceil(q - 1e-6)} ${L("pour", "for")} ${m}`).join(", "); groupes.plan.push(ligne); continue; }
    if (o.c === 12 || o.c === 13) { groupes.quete.push(ligne); continue; }
    if (o.c === 0) { ligne.note = "consommable"; groupes.garder.push(ligne); continue; }
    if (o.c === 15 && o.sc === 1) { ligne.note = L("composant de sorts de classe", "class spell reagent"); groupes.garder.push(ligne); continue; }
    if (livres.has(id)) { ligne.note = L("livre à rendre à la bibliothèque", "book to turn in at the library"); groupes.garder.push(ligne); continue; }
    if (o.c === 2 && o.sc === 20 && c.s?.skills?.[356]) { ligne.note = L("canne à pêche", "fishing pole"); groupes.garder.push(ligne); continue; }
    if (plusTard[id]) { ligne.note = `${L("composant de", "reagent for")} ${[...plusTard[id]].join(", ")}`; groupes.garder.push(ligne); continue; }
    if (o.c === 9 && o.met && miens.includes(o.met[0])) { ligne.note = L(`patron de ${METIER[o.met[0]]}`, `${METIER[o.met[0]]} pattern`); groupes.garder.push(ligne); continue; }
    if (enchanteur && (o.c === 2 || o.c === 4) && o.q >= 2 && o.q <= 4) { groupes.desench.push(ligne); continue; }
    if (sansRecette[id]) ligne.note = `${L("composant de", "reagent for")} ${[...sansRecette[id]].join(", ")}, ${L("recette pas apprise", "recipe not learned")}`;
    const lie = o.lie === 1;                                   // lié quand ramassé : pas d'HV
    if (!lie && hv > 0 && hv > v * 1.15 && hv - v >= 50) groupes.hv.push(ligne);
    else if (v > 0) groupes.marchand.push(ligne);
    else if (!lie && hv > 0) groupes.hv.push(ligne);
    else groupes.rien.push(ligne);
  }
  const ou = (l) => [l.sacs && `${l.sacs} ${L("sacs", "bags")}`, l.banque && `${l.banque} ${L("banque", "bank")}`].filter(Boolean).join(" · ");
  const age = (id) => H?.vu?.[id] ? `${L("scan du", "scan on")} ${dateScan(H.vu[id])}` : (H?.t ? `${L("scan du", "scan on")} ${dateScan(H.t)}` : "");
  const ligne = (l, prix) => `<div class="ligne-at"><span>${l.n}× ${lienObjet(l.id)} <span class="petit">${ou(l)}${l.note ? ` · ${esc(l.note)}` : ""}</span></span>`
    + `<span class="cout">${prix(l)}</span></div>`;
  const tri = (a, b) => (b.hv || b.v) - (a.hv || a.v);
  const sec = (titre, l, prix, aide) => l.length ? `<div class="sec">${titre} (${l.length})</div>${aide ? `<div class="petit">${aide}</div>` : ""}`
    + l.sort(tri).map((x) => ligne(x, prix)).join("") : "";
  const totV = groupes.marchand.reduce((t, l) => t + l.v, 0);
  const totH = groupes.hv.reduce((t, l) => t + l.hv, 0);
  let h = `<div class="resume"><div>${L("À vendre au marchand :", "Sell to a vendor")} <b>${argent(totV, true)}</b> · ${L("à mettre à l'HV :", "put on the AH")} <b>${argent(totH, true)}</b> <span class="petit">${L("(après les 5 % de l'HV)", "(after the 5% AH cut)")}</span></div>`
    + `<div class="petit">${L("Sacs relevés au dernier /reload · banque", "Bags read at the last /reload · bank")} ${S.srcBanque || L("pas encore relevée : ouvre-la une fois en jeu, puis /reload", "not read yet, open it once in game, then /reload")}.`
    + ` ${L("Prix HV :", "AH prices,")} ${H ? L("tes scans NaowhForever", "your NaowhForever scans") : L("aucun relevé (compagnon arrêté ou HV jamais scannée)", "none read (companion stopped or AH never scanned)")}.</div></div>`;
  h += sec(L("À mettre à l'HV", "Put on the AH"), groupes.hv, (l) => `${argent(l.hv)} <span class="petit">${age(l.id)}${l.v ? ` · ${L("marchand", "vendor")} ${argent(l.v)}` : ""}</span>`,
    L("Vaut nettement plus à l'HV que chez le marchand.", "Worth much more on the AH than at a vendor."));
  h += sec(L("À vendre au marchand", "Sell to a vendor"), groupes.marchand, (l) => `${argent(l.v)}${l.hv ? ` <span class="petit">${L("HV", "AH")} ${argent(l.hv)}</span>` : ""}`);
  h += sec(L("À désenchanter", "Disenchant"), groupes.desench, (l) => `<span class="petit">${L("marchand", "vendor")} ${argent(l.v)}${l.hv ? ` · ${L("HV", "AH")} ${argent(l.hv)}` : ""}</span>`,
    L("Équipement vert ou mieux : des composants d'Enchantement (vérifie d'abord l'onglet Équipement).", "Green gear or better, gives Enchanting reagents (check the Gear tab first)."));
  h += sec(L("Sert au plan de montée", "Used by the leveling plan"), groupes.plan, (l) => `<span class="petit">${argent(Math.max(l.v, l.hv))}</span>`);
  h += sec(L("À garder", "Keep"), groupes.garder, (l) => `<span class="petit">${argent(Math.max(l.v, l.hv))}</span>`);
  h += sec(L("Quêtes et clés", "Quests and keys"), groupes.quete, () => "");
  h += sec(L("Sans valeur", "Worthless"), groupes.rien, () => "");
  return h;
}

// ------------------------------------------------------------------ point d'entrée (appelé par dessinerMetiers)
// ---------------------------------------------------------------- plan de montée de Method.gg
// data/base/method/<Métier>.json, relevé sur les guides de method.gg (étapes, matériaux par palier, formateurs)
const METH = {};
function chargerMethode(nom) {
  if (nom in METH) return;
  METH[nom] = null;
  const j = (u, def) => fetch(u, { cache: "no-cache" }).then((r) => r.ok ? r.json() : def).catch(() => def);
  Promise.all([j(`data/base/method/${encodeURIComponent(nom)}.json`, false), METH_FR ? METH_FR : j("data/base/method_fr.json", {})])
    .then(([d, fr]) => { METH_FR = fr; METH[nom] = d; MOD.cles = {}; dessiner(); });
}
// noms anglais des guides -> objet ou sort du jeu, nom français (base\method_fr.py) : lien Wowhead et traduction
let METH_FR = null;
function nomMeth(n) {
  const x = METH_FR?.[String(n || "").trim().toLowerCase().replace(/\s+/g, " ")];
  const txt = esc((LANGUE === "fr" && x?.fr) || n || "");
  if (!x) return txt;
  return `<a class="wh" href="${lienWowhead(x.id ? "item" : "spell", x.id || x.sp)}" target="_blank" rel="noopener">${txt}</a>`;
}
function htmlMethode(c, metier, G) {
  const nom = METIER[metier] || NOM_METIER_LONG[metier];
  const appris = !!c.s?.skills?.[metier];
  const rang = appris ? rangMetier(c, metier) : 0;
  const horde = (c.s?.faction || "Horde") === "Horde";
  const autre = horde ? "Alliance" : "Horde";
  // lignes de l'autre faction cachées (« Alliance: ... », « Alliance | ... », étape marquée Alliance)
  const pourMoi = (t) => !new RegExp(`^${autre}\\b`).test(String(t || "").trim());
  const plis = new Set(lire("fr_metier_plis", []));
  const section = (cle, titre, corps, n) => corps ? `<details class="sec-pli" data-pli="${cle}"${plis.has(cle) ? "" : " open"}><summary class="sec">${titre}${n != null ? ` (${n})` : ""}</summary>${corps}</details>` : "";
  const nb = (v) => v == null || v === "" ? "" : `× ${esc(String(v))}`;
  const plage = (e) => `${e.de ?? "?"}–${e.a ?? "…"}`;

  const etapes = (G.etapes || []).filter((e) => pourMoi(e.faction));
  const enCours = etapes.find((e) => !e.alternative && (e.de ?? 0) <= rang && rang < (e.a ?? 301));
  let h = `<div class="resume"><div class="meth-tete"><img src="sources/method.png" alt=""><b>${L("Plan de montée de", "Leveling plan from")} <a href="${esc(G.url)}" target="_blank" rel="noopener">Method.gg</a></b>`
    + `${G.date ? ` <span class="petit">· ${new Date(G.date).toLocaleDateString(LOCALE, { day: "numeric", month: "short", year: "numeric" })}</span>` : ""}</div>`
    + (appris ? `<div><b>${nom} ${rang}</b>${enCours ? ` · ${L("étape en cours", "current step")} ${plage(enCours)} ${nomMeth(enCours.recette)}` : ""}</div>`
      : `<div class="petit">${L(`Ce personnage n'a pas appris ${nom} : le plan est montré depuis le début.`, `This character hasn't learned ${nom}: the plan is shown from the start.`)}</div>`)
    + `</div>`;

  // étapes : faites en gris, en cours en or, les « ou » (autre choix pour la même tranche) marqués
  const ligneEt = (e) => {
    const etat = e.a != null && e.a <= rang ? " fait" : e === enCours ? " encours" : "";
    const note = e.note && !/^Quantity:/i.test(e.note) ? e.note : "";
    const det = [e.paliers ? `${L("paliers", "tiers")} ${esc(e.paliers)}` : "", e.reactifs ? esc(e.reactifs) : "", note ? esc(note) : ""].filter(Boolean);
    return `<div class="meth-et${etat}${e.alternative ? " alt" : ""}"><div class="ligne-at"><span><b class="meth-plage">${plage(e)}</b> ${nomMeth(e.recette)}`
      + `${e.alternative ? ` <span class="tag">${L("ou", "or")}</span>` : ""}${e.faction && e.faction !== "Both" ? ` <span class="petit">${esc(e.faction)}</span>` : ""}</span>`
      + `<span class="cout">${nb(e.nb)}</span></div>${det.length ? `<div class="petit meth-det">${det.join(" · ")}</div>` : ""}</div>`;
  };
  h += section("m_etapes", L("Étapes", "Steps"), etapes.map(ligneEt).join(""), etapes.length);

  // matériaux, par palier de la liste de courses du guide
  const parPalier = new Map();
  for (const m of G.materiaux || []) {
    const p = m.palier || m.tranche || "";
    if (!parPalier.has(p)) parPalier.set(p, []);
    parPalier.get(p).push(m);
  }
  const mats = [...parPalier].map(([p, l]) => `${p ? `<div class="sc-mini meth-palier">${esc(p)}</div>` : ""}`
    + l.map((m) => `<div class="ligne-at"><span>${m.objet ? nomMeth(m.objet) : esc(m.texte || "")}</span><span class="cout">${nb(m.nb)}</span></div>`).join("")).join("");
  h += section("m_mat", L("Matériaux", "Materials"), mats, (G.materiaux || []).length);

  // rangs et formateurs, tels que le guide les donne (lignes de l'autre faction cachées)
  const rangs = (G.rangs || []).map((t) => `<div class="petit meth-ligne">${esc(t).replace(/ \| /g, " · ")}</div>`).join("");
  h += section("m_rangs", L("Rangs", "Ranks"), rangs);
  const form = (G.formateurs || []).filter(pourMoi).map((t) => `<div class="petit meth-ligne">${esc(t).replace(/ \| /g, " · ")}</div>`).join("");
  h += section("m_form", L("Formateurs", "Trainers"), form);
  return h;
}

function dessinerAtelier(c, metier, vue) {
  if (vue === "plan") {
    // le plan de montée vient des guides de method.gg ; le calcul de Farsight seulement si le guide manque
    const nom = NOM_METIER_LONG[metier];
    if (nom) chargerMethode(nom);
    const G = nom && METH[nom];
    if (G === null) { $("metierListe").innerHTML = `<div class="vide">${L("Chargement du plan…", "Loading the plan…")}</div>`; return; }
    if (G) { $("metierListe").innerHTML = htmlMethode(c, metier, G); brancherPlisMetiers($("metierListe")); return; }
  }
  if (!AT.prix) { $("metierListe").innerHTML = `<div class="vide">${L("Prix absents", "Prices missing")} (base\\construire_prix.py).</div>`; return; }
  const S = stockPerso(c);
  const avecFormateur = $("metFormateur").checked;
  if (vue === "plan") {
    $("metierListe").innerHTML = htmlPlan(c, planMontee(c, metier, avecFormateur, { ...S.total }));
    return;
  }
  // sacs : un plan par métier d'artisanat appris, le métier choisi d'abord, sur le même stock
  const reste = { ...S.total };
  const ordre = [metier, ...METIERS_ARTISANAT.filter((m) => m !== metier)].filter((m) => c.s?.skills?.[m] && recettesConnues(c, m));
  const plans = ordre.map((m) => planMontee(c, m, avecFormateur, reste));
  $("metierListe").innerHTML = htmlSacs(c, plans);
}
