-- Farsight : langue des textes (français ou anglais). Les noms de quêtes et d'objets
-- viennent du client (langue du jeu) quand il les connaît, sinon des données (anglais).
local _, ns = ...

-- langue des textes de l'addon : celle choisie dans la fenêtre d'options (/fs), sinon celle du jeu
function ns.Langue()
  local l = ns.db and ns.db.lang
  if l == "fr" or l == "en" then return l end
  return (GetLocale and GetLocale() == "frFR") and "fr" or "en"
end
-- ns.T("texte français", "English text")
function ns.T(fr, en)
  if ns.Langue() == "fr" then return fr end
  return en
end

-- Noms de compétences dans le client : enUS et frFR (pour lire GetSkillLineInfo)
ns.SKILL_NAMES = {
  [171] = { "Alchemy", "Alchimie" },
  [164] = { "Blacksmithing", "Forge" },
  [185] = { "Cooking", "Cuisine" },
  [333] = { "Enchanting", "Enchantement" },
  [202] = { "Engineering", "Ingénierie" },
  [129] = { "First Aid", "Secourisme" },
  [356] = { "Fishing", "Pêche" },
  [182] = { "Herbalism", "Herboristerie" },
  [165] = { "Leatherworking", "Travail du cuir" },
  [186] = { "Mining", "Minage" },
  [393] = { "Skinning", "Dépeçage" },
  [197] = { "Tailoring", "Couture" },
}
ns.SKILL_LABEL = {}
for id, n in pairs(ns.SKILL_NAMES) do ns.SKILL_LABEL[id] = n[2] end
function ns.SkillLabel(id)
  local n = ns.SKILL_NAMES[id]
  return n and ns.T(n[2], n[1]) or tostring(id)
end
