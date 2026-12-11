-- Farsight : commandes. /fs (alias /farsight) ouvre la fenêtre d'options ; /fs aide liste les commandes.
-- /sc relève le personnage pour l'onglet Simulation Craft et recharge l'interface.
local _, ns = ...

local function Aide()
  local T = ns.T
  for _, l in ipairs({
    T("/fs - fenêtre d'options (langue, alertes, déplacer les éléments)", "/fs - options window (language, alerts, move elements)"),
    T("/fs cible - les monstres que la macro « FS Cible » ciblera", "/fs cible - the monsters the \"FS Cible\" macro will target"),
    T("/fs rares - alertes de rares", "/fs rares - rare alerts"),
    T("/fs boss - rappel de butin de quête quand un boss meurt ; /fs boss test - l'essayer", "/fs boss - quest loot reminder when a boss dies; /fs boss test - try it"),
    T("/fs code - montre ou cache le code lu par Farsight", "/fs code - show or hide the code read by Farsight"),
    T("/fs equip - halo sur l'objet des sacs qui remplit un emplacement vide", "/fs equip - glow on the bag item that fills an empty slot"),
    T("/fs barres - sorts appris posés sur les barres ; /fs poser - pose ceux qui manquent", "/fs barres - learned spells put on the bars; /fs poser - place the missing ones"),
    T("/fs deplacer - déplacer les éléments ; /fs infobulle off - infobulle à sa place d'origine", "/fs deplacer - move elements; /fs infobulle off - tooltip back to its default place"),
    T("/sc - relève ton personnage pour Simulation Craft (recharge l'interface)", "/sc - reads your character for Simulation Craft (reloads the UI)"),
  }) do ns.Print(l) end
end

local function Toggle(key, fr, en)
  ns.db[key] = not ns.db[key]
  ns.Print(ns.T(fr, en) .. " : " .. (ns.db[key] and ns.T("activé", "on") or ns.T("désactivé", "off")))
end

-- /sc : relevé à jour pour l'onglet Simulation Craft de la page, écrit sur le disque par un /reload
SLASH_FARSIGHTSC1 = "/sc"
SlashCmdList.FARSIGHTSC = function()
  if ns.Snapshot then ns.Snapshot() end
  ReloadUI()
end

SLASH_FARSIGHT1 = "/fs"
SLASH_FARSIGHT2 = "/farsight"
SlashCmdList.FARSIGHT = function(msg)
  msg = (msg or ""):lower():gsub("^%s+", ""):gsub("%s+$", "")
  local cmd = msg:match("^(%S+)")
  if not cmd or cmd == "options" then ns.ToggleOptions()
  elseif cmd == "cible" or cmd == "target" then ns.DebugTarget()
  elseif cmd == "rares" then Toggle("rares", "Alertes de rares", "Rare alerts")
  elseif cmd == "boss" then
    if msg:match("^%S+%s+test") then ns.TestBossAlert()
    else
      ns.db.bossLoot = (ns.db.bossLoot == false)
      ns.Print(ns.T("Rappel de butin de quête sur les boss", "Quest loot reminder on bosses") .. " : " .. (ns.db.bossLoot and ns.T("activé", "on") or ns.T("désactivé", "off")))
    end
  elseif cmd == "code" or cmd == "numero" or cmd == "numéro" then
    ns.db.stepTag = (ns.db.stepTag == false)            -- montré tant que rien n'a été choisi
    ns.Print(ns.T("Code de Farsight : ", "Farsight code: ") .. (ns.db.stepTag and ns.T("affiché", "shown") or ns.T("caché", "hidden")))
    ns.UpdateStepTag()
  elseif cmd == "equip" or cmd == "equipement" or cmd == "équipement" then
    Toggle("equipHints", "Rappel d'équipement (halo dans les sacs)", "Gear reminder (glow in bags)")
    if ns.RescanEquip then ns.RescanEquip() end
  elseif cmd == "barres" or cmd == "bars" then Toggle("autoBars", "Sorts appris posés sur les barres d'action", "Learned spells put on the action bars")
  elseif cmd == "poser" or cmd == "place" then ns.PlaceMissingSpells()
  elseif cmd == "deplacer" or cmd == "déplacer" or cmd == "move" then ns.EditMode(true)
  elseif cmd == "infobulle" or cmd == "tooltip" then ns.ToggleTooltipAnchor(msg:match("^%S+%s+(%S+)"))
  elseif cmd == "debug" then Toggle("debug", "Debug", "Debug")
  else Aide() end
end
