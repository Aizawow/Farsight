// Onglet « Quêtes » du panneau de droite, comme dans le jeu :
// - le journal de quêtes en suivi : nom de la quête à la couleur de sa difficulté, dessous chaque objectif « 0/6 Nom »
// - la fenêtre d'une quête (clic sur une quête du journal ou de la zone) : son texte, où la prendre, où la rendre,
//   l'étape d'une suite, et un bouton Wowhead (le site ne s'ouvre plus par accident en cliquant sur la quête).
// Textes : data/base/quetes_textes.json (base\quetes_textes.py : cmangos en anglais, MangosZero_Localised en français,
// l'objectif de Wowhead Forever pour les quêtes propres à Forever), chargé à la première fenêtre ouverte.

let TEXTES_Q = null, chargementTextes = null, ficheQ = null;
function chargerTextes() {
  chargementTextes ??= fetch("data/base/quetes_textes.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}))
    .then((t) => { TEXTES_Q = t; if (ficheQ != null) dessinerFicheQuete(); });
  return chargementTextes;
}

// $N nom, $C classe, $R race, $G il:elle; et $B saut de ligne, comme le jeu
const CLASSE_NOM = {
  WARRIOR: ["guerrier", "warrior"], PALADIN: ["paladin", "paladin"], HUNTER: ["chasseur", "hunter"], ROGUE: ["voleur", "rogue"],
  PRIEST: ["prêtre", "priest"], SHAMAN: ["chaman", "shaman"], MAGE: ["mage", "mage"], WARLOCK: ["démoniste", "warlock"], DRUID: ["druide", "druid"] };
const RACE_NOM = { Human: "humain", Orc: "orc", Dwarf: "nain", NightElf: "elfe de la nuit", Scourge: "mort-vivant", Undead: "mort-vivant",
  Tauren: "tauren", Gnome: "gnome", Troll: "troll" };
function texteJeu(t) {
  const s = snap();
  const nom = (s?.name || persoVu() || "").split("-")[0] || L("aventurier", "adventurer");
  const cl = CLASSE_NOM[s?.class] ? L(...CLASSE_NOM[s.class]) : L("aventurier", "adventurer");
  const race = s?.race ? (LANGUE === "fr" ? RACE_NOM[s.race] || s.race : { Scourge: "Undead", NightElf: "Night Elf", BloodElf: "Blood Elf" }[s.race] || s.race) : "";
  const femme = s?.sexe === 3 || s?.sexe === "f" || s?.sexe === "F";
  return esc(t)
    .replace(/\$[gG]\s*([^:;]*):([^;]*);/g, (_, m, f) => (femme ? f : m).trim())
    .replace(/\$[nN]/g, esc(nom)).replace(/\$[cC]/g, cl).replace(/\$[rR]/g, esc(race))
    .replace(/\$[bB]/g, "<br>").replace(/(<br>\s*){3,}/g, "<br><br>");
}

// objectifs d'une quête du journal : « 3/10 Nom », le nom en français quand l'objectif est connu (objectifs.json)
function objectifsJeu(x) {
  return (x.q.o || []).map((j, i) => {
    if (!j) return null;
    let t = (j.t || "").trim(), prog = "", m;
    if ((m = t.match(/^(\d+)\s*\/\s*(\d+)\s+(.+)$/))) { prog = `${m[1]}/${m[2]}`; t = m[3]; }
    else if ((m = t.match(/^(.+?):\s*(\d+)\s*\/\s*(\d+)$/))) { prog = `${m[2]}/${m[3]}`; t = m[1]; }
    if (j.r) prog = `${j.n ?? 0}/${j.r}`;                 // progression en direct (4e ligne du code), plus récente
    const tuer = /\s+slain$/i.test(t);
    t = t.replace(/\s+slain$/i, "");
    const bas = t.toLowerCase();
    const o = x.ob.find((o) => o.n && bas.startsWith(o.n.toLowerCase())) || (x.ob.length === (x.q.o || []).length ? x.ob[i] : null);
    // plante ou minerai sans zone (objectifs.json _recolte) : son nom français quand même
    const rec = !o && LANGUE === "fr" ? (D.obj?._recolte?.[x.q.id] || []).find(([, n]) => bas.startsWith(n.toLowerCase())) : null;
    const nom = (o && LANGUE === "fr" ? nomObjectifFr(o) : "") || (rec && NOMS_FR.item?.[rec[0]]) || t || (o ? nomObjectifFr(o) : "");
    return { prog, nom, fait: !!j.f, tuer: tuer || o?.t === "tuer", o };
  }).filter(Boolean);
}

// recherche dans le journal : nom de la quête ou d'un de ses objectifs (monstre, objet), en français et en anglais,
// sans tenir compte des accents ni des majuscules
const sansAccent = (s) => (s || "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function trouveDansJournal(x, cherche) {
  const textes = [x.e?.n, x.e?.nEn, x.q.t];
  for (const o of objectifsJeu(x)) textes.push(o.nom, o.o?.n);
  for (const j of x.q.o || []) textes.push(j?.t);
  textes.push(QUETES_FR[x.q.id]?.[0]);                      // nom français, quelle que soit la langue de la page
  for (const [id, n] of D.obj?._recolte?.[x.q.id] || []) textes.push(n, NOMS_FR.item?.[id]);
  for (const o of x.ob || []) {
    textes.push(o.n, ...(o.src || []));
    if (o.id) textes.push(o.g === "item" ? NOMS_FR.item?.[o.id] : PNJ_FR[`${o.g === "obj" ? "obj" : "npc"}:${o.id}`]);
    (o.si || []).forEach((k) => textes.push(PNJ_FR[k]));
  }
  return textes.some((t) => t && sansAccent(t).includes(cherche));
}

// la liste « Journal de quêtes » (remplace l'ancienne liste « Quêtes en cours »)
function dessinerEnCours() {
  const champ = $("chercheJournal");
  if (champ && !champ.oninput) champ.oninput = () => dessinerEnCours();
  if (champ) {
    champ.placeholder = L("Quête ou objet", "Quest or item");
    champ.title = L("Chercher une quête du journal par son nom ou celui d'un de ses objectifs (monstre, objet)",
      "Search your quest log by quest name or by one of its objectives (monster, item)");
  }
  const cherche = sansAccent(champ?.value.trim());
  const tout = enCoursListe(), caches = objCaches(), c = contexte();
  const l = cherche ? tout.filter((x) => trouveDansJournal(x, cherche)) : tout;
  $("nbEnCours").textContent = !tout.length ? "" : cherche ? `(${l.length}/${tout.length})` : `(${tout.length})`;
  const html = cherche && tout.length && !l.length ? `<div class="vide">${L("Aucune quête du journal ne correspond.", "No quest in your log matches.")}</div>`
    : !l.length ? `<div class="vide">${snap() ? L("Aucune quête dans ton journal.", "No quest in your log.") : L("Choisis un personnage pour voir son journal.", "Pick a character to see their quest log.")}</div>`
    : `<div class="enc-tout petit">${L("Zones sur la carte :", "Areas on the map:")} <a href="#" data-tout="1">${L("toutes", "all")}</a> · <a href="#" data-tout="0">${L("aucune", "none")}</a></div>`
    + l.map((x) => {
      const fin = finie(x.q);
      const lv = x.e?.lv || x.q.lv || 0;
      const coul = couleur(lv || c.pl, c.pl);
      const r = RAISON_SANS[D.obj?._sans?.[x.q.id]] || RAISON_SANS.inconnu;
      const objs = objectifsJeu(x);
      const lignes = fin ? `<div class="jq-obj fini">${L("Finie : va la rendre", "Complete: go turn it in")}</div>`
        : objs.map((o) => `<div class="jq-obj${o.fait ? " fait" : ""}">${o.prog ? `<span class="jq-prog">${o.prog}</span> ` : ""}${esc(o.nom)}${o.fait ? " ✓" : ""}</div>`).join("")
          + (!x.ob.length ? `<div class="jq-obj enc-sans">${esc(L(...r))}</div>` : "");
      return `<div class="jq enc${fin ? " finie" : ""}" data-oq="${x.q.id}">`
        + `<div class="jq-tete"><span class="pastille" style="--c:${x.coul}" title="${L("Couleur de ses zones sur la carte", "Color of its areas on the map")}"></span>`
        + `<span class="jq-nom ${coul}" title="${L("Ouvrir la quête", "Open the quest")}">[${lv || "?"}] ${esc(x.e?.n || x.q.t || "?")}</span>`
        + `<label class="sc-bascule jq-zones" title="${L("Ses zones d'objectifs sur la carte", "Its objective areas on the map")}"><input type="checkbox" data-enc="${x.q.id}"${caches.has(x.q.id) ? "" : " checked"}${fin || !x.ob.length ? " disabled" : ""}><i></i></label></div>`
        + lignes + `</div>`;
    }).join("");
  const el = $("enCours");
  if (el.dataset.h === html) return;
  el.dataset.h = html;
  el.innerHTML = html;
  el.querySelectorAll("input[data-enc]").forEach((i) => i.onchange = () => {
    const s = objCaches(), q = +i.dataset.enc;
    if (i.checked) s.delete(q); else s.add(q);
    localStorage.setItem("fr_obj_caches", JSON.stringify([...s]));
    dessiner();
  });
  el.querySelectorAll("[data-tout]").forEach((a) => a.onclick = (ev) => {
    ev.preventDefault();
    localStorage.setItem("fr_obj_caches", JSON.stringify(a.dataset.tout === "1" ? [] : l.map((x) => x.q.id)));
    dessiner();
  });
  el.querySelectorAll(".enc").forEach((r) => { r.onmouseenter = () => viserObj(+r.dataset.oq); r.onmouseleave = () => viserObj(null); });
  // clic sur le nom : la fenêtre de la quête ; clic sur un objectif : ses zones sur la carte
  el.querySelectorAll(".jq-nom").forEach((n) => n.onclick = () => ouvrirFicheQuete(+n.closest(".enc").dataset.oq));
  el.querySelectorAll(".jq-obj:not(.enc-sans)").forEach((n) => n.onclick = () => {
    const x = enCoursListe().find((y) => y.q.id === +n.closest(".enc").dataset.oq);
    if (x) allerQuete(x);
  });
}

// ---------------------------------------------------------------- fenêtre d'une quête
function ouvrirFicheQuete(id) {
  ficheQ = id;
  if (!TEXTES_Q) chargerTextes();
  dessinerFicheQuete();
}
function fermerFicheQuete() { ficheQ = null; $("ficheQ").hidden = true; }

// la carte sur les zones d'un objectif (objectifs.json) : la zone affichée si elle en a, sinon la plus fournie
function allerObjectif(o) {
  const zs = o?.z || {};
  const cles = Object.keys(zs);
  if (!cles.length) return false;
  const m = String(carteVue());
  const z = zs[m] ? m : cles.sort((a, b) => zs[b].reduce((t, y) => t + y.k, 0) - zs[a].reduce((t, y) => t + y.k, 0))[0];
  const xs = [], ys = [];
  for (const a of zs[z]) for (let k = 0; k < a.p.length; k += 2) { xs.push(a.p[k]); ys.push(a.p[k + 1]); }
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  allerPoint(+z, (x0 + x1) / 2, (y0 + y1) / 2, Math.max(1, Math.min(4, 60 / Math.max(x1 - x0, (y1 - y0) * 668 / 1022, 8))));
  return true;
}
// la fenêtre à droite de la carte, sous les outils de zoom, jamais plus haute que la place qui reste
function placerFicheQuete() {
  const el = $("ficheQ"), bloc = $("carteBloc"), zc = document.querySelector(".zoomctl"), carte = $("carte");
  if (!el || el.hidden || !bloc || !carte) return;
  const rb = bloc.getBoundingClientRect(), rc = carte.getBoundingClientRect();
  const z = zc && zc.offsetParent ? zc.getBoundingClientRect() : null;
  const haut = (z && z.bottom > rc.top ? z.bottom : rc.top) - rb.top + 8;
  el.style.top = haut + "px";
  // côté choisi avec le bouton de l'en-tête (fr_fq_cote : « g » à gauche, à droite sinon)
  const gauche = localStorage.getItem("fr_fq_cote") === "g";
  el.classList.toggle("a-gauche", gauche);
  el.style.right = gauche ? "auto" : Math.max(8, rb.right - rc.right + 10) + "px";
  el.style.left = gauche ? Math.max(8, rc.left - rb.left + 10) + "px" : "auto";
  el.style.maxHeight = Math.max(160, rc.bottom - rb.top - haut - 10) + "px";
}
window.addEventListener("resize", placerFicheQuete);
// blocs Objectifs et Description : repliés de base, l'état est gardé
const fqOuvert = (k) => localStorage.getItem("fr_fq_" + k) === "1";

function lieuDe(pts) {
  const z = pts?.[carteVue()] ? carteVue() : +Object.keys(pts || {})[0];
  return z ? { z, p: pts[z][0], nom: ZONE_NOM[z] || (typeof nomInstance === "function" && nomInstance(z)) || "" } : null;
}
function allerRendu(id) {
  const cle = (D.rendusDe?.[id] || [])[0], l = cle && lieuDe(D.rendus[cle]?.pts);
  if (l) allerPoint(+l.z, l.p[0], l.p[1], 3.2);
}

function dessinerFicheQuete() {
  const el = $("ficheQ"), id = ficheQ, e = D.quetes[id];
  if (id == null || !e) { if (el) el.hidden = true; return; }
  const c = contexte();
  const st = etatSimple(id, c);
  const coul = couleur(e.lv || e.req || c.pl, c.pl);
  const tx = TEXTES_Q?.[id];
  const fr = LANGUE === "fr";
  const pick = (v) => (v ? (fr ? v[0] || v[1] : v[1] || v[0]) : "");
  // objectif : texte de la quête, sinon celui de Wowhead Forever
  const objTxt = pick(tx?.o) || (fr ? QUETES_FR[id]?.[1] : "") || "";
  const desc = pick(tx?.d);
  const enFr = fr && tx?.d && !tx.d[0] && tx.d[1];      // pas de traduction : texte anglais
  // où la prendre, où la rendre
  const cleD = (D.donneurDe[id] || [])[0], g = cleD && D.donneurs[cleD];
  const ld = g && lieuDe(g.pts);
  const cleR = (D.rendusDe?.[id] || [])[0], rd = cleR && D.rendus[cleR];
  const lr = rd && lieuDe(rd.pts);
  const nomPnj = (k, n) => (fr && PNJ_FR?.[k?.replace(/^npc:/, "npc:")]) || n;
  // statut
  const statut = st.statut === "fait" ? L("Déjà faite", "Already done") : st.statut === "journal" ? L("Dans ton journal", "In your quest log")
    : (() => { const s = etatQuete(id, e, c); return s?.statut === "bloque" ? s.raison : L("À prendre", "Available"); })();
  // suite de quêtes
  const s = suiteDe(id, c);
  let suite = "";
  if (s) {
    const premiere = [...s.et].sort((a, b) => s.prof[a] - s.prof[b])[0];
    const niveaux = [...new Set(s.et.map((q) => s.prof[q]))].sort((a, b) => a - b);
    const ici = niveaux.indexOf(s.prof[id]) + 1;
    suite = `<div class="fq-bloc"><div class="fq-h">${L(`Suite de ${s.total} étapes`, `Chain of ${s.total} steps`)}`
      + `<span class="petit"> · ${L(`cette quête : étape ${ici}`, `this quest: step ${ici}`)} · ${L(`tu en es à l'étape ${s.n}`, `you are at step ${s.n}`)}</span></div>`
      + `<div class="fq-etapes">` + [...s.et].sort((a, b) => s.prof[a] - s.prof[b]).map((q) => {
        const n = niveaux.indexOf(s.prof[q]) + 1, fait = c.faites.has(q);
        return `<a href="#" class="fq-etape${q === id ? " ici" : ""}${q === s.cur ? " cur" : ""}${fait ? " fait" : ""}" data-fq="${q}">`
          + `<span class="fq-n">${n}</span>${esc(D.quetes[q]?.n || q)}${fait ? " ✓" : q === s.cur ? ` <span class="petit">${L("← tu es ici", "← you are here")}</span>` : ""}</a>`;
      }).join("") + `</div><div class="fq-boutons">`
      + `<button data-donneur="${premiere}">${L("Où prendre l'étape 1", "Where to get step 1")}</button>`
      + (s.cur !== premiere ? `<button data-donneur="${s.cur}">${L(`Où prendre l'étape ${s.n} (en cours)`, `Where to get step ${s.n} (current)`)}</button>` : "")
      + `</div></div>`;
  }
  // les lignes qui comptent, toujours visibles : « 0/10 Nom » (journal), sinon ce qu'il faut tuer ou ramasser ;
  // un clic sur une ligne amène la carte sur ses monstres ou ses objets
  const x = st.statut === "journal" ? enCoursListe().find((y) => y.q.id === id) : null;
  const QUOI_OBJ = { tuer: L("Tuer", "Kill"), butin: L("Ramasser", "Collect"), objet: L("Ramasser", "Collect"), lieu: L("Aller à", "Go to") };
  const lignesObj = x ? (finie(x.q) ? [{ fini: true }] : objectifsJeu(x))
    : (D.obj?.[id] || []).map((o) => ({ nom: nomObjectifFr(o), quoi: QUOI_OBJ[o.t] || "", o }));
  const objs = el.__objs = lignesObj.map((l) => l.o || null);
  const lignes = lignesObj.map((l, i) => l.fini ? `<div class="jq-obj fini">${L("Finie : va la rendre", "Complete: go turn it in")}</div>`
    : `<div class="jq-obj${l.fait ? " fait" : ""}${l.o?.z && Object.keys(l.o.z).length ? " va" : ""}" data-oi="${i}" title="${l.o?.z ? L("Voir sur la carte", "Show on the map") : ""}">`
      + `${l.prog ? `<span class="jq-prog">${l.prog}</span> ` : l.quoi ? `<span class="jq-quoi">${l.quoi}</span> ` : ""}${esc(l.nom)}${l.fait ? " ✓" : ""}</div>`).join("");
  const pli = (k, titre, corps, extra = "") => `<div class="fq-bloc fq-pli${fqOuvert(k) ? " ouvert" : ""}" data-fqpli="${k}">`
    + `<div class="fq-h fq-tete-pli">${titre}${extra}<span class="fq-chevron"></span></div><div class="fq-plie">${corps}</div></div>`;
  const lien = (cls, k, n, z) => `<a href="#" class="fq-pnj" ${cls}="${k}">${esc(n)}</a>${z ? ` · ${esc(z)}` : ""}`;
  el.innerHTML = `<div class="fq-tete"><span class="fq-titre ${coul}">${esc(e.n)}</span><button class="fq-cote" title="${L("Mettre la fenêtre de l'autre côté de la carte", "Move the window to the other side of the map")}"><svg viewBox="0 0 16 12" width="15" height="11"><path d="M1 6h14M4 3L1 6l3 3M12 3l3 3-3 3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg></button><button class="fq-fermer" title="${L("Fermer", "Close")}"><svg viewBox="0 0 12 12" width="11" height="11"><path d="M2 2l8 8M10 2l-8 8" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg></button></div>`
    + `<div class="fq-corps">`
    + `<div class="fq-info">${L("Niveau", "Level")} ${e.lv || "?"}${e.req ? ` · ${L("requis", "requires")} ${e.req}` : ""} · <b>${esc(statut)}</b></div>`
    + `<div class="fq-bloc fq-lieux">`
    + `<div><span class="fq-l">${L("Se prend :", "Starts:")}</span> ${g ? (ld ? lien("data-donneur", id, nomPnj(cleD, g.n), ld.nom) : esc(nomPnj(cleD, g.n))) : e.obj ? L("avec un objet", "from an item") : L("inconnu", "unknown")}</div>`
    + `<div><span class="fq-l">${L("Se rend :", "Ends:")}</span> ${rd ? (lr ? lien("data-rendu", id, nomPnj(cleR, rd.n), lr.nom) : esc(nomPnj(cleR, rd.n))) : L("inconnu", "unknown")}</div></div>`
    + (lignes ? `<div class="fq-lignes">${lignes}</div>` : "")
    + suite
    + pli("obj", L("Objectifs", "Objectives"), objTxt ? `<div class="fq-texte">${texteJeu(objTxt)}</div>`
      : !TEXTES_Q ? `<div class="petit">${L("Chargement…", "Loading…")}</div>` : `<div class="petit">${L("Texte inconnu.", "Unknown text.")}</div>`)
    + (desc ? pli("desc", L("Description", "Description"), `<div class="fq-texte">${texteJeu(desc)}</div>`,
      enFr ? ` <span class="petit">(${L("pas de traduction française", "no French translation")})</span>` : "") : "")
    + `</div><div class="fq-pied">`
    + (ld ? `<button data-donneur="${id}">${L("Où la prendre", "Where to get it")}</button>` : "")
    + (lr ? `<button data-rendu="${id}">${L("Où la rendre", "Where to turn it in")}</button>` : "")
    + (x && x.ob.length && !finie(x.q) ? `<button data-objectifs="${id}">${L("Ses objectifs sur la carte", "Its objectives on the map")}</button>` : "")
    + `<a class="fq-wh" href="${lienWowhead("quest", id)}" target="_blank" rel="noopener">Wowhead ↗</a></div>`;
  el.hidden = false;
  placerFicheQuete();
  el.querySelector(".fq-fermer").onclick = fermerFicheQuete;
  el.querySelector(".fq-cote").onclick = () => {
    localStorage.setItem("fr_fq_cote", localStorage.getItem("fr_fq_cote") === "g" ? "d" : "g");
    placerFicheQuete();
  };
  el.querySelectorAll("[data-donneur]").forEach((b) => b.onclick = (ev) => { ev.preventDefault(); allerAuDonneur(+b.dataset.donneur); });
  el.querySelectorAll("[data-rendu]").forEach((b) => b.onclick = (ev) => { ev.preventDefault(); allerRendu(+b.dataset.rendu); });
  el.querySelectorAll(".jq-obj.va").forEach((d) => d.onclick = () => allerObjectif(objs[+d.dataset.oi]));
  el.querySelectorAll("[data-fqpli]").forEach((b) => b.querySelector(".fq-tete-pli").onclick = () => {
    const on = !b.classList.contains("ouvert");
    b.classList.toggle("ouvert", on);
    localStorage.setItem("fr_fq_" + b.dataset.fqpli, on ? "1" : "0");
  });
  el.querySelectorAll("[data-objectifs]").forEach((b) => b.onclick = () => { const y = enCoursListe().find((z) => z.q.id === +b.dataset.objectifs); if (y) allerQuete(y); });
  el.querySelectorAll("[data-fq]").forEach((a) => a.onclick = (ev) => { ev.preventDefault(); ouvrirFicheQuete(+a.dataset.fq); });
}
document.addEventListener("keydown", (ev) => { if (ev.key === "Escape" && ficheQ != null && !$("ficheQ").hidden) fermerFicheQuete(); });
