-- Farsight : relevé du personnage pour la page « second écran » (Farsight_Compagnon).
-- Pendant le jeu, on tient à jour une chaîne JSON (FarsightCharDB.web). Le jeu l'écrit sur disque au /reload
-- ou en quittant ; la page la relit pour tout ce que l'écran ne montre pas : quêtes faites et journal, équipement,
-- sacs, recettes connues, hauts faits, réputations, talents, métiers.
-- Construit PENDANT le jeu (événements + toutes les 15 s), jamais à la déconnexion : à ce moment-là le jeu a déjà
-- vidé le journal, les talents et la position.
local _, ns = ...

---------------------------------------------------------------------------
-- Code en pixels collé au bord droit de l'écran sous la mini-carte, lu en direct par le compagnon (second écran).
-- Un addon ne peut rien envoyer à un programme (ni fichier pendant le jeu, ni réseau) : il l'affiche, le compagnon
-- regarde l'écran. Un bloc de 19 x 11 cases noires ou blanches, 3 pixels d'écran par case (57 x 33 pixels), posé au
-- pixel près quelle que soit l'échelle de l'interface :
--   - une case de bordure noire tout autour ;
--   - la première rangée et la première colonne à l'intérieur alternent blanc et noir (le compagnon s'en sert pour
--     trouver le bloc et mesurer ses cases) ;
--   - 16 x 8 = 128 cases de données, rangée par rangée, bit de poids fort d'abord : version 3 bits, niveau 7,
--     points de talent libres 6, quêtes du journal 6, un métier (index dans METIERS_CODE 5, rang 9, libre 4 ; tous
--     les métiers connus passent à tour de rôle, celui qui vient de monter d'abord), carte (uiMapID) 13, x 10 et y 10
--     (pour mille, 1023 = inconnu), puis une entrée du journal de quêtes : quête 17, objectif 4 (0 = sortie du
--     journal : 1 sur 1 rendue, 0 sur 1 abandonnée), fait 9, requis 9 ; enfin un CRC-16 CCITT des 112 bits.
-- Redessiné 5 fois par seconde (position) ; l'entrée de quête change toutes les 1,5 s. Une lecture abîmée ne passe
-- pas le CRC : le compagnon la jette. Glisser pour le déplacer ; /fs code pour le cacher.
---------------------------------------------------------------------------
local CASE, COLS, RANGS = 3, 19, 11
local VERSION_CODE = 2
-- les métiers du code, index 1 à 12 (0 = aucun) : même table dans compagnon.py (METIERS_CODE)
local METIERS_CODE = { 171, 164, 185, 333, 202, 129, 356, 182, 165, 186, 393, 197 }
local entreeM = { 0, 0 }
local tag = CreateFrame("Frame", "FarsightStepTag", UIParent)
tag:SetSize(COLS * CASE, RANGS * CASE)
tag:SetFrameStrata("HIGH")
tag:SetClampedToScreen(true)
local tagFond = tag:CreateTexture(nil, "BACKGROUND")
tagFond:SetAllPoints()
tagFond:SetColorTexture(0, 0, 0, 1)
local function Case(c, r)
  local t = tag:CreateTexture(nil, "ARTWORK")
  t:SetSize(CASE, CASE)
  t:SetPoint("TOPLEFT", c * CASE, -r * CASE)
  t:SetColorTexture(1, 1, 1, 1)
  return t
end
-- repère : rangée 1 et colonne 1 en damier
for c = 1, COLS - 2 do if (c - 1) % 2 == 0 then Case(c, 1) end end
for r = 3, RANGS - 2, 2 do Case(1, r) end
-- données : rangées 2 à 9, colonnes 2 à 17
local cases = {}
for r = 0, 7 do
  for c = 0, 15 do
    local t = Case(c + 2, r + 2)
    t:Hide()
    cases[#cases + 1] = t
  end
end

-- une case = 3 pixels d'écran : l'échelle du cadre annule celle de l'interface
local function PixelsParUnite()
  local _, h = GetPhysicalScreenSize()
  return (h and h > 0) and h / GetScreenHeight() or 1
end
local function MettreALEchelle()
  local _, h = GetPhysicalScreenSize()
  if h and h > 0 then tag:SetScale(GetScreenHeight() / h) end
end

-- place : sous la mini-carte contre le bord droit, ou là où tu l'as glissé ; toujours sur des pixels entiers
local function PlacerTag()
  MettreALEchelle()
  tag:ClearAllPoints()
  local p = ns.db and ns.db.codePos
  if p then
    tag:SetPoint("TOPRIGHT", UIParent, "TOPRIGHT", p[1], p[2])
    return
  end
  local bas = Minimap and Minimap:GetBottom()
  local y = -200
  if bas then
    local d = UIParent:GetTop() - bas * Minimap:GetEffectiveScale() / UIParent:GetEffectiveScale()
    y = -(math.floor(d * PixelsParUnite() + 0.5) + 4)
  end
  tag:SetPoint("TOPRIGHT", UIParent, "TOPRIGHT", -2, y)
end
tag:SetMovable(true)
tag:EnableMouse(true)
tag:RegisterForDrag("LeftButton")
tag:SetScript("OnDragStart", function(self) self:StartMoving() end)
-- décalage depuis le coin haut droit, en pixels entiers (une case à cheval sur deux pixels se lirait mal)
local function SauverPlaceTag()
  local ue, e = UIParent:GetEffectiveScale(), tag:GetEffectiveScale()
  local k = PixelsParUnite() / ue                -- pixels par unité d'échelle 1
  local ox = math.floor((tag:GetRight() * e - UIParent:GetRight() * ue) * k + 0.5)
  local oy = math.floor((tag:GetTop() * e - UIParent:GetTop() * ue) * k + 0.5)
  if ns.db then ns.db.codePos = { ox, oy } end
  PlacerTag()
end
tag:SetScript("OnDragStop", function(self)
  self:StopMovingOrSizing()
  SauverPlaceTag()
end)
-- mode déplacement de la fenêtre d'options : le code est montré le temps de le placer
ns.AddMover(tag, "Code lu par Farsight", "Code read by Farsight",
  function() tag:Show() end, SauverPlaceTag,
  function() ns.UpdateStepTag() end, PlacerTag)
tag:SetScript("OnEnter", function(self)
  GameTooltip:SetOwner(self, "ANCHOR_LEFT")
  GameTooltip:AddLine("Farsight", 1, 0.82, 0.4)
  GameTooltip:AddLine(ns.T("Code lu par Farsight. Glisse-le pour le déplacer, rien ne doit passer par-dessus. Options : /fs",
    "Code read by Farsight. Drag it to move it, nothing may cover it. Options: /fs"), 1, 1, 1, true)
  GameTooltip:Show()
end)
tag:SetScript("OnLeave", function() GameTooltip:Hide() end)
tag:Hide()
ns.On("UI_SCALE_CHANGED", function() ns.After(0.5, PlacerTag) end)
ns.On("DISPLAY_SIZE_CHANGED", function() ns.After(0.5, PlacerTag) end)

-- talents de Forever : système moderne (C_Traits). Arbre de classe (51 points) et trois arbres Legacy (16 points).
local ARBRES_LEGACY = { 1187, 1188, 1189 }
local function ConfigsTraits()
  local cfgs, vus = {}, {}
  local function ajouter(ok, id)
    if ok and id and id ~= 0 and not vus[id] then vus[id] = true; cfgs[#cfgs + 1] = id end
  end
  if C_ClassTalents and C_ClassTalents.GetActiveConfigID then ajouter(pcall(C_ClassTalents.GetActiveConfigID)) end
  if C_Traits and C_Traits.GetConfigIDBySystemID then
    for _, s in ipairs({ 10, 45 }) do ajouter(pcall(C_Traits.GetConfigIDBySystemID, s)) end
  end
  if C_Traits and C_Traits.GetConfigIDByTreeID then
    for _, t in ipairs(ARBRES_LEGACY) do ajouter(pcall(C_Traits.GetConfigIDByTreeID, t)) end
  end
  return cfgs
end

-- {arbre: {n: {nœud: [rang, entrée choisie]}, libres, max, dep}} ; points libres de l'arbre de classe à part
local function LireTraits()
  local out, libresClasse = {}, nil
  if not (C_Traits and C_Traits.GetConfigInfo and C_Traits.GetTreeNodes and C_Traits.GetNodeInfo) then return "", nil end
  local vus = {}
  for _, cfg in ipairs(ConfigsTraits()) do
    local info = C_Traits.GetConfigInfo(cfg)
    for _, arbre in ipairs(info and info.treeIDs or {}) do
      if not vus[arbre] then
        vus[arbre] = true
        local noeuds = {}
        for _, nid in ipairs(C_Traits.GetTreeNodes(arbre) or {}) do
          local n = C_Traits.GetNodeInfo(cfg, nid)
          local r = n and (n.activeRank or n.ranksPurchased) or 0
          if r > 0 then
            local e = n.activeEntry and n.activeEntry.entryID or 0
            noeuds[#noeuds + 1] = string.format('"%d":[%d,%d]', nid, r, e)
          end
        end
        local libres, maxi, dep = 0, 0, 0
        if C_Traits.GetTreeCurrencyInfo then
          local c = C_Traits.GetTreeCurrencyInfo(cfg, arbre, false)
          if c and c[1] then libres, maxi, dep = c[1].quantity or 0, c[1].maxQuantity or 0, c[1].spent or 0 end
        end
        local legacy = false
        for _, t in ipairs(ARBRES_LEGACY) do if t == arbre then legacy = true end end
        if not legacy and libresClasse == nil then libresClasse = libres end
        out[#out + 1] = string.format('"%d":{"n":{%s},"libres":%d,"max":%d,"dep":%d}', arbre, table.concat(noeuds, ","),
          libres, maxi, dep)
      end
    end
  end
  return table.concat(out, ","), libresClasse
end
local function Traits()
  local ok, t = pcall(LireTraits)
  return ok and t or ""
end

local function PointsLibres()
  local p = tonumber(UnitCharacterPoints and UnitCharacterPoints("player")) or 0
  if p > 0 then return p end
  local ok, _, libres = pcall(LireTraits)
  return ok and tonumber(libres) or 0
end

local function NombreQuetes()
  if GetNumQuestLogEntries then
    local _, quetes = GetNumQuestLogEntries()
    if quetes then return quetes end
  end
  local n = 0
  local total = (C_QuestLog and C_QuestLog.GetNumQuestLogEntries and C_QuestLog.GetNumQuestLogEntries()) or 0
  for i = 1, total do
    local info = C_QuestLog.GetInfo(i)
    if info and not info.isHeader then n = n + 1 end
  end
  return n
end

-- valeurs qui bougent peu (niveau, talents, journal, métiers) : relues sur événement et toutes les 2 s ; la carte et
-- la position à chaque dessin
local lent = { lvl = 0, libres = 0, quetes = 0 }
local entreeQ = nil              -- entrée du journal affichée : { quête, objectif, fait, requis }
local function RelireLent(talents)
  lent.lvl = UnitLevel("player") or 0
  if talents then lent.libres = PointsLibres() end   -- parcourt les arbres : sur événement et toutes les 15 s
  lent.quetes = NombreQuetes()
end

local bits, affiches = {}, {}
local function Pousser(v, n)
  local maxi = 2 ^ n - 1
  v = math.floor(tonumber(v) or 0)
  if v < 0 then v = 0 elseif v > maxi then v = maxi end
  for i = n - 1, 0, -1 do
    local p = 2 ^ i
    if v >= p then bits[#bits + 1] = 1; v = v - p else bits[#bits + 1] = 0 end
  end
end
-- CRC-16 CCITT (polynôme 0x1021, départ 0xFFFF), bit par bit, sans bibliothèque
local function Xor1021(c)
  local out, p, a, b = 0, 1, c, 0x1021
  for _ = 1, 16 do
    if (a % 2) ~= (b % 2) then out = out + p end
    a, b, p = math.floor(a / 2), math.floor(b / 2), p * 2
  end
  return out
end
local function Crc16(nb)
  local crc = 0xFFFF
  for i = 1, nb do
    local haut = crc >= 0x8000 and 1 or 0
    crc = (crc * 2) % 0x10000
    if haut ~= bits[i] then crc = Xor1021(crc) end
  end
  return crc
end

-- Repérage de la position en donjon retiré (2026-12-06) : depuis une mise à jour de Blizzard, le jeu ne permet
-- plus de situer le joueur dans un donjon. On envoie seulement le donjon où tu es (4096 + carte d'instance, position
-- inconnue), pour que le compagnon ouvre sa carte.
local function EtageDonjon()
  if not IsInInstance() then return nil end
  local inst = select(8, GetInstanceInfo())
  if not inst or inst <= 1 or inst > 4095 then return nil end
  return 4096 + inst, 1023, 1023
end

local function Dessiner()
  bits = {}
  local m = C_Map and C_Map.GetBestMapForUnit and C_Map.GetBestMapForUnit("player") or 0
  local x, y = 1023, 1023
  if m and m > 0 then
    local p = C_Map.GetPlayerMapPosition(m, "player")
    local px, py
    if p then px, py = p:GetXY() end   -- (« p and p:GetXY() » ne garderait que x)
    if px and py and not (px == 0 and py == 0) then x, y = math.floor(px * 1000 + 0.5), math.floor(py * 1000 + 0.5) end
  else
    local u, px, py = EtageDonjon()
    if u then m, x, y = u, px, py end
  end
  local e = entreeQ or { 0, 0, 0, 0 }
  Pousser(VERSION_CODE, 3)
  Pousser(lent.lvl, 7); Pousser(lent.libres, 6); Pousser(lent.quetes, 6)
  Pousser(entreeM[1], 5); Pousser(entreeM[2], 9); Pousser(0, 4)
  Pousser(m or 0, 13); Pousser(x, 10); Pousser(y, 10)
  Pousser(e[1], 17); Pousser(e[2], 4); Pousser(e[3], 9); Pousser(e[4], 9)
  Pousser(Crc16(112), 16)
  for i = 1, 128 do
    local b = bits[i] == 1
    if affiches[i] ~= b then
      affiches[i] = b
      if b then cases[i]:Show() else cases[i]:Hide() end
    end
  end
end

-- une erreur dans une lecture ne doit jamais empêcher le code de s'afficher : elle est notée une fois dans le chat
local erreurVue = false
local function Sur(fn, ...)
  local ok, err = pcall(fn, ...)
  if not ok and not erreurVue then
    erreurVue = true
    print("|cffff6060Farsight, " .. ns.T("code", "code") .. " :|r " .. tostring(err))
  end
end
function ns.UpdateStepTag()
  if ns.db and ns.db.stepTag ~= false then
    tag:Show()
    Sur(RelireLent, true)
    Sur(Dessiner)
  else
    tag:Hide()
  end
end
ns.On("PLAYER_ENTERING_WORLD", function() ns.After(2, function() Sur(PlacerTag) ns.UpdateStepTag() end) end)
for _, e in ipairs({ "PLAYER_LEVEL_UP", "CHARACTER_POINTS_CHANGED", "QUEST_ACCEPTED", "QUEST_REMOVED",
  "QUEST_TURNED_IN", "SKILL_LINES_CHANGED", "TRAINER_CLOSED", "LEARNED_SPELL_IN_TAB" }) do
  ns.On(e, function() ns.After(1, ns.UpdateStepTag) end)
end
if C_Timer and C_Timer.NewTicker then
  local tours = 0
  C_Timer.NewTicker(2, function()
    if not tag:IsShown() then return end
    tours = tours + 1
    Sur(RelireLent, tours % 8 == 0)
  end)
  C_Timer.NewTicker(0.2, function() if tag:IsShown() then Sur(Dessiner) end end)
end

-- métier du code : un nouveau toutes les 1,5 s parmi ceux que le personnage connaît ; un rang qui vient de changer
-- passe avant le tour
local tourM, envoyesM = 0, {}
local function ProchainMetier()
  local connus = {}
  for i, id in ipairs(METIERS_CODE) do
    local r = ns.SkillRank(id) or 0
    if r > 0 then
      if envoyesM[i] ~= r then return i, r end
      connus[#connus + 1] = i
    end
  end
  if #connus == 0 then return 0, 0 end
  tourM = tourM % #connus + 1
  local i = connus[tourM]
  return i, ns.SkillRank(METIERS_CODE[i]) or 0
end
if C_Timer and C_Timer.NewTicker then
  C_Timer.NewTicker(1.5, function()
    if not tag:IsShown() then return end
    Sur(function()
      local i, r = ProchainMetier()
      envoyesM[i] = r
      entreeM = { i, math.min(r, 511) }
    end)
  end)
end
-- entrée de quête du code : la progression du journal. Ce qui vient de changer passe d'abord (file), sinon le tour
-- du journal ; chaque entrée reste 1,5 s.
local fileQ, tourQ, vuQ = {}, 0, {}
local function EntreesJournal()
  local out = {}
  local nb = (GetNumQuestLogEntries and (GetNumQuestLogEntries()))
    or (C_QuestLog and C_QuestLog.GetNumQuestLogEntries and C_QuestLog.GetNumQuestLogEntries()) or 0
  for i = 1, nb do
    local titre, isHeader, isComplete, qid
    if GetQuestLogTitle then
      local _
      titre, _, _, isHeader, _, isComplete, _, qid = GetQuestLogTitle(i)
    elseif C_QuestLog and C_QuestLog.GetInfo then
      local info = C_QuestLog.GetInfo(i)
      if info then titre, isHeader, qid = info.title, info.isHeader, info.questID end
    end
    if titre and not isHeader and qid and qid > 0 then
      local objs = ns.QuestObjectives(qid)
      if #objs == 0 then
        -- sans objectif (« Return to Fel'Zerul » : aller lui parler), la quête se rend tout de suite ; le jeu de
        -- Forever ne la dit pourtant pas finie (isComplete vide)
        out[#out + 1] = { qid, 1, 1, 1 }
      else
        for k, o in ipairs(objs) do
          local r = tonumber(o.numRequired) or 1
          local n = tonumber(o.numFulfilled) or (o.finished and r or 0)
          out[#out + 1] = { qid, k, math.min(n, 999), math.min(r, 999) }
        end
      end
    end
  end
  return out
end
local function MajFileQuetes()
  for _, e in ipairs(EntreesJournal()) do
    local cle = e[1] .. "-" .. e[2]
    local v = e[3] .. "/" .. e[4]
    if vuQ[cle] ~= nil and vuQ[cle] ~= v then table.insert(fileQ, e) end
    vuQ[cle] = v
  end
end
ns.On("QUEST_LOG_UPDATE", ns.Debounce(0.5, MajFileQuetes))
-- quêtes sorties du journal depuis le dernier /reload : rendues (objectif 0, 1 sur 1) ou abandonnées (0 sur 1).
-- Elles repassent à chaque tour du journal jusqu'au prochain /reload : si le compagnon rate le premier passage
-- (fermé, lecture brouillée), il les voit au tour suivant.
local sorties, ordreSorties = {}, {}
local function Sortie(q, rendue)
  q = tonumber(q)
  if not q then return end
  if sorties[q] == nil then ordreSorties[#ordreSorties + 1] = q end
  if rendue or sorties[q] == nil then sorties[q] = rendue and 1 or 0 end
  table.insert(fileQ, 1, { q, 0, sorties[q], 1 })
end
ns.On("QUEST_TURNED_IN", function(q) Sortie(q, true) end)
ns.On("QUEST_ACCEPTED", function(a, b)
  -- reprise (après un abandon, ou une quête répétable) : elle n'est plus « sortie »
  local q = tonumber(b) or tonumber(a)
  if q and sorties[q] ~= nil then sorties[q] = nil end
end)
ns.On("QUEST_REMOVED", function(q)
  q = tonumber(q)
  if not q then return end
  -- la remise arrive juste avant ou juste après : on attend un peu avant de conclure à un abandon
  if C_Timer and C_Timer.After then
    C_Timer.After(1, function() if sorties[q] == nil then Sortie(q, false) end end)
  end
end)
local function EntreesTour()
  local tout = EntreesJournal()
  for _, q in ipairs(ordreSorties) do
    if sorties[q] ~= nil then tout[#tout + 1] = { q, 0, sorties[q], 1 } end
  end
  return tout
end
if C_Timer and C_Timer.NewTicker then
  C_Timer.NewTicker(1.5, function()
    if not tag:IsShown() then return end
    local e = table.remove(fileQ, 1)
    if not e then
      local tout = EntreesTour()
      if #tout > 0 then
        tourQ = tourQ % #tout + 1
        e = tout[tourQ]
      end
    end
    entreeQ = e
    Sur(Dessiner)
  end)
end

-- « Your skill in Tailoring has increased to 37 » : relire les rangs puis la deuxième ligne
ns.On("CHAT_MSG_SKILL", function()
  ns.After(0.5, function()
    ns.ScanSkills()
    ns.UpdateStepTag()
  end)
end)

---------------------------------------------------------------------------
-- JSON
---------------------------------------------------------------------------
local function J(s)
  s = tostring(s or "")
  s = s:gsub("\\", "\\\\"):gsub('"', '\\"'):gsub("[\r\n]", " ")
  return '"' .. s .. '"'
end

local function Position()
  local m = C_Map and C_Map.GetBestMapForUnit and C_Map.GetBestMapForUnit("player")
  if not m then return nil end
  local p = C_Map.GetPlayerMapPosition(m, "player")
  if not p then return nil end
  local x, y = p:GetXY()
  if not x or (x == 0 and y == 0) then return nil end
  return m, x * 100, y * 100
end

---------------------------------------------------------------------------
-- parties du relevé
---------------------------------------------------------------------------
local function Entree(i)
  if GetQuestLogTitle then
    local titre, niveau, _, isHeader, _, isComplete, _, qid = GetQuestLogTitle(i)
    return titre, niveau, isHeader, isComplete, qid
  end
  local info = C_QuestLog and C_QuestLog.GetInfo and C_QuestLog.GetInfo(i)
  if not info then return nil end
  local fini = info.isComplete
  if fini == nil and info.questID and C_QuestLog.IsComplete then fini = C_QuestLog.IsComplete(info.questID) end
  return info.title, info.level, info.isHeader, fini, info.questID
end

local function Journal()
  local out = {}
  local n = (GetNumQuestLogEntries and (GetNumQuestLogEntries()))
    or (C_QuestLog and C_QuestLog.GetNumQuestLogEntries and C_QuestLog.GetNumQuestLogEntries()) or 0
  for i = 1, n do
    local titre, niveau, isHeader, isComplete, qid = Entree(i)
    if not isHeader and titre then
      local objs, toutes = {}, (qid and ns.QuestObjectives(qid) or {})
      for _, o in ipairs(toutes) do
        if o.text and o.text ~= "" then objs[#objs + 1] = string.format('{"t":%s,"f":%s}', J(o.text), o.finished and "true" or "false") end
      end
      -- (sans objectif : à rendre tout de suite, même si le jeu ne la dit pas finie)
      out[#out + 1] = string.format('{"id":%d,"t":%s,"lv":%d,"c":%s,"o":[%s]}', qid or 0, J(titre), niveau or 0,
        (isComplete == 1 or isComplete == true or #toutes == 0) and "true" or "false", table.concat(objs, ","))
    end
  end
  return table.concat(out, ",")
end

local function Talents()
  local out = {}
  if GetNumTalentTabs and GetNumTalents and GetTalentInfo then
    for tab = 1, GetNumTalentTabs() do
      for i = 1, GetNumTalents(tab) do
        local nom, _, _, _, rang = GetTalentInfo(tab, i)
        if nom and rang and rang > 0 then out[#out + 1] = string.format("%s:%d", J(nom), rang) end
      end
    end
  end
  return table.concat(out, ",")
end

local METIERS = { 164, 165, 171, 182, 185, 186, 197, 202, 333, 356, 393, 129 }
local function Metiers()
  local out = {}
  for _, id in ipairs(METIERS) do
    local rang, max = ns.SkillRank(id)
    if rang and rang > 0 then out[#out + 1] = string.format('"%d":[%d,%d]', id, rang, max or 0) end
  end
  return table.concat(out, ",")
end

-- quêtes rendues (liste complète du jeu, plus celles notées faites à la main du temps du guide)
local function QuetesFaites()
  local ids = {}
  if C_QuestLog and C_QuestLog.GetAllCompletedQuestIDs then
    for _, q in ipairs(C_QuestLog.GetAllCompletedQuestIDs() or {}) do ids[q] = true end
  elseif GetQuestsCompleted then
    local t = {}
    GetQuestsCompleted(t)
    for q in pairs(t) do ids[q] = true end
  end
  for q in pairs(ns.cdb and ns.cdb.faitMain or {}) do ids[q] = true end
  local out = {}
  for q in pairs(ids) do out[#out + 1] = tostring(q) end
  return table.concat(out, ",")
end

local function IdDuLien(lien)
  return lien and tonumber(lien:match("item:(%d+)")) or nil
end

-- équipement porté : [emplacement, objet, enchantement, suffixe aléatoire (« of the Eagle »...)]
-- lien : item:objet:enchantement:gemme1:gemme2:gemme3:gemme4:suffixe:...
local function Equipement()
  local out = {}
  for slot = 1, 19 do
    local lien = GetInventoryItemLink("player", slot)
    local id = IdDuLien(lien)
    if id then
      local ench = tonumber(lien:match("item:%d+:(%d*)")) or 0
      local suffixe = tonumber(lien:match("item:%d+:%-?%d*:%-?%d*:%-?%d*:%-?%d*:%-?%d*:(%-?%d+)")) or 0
      out[#out + 1] = string.format("[%d,%d,%d,%d]", slot, id, ench, suffixe)
    end
  end
  return table.concat(out, ",")
end

-- sacs et banque : objet -> nombre
local function Compter(premier, dernier, compte)
  compte = compte or {}
  local nbFentes = (C_Container and C_Container.GetContainerNumSlots) or GetContainerNumSlots
  for sac = premier, dernier do
    for fente = 1, (nbFentes and nbFentes(sac) or 0) do
      local id, n
      if C_Container and C_Container.GetContainerItemInfo then
        local info = C_Container.GetContainerItemInfo(sac, fente)
        if info then id, n = info.itemID, info.stackCount end
      elseif GetContainerItemInfo then
        local _, c, _, _, _, _, lien = GetContainerItemInfo(sac, fente)
        id, n = IdDuLien(lien), c
      end
      if id then compte[id] = (compte[id] or 0) + (n or 1) end
    end
  end
  return compte
end
local function EnJson(compte)
  local out = {}
  for id, n in pairs(compte or {}) do out[#out + 1] = string.format('"%d":%d', id, n) end
  return table.concat(out, ",")
end
-- sacs portés, sac de composants compris (Forever en a un : NUM_TOTAL_EQUIPPED_BAG_SLOTS)
local function Sacs()
  local compte = Compter(0, NUM_TOTAL_EQUIPPED_BAG_SLOTS or NUM_BAG_SLOTS or 4)
  -- trousseau de clés (Scarlet Key, clé des égouts de Dalaran...) : l'onglet Attune de la page s'en sert
  local trousseau = (Enum and Enum.BagIndex and Enum.BagIndex.Keyring) or KEYRING_CONTAINER or -2
  pcall(Compter, trousseau, trousseau, compte)
  return EnJson(compte)
end
-- banque : lue quand elle est ouverte, gardée d'une fois sur l'autre (onglets de banque de Forever, sinon
-- l'ancienne banque et ses sacs)
local banqueOuverte
local function LireBanque()
  if not (ns.cdb and banqueOuverte) then return end
  local B = Enum and Enum.BagIndex
  local compte
  if B and B.CharacterBankTab_1 then
    compte = Compter(B.CharacterBankTab_1, B.CharacterBankTab_9 or B.CharacterBankTab_1 + 8)
  else
    local premier = (NUM_TOTAL_EQUIPPED_BAG_SLOTS or NUM_BAG_SLOTS or 4) + 1
    compte = Compter(-1, -1)
    Compter(premier, premier + (NUM_BANKBAGSLOTS or 7) - 1, compte)
  end
  if next(compte) == nil and ns.cdb.banque and next(ns.cdb.banque) then return end -- banque pas encore chargée
  ns.cdb.banque = compte
  ns.cdb.banqueLue = time()
end
local function Banque()
  return EnJson(ns.cdb and ns.cdb.banque)
end

-- recettes connues : lues quand la fenêtre d'un métier est ouverte, gardées d'une fois sur l'autre
local function LireRecettes()
  if not ns.cdb then return end
  ns.cdb.recettes = ns.cdb.recettes or {}
  local ligne, connues = nil, {}
  if C_TradeSkillUI and C_TradeSkillUI.GetAllRecipeIDs then
    local info = C_TradeSkillUI.GetBaseProfessionInfo and C_TradeSkillUI.GetBaseProfessionInfo()
    ligne = info and info.professionID
    if not ligne and C_TradeSkillUI.GetTradeSkillLine then ligne = C_TradeSkillUI.GetTradeSkillLine() end
    for _, sp in ipairs(C_TradeSkillUI.GetAllRecipeIDs() or {}) do
      local r = C_TradeSkillUI.GetRecipeInfo(sp)
      if r and r.learned then connues[#connues + 1] = sp end
    end
  end
  if #connues == 0 and GetNumTradeSkills and GetTradeSkillRecipeLink then
    ligne = ligne or (GetTradeSkillLine and (GetTradeSkillLine()))
    for i = 1, GetNumTradeSkills() do
      local sp = tonumber((GetTradeSkillRecipeLink(i) or ""):match("enchant:(%d+)"))
      if sp then connues[#connues + 1] = sp end
    end
  end
  if #connues == 0 and GetNumCrafts and GetCraftRecipeLink then
    ligne = ligne or (GetCraftDisplaySkillLine and (GetCraftDisplaySkillLine()))
    for i = 1, GetNumCrafts() do
      local sp = tonumber((GetCraftRecipeLink(i) or ""):match("enchant:(%d+)"))
      if sp then connues[#connues + 1] = sp end
    end
  end
  if ligne and #connues > 0 then ns.cdb.recettes[tostring(ligne)] = connues end
end
local function Recettes()
  local out = {}
  for ligne, liste in pairs(ns.cdb and ns.cdb.recettes or {}) do
    out[#out + 1] = string.format("%s:[%s]", J(ligne), table.concat(liste, ","))
  end
  return table.concat(out, ",")
end

-- hauts faits que le jeu montre : fait ou non, avancement de chaque critère
local function HautsFaits()
  if not (GetCategoryList and GetCategoryNumAchievements and GetAchievementInfo) then return "" end
  local out = {}
  for _, cat in ipairs(GetCategoryList() or {}) do
    for i = 1, (GetCategoryNumAchievements(cat) or 0) do
      local id, nom, points, fait = GetAchievementInfo(cat, i)
      if id then
        local crit = {}
        for c = 1, (GetAchievementNumCriteria and GetAchievementNumCriteria(id) or 0) do
          local txt, _, cfait, qte, requis = GetAchievementCriteriaInfo(id, c)
          crit[#crit + 1] = string.format("[%s,%s,%d,%d]", J(txt), cfait and "true" or "false", qte or 0, requis or 0)
        end
        out[#out + 1] = string.format('{"id":%d,"n":%s,"p":%d,"f":%s,"cat":%d,"c":[%s]}', id, J(nom), points or 0,
          fait and "true" or "false", cat, table.concat(crit, ","))
      end
    end
  end
  return table.concat(out, ",")
end

local function Reputations()
  local out = {}
  if not (GetNumFactions and GetFactionInfo) then return "" end
  for i = 1, GetNumFactions() do
    local nom, _, rang, bas, haut, valeur, _, _, entete, _, aRep, _, _, id = GetFactionInfo(i)
    if nom and (not entete or aRep) then
      out[#out + 1] = string.format('{"id":%d,"n":%s,"r":%d,"v":%d,"min":%d,"max":%d}', id or 0, J(nom), rang or 0,
        valeur or 0, bas or 0, haut or 0)
    end
  end
  return table.concat(out, ",")
end

---------------------------------------------------------------------------
-- assemblage : les parties lourdes ne sont relues que sur leurs événements
---------------------------------------------------------------------------
local parts = {}
local LOURDES = {
  faites = { QuetesFaites, { "QUEST_TURNED_IN", "PLAYER_ENTERING_WORLD" } },
  equip = { Equipement, { "PLAYER_EQUIPMENT_CHANGED", "PLAYER_ENTERING_WORLD" } },
  sacs = { Sacs, { "BAG_UPDATE_DELAYED", "PLAYER_ENTERING_WORLD" } },
  hf = { HautsFaits, { "ACHIEVEMENT_EARNED", "CRITERIA_UPDATE", "PLAYER_ENTERING_WORLD" } },
  reps = { Reputations, { "UPDATE_FACTION", "PLAYER_ENTERING_WORLD" } },
}
local function Relire(nom)
  local ok, v = pcall(LOURDES[nom][1])
  parts[nom] = ok and v or ""
end

-- caractéristiques de sorts telles que le jeu les calcule (équipement, enchantements, talents et buffs compris) :
-- le compagnon s'en sert pour chiffrer chaque objet en dégâts de Frostbolt, plafond de toucher compris
local FROSTBOLT = { 25304, 10181, 10180, 10179, 8408, 8407, 8406, 7322, 837, 205, 116 }
local function Lire(f, ...)
  if type(f) ~= "function" then return nil end
  local ok, a, b = pcall(f, ...)
  if not ok then return nil end
  return a, b
end
local function Connu(id)
  if IsPlayerSpell then
    local ok, oui = pcall(IsPlayerSpell, id)
    if ok and oui then return true end
  end
  return false
end
local function StatsSorts()
  local out = {}
  local function mettre(cle, v)
    if type(v) == "number" and not ns.Secret(v) and v == v and v > -1e9 and v < 1e9 then
      out[#out + 1] = string.format('"%s":%.4f', cle, v)
    end
  end
  mettre("sp", Lire(GetSpellBonusDamage, 5))
  mettre("crit", Lire(GetSpellCritChance, 5))
  mettre("hitR", Lire(GetCombatRatingBonus, CR_HIT_SPELL or 8))
  mettre("hitRR", Lire(GetCombatRating, CR_HIT_SPELL or 8))
  mettre("hitM", Lire(GetSpellHitModifier))
  mettre("critR", Lire(GetCombatRating, CR_CRIT_SPELL or 11))
  mettre("critRB", Lire(GetCombatRatingBonus, CR_CRIT_SPELL or 11))
  mettre("int", select(2, Lire(UnitStat, "player", 4)))
  mettre("spi", select(2, Lire(UnitStat, "player", 5)))
  mettre("mana", Lire(UnitPowerMax, "player", 0))
  mettre("regen", select(2, Lire(GetManaRegen)))
  mettre("regenHors", (Lire(GetManaRegen)))
  for _, id in ipairs(FROSTBOLT) do
    if Connu(id) then
      mettre("fb", id)
      local couts = C_Spell and C_Spell.GetSpellPowerCost and Lire(C_Spell.GetSpellPowerCost, id)
        or Lire(GetSpellPowerCost, id)
      if type(couts) == "table" then
        for _, c in ipairs(couts) do
          if type(c) == "table" and (c.type == nil or c.type == 0) and c.cost then mettre("cout", c.cost) break end
        end
      end
      local info = C_Spell and C_Spell.GetSpellInfo and Lire(C_Spell.GetSpellInfo, id)
      if type(info) == "table" then
        mettre("cast", info.castTime)
      elseif GetSpellInfo then
        mettre("cast", select(4, Lire(GetSpellInfo, id)))
      end
      break
    end
  end
  -- autres sorts de la rotation (Ice Lance, Arcane Missiles, Cone of Cold, Ice Barrier) : rang le plus haut connu et son
  -- coût en mana tel que le jeu le calcule (Frost Channeling compris)
  local function rangCout(cle, ids)
    for _, id in ipairs(ids) do
      if Connu(id) then
        mettre(cle, id)
        local couts = C_Spell and C_Spell.GetSpellPowerCost and Lire(C_Spell.GetSpellPowerCost, id)
          or Lire(GetSpellPowerCost, id)
        if type(couts) == "table" then
          for _, c in ipairs(couts) do
            if type(c) == "table" and (c.type == nil or c.type == 0) and c.cost then mettre(cle .. "Cout", c.cost) break end
          end
        end
        return
      end
    end
  end
  rangCout("il", { 1240047, 1240046, 1240045, 1240044, 400640, 1312002 })
  rangCout("am", { 25345, 10212, 10211, 8417, 8416, 5145, 5144, 5143 })
  rangCout("coc", { 10161, 10160, 10159, 8492, 120 })
  rangCout("ib", { 13033, 13032, 13031, 11426 })
  if Connu(11207) then mettre("shards", 1) end   -- Ice Shards
  if Connu(11170) then mettre("shatter", 1) end  -- Shatter
  -- valeurs des talents telles que le jeu les écrit (premier nombre suivi de « % » dans la description)
  local function pct(id)
    local d = C_Spell and C_Spell.GetSpellDescription and Lire(C_Spell.GetSpellDescription, id)
      or (GetSpellDescription and Lire(GetSpellDescription, id))
    if type(d) ~= "string" then return nil end
    local n = d:match("(%d+%.?%d*)%s*%%")
    return n and tonumber(n)
  end
  if Connu(11170) then mettre("shatterPct", pct(11170)) end
  if Connu(400647) then mettre("fof", 1) mettre("fofPct", pct(400647)) end -- Fingers of Frost
  if Connu(18462) then mettre("medit", 1) mettre("meditPct", pct(18462)) end -- Arcane Meditation
  for _, id in ipairs({ 22783, 22782, 6117 }) do -- Mage Armor active
    local aura = C_UnitAuras and C_UnitAuras.GetPlayerAuraBySpellID and Lire(C_UnitAuras.GetPlayerAuraBySpellID, id)
    if aura then mettre("armure", 1) break end
  end
  if Connu(1303599) then mettre("evoc", 1303599) elseif Connu(12051) then mettre("evoc", 12051) end
  if Connu(12472) then mettre("coldsnap", 1) end -- Cold Snap
  -- buffs présents au relevé : la page les retire avant d'ajouter ceux que tu coches
  local auras = {}
  if C_UnitAuras and C_UnitAuras.GetAuraDataByIndex then
    for i = 1, 60 do
      local a = Lire(C_UnitAuras.GetAuraDataByIndex, "player", i, "HELPFUL")
      if type(a) ~= "table" then break end
      if type(a.spellId) == "number" and not ns.Secret(a.spellId) then auras[#auras + 1] = tostring(a.spellId) end
    end
  end
  out[#out + 1] = '"auras":[' .. table.concat(auras, ",") .. "]"
  return table.concat(out, ",")
end

local function Snapshot()
  if not ns.cdb then return end
  for nom in pairs(LOURDES) do
    if parts[nom] == nil then Relire(nom) end
  end
  local m, x, y = Position()
  local _, classe = UnitClass("player")
  local _, race, raceId = UnitRace("player")
  local vert = GetQuestGreenRange and GetQuestGreenRange("player") or 0
  ns.cdb.web = string.format('{"v":2,"level":%d,"xp":%d,"xpMax":%d,"name":%s,"class":%s,"race":%s,"raceId":%d,"sexe":%d,"faction":%s,'
    .. '"realm":%s,"argent":%d,'
    .. '"map":%d,"x":%.1f,"y":%.1f,"zone":%s,"time":%d,"vert":%d,"skills":{%s},"talents":{%s},"talentsLibres":%d,"traits":{%s},'
    .. '"quests":[%s],"faites":[%s],"equip":[%s],"sacs":{%s},"banque":{%s},"banqueLue":%d,"recettes":{%s},"hautsFaits":[%s],"reps":[%s],"stats":{%s}}',
    UnitLevel("player") or 0, UnitXP("player") or 0, UnitXPMax("player") or 0, J(UnitName("player")), J(classe),
    J(race), raceId or 0, UnitSex("player") or 0, J(UnitFactionGroup("player")), J(GetRealmName and GetRealmName() or ""), GetMoney and GetMoney() or 0,
    m or 0, x or 0, y or 0, J(GetRealZoneText and GetRealZoneText() or ""),
    time(), vert or 0, Metiers(), Talents(), PointsLibres(), Traits(), Journal(), parts.faites, parts.equip, parts.sacs,
    Banque(), ns.cdb.banqueLue or 0, Recettes(), parts.hf, parts.reps, StatsSorts())
end
ns.Snapshot = Snapshot
local Bientot = ns.Debounce(1, Snapshot)
for nom, l in pairs(LOURDES) do
  local relire = ns.Debounce(2, function() Relire(nom) Snapshot() end)
  for _, e in ipairs(l[2]) do ns.On(e, relire) end
end
for _, e in ipairs({ "QUEST_LOG_UPDATE", "QUEST_ACCEPTED", "QUEST_REMOVED", "PLAYER_LEVEL_UP",
  "CHARACTER_POINTS_CHANGED", "SKILL_LINES_CHANGED", "ZONE_CHANGED_NEW_AREA", "LEARNED_SPELL_IN_TAB",
  "PLAYER_XP_UPDATE", "TRAIT_CONFIG_UPDATED", "TRAIT_NODE_CHANGED", "TRAIT_TREE_CURRENCY_INFO_UPDATED" }) do
  ns.On(e, Bientot)
end
for _, e in ipairs({ "TRADE_SKILL_SHOW", "TRADE_SKILL_LIST_UPDATE", "TRADE_SKILL_UPDATE", "CRAFT_SHOW", "CRAFT_UPDATE",
  "NEW_RECIPE_LEARNED" }) do
  ns.On(e, function() ns.After(0.5, function() pcall(LireRecettes) Bientot() end) end)
end
ns.On("BANKFRAME_OPENED", function() banqueOuverte = true ns.After(0.5, function() pcall(LireBanque) Bientot() end) end)
ns.On("BANKFRAME_CLOSED", function() banqueOuverte = nil end)
ns.On("BAG_UPDATE_DELAYED", function() if banqueOuverte then pcall(LireBanque) end end)
ns.On("PLAYER_MONEY", Bientot)
ns.On("PLAYER_ENTERING_WORLD", function() ns.After(5, Snapshot) end)
ns.OnFR("FR_LOADED", function()
  if C_Timer and C_Timer.NewTicker then C_Timer.NewTicker(15, Snapshot) end -- position et objectifs
end)
