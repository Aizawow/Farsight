-- Farsight : fenêtre d'options (/fs), habillée avec le kit Aiza (Media\*.tga, jamais le hérisson).
-- Langue de l'addon, interrupteurs, et « Déplacer les éléments » : le code lu par Farsight, l'infobulle et la barre
-- d'objets de quête deviennent des cadres dorés à glisser ; « Terminé » enregistre leur place.
local _, ns = ...

local M = "Interface\\AddOns\\Farsight\\Media\\"
-- partie utile de chaque texture dans son canevas (puissance de 2)
local UV = {
  cadre = { 1, 0.7070 }, panneau = { 1, 0.7969 }, onglet_actif = { 1, 0.8594 }, onglet_inactif = { 1, 0.6562 },
  ornement = { 1, 0.7812 }, case = { 1, 1 }, ligne = { 1, 0.75 },
}
local function Tex(parent, nom, couche)
  local t = parent:CreateTexture(nil, couche or "BACKGROUND")
  t:SetTexture(M .. nom)
  t:SetTexCoord(0, UV[nom][1], 0, UV[nom][2])
  return t
end

local OR = { 1, 0.82, 0.4 }
local W, H = 520, 540

---------------------------------------------------------------------------
-- fenêtre
---------------------------------------------------------------------------
local f = CreateFrame("Frame", "FarsightOptions", UIParent)
f:SetSize(W, H)
f:SetPoint("CENTER", 0, 40)
f:SetFrameStrata("DIALOG")
f:SetClampedToScreen(true)
f:SetMovable(true)
f:EnableMouse(true)
f:RegisterForDrag("LeftButton")
f:SetScript("OnDragStart", f.StartMoving)
f:SetScript("OnDragStop", f.StopMovingOrSizing)
f:Hide()
tinsert(UISpecialFrames, "FarsightOptions")          -- Échap la ferme
Tex(f, "cadre"):SetAllPoints()

local titre = f:CreateFontString(nil, "OVERLAY", "GameFontNormalHuge")
titre:SetPoint("TOP", 0, -22)
titre:SetText("Farsight")
titre:SetTextColor(unpack(OR))
local orn = Tex(f, "ornement", "ARTWORK")
orn:SetSize(300, 15)
orn:SetPoint("TOP", titre, "BOTTOM", 0, -4)

-- fermer : une croix dessinée en texte (pas de modèle Blizzard)
local fermer = CreateFrame("Button", nil, f)
fermer:SetSize(26, 26)
fermer:SetPoint("TOPRIGHT", -14, -14)
local x = fermer:CreateFontString(nil, "OVERLAY", "GameFontNormalLarge")
x:SetPoint("CENTER", 0, 1)
x:SetText("×")
x:SetTextColor(unpack(OR))
fermer:SetScript("OnClick", function() f:Hide() end)
fermer:SetScript("OnEnter", function() x:SetTextColor(1, 1, 1) end)
fermer:SetScript("OnLeave", function() x:SetTextColor(unpack(OR)) end)

