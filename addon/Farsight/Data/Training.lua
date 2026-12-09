-- Farsight : sorts de Mage à entraîner par niveau (1-30), { spellID, nom, rang, prix en cuivre }.
-- GÉNÉRÉ par tools/gen_training.py d'après Leveldon (MIT, DonCoohd 2026 ; données What's Training by Sveng, MIT).
local _, ns = ...

ns.TRAINING = {
  [1] = { { 1459, "Arcane Intellect", 1, 10 } },
  [4] = { { 116, "Frostbolt", 1, 100 }, { 5504, "Conjure Water", 1, 100 } },
  [6] = { { 143, "Fireball", 2, 100 }, { 587, "Conjure Food", 1, 100 }, { 2136, "Fire Blast", 1, 100 } },
  [8] = { { 118, "Polymorph", 1, 200 }, { 205, "Frostbolt", 2, 200 }, { 5143, "Arcane Missiles", 1, 200 } },
  [10] = { { 122, "Frost Nova", 1, 400 }, { 5505, "Conjure Water", 2, 400 }, { 7300, "Frost Armor", 2, 400 } },
  [12] = { { 145, "Fireball", 3, 600 }, { 597, "Conjure Food", 2, 600 } },
  [14] = { { 837, "Frostbolt", 3, 900 }, { 1449, "Arcane Explosion", 1, 900 }, { 1460, "Arcane Intellect", 2, 900 }, { 2137, "Fire Blast", 2, 900 } },
  [16] = { { 2120, "Flamestrike", 1, 1500 }, { 5144, "Arcane Missiles", 2, 1500 } },
  [18] = { { 3140, "Fireball", 4, 1800 } },
  [20] = { { 10, "Blizzard", 1, 2000 }, { 1463, "Mana Shield", 1, 2000 }, { 1953, "Blink", 1, 2000 }, { 5506, "Conjure Water", 3, 2000 }, { 7301, "Frost Armor", 3, 2000 }, { 7322, "Frostbolt", 4, 2000 }, { 12051, "Evocation", 1, 2000 }, { 12824, "Polymorph", 2, 2000 } },
  [22] = { { 990, "Conjure Food", 3, 3000 }, { 2138, "Fire Blast", 3, 3000 }, { 2948, "Scorch", 1, 3000 }, { 8437, "Arcane Explosion", 2, 3000 } },
  [24] = { { 2121, "Flamestrike", 2, 4000 }, { 2139, "Counterspell", 1, 4000 }, { 5145, "Arcane Missiles", 3, 4000 }, { 8400, "Fireball", 5, 4000 }, { 12505, "Pyroblast", 2, 200 } },
  [26] = { { 120, "Cone of Cold", 1, 5000 }, { 865, "Frost Nova", 2, 5000 }, { 8406, "Frostbolt", 5, 5000 } },
  [28] = { { 1461, "Arcane Intellect", 3, 7000 }, { 6141, "Blizzard", 2, 7000 }, { 8444, "Scorch", 2, 7000 }, { 8494, "Mana Shield", 2, 7000 }, { 400640, "Ice Lance", 2, 3000 } },
  [30] = { { 6127, "Conjure Water", 4, 8000 }, { 7302, "Ice Armor", 1, 8000 }, { 8401, "Fireball", 6, 8000 }, { 8412, "Fire Blast", 4, 8000 }, { 8438, "Arcane Explosion", 3, 8000 }, { 12522, "Pyroblast", 3, 400 }, { 1239696, "Arcane Blast", 2, 8000 } },
}
