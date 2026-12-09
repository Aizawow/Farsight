-- Farsight : les sorts appris chez le formateur vont tout seuls sur les barres d'action.
-- Un nouveau rang remplace l'ancien à sa place ; un sort nouveau prend la première case libre
-- (barre 1, puis bas droite, bas gauche, barres de droite, barre 2). Rien en combat.
local _, ns = ...

local function SpellName(id)
  if C_Spell and C_Spell.GetSpellName then return C_Spell.GetSpellName(id) end
  if GetSpellInfo then return (GetSpellInfo(id)) end
end
local function IsPassive(id)
  if C_Spell and C_Spell.IsSpellPassive then return C_Spell.IsSpellPassive(id) end
  if IsPassiveSpell then return IsPassiveSpell(id) end
  return false
end

-- sorts qu'on pose : ceux du plan d'entraînement, les téléportations, et tout sort d'un onglet de classe
local WANTED = {}
for _, list in pairs(ns.TRAINING or {}) do
  for _, sp in ipairs(list) do WANTED[sp[1]] = true end
end
for _, id in ipairs({ 3567, 3563, 3566 }) do WANTED[id] = true end

local function InClassTab(spellID)
  if not GetNumSpellTabs or not GetSpellTabInfo then return false end
  local ok, n = pcall(GetNumSpellTabs)
  if not ok then return false end
  for tab = 2, n do -- l'onglet 1 (Général) contient les métiers et les raciaux
    local _, _, offset, numSpells = GetSpellTabInfo(tab)
    for i = (offset or 0) + 1, (offset or 0) + (numSpells or 0) do
      local okb, _, id = pcall(GetSpellBookItemInfo, i, "spell")
      if okb and id == spellID then return true end
    end
  end
  return false
end

local ORDER = {}
for s = 1, 12 do ORDER[#ORDER + 1] = s end
for s = 61, 72 do ORDER[#ORDER + 1] = s end
for s = 49, 60 do ORDER[#ORDER + 1] = s end
for s = 25, 48 do ORDER[#ORDER + 1] = s end
for s = 13, 24 do ORDER[#ORDER + 1] = s end

local function ActionSpell(slot)
  local t, id = GetActionInfo(slot)
  if t == "spell" then return id end
end

local function SlotsOf(spellID)
  local out = {}
  for s = 1, 120 do if ActionSpell(s) == spellID then out[#out + 1] = s end end
  return out
end
local function SlotsNamed(name)
  local out = {}
  for s = 1, 120 do
    local id = ActionSpell(s)
    if id and SpellName(id) == name then out[#out + 1] = s end
  end
  return out
end
local function FirstFree()
  for _, s in ipairs(ORDER) do if not HasAction(s) then return s end end
end

local queue = {}
-- pose un sort : « rang » (un ancien rang remplacé à sa place), « pose » (case libre), « plein » (plus de case libre)
-- ou nil (déjà posé, passif, inconnu). bavard = une ligne dans la discussion
local function PlaceNow(spellID, bavard)
  local name = SpellName(spellID)
  if not name or IsPassive(spellID) then return end
  if #SlotsOf(spellID) > 0 then return end -- déjà posé
  local targets = SlotsNamed(name) -- ancien rang du même sort : on remplace
  local quoi = "rang"
  if #targets == 0 then
    local free = FirstFree()
    if not free then return "plein" end
    targets, quoi = { free }, "pose"
  end
  for _, slot in ipairs(targets) do
    ClearCursor()
    PickupSpell(spellID)
    if CursorHasSpell and not CursorHasSpell() then ClearCursor() return end
    PlaceAction(slot)
    ClearCursor()
  end
  if bavard then
    ns.Print("|cff80d0ff" .. ns.T("Barre d'action", "Action bar") .. "|r : " .. name .. ns.T(" posé (case ", " placed (slot ") .. targets[1] .. ").")
  end
  return quoi
end

function ns.PlaceSpell(spellID)
  if not ns.db or ns.db.autoBars == false then return end
  if InCombatLockdown() then queue[spellID] = true return end
  if PlaceNow(spellID, true) == "plein" then
    ns.Print(ns.T("Barres d'action pleines : " .. (SpellName(spellID) or "?") .. " n'a pas été posé.",
      "Action bars full: " .. (SpellName(spellID) or "?") .. " was not placed."))
  end
end

-- sorts des onglets de classe du grimoire (pas l'onglet Général : métiers, raciaux), dernier rang de chacun
local function SortsDeClasse()
  local parNom, ordre = {}, {}
  if not (GetNumSpellTabs and GetSpellTabInfo and GetSpellBookItemInfo) then return ordre end
  for tab = 2, GetNumSpellTabs() do
    local _, _, offset, numSpells = GetSpellTabInfo(tab)
    for i = (offset or 0) + 1, (offset or 0) + (numSpells or 0) do
      local ok, genre, id = pcall(GetSpellBookItemInfo, i, "spell")
      if ok and genre == "SPELL" and id and not IsPassive(id) then
        local n = SpellName(id)
        if n then
          if not parNom[n] then ordre[#ordre + 1] = n end
          parNom[n] = id                       -- le grimoire range les rangs du plus bas au plus haut
        end
      end
    end
  end
  local out = {}
  for _, n in ipairs(ordre) do out[#out + 1] = parNom[n] end
  return out
end

-- /fs poser et le bouton de la fenêtre d'options : chaque sort de classe absent des barres y est posé, chaque ancien
-- rang est remplacé par le dernier ; un bilan dans la discussion et un son, même quand il n'y a rien à faire
function ns.PlaceMissingSpells()
  if InCombatLockdown() then ns.Print(ns.T("Pas en combat.", "Not in combat.")) return end
  local poses, rangs, pleins = {}, {}, {}
  for _, id in ipairs(SortsDeClasse()) do
    local r = PlaceNow(id, false)
    local n = SpellName(id)
    if r == "pose" then poses[#poses + 1] = n
    elseif r == "rang" then rangs[#rangs + 1] = n
    elseif r == "plein" then pleins[#pleins + 1] = n end
  end
  PlaySound((SOUNDKIT and SOUNDKIT.IG_ABILITY_ICON_DROP) or 838, "SFX")
  if #poses + #rangs + #pleins == 0 then
    ns.Print(ns.T("Rien à poser : tous tes sorts de classe sont déjà sur les barres, à leur dernier rang.",
      "Nothing to place: all your class spells are already on the bars, at their latest rank."))
    return
  end
  if #rangs > 0 then
    ns.Print(string.format(ns.T("%d sort(s) passé(s) au dernier rang : %s", "%d spell(s) moved up to the latest rank: %s"), #rangs, table.concat(rangs, ", ")))
  end
  if #poses > 0 then
    ns.Print(string.format(ns.T("%d sort(s) posé(s) dans une case libre : %s", "%d spell(s) put in a free slot: %s"), #poses, table.concat(poses, ", ")))
  end
  if #pleins > 0 then
    ns.Print(string.format(ns.T("Barres pleines, %d sort(s) pas posé(s) : %s", "Bars full, %d spell(s) not placed: %s"), #pleins, table.concat(pleins, ", ")))
  end
end

ns.On("LEARNED_SPELL_IN_TAB", function(spellID)
  if type(spellID) ~= "number" then return end
  if WANTED[spellID] or InClassTab(spellID) then
    ns.After(0.5, function() ns.PlaceSpell(spellID) end)
  end
end)
ns.On("PLAYER_REGEN_ENABLED", function()
  for id in pairs(queue) do queue[id] = nil PlaceNow(id, true) end
end)
