-- Farsight : objets cités par l'addon (nom anglais de secours quand le client ne connaît pas
-- encore l'objet ; le client donne le nom dans la langue du jeu dès qu'il l'a vu).
local _, ns = ...

ns.ITEMS = {
  -- tissus et fils
  [2589] = { "Linen Cloth" }, [2592] = { "Wool Cloth" }, [4306] = { "Silk Cloth" },
  [2996] = { "Bolt of Linen Cloth" }, [2997] = { "Bolt of Woolen Cloth" }, [4305] = { "Bolt of Silk Cloth" },
  [2320] = { "Coarse Thread" }, [2321] = { "Fine Thread" }, [4291] = { "Silken Thread" },
  [6260] = { "Blue Dye" }, [2604] = { "Red Dye" }, [249409] = { "Cerulean Dye" },
  [3182] = { "Spider's Silk" }, [2318] = { "Light Leather" }, [2319] = { "Medium Leather" },
  [5498] = { "Small Lustrous Pearl" }, [5500] = { "Iridescent Pearl" }, [3383] = { "Elixir of Wisdom" },
  -- enchantement
  [6217] = { "Copper Rod" }, [6218] = { "Runed Copper Rod" }, [6338] = { "Silver Rod" }, [6339] = { "Runed Silver Rod" },
  [247786] = { "Mote of Magic" }, [4470] = { "Simple Wood" },
  [10940] = { "Strange Dust" }, [10938] = { "Lesser Magic Essence" }, [10939] = { "Greater Magic Essence" },
  [10998] = { "Lesser Astral Essence" }, [11082] = { "Greater Astral Essence" }, [10978] = { "Small Glimmering Shard" },
  [11083] = { "Soul Dust" }, [1210] = { "Shadowgem" }, [17034] = { "Maple Seed" }, [3371] = { "Empty Vial" },
  [11287] = { "Lesser Magic Wand" }, [11288] = { "Greater Magic Wand" }, [11290] = { "Lesser Mystic Wand" },
  [17031] = { "Rune of Teleportation" },
  -- couture (objets fabriqués)
  [4238] = { "Linen Bag" }, [4240] = { "Woolen Bag" }, [4307] = { "Heavy Linen Gloves" },
  [4309] = { "Handstitched Linen Britches" }, [2580] = { "Reinforced Linen Cape" }, [6238] = { "Brown Linen Robe" },
  [4310] = { "Heavy Woolen Gloves" }, [2583] = { "Woolen Boots" }, [5542] = { "Pearl-clasped Cloak" },
  [4314] = { "Double-stitched Woolen Shoulders" }, [4316] = { "Heavy Woolen Pants" }, [6264] = { "Greater Adept's Robe" },
  [4318] = { "Gloves of Meditation" }, [4320] = { "Spidersilk Boots" }, [5766] = { "Lesser Wizard's Robe" },
  [7046] = { "Azure Silk Pants" }, [7048] = { "Azure Silk Hood" }, [4324] = { "Azure Silk Vest" },
  [253885] = { "Novice Arcanist's Sash" }, [253891] = { "Silky Boots" }, [253915] = { "Silky Gloves" },
  [253903] = { "Filigreed Silky Gown" }, [253927] = { "Silky Sash" },
  -- récompenses de quête notables
  [6324] = { "Robes of Arugal" },
}
