// Champs aux couleurs de l'app (style.css, « champs du thème ») : les champs numériques reçoivent deux petites flèches
// d'or à la place de celles de Windows, et les curseurs remplissent leur rail en or jusqu'au bouton (--pct).
// Les vues se redessinent souvent (Simulation Craft, talents...) : un observateur repasse sur les nouveaux champs.

function majCurseur(r) {
  const a = +r.min || 0, b = r.max === "" ? 100 : +r.max, v = +r.value;
  r.style.setProperty("--pct", (b > a ? Math.min(100, Math.max(0, (v - a) / (b - a) * 100)) : 0) + "%");
}
function champsTheme(racine = document) {
  racine.querySelectorAll('input[type="number"]').forEach((i) => {
    if (i.parentElement?.classList.contains("num-champ")) return;
    const w = document.createElement("span");
    w.className = "num-champ";
    i.replaceWith(w);
    w.append(i);
    const f = document.createElement("span");
    f.className = "num-fleches";
    f.innerHTML = `<button type="button" tabindex="-1" aria-label="+"></button><button type="button" tabindex="-1" aria-label="-"></button>`;
    w.append(f);
    const pas = (ev, sens) => {
      ev.preventDefault(); ev.stopPropagation();
      if (i.disabled) return;
      try { if (sens > 0) i.stepUp(); else i.stepDown(); } catch { return; }
      i.dispatchEvent(new Event("input", { bubbles: true }));
      i.dispatchEvent(new Event("change", { bubbles: true }));
    };
    f.children[0].onclick = (ev) => pas(ev, 1);
    f.children[1].onclick = (ev) => pas(ev, -1);
  });
  racine.querySelectorAll('input[type="range"]').forEach(majCurseur);
}
document.addEventListener("input", (ev) => { if (ev.target.matches?.('input[type="range"]')) majCurseur(ev.target); }, true);
document.addEventListener("change", (ev) => { if (ev.target.matches?.('input[type="range"]')) majCurseur(ev.target); }, true);
let minuteurChamps = null;
new MutationObserver(() => { clearTimeout(minuteurChamps); minuteurChamps = setTimeout(() => champsTheme(), 40); })
  .observe(document.documentElement, { childList: true, subtree: true });
champsTheme();