-- les textes de la fenêtre se réécrivent quand la langue change
local textes = {}
local function Texte(parent, police, fr, en)
  local t = parent:CreateFontString(nil, "OVERLAY", police)
  textes[#textes + 1] = { t, fr, en }
  return t
end
local majs = {}
local function ToutReecrire()
  for _, x in ipairs(textes) do x[1]:SetText(ns.T(x[2], x[3])) end
  for _, fn in ipairs(majs) do fn() end
end

local function Section(fr, en, y)
  local t = Texte(f, "GameFontNormal", fr, en)
  t:SetPoint("TOPLEFT", 40, y)
  t:SetTextColor(unpack(OR))
  local l = Tex(f, "ligne", "ARTWORK")
  l:SetHeight(2)
  l:SetPoint("LEFT", t, "RIGHT", 10, 0)
  l:SetPoint("RIGHT", f, "RIGHT", -40, 0)
  l:SetAlpha(0.6)
end

---------------------------------------------------------------------------
-- langue
---------------------------------------------------------------------------
Section("Langue", "Language", -70)
local function Onglet(code, lib, x)
  local b = CreateFrame("Button", nil, f)
  b:SetSize(120, 28)
  b:SetPoint("TOPLEFT", x, -92)
  b.fond = b:CreateTexture(nil, "BACKGROUND")
  b.fond:SetAllPoints()
  b.txt = b:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
  b.txt:SetPoint("CENTER")
  b.txt:SetText(lib)
  b:SetScript("OnClick", function()
    ns.db.lang = code
    ToutReecrire()
  end)
  majs[#majs + 1] = function()
    local actif = ns.Langue() == code
    local nom = actif and "onglet_actif" or "onglet_inactif"
    b.fond:SetTexture(M .. nom)
    b.fond:SetTexCoord(0, UV[nom][1], 0, UV[nom][2])
    b.txt:SetTextColor(actif and 1 or 0.65, actif and 0.82 or 0.62, actif and 0.4 or 0.55)
  end
  return b
end
Onglet("fr", "Français", 40)
Onglet("en", "English", 166)

---------------------------------------------------------------------------
-- interrupteurs
---------------------------------------------------------------------------
Section("Options", "Options", -136)
local function Case(cle, fr, en, y, apres, x)
  local b = CreateFrame("Button", nil, f)
  b:SetSize(W - 80 - (x or 0), 22)
  b:SetPoint("TOPLEFT", 40 + (x or 0), y)
  local c = Tex(b, "case", "ARTWORK")
  c:SetSize(20, 20)
  c:SetPoint("LEFT")
  local coche = b:CreateTexture(nil, "OVERLAY")
  coche:SetTexture("Interface\\Buttons\\UI-CheckBox-Check")
  coche:SetSize(22, 22)
  coche:SetPoint("CENTER", c, "CENTER", 1, 1)
  local t = Texte(b, "GameFontHighlight", fr, en)
  t:SetPoint("LEFT", c, "RIGHT", 8, 0)
  t:SetPoint("RIGHT", b, "RIGHT", 0, 0)
  t:SetJustifyH("LEFT")
  t:SetWordWrap(false)
  b:SetScript("OnClick", function()
    ns.db[cle] = not (ns.db[cle] ~= false)
    coche:SetShown(ns.db[cle] ~= false)
    if apres then apres() end
  end)
  majs[#majs + 1] = function() coche:SetShown(ns.db[cle] ~= false) end
end
Case("stepTag", "Afficher le code lu par Farsight", "Show the code read by Farsight", -158,
  function() if ns.UpdateStepTag then ns.UpdateStepTag() end end)
Case("rares", "Alertes de rares dont le butin lance une quête", "Alerts for rares whose loot starts a quest", -184)
Case("raresSon", "Son de l'alerte", "Alert sound", -208, nil, 28)
Case("raresChat", "Ligne dans la discussion", "Chat line", -232, nil, 28)
Case("equipHints", "Halo sur l'objet qui remplit un emplacement vide", "Glow on the item that fills an empty slot", -258,
  function() if ns.RescanEquip then ns.RescanEquip() end end)
Case("autoBars", "Poser les sorts appris sur les barres d'action", "Put learned spells on the action bars", -282)
Case("icone", "Icône Farsight près de la mini-carte", "Farsight icon near the minimap", -306,
  function() if ns.UpdateIcone then ns.UpdateIcone() end end)

---------------------------------------------------------------------------
-- barre d'objets de quête : combien de cases par ligne, combien de lignes au plus
---------------------------------------------------------------------------
Section("Barre d'objets de quête", "Quest item bar", -342)
local function Compteur(cle, fr, en, x, y, mini, maxi, defaut)
  local t = Texte(f, "GameFontHighlight", fr, en)
  t:SetPoint("TOPLEFT", x, y - 6)
  -- un cadre bordé d'or : [ - ]  chiffre  [ + ], boutons clairs et chiffre blanc sur fond sombre (bien lisibles)
  local cadre = CreateFrame("Frame", nil, f)
  cadre:SetSize(104, 30)
  cadre:SetPoint("TOPLEFT", x + 122, y)
  local function Fond(parent, r, g, b, a, couche)
    local t = parent:CreateTexture(nil, couche or "BACKGROUND")
    t:SetColorTexture(r, g, b, a)
    return t
  end
  Fond(cadre, 1, 0.82, 0.4, 0.75):SetAllPoints()
  local fond = Fond(cadre, 0.08, 0.07, 0.05, 1, "BORDER")
  fond:SetPoint("TOPLEFT", 1, -1)
  fond:SetPoint("BOTTOMRIGHT", -1, 1)
  local val = cadre:CreateFontString(nil, "OVERLAY", "GameFontHighlightLarge")
  val:SetPoint("CENTER", 0, 0)
  val:SetTextColor(1, 1, 1)
  local function Fleche(signe, cote)
    local b = CreateFrame("Button", nil, cadre)
    b:SetSize(28, 26)
    b:SetPoint(cote, cote == "LEFT" and 2 or -2, 0)
    local fb = Fond(b, 0.42, 0.33, 0.16, 1, "ARTWORK")
    fb:SetAllPoints()
    local hl = b:CreateTexture(nil, "HIGHLIGHT")
    hl:SetAllPoints()
    hl:SetColorTexture(1, 0.9, 0.6, 0.25)
    local l = b:CreateFontString(nil, "OVERLAY", "GameFontHighlightLarge")
    l:SetPoint("CENTER", 0, 1)
    l:SetTextColor(1, 0.95, 0.8)
    l:SetText(signe)
    b:SetScript("OnMouseDown", function() fb:SetColorTexture(0.3, 0.23, 0.1, 1) end)
    b:SetScript("OnMouseUp", function() fb:SetColorTexture(0.42, 0.33, 0.16, 1) end)
    b:SetScript("OnClick", function()
      local v = (ns.db[cle] or defaut) + (signe == "+" and 1 or -1)
      ns.db[cle] = math.max(mini, math.min(maxi, v))
      val:SetText(ns.db[cle])
      if ns.UpdateQuestItems then ns.UpdateQuestItems() end
    end)
  end
  Fleche("-", "LEFT")
  Fleche("+", "RIGHT")
  majs[#majs + 1] = function() val:SetText(ns.db[cle] or defaut) end
end
Compteur("barreCols", "Cases par ligne", "Slots per row", 40, -364, 1, 8, 8)
Compteur("barreLignes", "Lignes au plus", "Rows at most", 272, -364, 1, 8, 1)

---------------------------------------------------------------------------
-- boutons
---------------------------------------------------------------------------
Section("Interface", "Interface", -404)
local function Bouton(fr, en, x, y, w, clic, aideFr, aideEn)
  local b = CreateFrame("Button", nil, f)
  b:SetSize(w, 34)
  b:SetPoint("TOPLEFT", x, y)
  Tex(b, "panneau"):SetAllPoints()
  local hl = b:CreateTexture(nil, "HIGHLIGHT")
  hl:SetPoint("TOPLEFT", 4, -4)
  hl:SetPoint("BOTTOMRIGHT", -4, 4)
  hl:SetColorTexture(1, 0.82, 0.4, 0.12)
  local t = Texte(b, "GameFontNormal", fr, en)
  t:SetPoint("CENTER")
  t:SetWidth(w - 16)
  b:SetScript("OnClick", clic)
  if aideFr then
    b:SetScript("OnEnter", function(self)
      GameTooltip:SetOwner(self, "ANCHOR_TOP")
      GameTooltip:AddLine(ns.T(fr, en), 1, 0.82, 0.4)
      GameTooltip:AddLine(ns.T(aideFr, aideEn), 1, 1, 1, true)
      GameTooltip:Show()
    end)
    b:SetScript("OnLeave", function() GameTooltip:Hide() end)
  end
  return b
end
Bouton("Déplacer les éléments", "Move elements", 40, -426, 216, function() f:Hide() ns.EditMode(true) end,
  "Le code, l'infobulle, la barre d'objets de quête et l'icône deviennent des cadres dorés à glisser.",
  "The code, the tooltip, the quest item bar and the icon become golden frames to drag.")
Bouton("Remettre à leur place", "Reset positions", 264, -426, 216, function() ns.ResetPositions() end,
  "Remet ces éléments à leur place d'origine.", "Puts these elements back where they started.")
Bouton("Poser les sorts manquants", "Place missing spells", 40, -466, 216, function() ns.PlaceMissingSpells() end,
  "Pose sur les barres les sorts de classe qui n'y sont pas et remplace les anciens rangs par le dernier. Un bilan s'écrit dans la discussion.",
  "Puts the class spells that are missing on the bars and replaces old ranks with the latest. A summary goes to the chat.")
Bouton("Macro de ciblage", "Targeting macro", 264, -466, 216, function() ns.DebugTarget() end,
  "Farsight tient à jour une macro « FS Cible » (Échap > Macros) : posée sur une barre, elle cible un monstre à tuer pour tes quêtes en cours (ceux de la quête suivie d'abord) et pose une étoile dessus. Ce bouton écrit dans la discussion les monstres qu'elle cible en ce moment.",
  "Farsight keeps a \"FS Cible\" macro up to date (Esc > Macros): put on a bar, it targets a monster to kill for your current quests (the tracked quest first) and marks it with a star. This button writes in the chat the monsters it targets right now.")

local pied = Texte(f, "GameFontDisableSmall", "/fs ouvre cette fenêtre · /sc relève ton personnage pour Simulation Craft",
  "/fs opens this window · /sc reads your character for Simulation Craft")
pied:SetPoint("BOTTOM", 0, 22)

f:SetScript("OnShow", ToutReecrire)
function ns.ToggleOptions()
  if f:IsShown() then f:Hide() else f:Show() end
end

---------------------------------------------------------------------------
-- mode déplacement
---------------------------------------------------------------------------
-- un cadre doré posé sur l'élément : le glisser déplace l'élément ; « fin » enregistre sa place
local poignees = {}
local function Poignee(cible, fr, en, debut, fin)
  local p = CreateFrame("Frame", nil, UIParent, BackdropTemplateMixin and "BackdropTemplate" or nil)
  p:SetFrameStrata("TOOLTIP")
  p:EnableMouse(true)
  p:RegisterForDrag("LeftButton")
  if p.SetBackdrop then
    p:SetBackdrop({ bgFile = "Interface\\Buttons\\WHITE8X8", edgeFile = "Interface\\Buttons\\WHITE8X8", edgeSize = 2 })
    p:SetBackdropColor(0.55, 0.4, 0.1, 0.45)
    p:SetBackdropBorderColor(1, 0.82, 0.4, 1)
  end
  local t = p:CreateFontString(nil, "OVERLAY", "GameFontNormalSmall")
  t:SetPoint("BOTTOM", p, "TOP", 0, 3)
  t:SetTextColor(1, 0.82, 0.4)
  p:SetScript("OnDragStart", function() cible:StartMoving() end)
  p:SetScript("OnDragStop", function() cible:StopMovingOrSizing() if fin then fin() end end)
  p:Hide()
  poignees[#poignees + 1] = { p = p, cible = cible, t = t, fr = fr, en = en, debut = debut }
end

local bandeau = CreateFrame("Frame", nil, UIParent)
bandeau:SetSize(460, 46)
bandeau:SetPoint("TOP", 0, -60)
bandeau:SetFrameStrata("TOOLTIP")
Tex(bandeau, "panneau"):SetAllPoints()
local bTxt = bandeau:CreateFontString(nil, "OVERLAY", "GameFontHighlight")
bTxt:SetPoint("LEFT", 18, 0)
bTxt:SetWidth(300)
bTxt:SetJustifyH("LEFT")
local fini = CreateFrame("Button", nil, bandeau)
fini:SetSize(110, 30)
fini:SetPoint("RIGHT", -10, 0)
Tex(fini, "onglet_actif"):SetAllPoints()
local fTxt = fini:CreateFontString(nil, "OVERLAY", "GameFontNormal")
fTxt:SetPoint("CENTER")
fini:SetScript("OnClick", function() ns.EditMode(false) end)
bandeau:Hide()

local enEdition = false
function ns.EditMode(on)
  if on and InCombatLockdown() then ns.Print(ns.T("Pas en combat.", "Not in combat.")) return end
  if on == enEdition then return end
  enEdition = on
  bTxt:SetText(ns.T("Glisse les cadres dorés où tu veux les éléments.", "Drag the golden frames where you want the elements."))
  fTxt:SetText(ns.T("Terminé", "Done"))
  bandeau:SetShown(on)
  for _, x in ipairs(poignees) do
    if on then
      if x.debut then x.debut() end
      x.t:SetText(ns.T(x.fr, x.en))
      x.p:ClearAllPoints()
      x.p:SetPoint("TOPLEFT", x.cible, "TOPLEFT", -4, 4)
      x.p:SetPoint("BOTTOMRIGHT", x.cible, "BOTTOMRIGHT", 4, -4)
      x.p:Show()
    else
      x.p:Hide()
    end
  end
  if not on and ns.FinEdition then for _, fn in ipairs(ns.FinEdition) do pcall(fn) end end
end
-- le combat arrête le mode (la barre d'objets est faite de boutons protégés)
ns.On("PLAYER_REGEN_DISABLED", function() if enEdition then ns.EditMode(false) end end)

function ns.ResetPositions()
  if InCombatLockdown() then ns.Print(ns.T("Pas en combat.", "Not in combat.")) return end
  ns.db.codePos, ns.db.tipPos, ns.db.questBarPos, ns.db.iconePos = nil, nil, nil, nil
  if ns.ResetPlaces then for _, fn in ipairs(ns.ResetPlaces) do pcall(fn) end end
  ns.Print(ns.T("Éléments remis à leur place d'origine.", "Elements back to their default place."))
end

-- les éléments s'inscrivent ici (Companion.lua, Tooltip.lua, QuestButtons.lua) : ns.AddMover(...)
ns.FinEdition, ns.ResetPlaces = {}, {}
function ns.AddMover(cible, fr, en, debut, fin, fermer, remettre)
  Poignee(cible, fr, en, debut, fin)
  if fermer then table.insert(ns.FinEdition, fermer) end
  if remettre then table.insert(ns.ResetPlaces, remettre) end
end
