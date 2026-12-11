-- Farsight : objets de quête et ciblage, d'après le journal de quêtes (plus de route).
-- * Une petite barre de boutons : un par quête du journal qui a un objet à utiliser (l'objet de la quête,
--   sinon l'objet fourni connu de Data/QuestItems.lua s'il est dans les sacs). Clic = utiliser. Glisser la barre
--   avec Maj enfoncée pour la déplacer. Rien ne change en combat : la barre se met à jour juste après.
-- * La macro de compte « FS Cible » : /targetexact sur les monstres des objectifs pas encore finis (quête suivie
--   d'abord), premier vivant trouvé ; une étoile sur la cible. Réécrite hors combat quand le journal change.
-- * Apprentissage : un objet d'objectif ramassé sur un cadavre ajoute ce monstre à la quête (ns.db.learnedMobs).
local _, ns = ...

local MACRO, ICONE = "FS Cible", "Ability_Hunter_SniperShot"
local MAX_BOUTONS, TAILLE = 8, 36
local STAR = "\n/tm 0\n/tm 1"

---------------------------------------------------------------------------
-- quêtes du journal
---------------------------------------------------------------------------
local function QuetesDuJournal()
  local out = {}
  local n = (GetNumQuestLogEntries and GetNumQuestLogEntries())
    or (C_QuestLog and C_QuestLog.GetNumQuestLogEntries and C_QuestLog.GetNumQuestLogEntries()) or 0
  for i = 1, n do
    local qid, header
    if GetQuestLogTitle then
      local _, _, _, isHeader, _, _, _, id = GetQuestLogTitle(i)
      qid, header = id, isHeader
    else
      local info = C_QuestLog.GetInfo(i)
      qid, header = info and info.questID, info and info.isHeader
    end
    if qid and qid > 0 and not header then out[#out + 1] = qid end
  end
  -- quête suivie en premier
  local suivie = C_SuperTrack and C_SuperTrack.GetSuperTrackedQuestID and C_SuperTrack.GetSuperTrackedQuestID()
  if suivie and suivie > 0 then
    table.sort(out, function(a, b)
      if a == suivie then return b ~= suivie end
      if b == suivie then return false end
      return false
    end)
  end
  return out
end

---------------------------------------------------------------------------
-- barre d'objets
---------------------------------------------------------------------------
local barre = CreateFrame("Frame", "FarsightQuestItemBar", UIParent)
barre:SetSize(TAILLE, TAILLE)
barre:SetPoint("BOTTOM", UIParent, "BOTTOM", 0, 220)
barre:SetClampedToScreen(true)
barre:SetMovable(true)
barre:Hide()
local boutons = {}

local function Deplacer(self)
  if IsShiftKeyDown() and not InCombatLockdown() then barre:StartMoving() end
end
local function Poser()
  barre:StopMovingOrSizing()
  if ns.db then
    local p, _, rp, x, y = barre:GetPoint()
    ns.db.questBarPos = { p, rp, x, y }
  end
end

for i = 1, MAX_BOUTONS do
  local b = CreateFrame("Button", "FarsightQuestItem" .. i, barre, "SecureActionButtonTemplate")
  b:SetSize(TAILLE, TAILLE)
  b:RegisterForClicks("AnyUp", "AnyDown")
  b:RegisterForDrag("LeftButton")
  b:SetScript("OnDragStart", Deplacer)
  b:SetScript("OnDragStop", Poser)
  b.icone = b:CreateTexture(nil, "ARTWORK")
  b.icone:SetAllPoints()
  b.icone:SetTexCoord(0.07, 0.93, 0.07, 0.93)
  local cadre = b:CreateTexture(nil, "OVERLAY")
  cadre:SetPoint("TOPLEFT", -10, 10)
  cadre:SetPoint("BOTTOMRIGHT", 10, -10)
  cadre:SetTexture("Interface\\Buttons\\UI-ActionButton-Border")
  cadre:SetBlendMode("ADD")
  cadre:SetVertexColor(1, 0.85, 0.3, 0.8)
  local hl = b:CreateTexture(nil, "HIGHLIGHT")
  hl:SetAllPoints()
  hl:SetColorTexture(1, 1, 1, 0.15)
  b.nombre = b:CreateFontString(nil, "OVERLAY", "NumberFontNormalSmall")
  b.nombre:SetPoint("BOTTOMRIGHT", -1, 1)
  b:SetScript("OnEnter", function(self)
    GameTooltip:SetOwner(self, "ANCHOR_TOP")
    if self.lien then GameTooltip:SetHyperlink(self.lien) elseif self.objet then
      pcall(GameTooltip.SetItemByID, GameTooltip, self.objet)
    end
    if self.quete then GameTooltip:AddLine(ns.T("Quête : ", "Quest: ") .. (ns.QuestTitle(self.quete, "") or ""), 1, 0.82, 0) end
    GameTooltip:AddLine(ns.T("Clic : utiliser. Maj + glisser : déplacer la barre.", "Click: use. Shift + drag: move the bar."), 0.5, 1, 0.5)
    GameTooltip:Show()
  end)
  b:SetScript("OnLeave", function() GameTooltip:Hide() end)
  b:Hide()
  boutons[i] = b
end

-- grille : ns.db.barreCols cases par ligne (8 par défaut), ns.db.barreLignes lignes au plus (1 par défaut) ;
-- la première ligne en bas, les suivantes au-dessus
local function Grille()
  local cols = math.max(1, math.min(MAX_BOUTONS, (ns.db and ns.db.barreCols) or MAX_BOUTONS))
  local lignes = math.max(1, (ns.db and ns.db.barreLignes) or 1)
  return cols, math.min(MAX_BOUTONS, cols * lignes)
end
local function Disposer(n)
  local cols = Grille()
  for i = 1, MAX_BOUTONS do
    local c, r = (i - 1) % cols, math.floor((i - 1) / cols)
    boutons[i]:ClearAllPoints()
    boutons[i]:SetPoint("BOTTOMLEFT", barre, "BOTTOMLEFT", c * (TAILLE + 4), r * (TAILLE + 4))
  end
  local nb = math.max(1, n)
  barre:SetSize(math.min(nb, cols) * (TAILLE + 4) - 4, math.ceil(nb / cols) * (TAILLE + 4) - 4)
end

local enAttente = false
function ns.UpdateQuestItems()
  if InCombatLockdown() then enAttente = true return end
  enAttente = false
  local n = 0
  local _, maxi = Grille()
  for _, q in ipairs(QuetesDuJournal()) do
    if n >= maxi then break end
    local lien, icone, charges = ns.QuestSpecialItem(q)
    local objet = not lien and ns.QUEST_ITEMS and ns.QUEST_ITEMS[q]
    if objet and (GetItemCount and GetItemCount(objet) or 0) == 0 then objet = nil end
    if lien or objet then
      n = n + 1
      local b = boutons[n]
      b.lien, b.objet, b.quete = lien, objet or nil, q
      b:SetAttribute("type", "item")
      b:SetAttribute("item", lien or ("item:" .. objet))
      b.icone:SetTexture(icone or ns.ItemIcon(objet))
      local c = lien and charges or (objet and GetItemCount(objet)) or 0
      b.nombre:SetText(c and c > 1 and tostring(c) or "")
      b:Show()
    end
  end
  for i = n + 1, MAX_BOUTONS do
    boutons[i]:SetAttribute("type", nil)
    boutons[i]:Hide()
  end
  Disposer(n)
  if n > 0 then barre:Show() else barre:Hide() end
end

---------------------------------------------------------------------------
-- macro « FS Cible »
---------------------------------------------------------------------------
local function NomMonstre(e)
  if GetLocale and GetLocale() == "frFR" and e[2] then return e[2] end
  return e[1]
end

-- objectif déjà rempli : celui dont le texte du journal contient ce nom (le monstre à tuer, ou l'objet qu'il lâche)
local function ObjectifRempli(objs, nom)
  if not nom or nom == "" then return false end
  for _, o in ipairs(objs) do
    if o.text and o.text:find(nom, 1, true) then return o.finished and true or false end
  end
  return false
end

local function Cibles()
  local noms, vus = {}, {}
  for _, q in ipairs(QuetesDuJournal()) do
    if not ns.IsQuestComplete(q) then
      local objs = ns.QuestObjectives(q)
      for _, e in ipairs(ns.QUEST_MOBS and ns.QUEST_MOBS[q] or {}) do
        local n = NomMonstre(e)
        -- e[3] : l'objet demandé que ce monstre lâche (son nom dans la langue du jeu, une fois connu du client)
        local cle = n
        if e[3] then cle = GetItemInfo and GetItemInfo(e[3]) or nil end
        if n and not vus[n] and not ObjectifRempli(objs, cle) then vus[n] = true noms[#noms + 1] = n end
      end
      for _, n in ipairs(ns.db and ns.db.learnedMobs and ns.db.learnedMobs[q] or {}) do
        -- un nom lu en combat peut être secret : il ne peut pas servir de clé, on le saute
        if not (issecretvalue and issecretvalue(n)) and not vus[n] then vus[n] = true noms[#noms + 1] = n end
      end
    end
  end
  return noms
end

local function TexteMacro(noms)
  local lignes = { "/cleartarget" }
  local place = 255 - #STAR - #"\n/cleartarget [dead]"
  local k = 0
  for i, n in ipairs(noms) do
    local l = (i == 1) and ("/targetexact " .. n) or ("/cleartarget [dead]\n/targetexact [noexists] " .. n)
    if #table.concat(lignes, "\n") + #l + 1 > place then break end
    lignes[#lignes + 1] = l
    k = i
  end
  lignes[#lignes + 1] = "/cleartarget [dead]"
  return table.concat(lignes, "\n") .. STAR, k
end

local macroEnAttente = false
local derniere
function ns.UpdateTargetMacro()
  if not (GetMacroIndexByName and CreateMacro and EditMacro) then return end
  if InCombatLockdown() then macroEnAttente = true return end
  macroEnAttente = false
  local noms = Cibles()
  local corps = (#noms > 0) and (TexteMacro(noms)) or ("/run print(\"" .. ns.T("FS Cible : aucun monstre d'objectif dans ton journal.", "FS Cible: no objective monster in your quest log.") .. "\")")
  local index = GetMacroIndexByName(MACRO)
  if index == 0 then
    -- l'ancienne « FR Cible » (avant Farsight) : renommée, elle garde sa place sur les barres
    local vieille = GetMacroIndexByName("FR Cible")
    if vieille > 0 and pcall(EditMacro, vieille, MACRO, ICONE, corps) then index = GetMacroIndexByName(MACRO) end
  end
  if index == 0 then
    if GetNumMacros() >= (MAX_ACCOUNT_MACROS or 120) then return end
    if pcall(CreateMacro, MACRO, ICONE, corps, nil) then
      ns.Print(ns.T("Macro « " .. MACRO .. " » créée (Échap > Macros) : glisse-la sur une barre. Elle cible les monstres de tes objectifs.",
        "Macro \"" .. MACRO .. "\" created (Esc > Macros): drag it to a bar. It targets the monsters of your objectives."))
    end
  elseif corps ~= derniere then
    pcall(EditMacro, index, MACRO, ICONE, corps)
  end
  derniere = corps
  ns.cibles = noms
end

-- /fs cible : ce que la macro ciblera
function ns.DebugTarget()
  local noms = Cibles()
  ns.Print(ns.T("Macro « FS Cible » (Échap > Macros, à poser sur une barre) : elle cible un monstre de tes objectifs pas encore remplis (quête suivie d'abord) et met une étoile dessus.",
    "\"FS Cible\" macro (Esc > Macros, put it on a bar): it targets a monster of your unfinished objectives (tracked quest first) and marks it with a star."))
  if #noms > 0 then
    local _, k = TexteMacro(noms)
    local essaies = {}
    for i = 1, k do essaies[i] = noms[i] end
    ns.Print(string.format(ns.T("Tes objectifs pas encore remplis demandent %d monstre(s) (à tuer, ou qui lâchent un objet demandé). Une macro tient en 255 caractères, elle essaie donc les %d premiers : %s",
      "Your unfinished objectives need %d monster(s) (to kill, or dropping a wanted item). A macro holds 255 characters, so it tries the first %d: %s"),
      #noms, k, table.concat(essaies, ", ")))
  else
    ns.Print(ns.T("En ce moment : aucun monstre à tuer dans ton journal de quêtes.", "Right now: no monster to kill in your quest log."))
  end
end

---------------------------------------------------------------------------
-- apprentissage : objet d'objectif ramassé sur un cadavre
---------------------------------------------------------------------------
ns.On("LOOT_OPENED", function()
  if not UnitExists("target") or not UnitIsDead("target") or UnitIsPlayer("target") then return end
  local mob = UnitName("target")
  for _, q in ipairs(QuetesDuJournal()) do
    local objs = ns.QuestObjectives(q)
    for i = 1, (GetNumLootItems and GetNumLootItems() or 0) do
      local _, nom = GetLootSlotInfo(i)
      if nom then
        for _, o in ipairs(objs) do
          if o.text and o.text:find(nom, 1, true) then
            ns.db.learnedMobs = ns.db.learnedMobs or {}
            local l = ns.db.learnedMobs[q] or {}
            for _, n in ipairs(l) do if n == mob then return end end
            l[#l + 1] = mob
            ns.db.learnedMobs[q] = l
            ns.UpdateTargetMacro()
            return
          end
        end
      end
    end
  end
end)

---------------------------------------------------------------------------
-- mises à jour
---------------------------------------------------------------------------
local Bientot = ns.Debounce(0.5, function()
  ns.UpdateQuestItems()
  ns.UpdateTargetMacro()
end)
for _, e in ipairs({ "QUEST_LOG_UPDATE", "QUEST_ACCEPTED", "QUEST_REMOVED", "BAG_UPDATE_DELAYED",
  "SUPER_TRACKING_CHANGED", "QUEST_WATCH_LIST_CHANGED" }) do
  ns.On(e, Bientot)
end
ns.On("PLAYER_REGEN_ENABLED", function()
  if enAttente then ns.UpdateQuestItems() end
  if macroEnAttente then ns.UpdateTargetMacro() end
end)
-- mode déplacement : la barre est montrée avec la place de quatre boutons, même vide
local function SauverPlaceBarre()
  local p, _, rp, x, y = barre:GetPoint()
  ns.db.questBarPos = { p, rp, x, y }
end
ns.AddMover(barre, "Objets de quête", "Quest items",
  function() local _, maxi = Grille() Disposer(maxi) barre:Show() end,
  SauverPlaceBarre,
  function() ns.UpdateQuestItems() end,
  function() barre:ClearAllPoints() barre:SetPoint("BOTTOM", UIParent, "BOTTOM", 0, 220) end)
ns.OnFR("FR_LOADED", function()
  local p = ns.db.questBarPos
  if p then
    barre:ClearAllPoints()
    barre:SetPoint(p[1], UIParent, p[2], p[3], p[4])
  end
end)
-- les macros du guide retiré (« FR Passer », « FR Fait ») sont enlevées une fois
local function EnleverAnciennesMacros()
  if InCombatLockdown() or not (GetMacroIndexByName and DeleteMacro) then return end
  for _, nom in ipairs({ "FR Passer", "FR Fait" }) do
    local i = GetMacroIndexByName(nom)
    if i and i > 0 and pcall(DeleteMacro, i) then ns.Print(ns.T("Macro « " .. nom .. " » de l'ancien guide enlevée.", "Macro \"" .. nom .. "\" from the old guide removed.")) end
  end
end
ns.On("PLAYER_LOGIN", function() ns.After(5, function() EnleverAnciennesMacros() Bientot() end) end)
