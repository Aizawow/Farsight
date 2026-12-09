-- Ligne « Désenchante » sous les pièces vertes, bleues et violettes (demande du 2026-12-08 : voir ce que donne
-- le désenchantement pour ne pas désenchanter une pièce qui vaut plus que ses composants).
-- Table de résultats de WoW Forever reprise de NaowhForever_Professions\Data\DisenchantValues.lua
-- (comptes de désenchantement Wowhead Forever, 2026-11-16), selon le niveau d'objet, la qualité et arme / armure.
local _, ns = ...

local ARME, ARMURE = 2, 4
local JAMAIS = { INVTYPE_BODY = true, INVTYPE_TABARD = true }
local SANS_DE = {
  [11287] = true, [11288] = true, [11289] = true, [20406] = true, [20407] = true, [20408] = true,
  [44803] = true, [217287] = true, [249144] = true, [249232] = true, [249234] = true, [249237] = true,
}

-- vert : niv min, niv max, poussière, essence, éclat, % poussière armure, % essence armure,
-- % poussière arme, % essence arme, poussière min, max, essence min, max, essence des armes si autre
local VERT = {
  { 5, 15, 10940, 10938, nil, 80, 20, 20, 80, 1, 2, 1, 2 },
  { 16, 20, 10940, 10939, 10978, 75, 20, 20, 75, 2, 3, 1, 2 },
  { 21, 25, 10940, 10998, 10978, 75, 15, 15, 75, 4, 6, 1, 2, 10939 },
  { 26, 30, 11083, 11082, 11084, 75, 20, 20, 75, 1, 2, 1, 2, 10939 },
  { 31, 35, 11083, 11134, 11138, 75, 20, 20, 75, 2, 5, 1, 2 },
  { 36, 40, 11137, 11135, 11139, 75, 20, 20, 75, 1, 2, 1, 2 },
  { 41, 45, 11137, 11174, 11177, 75, 20, 20, 75, 2, 5, 1, 2 },
  { 46, 50, 11176, 11175, 11178, 75, 20, 20, 75, 1, 2, 1, 2 },
  { 51, 55, 11176, 16202, 14343, 75, 20, 22, 75, 2, 5, 1, 2 },
  { 56, 60, 16204, 16203, 14344, 75, 20, 22, 75, 1, 2, 1, 2 },
  { 61, 65, 16204, 16203, 14344, 75, 20, 22, 75, 2, 5, 2, 3 },
}
local BLEU = {
  { 1, 25, 10978 }, { 26, 30, 11084 }, { 31, 35, 11138 }, { 36, 40, 11139 },
  { 41, 45, 11177 }, { 46, 50, 11178 }, { 51, 55, 14343 }, { 56, 80, 14344, 20725 },
}
local VIOLET = {
  { 40, 45, 11177, 2, 4 }, { 46, 50, 11178, 2, 4 }, { 51, 55, 14343, 2, 4 },
  { 56, 60, 20725, 1, 1 }, { 61, 88, 20725, 1, 2 },
}

local function Trouver(lignes, niv)
  for _, l in ipairs(lignes) do
    if niv >= l[1] and niv <= l[2] then return l end
  end
end

-- liste de { objet, chance %, min, max }
local function Resultats(classe, qualite, niv)
  if qualite == 2 then
    local l = Trouver(VERT, niv)
    if not l then return end
    local arme = classe == ARME
    local p, e = l[arme and 8 or 6], l[arme and 9 or 7]
    local r = { { l[3], p, l[10], l[11] }, { arme and l[14] or l[4], e, l[12], l[13] } }
    if l[5] then r[3] = { l[5], 100 - p - e, 1, 1 } end
    return r
  elseif qualite == 3 then
    local l = Trouver(BLEU, niv)
    if not l then return end
    if l[4] then return { { l[3], 99.5, 1, 1 }, { l[4], 0.5, 1, 1 } } end
    return { { l[3], 100, 1, 1 } }
  elseif qualite == 4 then
    local l = Trouver(VIOLET, niv)
    if l then return { { l[3], 100, l[4], l[5] } } end
  end
end

local function Nom(id)
  local nom = C_Item and C_Item.GetItemInfo and C_Item.GetItemInfo(id) or (GetItemInfo and GetItemInfo(id))
  local icone = (C_Item and C_Item.GetItemIconByID and C_Item.GetItemIconByID(id)) or (GetItemIcon and GetItemIcon(id))
  return (icone and ("|T" .. icone .. ":0|t ") or "") .. (nom or (ns.T("objet ", "item ") .. id))
end

local function Pourcent(c)
  if c >= 100 then return "" end
  local s = (c == math.floor(c)) and tostring(c) or (tostring(c):gsub("%.", ","))
  return s .. " % "
end

local function Texte(r)
  local morceaux = {}
  for _, x in ipairs(r) do
    local n = (x[3] == x[4]) and tostring(x[3]) or (x[3] .. "-" .. x[4])
    morceaux[#morceaux + 1] = Pourcent(x[2]) .. n .. " " .. Nom(x[1])
  end
  return table.concat(morceaux, "  ·  ")
end

local function InfoObjet(lien)
  if C_Item and C_Item.GetItemInfo then return C_Item.GetItemInfo(lien) end
  return GetItemInfo(lien)
end

local function Ajouter(tt, lien)
  if not (tt and lien) then return end
  local id = tonumber(lien:match("item:(%d+)"))
  if not id or SANS_DE[id] then return end
  local _, _, qualite, nivBase, _, _, _, _, equip, _, _, classe = InfoObjet(lien)
  if not qualite or qualite < 2 or qualite > 4 then return end
  if classe ~= ARME and classe ~= ARMURE then return end
  if JAMAIS[equip or ""] or not equip or equip == "" then return end
  local niv = (C_Item and C_Item.GetDetailedItemLevelInfo and C_Item.GetDetailedItemLevelInfo(lien))
    or (GetDetailedItemLevelInfo and GetDetailedItemLevelInfo(lien)) or nivBase
  local r = niv and Resultats(classe, qualite, niv)
  if not r then return end
  tt:AddLine("|cffb48cff" .. ns.T("Désenchante :", "Disenchants into:") .. "|r |cffd8d8d8" .. Texte(r) .. "|r", 1, 1, 1, true)
end

if TooltipDataProcessor and Enum and Enum.TooltipDataType and Enum.TooltipDataType.Item then
  TooltipDataProcessor.AddTooltipPostCall(Enum.TooltipDataType.Item, function(tt)
    if not tt.GetItem then return end
    local _, lien = tt:GetItem()
    Ajouter(tt, lien)
  end)
else
  for _, tt in ipairs({ GameTooltip, ItemRefTooltip, ShoppingTooltip1, ShoppingTooltip2 }) do
    if tt then tt:HookScript("OnTooltipSetItem", function(self) local _, lien = self:GetItem(); Ajouter(self, lien) end) end
  end
end

-- charge les noms des composants à l'avance, pour qu'ils s'affichent dès le premier survol
local f = CreateFrame("Frame")
f:RegisterEvent("PLAYER_LOGIN")
f:SetScript("OnEvent", function()
  local vus = {}
  for _, t in ipairs({ VERT, BLEU, VIOLET }) do
    for _, l in ipairs(t) do
      for i = 3, 14 do
        local id = l[i]
        if id and id > 1000 and not vus[id] then
          vus[id] = true
          if C_Item and C_Item.RequestLoadItemDataByID then C_Item.RequestLoadItemDataByID(id) end
        end
      end
    end
  end
end)
