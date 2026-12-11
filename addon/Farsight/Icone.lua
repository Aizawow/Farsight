-- Farsight : icône (le logo) près de la mini-carte. Clic : la fenêtre d'options. Glisser : la déplacer n'importe où
-- sur l'écran (place gardée dans ns.db.iconePos). Se cache avec la case « Icône Farsight » des options.
local _, ns = ...

-- attachée à la mini-carte (même si on la déplace ailleurs) : les addons qui regroupent les boutons de la
-- mini-carte (OneForAll...) ne cherchent que parmi ses enfants
local b = CreateFrame("Button", "FarsightIcone", Minimap or UIParent)
b:SetSize(32, 32)
b:SetFrameStrata("MEDIUM")
b:SetFrameLevel(8)
b:SetClampedToScreen(true)
b:SetMovable(true)
b:RegisterForClicks("LeftButtonUp", "RightButtonUp")
b:RegisterForDrag("LeftButton")

local logo = b:CreateTexture(nil, "ARTWORK")
logo:SetTexture("Interface\\AddOns\\Farsight\\Media\\logo")
logo:SetSize(21, 21)
logo:SetPoint("CENTER", 0, 0)
local bord = b:CreateTexture(nil, "OVERLAY")
bord:SetTexture("Interface\\Minimap\\MiniMap-TrackingBorder")
bord:SetSize(54, 54)
bord:SetPoint("TOPLEFT")
local hl = b:CreateTexture(nil, "HIGHLIGHT")
hl:SetTexture("Interface\\Minimap\\UI-Minimap-ZoomButton-Highlight")
hl:SetBlendMode("ADD")
hl:SetAllPoints()

-- place d'origine : sur le bord de la mini-carte, en bas à gauche
local function Placer()
  b:ClearAllPoints()
  local p = ns.db and ns.db.iconePos
  if p then
    b:SetPoint(p[1], UIParent, p[2], p[3], p[4])
  elseif Minimap then
    local a = math.rad(225)
    local r = (Minimap:GetWidth() / 2) + 8
    b:SetPoint("CENTER", Minimap, "CENTER", math.cos(a) * r, math.sin(a) * r)
  else
    b:SetPoint("TOPRIGHT", UIParent, "TOPRIGHT", -40, -200)
  end
end
local function Sauver()
  local p, _, rp, x, y = b:GetPoint()
  ns.db.iconePos = { p, rp, x, y }
end

b:SetScript("OnDragStart", function(self) self:StartMoving() end)
b:SetScript("OnDragStop", function(self) self:StopMovingOrSizing() Sauver() end)
b:SetScript("OnClick", function() ns.ToggleOptions() end)
b:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_LEFT")
  GameTooltip:AddLine("Farsight", 1, 0.82, 0.4)
  GameTooltip:AddLine(ns.T("Clic : options. Glisser : déplacer l'icône.", "Click: options. Drag: move the icon."), 1, 1, 1, true)
  GameTooltip:Show()
end)
b:SetScript("OnLeave", function() GameTooltip:Hide() end)
b:Hide()

function ns.UpdateIcone()
  if ns.db and ns.db.icone ~= false then b:Show() else b:Hide() end
end
ns.OnFR("FR_LOADED", function() Placer() ns.UpdateIcone() end)
ns.AddMover(b, "Icône", "Icon", function() b:Show() end, Sauver, ns.UpdateIcone, Placer)
