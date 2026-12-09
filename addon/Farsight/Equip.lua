-- Farsight : rappel d'équipement.
-- Quand un emplacement d'équipement est vide et qu'un objet des sacs peut y aller, l'icône de cet objet
-- reçoit le halo « proc » dans les sacs ouverts, et le chat le dit une fois.
local _, ns = ...

-- type d'équipement -> emplacements d'inventaire
local INVTYPE_SLOTS = {
  INVTYPE_HEAD = { 1 }, INVTYPE_NECK = { 2 }, INVTYPE_SHOULDER = { 3 }, INVTYPE_BODY = { 4 },
  INVTYPE_CHEST = { 5 }, INVTYPE_ROBE = { 5 }, INVTYPE_WAIST = { 6 }, INVTYPE_LEGS = { 7 }, INVTYPE_FEET = { 8 },
  INVTYPE_WRIST = { 9 }, INVTYPE_HAND = { 10 }, INVTYPE_FINGER = { 11, 12 }, INVTYPE_TRINKET = { 13, 14 },
  INVTYPE_CLOAK = { 15 }, INVTYPE_WEAPON = { 16, 17 }, INVTYPE_2HWEAPON = { 16 }, INVTYPE_WEAPONMAINHAND = { 16 },
  INVTYPE_WEAPONOFFHAND = { 17 }, INVTYPE_HOLDABLE = { 17 }, INVTYPE_SHIELD = { 17 },
  INVTYPE_RANGED = { 18 }, INVTYPE_RANGEDRIGHT = { 18 }, INVTYPE_THROWN = { 18 }, INVTYPE_TABARD = { 19 },
  INVTYPE_BAG = { 20, 21, 22, 23 },
}

-- ce qu'un Mage peut porter : armure tissu (4/1) et divers (4/0 : cou, anneaux, bijoux, main gauche),
-- armes : épée 1M (7), bâton (10), dague (15), baguette (19)
local MAGE_ARMOR = { [0] = true, [1] = true }
local MAGE_WEAPON = { [7] = true, [10] = true, [15] = true, [19] = true }

local function ClassCanUse(classID, subClassID, equipLoc)
  local _, token = UnitClass("player")
  if token ~= "MAGE" then return true end -- autre classe : on ne filtre pas
  if equipLoc == "INVTYPE_SHIELD" or equipLoc == "INVTYPE_WEAPONOFFHAND" then return false end
  if classID == 4 then return MAGE_ARMOR[subClassID] == true end
  if classID == 2 then return MAGE_WEAPON[subClassID] == true end
  if classID == 1 then return equipLoc == "INVTYPE_BAG" end
  return false
end

local function Info(itemID)
  if C_Item and C_Item.GetItemInfo then return C_Item.GetItemInfo(itemID) end
  if GetItemInfo then return GetItemInfo(itemID) end
end

-- l'objet irait dans un emplacement vide ? renvoie l'emplacement
function ns.FillsEmptySlot(itemID)
  if not itemID then return nil end
  local name, _, _, _, minLevel, _, _, _, equipLoc, _, _, classID, subClassID = Info(itemID)
  if not name or not equipLoc or equipLoc == "" then return nil end
  if minLevel and minLevel > ns.PlayerLevel() then return nil end
  if not ClassCanUse(classID, subClassID, equipLoc) then return nil end
  local slots = INVTYPE_SLOTS[equipLoc]
  if not slots then return nil end
  if equipLoc == "INVTYPE_WEAPON" then slots = { 16 } end -- un mage n'a pas de seconde arme
  for _, slot in ipairs(slots) do
    if not GetInventoryItemID("player", slot) then return slot end
  end
  return nil
end

---------------------------------------------------------------------------
-- halo sur un bouton de sac : le halo Blizzard des procs si disponible, sinon le nôtre
---------------------------------------------------------------------------
local glowing = {}
local function OwnGlow(b)
  if b.frGlow then return b.frGlow end
  local g = CreateFrame("Frame", nil, b)
  g:SetPoint("TOPLEFT", -6, 6)
  g:SetPoint("BOTTOMRIGHT", 6, -6)
  g:SetFrameLevel(b:GetFrameLevel() + 5)
  local t = g:CreateTexture(nil, "OVERLAY")
  t:SetAllPoints()
  t:SetTexture("Interface\\Buttons\\UI-ActionButton-Border")
  t:SetBlendMode("ADD")
  t:SetVertexColor(1, 0.85, 0.3)
  local ag = g:CreateAnimationGroup()
  ag:SetLooping("BOUNCE")
  local a = ag:CreateAnimation("Alpha")
  a:SetFromAlpha(0.35) a:SetToAlpha(1) a:SetDuration(0.6)
  g.ag = ag
  b.frGlow = g
  return g
