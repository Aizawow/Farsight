-- Farsight : coeur (événements, variables sauvegardées, accès au jeu).
local ADDON, ns = ...
ns.name = ADDON
ns.version = "0.1.0"
-- valeur « secrète » (le jeu les cache en combat et en donjon) : on ne peut ni la comparer ni l'écrire
function ns.Secret(v)
  return issecretvalue ~= nil and issecretvalue(v) or false
end

---------------------------------------------------------------------------
-- Événements du jeu et événements internes
---------------------------------------------------------------------------
local frame = CreateFrame("Frame")
ns.frame = frame
local handlers = {}
function ns.On(event, fn)
  if not handlers[event] then
    handlers[event] = {}
    pcall(frame.RegisterEvent, frame, event)
  end
  table.insert(handlers[event], fn)
end
frame:SetScript("OnEvent", function(_, event, ...)
  local list = handlers[event]
  if not list then return end
  for _, fn in ipairs(list) do
    local ok, err = pcall(fn, ...)
    if not ok then ns.Debug("Erreur " .. event .. " : " .. tostring(err)) end
  end
end)

local callbacks = {}
function ns.OnFR(name, fn)
  callbacks[name] = callbacks[name] or {}
  table.insert(callbacks[name], fn)
end
function ns.Fire(name, ...)
  for _, fn in ipairs(callbacks[name] or {}) do
    local ok, err = pcall(fn, ...)
    if not ok then ns.Debug("Erreur " .. name .. " : " .. tostring(err)) end
  end
end

function ns.Print(msg)
  (DEFAULT_CHAT_FRAME or ChatFrame1):AddMessage("|cff7fd5ffFarsight|r : " .. tostring(msg))
end
function ns.Debug(msg)
  if ns.db and ns.db.debug then ns.Print("|cffff8080debug|r " .. tostring(msg)) end
end

-- quand WoW bloque une action de l'addon, dire laquelle dans le chat (une fois par fonction)
local blockedSeen = {}
local function ReportBlocked(kind)
  return function(addon, func)
    if addon ~= ADDON then return end
    local key = kind .. tostring(func)
    if blockedSeen[key] then return end
    blockedSeen[key] = true
    ns.Print("|cffff6060" .. ns.T("Action bloquée par WoW", "Action blocked by WoW") .. "|r (" .. kind .. ") : " .. tostring(func)
      .. (InCombatLockdown() and ns.T(" - en combat", " - in combat") or "") .. ".")
  end
end
ns.On("ADDON_ACTION_BLOCKED", ReportBlocked("blocked"))
ns.On("ADDON_ACTION_FORBIDDEN", ReportBlocked("forbidden"))

---------------------------------------------------------------------------
-- Variables sauvegardées
---------------------------------------------------------------------------
local DEFAULTS = { debug = false, equipHints = true, autoBars = false, stepTag = true, rares = true, icone = true }
ns.On("ADDON_LOADED", function(name)
  if name ~= ADDON then return end
  FarsightDB = FarsightDB or {}
  FarsightCharDB = FarsightCharDB or {}
  ns.db, ns.cdb = FarsightDB, FarsightCharDB
  for k, v in pairs(DEFAULTS) do
    if ns.db[k] == nil then ns.db[k] = v end
  end
  ns.ready = true
  ns.Fire("FR_LOADED")
end)

-- cadre déplaçable avec position sauvegardée dans ns.db[key]
function ns.MakeMovable(frame, key)
  frame:SetMovable(true)
  frame:EnableMouse(true)
  frame:SetClampedToScreen(true)
  frame:RegisterForDrag("LeftButton")
  frame:SetScript("OnDragStart", function(self) self:StartMoving() end)
  frame:SetScript("OnDragStop", function(self)
    self:StopMovingOrSizing()
    local p, _, rp, x, y = self:GetPoint()
    ns.db[key] = { p, rp, x, y }
  end)
  ns.OnFR("FR_LOADED", function()
    local p = ns.db[key]
    if p then
      frame:ClearAllPoints()
      frame:SetPoint(p[1], UIParent, p[2], p[3], p[4])
    end
  end)
