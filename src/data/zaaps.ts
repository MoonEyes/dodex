export interface Zaap {
  name: string;
  region: string;
  x: number;
  y: number;
}

// Zaaps tels que DofusDB les place sur la carte (Incarnam exclu : ses coordonnées recouvrent Amakna).
export const DOFUS_ZAAPS: Zaap[] = [
  {"name": "Bord de la forêt maléfique", "region": "Amakna", "x": -1, "y": 13},
  {"name": "Château d'Amakna", "region": "Amakna", "x": 3, "y": -5},
  {"name": "Coin des Bouftous", "region": "Amakna", "x": 5, "y": 7},
  {"name": "Montagne des Craqueleurs", "region": "Amakna", "x": -5, "y": -8},
  {"name": "Plaine des Scarafeuilles", "region": "Amakna", "x": -1, "y": 24},
  {"name": "Port de Madrestam", "region": "Amakna", "x": 7, "y": -4},
  {"name": "Village d'Amakna", "region": "Amakna", "x": -2, "y": 0},
  {"name": "Futaie enneigée", "region": "Archipel de Valonia", "x": 39, "y": -82},
  {"name": "Crocuzko", "region": "Archipel des Écailles", "x": -83, "y": -15},
  {"name": "Cité d'Astrub", "region": "Astrub", "x": 5, "y": -18},
  {"name": "Tainéla", "region": "Astrub", "x": 1, "y": -32},
  {"name": "Rivage sufokien", "region": "Baie de Sufokia", "x": 10, "y": 22},
  {"name": "Sufokia", "region": "Baie de Sufokia", "x": 13, "y": 26},
  {"name": "Temple des alliances", "region": "Baie de Sufokia", "x": 13, "y": 35},
  {"name": "Bonta — Centre", "region": "Bonta", "x": -31, "y": -56},
  {"name": "Brâkmar — Centre", "region": "Brâkmar", "x": -26, "y": 37},
  {"name": "Foire du Trool", "region": "Foire du Trool", "x": -11, "y": -36},
  {"name": "Village côtier", "region": "Île d'Otomaï", "x": -46, "y": 18},
  {"name": "Village de la Canopée", "region": "Île d'Otomaï", "x": -54, "y": 16},
  {"name": "Entrée du château de Harebourg", "region": "Île de Frigost", "x": -67, "y": -77},
  {"name": "La Bourgade", "region": "Île de Frigost", "x": -78, "y": -41},
  {"name": "Village enseveli", "region": "Île de Frigost", "x": -77, "y": -73},
  {"name": "Mont des Tombeaux", "region": "Île de Grobe", "x": 40, "y": -44},
  {"name": "Plage de la Tortue", "region": "Île de Moon", "x": 35, "y": 12},
  {"name": "Village de Pandala", "region": "Île de Pandala", "x": 20, "y": -29},
  {"name": "Île de la Cawotte", "region": "Île des Wabbits", "x": 25, "y": -4},
  {"name": "Laboratoires abandonnés", "region": "Île des Wabbits", "x": 27, "y": -14},
  {"name": "Lac Originel", "region": "La Source", "x": 20, "y": 67},
  {"name": "Route des Roulottes", "region": "Landes de Sidimote", "x": -25, "y": 12},
  {"name": "Terres Désacrées", "region": "Landes de Sidimote", "x": -15, "y": 25},
  {"name": "Cimetière primitif", "region": "Montagne des Koalaks", "x": -12, "y": 19},
  {"name": "Village des Éleveurs", "region": "Montagne des Koalaks", "x": -16, "y": 1},
  {"name": "Nimotopia", "region": "Nimotopia", "x": -67, "y": 29},
  {"name": "Champs de Cania", "region": "Plaines de Cania", "x": -27, "y": -36},
  {"name": "Lac de Cania", "region": "Plaines de Cania", "x": -3, "y": -42},
  {"name": "Massif de Cania", "region": "Plaines de Cania", "x": -13, "y": -28},
  {"name": "Plaine des Porkass", "region": "Plaines de Cania", "x": -5, "y": -23},
  {"name": "Plaines Rocheuses", "region": "Plaines de Cania", "x": -17, "y": -47},
  {"name": "Routes Rocailleuses", "region": "Plaines de Cania", "x": -20, "y": -20},
  {"name": "Village des Dopeuls", "region": "Plaines de Cania", "x": -34, "y": -8},
  {"name": "Village des Kanigs", "region": "Plaines de Cania", "x": 0, "y": -56},
  {"name": "Arche de Vili", "region": "Profondeurs d'Astrub", "x": 15, "y": -20},
  {"name": "Dunes des ossements", "region": "Saharach", "x": 15, "y": -58},
];

export function findNearestZaap(x: number, y: number): { zaap: Zaap; distance: number } {
  let best = DOFUS_ZAAPS[0];
  let bestDist = Infinity;
  for (const zaap of DOFUS_ZAAPS) {
    const dist = Math.abs(zaap.x - x) + Math.abs(zaap.y - y);
    if (dist < bestDist) {
      bestDist = dist;
      best = zaap;
    }
  }
  return { zaap: best, distance: bestDist };
}
