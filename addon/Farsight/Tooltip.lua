-- Infobulle à un endroit fixe (demande du 2026-12-04 : « placé à un endroit précis », pas à la souris).
-- Elle se place avec /fs > Déplacer les éléments (ou /fs infobulle) ; /fs infobulle off rend sa place d'origine
-- (en bas à droite). Seules les infobulles placées par le jeu
-- (sorts des barres, unités du monde, ...) bougent ; celles qu'un addon ou une fenêtre placent restent où elles sont.
local _, ns = ...

local cadre = CreateFrame("Frame", "FarsightTooltipAnchor", UIParent, BackdropTemplateMixin and "BackdropTemplate" or nil)
cadre:SetSize(200, 70)
cadre:SetPoint("CENTER", UIParent, "CENTER", 0, 0)
cadre:SetFrameStrata("TOOLTIP")
if cadre.SetBackdrop then
  cadre:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8X8", edgeFile = "Interface\\Buttons\\WHITE8X8", edgeSize = 1 })
  cadre:SetBackdropColor(0.1, 0.4, 0.6, 0.6)
  cadre:SetBackdropBorderColor(0.5, 0.85, 1, 1)
end
local txt = cadre:CreateFontString(nil, "OVERLAY", "GameFontHighlightSmall")
txt:SetPoint("CENTER")
txt:SetWidth(190)
txt:SetText("")
cadre:Hide()
ns.MakeMovable(cadre, "tipPos")

-- coin d'accroche selon la moitié de l'écran : l'infobulle grandit vers le centre de l'écran
local function Coin()
  local x, y = cadre:GetCenter()
  local w, h = UIParent:GetWidth(), UIParent:GetHeight()
  if not x then return "BOTTOMRIGHT" end
  return (y > h / 2 and "TOP" or "BOTTOM") .. (x > w / 2 and "RIGHT" or "LEFT")
end

if hooksecurefunc and GameTooltip then
  hooksecurefunc("GameTooltip_SetDefaultAnchor", function(tt)
    if tt ~= GameTooltip or not (ns.db and ns.db.tipPos) then return end
    local c = Coin()
    tt:ClearAllPoints()
    tt:SetPoint(c, cadre, c)
  end)
end

-- mode déplacement (/fs > Déplacer les éléments) : le cadre bleu se glisse là où l'infobulle doit apparaître
local function SauverPlace()
  local p, _, rp, x, y = cadre:GetPoint()
  ns.db.tipPos = { p, rp, x, y }
end
ns.AddMover(cadre, "Infobulle", "Tooltip",
  function() txt:SetText(ns.T("L'infobulle apparaîtra ici", "The tooltip will appear here")) cadre:Show() end,
  SauverPlace,
  function() cadre:Hide() end,
  function() cadre:ClearAllPoints() cadre:SetPoint("CENTER", UIParent, "CENTER", 0, 0) end)

-- /fs infobulle off : place d'origine (en bas à droite)
function ns.ToggleTooltipAnchor(arg)
  if arg == "off" then
    ns.db.tipPos = nil
    cadre:Hide()
    ns.Print(ns.T("Infobulle : place d'origine (en bas à droite).", "Tooltip: default place (bottom right)."))
    return
  end
  ns.EditMode(true)
end
