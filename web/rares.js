// Farsight : les rares sur la carte (data/base/rares.json, base\construire_rares.py).
// Chaque rare est marqué là où il apparaît (ForeverDB) : étoile argentée pour un rare, dorée pour un rare élite.
// Ceux qui patrouillent ont leur trajet en pointillés (cmangos classic-db). Deux cases dans « Sur la carte > Rares ».
let RARES = {};
let REG_RARES = [];

async function chargerRares() {
  RARES = await fetch("data/base/rares.json", { cache: "no-cache" }).then((r) => r.json()).catch(() => ({}));
}

function nomRare(id, r) { return (LANGUE === "fr" && PNJ_FR["npc:" + id]) || r.n; }

// étoile à 5 branches, rayon 10 (dessinée une fois, réutilisée)
const ETOILE_RARE = (() => {
  let d = "";
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 4.4 : 10;
    d += (i ? "L" : "M") + (Math.cos(a) * r).toFixed(2) + " " + (Math.sin(a) * r).toFixed(2);
  }
  return d + "Z";
})();

function coucheRares(c, z, W, H, K) {
  if (!coche("voirRares")) return "";
  let trajets = "", marques = "";
  const voirTrajets = coche("voirTrajetsRares");
  for (const [id, r] of Object.entries(RARES)) {
    const pts = r.pts[z], ch = voirTrajets ? r.ch?.[z] : null;
    if (!pts && !ch) continue;
    for (const l of ch || []) {
      const d = l.map(([x, y], i) => (i ? "L" : "M") + (x * W / 100).toFixed(1) + " " + (y * H / 100).toFixed(1)).join("");
      trajets += `<path class="rare-trajet${r.e ? " elite" : ""}" d="${d}"/>`;
    }
    for (const [px, py] of (pts || []).slice(0, 8)) {
      const i = REG_RARES.push({ id, r, px, py }) - 1;
      marques += `<g class="rare${r.e ? " elite" : ""}" data-z="${z}" data-rare="${i}" data-url="${lienWowhead("npc", id)}" transform="translate(${(px * W / 100).toFixed(1)},${(py * H / 100).toFixed(1)}) scale(${K})">`
        + `<circle class="halo" r="12"/><path d="${ETOILE_RARE}"/></g>`;
    }
  }
  return trajets + marques;
}

function brancherRares() {
  $("couche").querySelectorAll(".rare").forEach((el) => {
    const x = REG_RARES[+el.dataset.rare];
    if (!x) return;
    const { id, r, px, py } = x;
    const niv = r.lv[0] === r.lv[1] ? r.lv[0] : `${r.lv[0]}-${r.lv[1]}`;
    el.onmouseenter = () => bulle(el, `<div class="qui"><span class="rare-pastille${r.e ? " elite" : ""}"></span> ${esc(nomRare(id, r))}</div>`
      + `<div class="petit">${r.e ? L("Rare élite", "Rare elite") : L("Rare", "Rare")} · ${L("niveau", "level")} ${niv} · ${px}, ${py}</div>`
      + `<div class="petit">${r.ch ? L("Patrouille. Trajet en pointillés d'après la base classique, recoupé avec son point d'apparition sur Forever.", "Patrols. Dotted path from the classic database, matched against its Forever spawn point.")
        : Object.values(r.pts).flat().length > 1 ? L("Apparaît à l'un de ces endroits.", "Spawns at one of these spots.") : L("Apparaît ici.", "Spawns here.")}</div>`);
    el.onmouseleave = cacherBulle;
  });
}