end

---------------------------------------------------------------------------
-- Personnage
---------------------------------------------------------------------------
function ns.PlayerLevel() return UnitLevel("player") or 1 end
function ns.PlayerRace() local _, file = UnitRace("player") return file end -- "Orc", "Troll", "Scourge", ...
function ns.PlayerClass() local _, file = UnitClass("player") return file end
function ns.PlayerMap()
  return C_Map and C_Map.GetBestMapForUnit and C_Map.GetBestMapForUnit("player") or nil
end
function ns.PlayerMapPos()
  local m = ns.PlayerMap()
  if not m or not C_Map.GetPlayerMapPosition then return nil end
  local ok, pos = pcall(C_Map.GetPlayerMapPosition, m, "player")
  if not ok or not pos then return nil end
  local x, y = pos:GetXY()
  if not x or not y or (x == 0 and y == 0) then return nil end
  return m, x, y
end
function ns.InInstance()
  local inInstance, kind = IsInInstance()
  return inInstance and kind == "party"
end

---------------------------------------------------------------------------
-- Quêtes
---------------------------------------------------------------------------
function ns.IsQuestDone(q)
  if not q then return false end
  -- quête qui bugue, rendue d'après le joueur (« Fait » dans le guide, /fs fait)
  if ns.cdb and ns.cdb.faitMain and ns.cdb.faitMain[q] then return true end
  if C_QuestLog and C_QuestLog.IsQuestFlaggedCompleted then
    return C_QuestLog.IsQuestFlaggedCompleted(q) and true or false
  end
  return false
end

local function LogIndex(q)
  if C_QuestLog and C_QuestLog.GetLogIndexForQuestID then
    local idx = C_QuestLog.GetLogIndexForQuestID(q)
    if idx then return idx end
  end
  if GetQuestLogIndexByID then
    local idx = GetQuestLogIndexByID(q)
    if idx and idx > 0 then return idx end
  end
  if GetNumQuestLogEntries and GetQuestLogTitle then
    for i = 1, GetNumQuestLogEntries() do
      local _, _, _, isHeader, _, _, _, qid = GetQuestLogTitle(i)
      if not isHeader and qid == q then return i end
    end
  end
  return nil
end

function ns.InQuestLog(q)
  return LogIndex(q) ~= nil
end
ns.QuestLogIndex = LogIndex

-- l'objet de quête utilisable d'une quête du journal : link, icône, charges (ou nil)
function ns.QuestSpecialItem(q)
  local idx = LogIndex(q)
  if not idx or not GetQuestLogSpecialItemInfo then return nil end
  local ok, link, icon, charges, showWhenComplete = pcall(GetQuestLogSpecialItemInfo, idx)
  if ok and link then return link, icon, charges, showWhenComplete end
  return nil
end

-- true si la quête est dans le journal et ses objectifs sont remplis
function ns.IsQuestComplete(q)
  local idx = LogIndex(q)
  if not idx then return false end
  if C_QuestLog and C_QuestLog.IsComplete then
    local ok, c = pcall(C_QuestLog.IsComplete, q)
    if ok and c ~= nil then return c and true or false end
  end
  if C_QuestLog and C_QuestLog.GetInfo then
    local ok, info = pcall(C_QuestLog.GetInfo, idx)
    if ok and info and info.isComplete ~= nil then return info.isComplete and true or false end
  end
  if GetQuestLogTitle then
    local _, _, _, _, _, isComplete = GetQuestLogTitle(idx)
    return (isComplete == 1 or isComplete == true)
  end
  return false
end

-- true si la quête du journal a échoué (escorte morte, temps écoulé)
function ns.IsQuestFailed(q)
  local idx = LogIndex(q)
  if not idx then return false end
  if C_QuestLog and C_QuestLog.IsFailed then
    local ok, f = pcall(C_QuestLog.IsFailed, q)
    if ok and f ~= nil then return f and true or false end
  end
  if GetQuestLogTitle then
    local _, _, _, _, _, isComplete = GetQuestLogTitle(idx)
    return isComplete == -1
  end
  return false
