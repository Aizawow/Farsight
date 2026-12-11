// Farsight : thème de l'interface (menu Thème en haut, à côté de EN / FR).
// Chargé dans <head> : le thème gardé est posé sur <html data-theme> avant l'affichage, sans clignotement.
// Uni = style d'origine. Les autres sont des thèmes « design » : icones/themes/<id>/
//   theme.css   couleurs (--fs-*) et formes dessinées en CSS/SVG (cadres, onglets, boutons, étapes d'Accès...)
//   fond.jpg    fond de l'app avec l'emblème du thème
//   panneau.jpg, bloc.jpg   matières des fenêtres et des blocs (raccordables)
// La couche commune (couleurs de tous les composants, matières, voiles de lecture) est dans themes.css.
const DESIGNS = ["grimoire", "forge", "givre", "arcane", "sylve", "titan", "druide", "paladin", "demoniste", "chaman"];
const THEMES = ["uni", ...DESIGNS];
const IMAGES = { fond: "fond.jpg", panneau: "panneau.jpg", bloc: "bloc.jpg" };
// ?theme=forge&vue=attune dans l'adresse : ouvre la page dans ce thème et cet onglet (captures de contrôle)
const PARAMS = new URLSearchParams(location.search);
if (PARAMS.get("theme")) localStorage.setItem("fr_theme", PARAMS.get("theme"));
if (PARAMS.get("vue")) localStorage.setItem("fr_vue", PARAMS.get("vue"));
let THEME = localStorage.getItem("fr_theme");
if (!THEMES.includes(THEME)) THEME = "uni";

// thèmes installés : icones/themes/packs.json = {id: version} (la version change l'adresse des fichiers : pas de vieux cache)
let INSTALLES = [];
let VERSIONS = {};
try {
  const x = new XMLHttpRequest();
  x.open("GET", "icones/themes/packs.json?v=" + Date.now(), false);
  x.send();
  if (x.status === 200) {
    for (const [p, v] of Object.entries(JSON.parse(x.responseText))) {
      if (!DESIGNS.includes(p)) continue;
      INSTALLES.push(p);
      VERSIONS[p] = typeof v === "string" ? v : v.v;
    }
  }
} catch (e) { /* aucun thème installé */ }
if (THEME !== "uni" && !INSTALLES.includes(THEME)) THEME = "uni";

function appliquerTheme(t) {
  const h = document.documentElement;
  h.dataset.theme = t;
  let lien = document.getElementById("fs-design");
  if (t === "uni") {
    delete h.dataset.pack;
    delete h.dataset.design;
    for (const k in IMAGES) h.style.removeProperty("--img-" + k);
    h.style.removeProperty("--tex");
    if (lien) lien.remove();
    window.dispatchEvent(new Event("fs-theme"));
    return;
  }
  h.dataset.pack = t;
  h.dataset.design = t;
  // adresse absolue : une url() relative dans une variable se résoudrait depuis le theme.css du thème
  const dossier = new URL(`icones/themes/${t}/`, location.href).href;
  const v = "?v=" + (VERSIONS[t] || "1");
  for (const [k, f] of Object.entries(IMAGES)) h.style.setProperty("--img-" + k, `url("${dossier}${f}${v}")`);
  h.style.setProperty("--tex", `url("${dossier}panneau.jpg${v}")`);
  if (!lien) {
    lien = document.createElement("link");
    lien.rel = "stylesheet";
    lien.id = "fs-design";
    document.head.appendChild(lien);
  }
  // les liens d'Accès (courbes ou angles droits) se redessinent une fois le thème chargé
  lien.onload = () => window.dispatchEvent(new Event("fs-theme"));
  lien.href = `${dossier}theme.css${v}`;
}
appliquerTheme(THEME);

function changerTheme(t) {
  if (!THEMES.includes(t) || (t !== "uni" && !INSTALLES.includes(t))) return;
  THEME = t;
  localStorage.setItem("fr_theme", t);
  appliquerTheme(t);
}

window.addEventListener("DOMContentLoaded", () => {
  const s = document.getElementById("theme");
  if (!s) return;
  // seuls les thèmes installés apparaissent dans le menu
  for (const o of [...s.options]) if (o.value !== "uni" && !INSTALLES.includes(o.value)) o.remove();
  s.value = THEME;
  s.onchange = () => changerTheme(s.value);
});