end
local function Glow(b)
  if glowing[b] then return end
  glowing[b] = true
  if ActionButton_ShowOverlayGlow and pcall(ActionButton_ShowOverlayGlow, b) then
    b.frBlizzGlow = true
  else
    local g = OwnGlow(b)
    g:Show() g.ag:Play()
  end
end
local function Unglow(b)
  if not glowing[b] then return end
  glowing[b] = nil
  if b.frBlizzGlow and ActionButton_HideOverlayGlow then pcall(ActionButton_HideOverlayGlow, b) b.frBlizzGlow = nil end
  if b.frGlow then b.frGlow.ag:Stop() b.frGlow:Hide() end
end

local function ContainerItemID(bag, slot)
  if C_Container and C_Container.GetContainerItemID then return C_Container.GetContainerItemID(bag, slot) end
  if GetContainerItemID then return GetContainerItemID(bag, slot) end
end

-- parcourt les boutons d'objets des sacs ouverts
local function EachBagButton(fn)
  for i = 1, (NUM_CONTAINER_FRAMES or 13) do
    local cf = _G["ContainerFrame" .. i]
    if cf and cf:IsShown() then
      local bag = cf:GetID()
      if cf.Items then
        for _, b in ipairs(cf.Items) do fn(b, (b.GetBagID and b:GetBagID()) or bag, b:GetID()) end
      else
        for j = 1, 36 do
          local b = _G["ContainerFrame" .. i .. "Item" .. j]
          if b and b:IsShown() then fn(b, bag, b:GetID()) end
        end
      end
    end
  end
  local cb = _G["ContainerFrameCombinedBags"]
  if cb and cb:IsShown() and cb.Items then
    for _, b in ipairs(cb.Items) do fn(b, (b.GetBagID and b:GetBagID()) or b:GetParent():GetID(), b:GetID()) end
  end
end

local told = {}
local function Scan()
  if not ns.db or ns.db.equipHints == false then
    for b in pairs(glowing) do Unglow(b) end
    return
  end
  local seen = {}
  EachBagButton(function(b, bag, slot)
    local id = ContainerItemID(bag, slot)
    if id and ns.FillsEmptySlot(id) then
      seen[b] = true
      Glow(b)
    else
      Unglow(b)
    end
  end)
  for b in pairs(glowing) do if not seen[b] then Unglow(b) end end
end
local ScanSoon = ns.Debounce(0.2, Scan)

-- le chat, une fois par objet : dès le ramassage, sacs ouverts ou non
function ns.CheckEquipHints()
  if not ns.db or ns.db.equipHints == false then return end
  for bag = 0, 4 do
    local n = (C_Container and C_Container.GetContainerNumSlots or GetContainerNumSlots)(bag) or 0
    for slot = 1, n do
      local id = ContainerItemID(bag, slot)
      if id and not told[id] then
        local invSlot = ns.FillsEmptySlot(id)
        if invSlot then
          told[id] = true
          ns.Print("|cff80ff80" .. ns.T("Équipe", "Equip") .. "|r : " .. ns.ItemLinkOrName(id) .. ns.T(" (emplacement vide).", " (empty slot)."))
        end
      end
    end
  end
end

local function Touch() ScanSoon() ns.CheckEquipHints() end
ns.On("BAG_UPDATE_DELAYED", Touch)
ns.On("PLAYER_EQUIPMENT_CHANGED", Touch)
ns.On("PLAYER_LEVEL_UP", Touch)
ns.On("GET_ITEM_INFO_RECEIVED", ScanSoon)
ns.On("BAG_OPEN", ScanSoon)
ns.On("PLAYER_LOGIN", function()
  if ContainerFrame_Update then pcall(hooksecurefunc, "ContainerFrame_Update", ScanSoon) end
  if ContainerFrame_GenerateFrame then pcall(hooksecurefunc, "ContainerFrame_GenerateFrame", ScanSoon) end
  for i = 1, (NUM_CONTAINER_FRAMES or 13) do
    local cf = _G["ContainerFrame" .. i]
    if cf then cf:HookScript("OnShow", ScanSoon) end
  end
  local cb = _G["ContainerFrameCombinedBags"]
  if cb then cb:HookScript("OnShow", ScanSoon) end
  ns.After(3, Touch)
end)
ns.RescanEquip = Scan
