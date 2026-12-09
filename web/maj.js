// Version client : « Une mise à jour est disponible » en haut (vérifié au lancement puis toutes les heures) ; un clic
// télécharge les changements puis relance Farsight. Premier lancement : le dossier de WoW Forever (addon installé).
// Version maître : seulement le numéro de version.
(async function () {
  const cfg = await fetch("/api/config").then((r) => r.json()).catch(() => null);
  if (!cfg) return;
  if (cfg.version) $("versionApp").textContent = "v" + cfg.version + (cfg.maitre ? L(" · maître", " · master") : "");
  if (cfg.maitre) return;
  if (cfg.besoin_dossier) ouvrirDossier(cfg.propose);
  verifierMaj();
  setInterval(verifierMaj, 3600e3);
})();

let majEnCours = false;
async function verifierMaj() {
  if (majEnCours) return;
  const r = await fetch("/api/maj").then((x) => x.json()).catch(() => null);
  const b = $("majBtn");
  if (!r || r.erreur || r.a_jour) { b.hidden = true; return; }
  b.hidden = false;
  b.textContent = L("Une mise à jour est disponible", "An update is available");
  b.title = L(`Version ${r.distante} (tu as la ${r.locale})`, `Version ${r.distante} (you have ${r.locale})`)
    + (r.nouveautes ? "\n\n" + r.nouveautes : "") + "\n\n" + L("Clique pour la télécharger, Farsight redémarre ensuite.", "Click to download it, Farsight then restarts.");
  b.onclick = installerMaj;
}
async function installerMaj() {
  const b = $("majBtn");
  majEnCours = true;
  b.disabled = true;
  b.textContent = L("Téléchargement…", "Downloading…");
  await fetch("/api/maj", { method: "POST" });
  for (;;) {
    await new Promise((ok) => setTimeout(ok, 500));
    const e = await fetch("/api/maj/etat").then((x) => x.json()).catch(() => null);
    if (!e) continue;
    if (e.phase === "telechargement") {
      b.textContent = L("Téléchargement…", "Downloading…") + (e.total ? ` ${Math.floor(e.fait / e.total * 100)} %` : "");
      continue;
    }
    if (e.phase === "erreur") {
      majEnCours = false;
      b.disabled = false;
      b.textContent = L("Échec de la mise à jour : réessayer", "Update failed: try again");
      b.title = e.erreur || "";
      return;
    }
    break;
  }
  b.textContent = L("Redémarrage…", "Restarting…");
  const r = await fetch("/api/redemarrer", { method: "POST" }).then((x) => x.json()).catch(() => ({}));
  if (r.erreur) location.reload();          // pas lancé par Farsight.exe : la page se recharge seulement
}

// ------------------------------------------------------------------ premier lancement : dossier du jeu
function ouvrirDossier(propose) {
  const f = $("dossierFen");
  f.hidden = false;
  if (propose) $("dossierVal").value = propose;          // trouvé aux places habituelles : à confirmer
  // fenêtre Windows de choix du dossier (Farsight.exe : pywebview, dont l'accès arrive un peu après la page)
  $("dossierParcourir").onclick = async () => {
    if (!window.pywebview?.api) await new Promise((ok) => { window.addEventListener("pywebviewready", ok, { once: true }); setTimeout(ok, 1500); });
    if (!window.pywebview?.api) {
      $("dossierMsg").className = "fd-msg hors";
      $("dossierMsg").textContent = L("Ce bouton marche dans Farsight.exe : ici, colle le chemin du dossier.", "This button works in Farsight.exe: here, paste the folder path.");
      return;
    }
    const d = await window.pywebview.api.choisir_dossier();
    if (d) $("dossierVal").value = d;
  };
  $("dossierOk").onclick = async () => {
    const msg = $("dossierMsg");
    const r = await fetch("/api/dossier", { method: "POST", body: JSON.stringify({ chemin: $("dossierVal").value.trim() }) })
      .then((x) => x.json()).catch(() => ({ erreur: L("Farsight ne répond pas.", "Farsight is not responding.") }));
    if (r.erreur) { msg.className = "fd-msg hors"; msg.textContent = r.erreur; return; }
    msg.className = "fd-msg";
    msg.textContent = r.addon
      ? L("C'est noté, l'addon Farsight est installé. Active-le dans la liste des addons du jeu, puis fais /reload une fois connecté.", "Saved, the Farsight addon is installed. Enable it in the game's addon list, then type /reload once logged in.")
      : L("C'est noté.", "Saved.");
    setTimeout(() => location.reload(), 6000);
  };
}
