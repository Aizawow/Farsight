// Farsight : langue de la page, anglais par défaut, français au choix (bouton EN / FR en haut).
// Chargé avant les autres scripts : L(fr, en) rend le texte de la langue choisie. Le bouton change la langue sans
// recharger la page : changerLangue() retraduit le HTML fixe, prévient les modules (événement « langue ») et redessine.
"use strict";
let LANGUE = (localStorage.getItem("fr_langue") || (navigator.language || "").slice(0, 2)) === "fr" ? "fr" : "en";   // 1er lancement : langue de Windows
const L = (fr, en) => (LANGUE === "fr" ? fr : en);
let LOCALE = L("fr-FR", "en-US");
// table fixe dans les deux langues : lue dans la langue du moment à chaque accès (LX(fr, en), LE(en, fr))
const LX = (fr, en) => new Proxy({}, {
  get: (_, k) => (LANGUE === "fr" ? fr : en)[k],
  has: (_, k) => k in (LANGUE === "fr" ? fr : en),
  ownKeys: () => Reflect.ownKeys(LANGUE === "fr" ? fr : en),
  getOwnPropertyDescriptor: (_, k) => Object.getOwnPropertyDescriptor(LANGUE === "fr" ? fr : en, k),
});
const LE = (en, fr) => LX(fr, en);
// noms des lieux (zones, donjons, raids, étages) : anglais dans les données, français des tables du jeu
// (data/base/lieux_fr.json, base\noms_lieux_fr.py) ; un lieu sans nom français reste en anglais
let LIEUX_FR = {};
const lieu = (n) => (LANGUE === "fr" && LIEUX_FR[n]) || n;

// textes fixes des pages HTML (texte exact, sans les espaces autour)
const HTML_EN = {
  "compagnon": "companion",
  "Personnage": "Character",
  "Thème": "Theme",
  "Uni": "Plain",
  "Pierre volcanique": "Volcanic stone",
  "Cuir brun": "Brown leather",
  "Parchemin fumé": "Smoked parchment", "Givre": "Frost", "Sylve": "Grove", "Grimoire": "Grimoire", "Forge": "Forge", "Titan": "Titan", "Druide": "Druid", "Paladin": "Paladin", "Démoniste": "Warlock", "Chaman": "Shaman",
  "Suivre ma position": "Follow my position",
  "La carte suit la zone où tu es": "The map follows the zone you're in",
  "Lecture du jeu": "Game reading",
  "lecture du jeu": "game reading",
  "Retour à la page": "Back to the page",
  "Code de l'addon Farsight": "Farsight addon code",
  "Carte": "Map",
  "Donjons": "Dungeons",
  "toi": "you",
  "sans expérience": "no XP",
  "facile": "easy",
  "ton niveau": "your level",
  "un peu plus": "a bit higher",
  "beaucoup plus": "much higher",
  "dans ton journal": "in your log",
  "déjà fait": "already done",
  "livre": "book",
  "patrons à acheter": "patterns to buy",
  "entrée de donjon": "dungeon entrance",
  "à tuer": "kill",
  "à ramasser": "loot",
  "Zoom avant (molette vers l'avant)": "Zoom in (mouse wheel forward)",
  "Zoom arrière (molette vers l'arrière)": "Zoom out (mouse wheel back)",
  "Vue d'ensemble": "Overview",
  "Carte et quêtes": "Map and quests",
  "Métiers": "Professions",
  "Équipement": "Gear",
  "Hauts faits": "Achievements",
  "Recettes": "Recipes",
  "Plan de montée": "Leveling plan",
  "Sacs et banque": "Bags and bank",
  "Montrer aussi les recettes déjà connues": "Also show recipes already known",
  "Montrer sur la carte où apprendre les recettes qui te manquent": "Show on the map where to learn the recipes you're missing",
  "Utiliser aussi les recettes du formateur pas encore apprises": "Also use trainer recipes not learned yet",
  "Sur la carte": "On the map",
  "Quêtes": "Quests",
  "Journal de quêtes": "Quest log", "Noms des zones": "Zone names", "Rares": "Rares", "Rares (là où ils apparaissent)": "Rares (where they spawn)",
  "Trajet des rares qui patrouillent": "Path of the rares that patrol", "Affichage de la carte": "Map display",
  "Livres de la bibliothèque": "Library books",
  "Patrons de métier à acheter (métiers cochés ci-dessous, pas encore appris)": "Profession patterns to buy (professions checked below, not learned yet)",
  "Quêtes grises (sans expérience)": "Grey quests (no XP)",
  "Pas encore prenables (niveau trop bas, ou une autre quête à finir avant)": "Not available yet (level too low, or another quest to finish first)",
  "Quêtes des autres classes": "Other classes' quests",
  "Quêtes de l'autre faction": "Other faction's quests",
  "Quêtes d'événements (fêtes, Foire de Sombrelune)": "Event quests (holidays, Darkmoon Faire)",
  "Quêtes JcJ (champs de bataille)": "PvP quests (battlegrounds)",
  "Quêtes répétables (remises de signets, de matériaux…)": "Repeatable quests (insignia and material turn-ins…)",
  "Entrées des donjons et des raids": "Dungeon and raid entrances",
  "Quêtes de donjon à faire (leur nombre sur l'entrée, et leurs objectifs qui sont dehors)": "Dungeon quests to do (their count on the entrance, and their objectives outside)",
  "Taille des marqueurs": "Marker size",
  "Ce que ce personnage a déjà fait :": "What this character already did",
  "Autre couleur": "Other color",
  "Pareil que le reste": "Same as the rest",
  "Caché": "Hidden",
  "Quêtes de métier :": "Profession quests",
  "Quêtes de métier": "Profession quests",
  "Quêtes de cette zone": "Quests in this zone",
  "Quêtes à prendre": "Quests to pick up",
  "Quêtes déjà faites": "Quests already done",
  "Montrer les quêtes déjà faites (marqueur vert avec une coche)": "Show quests already done (green marker with a check mark)",
  "Quêtes en cours": "Quests in progress",
  "Où les rendre (point d'interrogation)": "Where to turn them in (question mark)",
  "Zones de leurs objectifs (celles cochées dans « Quêtes en cours »)": "Their objective areas (the ones switched on in Quests in progress)",
  "Donjons et raids": "Dungeons and raids",
  "Livres et patrons": "Books and patterns",
  "Patrons de métier à acheter (métiers cochés, pas encore appris)": "Profession patterns to buy (checked professions, not learned yet)",
  "Chargement": "Loading",
  "ramassé, dans ton sac ·": "picked up, in your bags ·",
  "rendu": "turned in",
  "Icônes": "Icons",
  "Taille des icônes sur la carte du donjon": "Icon size on the dungeon map",
  "Zoom : tape un pourcentage puis Entrée": "Zoom: type a percentage then Enter",
  "Recentrer sur ton personnage. Clique une 2e fois pour que la carte le suive, une 3e fois pour arrêter.": "Center on your character. Click a 2nd time to make the map follow it, a 3rd time to stop.",
  "Quêtes à rendre : où les rendre et le chemin le plus rapide depuis ta position": "Quests to turn in: where to turn them in and the fastest path from your position",
};

