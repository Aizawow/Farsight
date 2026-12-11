-- Farsight : quête de donjon prise (Data/DungeonQuests.lua, les quêtes à faire dans chaque donjon) : une ligne dans la
-- discussion avec un bruit doux, combien tu en as dans ton journal sur le total du donjon, combien tu en as
-- déjà rendu ; quand tu les as toutes (dans le journal ou rendues), une ligne de plus : le donjon peut se faire avec
-- toutes ses quêtes. Coupé par ns.db.djQuetes = false.
local _, ns = ...

-- un bruit doux et sobre (page du journal de quêtes), pas le « ping » des rares qui sert à attirer l'attention
local SON = (SOUNDKIT and SOUNDKIT.IG_QUEST_LIST_OPEN) or 875

local parQuete = {}      -- [quête] = donjon
for dj, d in pairs(ns.DJ_QUETES or {}) do
  for _, q in ipairs(d) do parQuete[q[1]] = dj end
end

local RACE_BIT = { Human = 1, Orc = 2, Dwarf = 4, NightElf = 8, Scourge = 16, Tauren = 32, Gnome = 64, Troll = 128 }

-- les quêtes du donjon que ce personnage peut prendre (camp, race, classe)
local function PourMoi(d)
  local horde = UnitFactionGroup("player") == "Horde"
  local _, race = UnitRace("player")
  local rb = RACE_BIT[race or ""] or 0
  local _, _, classId = UnitClass("player")
  local cb = classId and bit.lshift(1, classId - 1) or 0
  local l = {}
  for _, q in ipairs(d) do
    local id, camp, races, classes = q[1], q[2], q[3], q[4]
    local ok = not ((camp == 1 and horde) or (camp == 2 and not horde))
    if ok and camp == 3 and races ~= 0 and rb ~= 0 and bit.band(races, rb) == 0 then ok = false end
    if ok and classes ~= 0 and cb ~= 0 and bit.band(classes, cb) == 0 then ok = false end
    if ok then l[#l + 1] = id end
  end
  return l
end

local function Annoncer(q)
  if ns.db and ns.db.djQuetes == false then return end
  local dj = parQuete[q]
  if not dj then return end
  local d = ns.DJ_QUETES[dj]
  local nom = "|cffffd200" .. (ns.Langue() == "fr" and d.fr or d.en) .. "|r"
  local qs = PourMoi(d)
  local total, journal, rendues = #qs, 0, 0
  for _, id in ipairs(qs) do
    if ns.IsQuestDone(id) then rendues = rendues + 1
    elseif id == q or ns.InQuestLog(id) then journal = journal + 1 end
  end
  if total == 0 then return end
  PlaySound(SON, "SFX")
  ns.Print(string.format(ns.T("Tu as pris une quête du donjon %s. Tu en as %d dans ton journal sur %d.",
    "You picked up a quest for the dungeon %s. You have %d in your quest log out of %d."), nom, journal, total))
  if rendues > 0 then
    ns.Print(string.format(ns.T("Tu en as déjà rendu %d sur %d pour %s.", "You have already turned in %d of %d for %s."), rendues, total, nom))
  end
  if journal + rendues >= total then
    ns.Print(string.format(ns.T("Tu as toutes les quêtes du donjon %s. Tu peux maintenant le faire avec toutes ses quêtes. Bonne chance !",
      "You have every quest for the dungeon %s. You can now run it with all its quests. Good luck!"), nom))
  end
end

ns.On("QUEST_ACCEPTED", function(a, b)
  local q = tonumber(b) or tonumber(a)
  if not q or not parQuete[q] then return end
  -- le journal n'est à jour qu'un instant après
  if C_Timer and C_Timer.After then C_Timer.After(0.5, function() Annoncer(q) end) else Annoncer(q) end
end)
