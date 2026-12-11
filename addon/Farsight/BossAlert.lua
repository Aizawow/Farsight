-- Farsight : rappel de butin de quête sur les boss de donjon (Data/BossLoot.lua).
-- Un boss meurt dans un donjon et l'une de tes quêtes demande un objet qu'il lâche (objectif pas encore rempli) :
-- un son doux et une ligne dans la discussion, avec le nom de la quête en jaune, pour ne pas oublier de le ramasser.
-- Le boss est reconnu par sa mort (UNIT_DIED, PARTY_KILL : son numéro), par la fin de la rencontre
-- (ENCOUNTER_END, BOSS_KILL : son nom) ou par la ligne « X meurt » du jeu. Les valeurs que le jeu cache en
-- combat sont ignorées : une autre de ces sources prend le relais. Une seule alerte par boss et par minute.
-- /fs boss coupe ou remet ces alertes.
local _, ns = ...

local SON = (SOUNDKIT and SOUNDKIT.ALARM_CLOCK_WARNING_3) or 12889   -- petite cloche douce
local DELAI = 60
local parNom = {}        -- [nom anglais ou français] = npcID
local dit = {}           -- [npcID] = moment de la dernière alerte

for id, b in pairs(ns.BOSS_LOOT or {}) do
  if b.en then parNom[b.en] = id end
  if b.fr then parNom[b.fr] = id end
end

local function Actif() return ns.db and ns.db.bossLoot ~= false end
local function Clair(v) if v == nil or ns.Secret(v) then return nil end return v end

local function NpcID(guid)
  guid = Clair(guid)
  if type(guid) ~= "string" then return nil end
  local kind, _, _, _, _, id = strsplit("-", guid)
  if kind ~= "Creature" and kind ~= "Vehicle" then return nil end
  return tonumber(id)
end

-- l'objectif de cet objet est-il encore à remplir ? (nil = illisible : on prévient quand même)
local function ObjectifOuvert(q, item, en, fr)
  if ns.IsQuestComplete and ns.IsQuestComplete(q) then return false end
  if not (C_QuestLog and C_QuestLog.GetQuestObjectives) then return nil end
  local ok, objs = pcall(C_QuestLog.GetQuestObjectives, q)
  if not ok or type(objs) ~= "table" then return nil end
  local nomJeu = C_Item and C_Item.GetItemNameByID and C_Item.GetItemNameByID(item)
  for _, o in ipairs(objs) do
    local t = Clair(o.text)
    if type(t) == "string" and ((nomJeu and t:find(nomJeu, 1, true)) or t:find(en, 1, true) or (fr and t:find(fr, 1, true))) then
      local fini = Clair(o.finished)
      if fini == nil then return nil end
      return not fini
    end
  end
  return nil
end

local function Titre(q)
  local t = C_QuestLog and C_QuestLog.GetTitleForQuestID and C_QuestLog.GetTitleForQuestID(q)
  t = Clair(t)
  return type(t) == "string" and t or ("#" .. q)
end

local function Alerte(npc)
  if not Actif() or not npc then return end
  local b = ns.BOSS_LOOT and ns.BOSS_LOOT[npc]
  if not b then return end
  local now = GetTime()
  if dit[npc] and now - dit[npc] < DELAI then return end
  local lignes = {}
  for _, x in ipairs(b) do
    local q, item, en, fr = x[1], x[2], x[3], x[4]
    if ns.InQuestLog(q) and ObjectifOuvert(q, item, en, fr) ~= false then
      local nomJeu = C_Item and C_Item.GetItemNameByID and C_Item.GetItemNameByID(item)
      local nom = Clair(nomJeu) or ns.T(fr or en, en)
      lignes[#lignes + 1] = ns.T("|cffffd100[%s]|r : n'oublie pas de ramasser |cffffffff%s|r.", "|cffffd100[%s]|r: don't forget to loot |cffffffff%s|r.")
        :format(Titre(q), nom)
    end
  end
  if #lignes == 0 then return end
  dit[npc] = now
  if ns.db.bossLootSon ~= false then PlaySound(SON, "SFX") end
  ns.Print(ns.T("Tu as tué %s.", "You killed %s."):format(ns.T(b.fr or b.en, b.en)))
  for _, l in ipairs(lignes) do ns.Print(l) end
end

local function DansDonjon()
  local dedans, genre = IsInInstance()
  return dedans and (genre == "party" or genre == "raid")
end

ns.On("UNIT_DIED", function(guid) if DansDonjon() then Alerte(NpcID(guid)) end end)
ns.On("PARTY_KILL", function(_, target) if DansDonjon() then Alerte(NpcID(target)) end end)
ns.On("ENCOUNTER_END", function(_, name, _, _, success)
  if Clair(success) == 1 or Clair(success) == true then Alerte(parNom[Clair(name) or ""]) end
end)
ns.On("BOSS_KILL", function(_, name) Alerte(parNom[Clair(name) or ""]) end)
-- « Edwin VanCleef dies. » / « Edwin VanCleef meurt. »
ns.On("CHAT_MSG_COMBAT_HOSTILE_DEATH", function(msg)
  msg = Clair(msg)
  if type(msg) ~= "string" or not DansDonjon() then return end
  local nom = msg:match("^(.-) dies%.?$") or msg:match("^(.-) meurt%.?$")
  if nom then Alerte(parNom[nom]) end
end)

-- /fs boss test : montre l'alerte du premier boss dont une quête est dans ton journal (sans délai)
function ns.TestBossAlert()
  for id, b in pairs(ns.BOSS_LOOT or {}) do
    for _, x in ipairs(b) do
      if ns.InQuestLog(x[1]) then dit[id] = nil Alerte(id) return end
    end
  end
  ns.Print(ns.T("Aucune quête de ton journal ne demande le butin d'un boss de donjon.", "No quest in your log needs a dungeon boss's loot."))
end