// textes fixes du HTML dans la langue du moment ; le français d'origine est gardé sur chaque nœud pour revenir
function traduirePage() {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    if (n.__fr === undefined) {
      const cle = n.nodeValue.trim();
      if (!cle || !HTML_EN[cle]) continue;
      n.__fr = n.nodeValue;
      n.__en = n.nodeValue.replace(cle, HTML_EN[cle]);
    }
    n.nodeValue = LANGUE === "en" ? n.__en : n.__fr;
  }
  document.querySelectorAll("[title]").forEach((el) => {
    if (el.dataset.titreFr === undefined) {
      if (!HTML_EN[el.title]) return;
      el.dataset.titreFr = el.title;
    }
    el.title = LANGUE === "en" ? HTML_EN[el.dataset.titreFr] : el.dataset.titreFr;
  });
  document.querySelectorAll("[data-en]").forEach((el) => {
    if (el.dataset.fr === undefined) el.dataset.fr = el.innerHTML;
    el.innerHTML = LANGUE === "en" ? el.dataset.en : el.dataset.fr;
  });
}

function boutonsLangue() {
  document.querySelectorAll(".langue button").forEach((b) => b.classList.toggle("actif", b.dataset.l === LANGUE));
}

function changerLangue(l) {
  if (l === LANGUE) return;
  LANGUE = l;
  LOCALE = L("fr-FR", "en-US");
  localStorage.setItem("fr_langue", l);
  document.documentElement.lang = LANGUE;
  traduirePage();
  boutonsLangue();
  window.dispatchEvent(new Event("langue"));        // les modules remettent leurs données dans la langue (noms...)
  if (typeof redessinerLangue === "function") redessinerLangue();
}

window.addEventListener("DOMContentLoaded", () => {
  document.documentElement.lang = LANGUE;
  if (LANGUE === "en") traduirePage();
  boutonsLangue();
  document.querySelectorAll(".langue button").forEach((b) => b.onclick = () => changerLangue(b.dataset.l));
});