end

function ns.QuestObjectives(q)
  if C_QuestLog and C_QuestLog.GetQuestObjectives then
    local ok, objs = pcall(C_QuestLog.GetQuestObjectives, q)
    if ok and type(objs) == "table" then return objs end
  end
  return {}
end

function ns.QuestTitle(q, fallback)
  if C_QuestLog and C_QuestLog.GetTitleForQuestID then
    local ok, t = pcall(C_QuestLog.GetTitleForQuestID, q)
    if ok and t and t ~= "" then return t end
  end
  local idx = LogIndex(q)
  if idx and GetQuestLogTitle then
    local t = GetQuestLogTitle(idx)
    if t and t ~= "" then return t end
  end
  if C_QuestLog and C_QuestLog.RequestLoadQuestByID then pcall(C_QuestLog.RequestLoadQuestByID, q) end
  return fallback or ("Quête " .. tostring(q))
end

---------------------------------------------------------------------------
-- Objets
---------------------------------------------------------------------------
function ns.ItemCount(id, includeBank)
  if includeBank == nil then includeBank = true end
  if C_Item and C_Item.GetItemCount then
    local ok, n = pcall(C_Item.GetItemCount, id, includeBank)
    if ok and n then return n end
  end
  if GetItemCount then return GetItemCount(id, includeBank) or 0 end
  return 0
end
function ns.ItemEquipped(id)
  for slot = 1, 23 do -- 20 à 23 : les sacs
    if GetInventoryItemID("player", slot) == id then return true end
  end
  return false
end
-- nombre d'exemplaires possédés (sacs + banque + équipé)
function ns.ItemOwned(id)
  local n = ns.ItemCount(id, true)
  if ns.ItemEquipped(id) then n = n + 1 end
  return n
end
function ns.ItemIcon(id)
  local icon
  if C_Item and C_Item.GetItemIconByID then icon = C_Item.GetItemIconByID(id) end
  if not icon and GetItemIcon then icon = GetItemIcon(id) end
  return icon or "Interface\\Icons\\INV_Misc_QuestionMark"
end

function ns.ItemInfo(id)
  local name, link, quality
  if C_Item and C_Item.GetItemInfo then
    name, link, quality = C_Item.GetItemInfo(id)
  elseif GetItemInfo then
    name, link, quality = GetItemInfo(id)
  end
  if not name and C_Item and C_Item.RequestLoadItemDataByID then pcall(C_Item.RequestLoadItemDataByID, id) end
  return name, link, quality
end
function ns.ItemName(id)
  local name = ns.ItemInfo(id)
  if name then return name end
  local d = ns.ITEMS and ns.ITEMS[id]
  return d and d[1] or ("objet " .. tostring(id))
end
function ns.ItemLinkOrName(id)
  local _, link = ns.ItemInfo(id)
  return link or ("[" .. ns.ItemName(id) .. "]")
end

-- emplacements de sac (1 à 4) vides ou avec un sac de moins de `minSlots` places
function ns.BagSlotsToFill(minSlots)
  minSlots = minSlots or 6
  local n = 0
  for bag = 1, 4 do
    local slots = (C_Container and C_Container.GetContainerNumSlots and C_Container.GetContainerNumSlots(bag))
      or (GetContainerNumSlots and GetContainerNumSlots(bag)) or 0
    if slots < minSlots then n = n + 1 end
  end
  return n
end

