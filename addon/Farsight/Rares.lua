-- Farsight : alertes de rares (Data/Rares.lua : rares et monstres uniques dont le butin lance une quête).
-- * Un rare repéré (plaque de nom, cible, survol, marque de la mini-carte) dont la quête reste à faire : un son
--   discret et une ligne dans la discussion, une fois par minute au plus.
-- * En passant près de son coin (8 % de la carte), à un niveau où il est faisable (niveau requis de la quête,
--   au plus 7 niveaux sous lui) : une ligne et le son, au plus tous les quarts d'heure, pour inviter un joueur
--   qui est là et le faire à plusieurs.
-- /fs rares coupe ou remet ces alertes ; la fenêtre d'options (/fs) coupe aussi le son ou la ligne à part.
local _, ns = ...

local SON = (SOUNDKIT and SOUNDKIT.MAP_PING) or 3175   -- un petit « ping » de carte : discret
local PRES = 8           -- « à côté » : distance au coin du rare, en % de la carte
local REDIRE = 15 * 60   -- une même alerte de proximité au plus tous les quarts d'heure
local rares = {}         -- [npcID] et [nom] = entrée de ns.RARES
local vu = {}            -- [npcID] = moment du dernier signal « il est là »
local pres = {}          -- [npcID] = moment de la dernière alerte « il rôde près d'ici »

for _, r in ipairs(ns.RARES or {}) do
  rares[r.id] = r
  rares[r.mob] = r
end

local function Actif() return ns.db and ns.db.rares ~= false end
-- le son et la ligne dans la discussion se coupent chacun à part (fenêtre d'options, /fs)
local function Son() if ns.db.raresSon ~= false then PlaySound(SON, "SFX") end end
local function Dire(msg) if ns.db.raresChat ~= false then ns.Print(msg) end end

local function NpcID(guid)
  if not guid or ns.Secret(guid) then return nil end
  local kind, _, _, _, _, id = strsplit("-", guid)
  if kind ~= "Creature" then return nil end
  return tonumber(id)
end

-- la quête de ce rare est-elle encore à faire ?
local function AFaire(r)
  return not ns.IsQuestDone(r.q) and not ns.InQuestLog(r.q)
end

-- « son butin lance » (objet garanti) ou « son butin peut lancer (9 %) » (objet à faible drop)
local function Butin(r)
  if r.chance then return string.format(ns.T("son butin peut lancer (%s)", "its loot may start (%s)"), r.chance) end
  return ns.T("son butin lance", "its loot starts")
end

local function NomCarte(m)
  local info = C_Map and C_Map.GetMapInfo and C_Map.GetMapInfo(m)
  return info and info.name or ""
end

local function Remise(r)
  local e = r.ender
  if not e then return "" end
  return string.format(ns.T(", à rendre à %s (%s %.1f, %.1f)", ", turned in to %s (%s %.1f, %.1f)"), e.npc, NomCarte(e.m), e.x, e.y)
end

-- vu de nos yeux (plaque, cible, survol, mini-carte)
local function Signaler(id, nom)
  local r = rares[id or 0] or rares[nom or ""]
  if not (r and AFaire(r)) then return end
  local now = GetTime()
  local cle = id or nom
  if vu[cle] and now - vu[cle] < 60 then return end
  vu[cle] = now
  Son()
  Dire(string.format(ns.T("|cffffd200%s|r (niv %d%s) est là : %s « %s »%s. Un joueur à côté ? Invite-le pour le faire à plusieurs.",
    "|cffffd200%s|r (lvl %d%s) is here: %s \"%s\"%s. A player nearby? Invite them to do it together."),
    r.mob, r.lvl, r.elite and ns.T(" élite", " elite") or "", Butin(r), r.n, Remise(r)))
end

local function Regarder(unit)
  if not Actif() or not UnitExists(unit) or UnitIsPlayer(unit) or UnitIsDead(unit) then return end
  local id, nom = NpcID(UnitGUID(unit)), UnitName(unit)
  if ns.Secret(nom) then nom = nil end
  if rares[id or 0] or rares[nom or ""] then Signaler(id, nom) end
end

local function Vignette(guid)
  if not Actif() or not (C_VignetteInfo and C_VignetteInfo.GetVignetteInfo) then return end
  local ok, info = pcall(C_VignetteInfo.GetVignetteInfo, guid)
  if not ok or not info then return end
  local id = NpcID(info.objectGUID)
  local nom = not ns.Secret(info.name) and info.name or nil
  if rares[id or 0] or rares[nom or ""] then Signaler(id, nom) end
end

-- en passant près de son coin
local function Proximite()
  if not Actif() then return end
  local m, x, y = ns.PlayerMapPos()
  if not m then return end
  x, y = x * 100, y * 100
  local niv = ns.PlayerLevel()
  local now = GetTime()
  for _, r in ipairs(ns.RARES or {}) do
    if r.m == m and niv >= r.req and niv <= r.lvl + 7 and AFaire(r)
      and not (pres[r.id] and now - pres[r.id] < REDIRE) then
      for _, p in ipairs(r.pts) do
        if math.abs(p[1] - x) <= PRES and math.abs(p[2] - y) <= PRES
          and math.sqrt((p[1] - x) ^ 2 + (p[2] - y) ^ 2) <= PRES then
          pres[r.id] = now
          Son()
          local ecart = r.lvl - niv
          local force = ecart > 0 and string.format(ns.T(" Il a %d niveau%s de plus que toi%s.", " It is %d level%s above you%s."), ecart,
            ecart > 1 and ns.T("x", "s") or "", r.elite and ns.T(" (élite)", " (elite)") or "") or ""
          Dire(string.format(ns.T("|cffffd200%s|r (niv %d%s) rôde près d'ici (%.1f, %.1f) : %s « %s »%s.%s Un joueur à côté ? Invite-le.",
            "|cffffd200%s|r (lvl %d%s) roams nearby (%.1f, %.1f): %s \"%s\"%s.%s A player nearby? Invite them."),
            r.mob, r.lvl, r.elite and ns.T(" élite", " elite") or "", r.x, r.y, Butin(r), r.n, Remise(r), force))
          break
        end
      end
    end
  end
end

ns.On("NAME_PLATE_UNIT_ADDED", function(unit) Regarder(unit) end)
ns.On("PLAYER_TARGET_CHANGED", function() Regarder("target") end)
ns.On("UPDATE_MOUSEOVER_UNIT", function() Regarder("mouseover") end)
ns.On("VIGNETTE_MINIMAP_UPDATED", function(guid) Vignette(guid) end)

-- toutes les 3 s : plaques déjà affichées (rare apparu avant) et coin des rares tout proche
ns.OnFR("FR_LOADED", function()
  if not (C_Timer and C_Timer.NewTicker) then return end
  C_Timer.NewTicker(3, function()
    for i = 1, 40 do
      local u = "nameplate" .. i
      if UnitExists(u) then Regarder(u) end
    end
    Proximite()
  end)
end)