---------------------------------------------------------------------------
-- Compétences (métiers)
---------------------------------------------------------------------------
-- Les rangs sont lus dans un cache, rempli par trois moyens (le client Forever n'a pas forcément tous les API) :
--   1. GetProfessions / GetProfessionInfo (par ID de ligne de compétence : le plus sûr),
--   2. les lignes de compétence par nom (enUS / frFR), en-têtes dépliés,
--   3. les sorts du métier connus (Apprenti ... Artisan) : rang inconnu, compté 1.
-- Le cache se remplit à la connexion, à chaque SKILL_LINES_CHANGED, et sur demande (ns.ScanSkills()).
local skillCache = {}
local lastExpand = 0
local PROF_SPELLS = {
  [197] = { 3908, 3909, 3910, 12180, 26790 },   -- couture apprenti ... artisan
  [333] = { 7411, 7412, 7413, 13920, 28029 },   -- enchantement
  [129] = { 3273, 3274, 7924, 10846 },
  [185] = { 2550, 3102, 3413, 18260 },
  [356] = { 7620, 7731, 7732, 18248 },
}
function ns.ScanSkills()
  local found = {}
  if GetProfessions and GetProfessionInfo then
    local n = select("#", GetProfessions())
    for i = 1, n do
      local idx = select(i, GetProfessions())
      if idx then
        local ok, name, _, rank, maxRank, _, _, skillLine = pcall(GetProfessionInfo, idx)
        if ok and skillLine and rank then found[skillLine] = { rank, maxRank or 0 } end
      end
    end
  end
  if GetNumSkillLines and GetSkillLineInfo then
    if ExpandSkillHeader and GetTime() - lastExpand > 5 then
      lastExpand = GetTime()
      pcall(ExpandSkillHeader, 0)
    end
    local byName = {}
    for i = 1, GetNumSkillLines() do
      local name, isHeader, _, rank, _, _, maxRank = GetSkillLineInfo(i)
      if not isHeader and name then byName[name] = { rank or 0, maxRank or 0 } end
    end
    for id, names in pairs(ns.SKILL_NAMES) do
      if not found[id] then
        for _, nm in ipairs(names) do
          if byName[nm] then found[id] = byName[nm] break end
        end
      end
    end
  end
  for id, spells in pairs(PROF_SPELLS) do
    if not found[id] then
      for _, sp in ipairs(spells) do
        if ns.SpellKnown(sp) then found[id] = { 1, 75 } break end
      end
    end
  end
  skillCache = found
  skillCache._scanned = true
end
function ns.SkillRank(skillID)
  if not skillCache._scanned then ns.ScanSkills() end
  local c = skillCache[skillID]
  if c then return c[1], c[2] end
  return 0, 0
end
-- notre propre ExpandSkillHeader déclenche aussi SKILL_LINES_CHANGED : on ignore l'écho immédiat
ns.On("SKILL_LINES_CHANGED", function() if GetTime() - lastExpand > 0.5 then ns.ScanSkills() end end)
ns.On("PLAYER_LOGIN", function() ns.ScanSkills() end)
ns.On("LEARNED_SPELL_IN_TAB", function() ns.ScanSkills() end)
ns.On("TRAINER_CLOSED", function() ns.ScanSkills() end)

function ns.SpellKnown(spellID)
  if IsPlayerSpell and IsPlayerSpell(spellID) then return true end
  if IsSpellKnown and IsSpellKnown(spellID) then return true end
  return false
end

---------------------------------------------------------------------------
-- Divers
---------------------------------------------------------------------------
function ns.After(delay, fn)
  if C_Timer and C_Timer.After then C_Timer.After(delay, fn) else fn() end
end

-- appelle fn au plus une fois par `delay` secondes (regroupe les rafales d'événements)
function ns.Debounce(delay, fn)
  local pending = false
  return function()
    if pending then return end
    pending = true
    ns.After(delay, function() pending = false fn() end)
  end
end

function ns.Round(x, d)
  local m = 10 ^ (d or 0)
  return math.floor(x * m + 0.5) / m
end

function ns.MoneyText(copper)
  copper = copper or 0
  local g, s, c = math.floor(copper / 10000), math.floor(copper / 100) % 100, copper % 100
  if g > 0 then return string.format("%dpo %dpa", g, s) end
  if s > 0 then return string.format("%dpa %dpc", s, c) end
  return string.format("%dpc", c)
end
