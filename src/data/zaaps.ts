export interface Zaap {
  name: string;
  region: string;
  x: number;
  y: number;
}

export const DOFUS_ZAAPS: Zaap[] = [
  { name: 'Cité d\'Astrub', region: 'Astrub', x: 5, y: -18 },
  { name: 'Château d\'Amakna', region: 'Amakna', x: 3, y: -5 },
  { name: 'Village d\'Amakna', region: 'Amakna', x: -2, y: 0 },
  { name: 'Port de Madrestam', region: 'Amakna', x: 7, y: -4 },
  { name: 'Coin des Bouftous', region: 'Amakna', x: 5, y: 7 },
  { name: 'Bord de la forêt maléfique', region: 'Amakna', x: -1, y: 13 },
  { name: 'Montagne des Craqueleurs', region: 'Amakna', x: -5, y: -8 },
  { name: 'Plaine des Scarafeuilles', region: 'Amakna', x: -1, y: 24 },
  { name: 'Bonta — Centre', region: 'Bonta', x: -32, y: -56 },
  { name: 'Brâkmar — Centre', region: 'Brâkmar', x: -26, y: 35 },
  { name: 'Plaines Rocheuses', region: 'Cania', x: -17, y: -47 },
  { name: 'Massif de Cania', region: 'Cania', x: -13, y: -28 },
  { name: 'Lac de Cania', region: 'Cania', x: -3, y: -42 },
  { name: 'Champs de Cania', region: 'Cania', x: -27, y: -36 },
  { name: 'Routes Rocailleuses', region: 'Cania', x: -20, y: -20 },
  { name: 'Village des Brigandins', region: 'Cania', x: -16, y: -24 },
  { name: 'Sufokia', region: 'Sufokia', x: 13, y: 26 },
  { name: 'Rivage sufokien', region: 'Sufokia', x: 10, y: 22 },
  { name: 'Temple des Alliances', region: 'Sufokia', x: 13, y: 35 },
  { name: 'Village de Pandala', region: 'Pandala', x: 20, y: -29 },
  { name: 'Bourgade de Frigost', region: 'Frigost', x: -78, y: -41 },
  { name: 'Village Enseveli', region: 'Frigost', x: -77, y: -73 },
  { name: 'Village Côtière (Otomaï)', region: 'Otomaï', x: -46, y: 18 },
  { name: 'Village de la Canopée', region: 'Otomaï', x: -54, y: 16 },
  { name: 'Île de la Cawotte', region: 'Wabbits', x: 25, y: -4 },
  { name: 'Plage de la Tortue (Moon)', region: 'Moon', x: 35, y: 12 },
  { name: 'Village des Éleveurs', region: 'Koalaks', x: -16, y: 1 },
  { name: 'Terres Désacrées', region: 'Sidimote', x: -15, y: 25 },
  { name: 'Route des Roulottes', region: 'Sidimote', x: -25, y: 12 },
  { name: 'Dunes des Ossements (Saharach)', region: 'Saharach', x: 15, y: -58 },
  { name: 'Village des Dopeuls', region: 'Cania', x: -34, y: -8 },
  { name: 'Tainéla', region: 'Astrub', x: 1, y: -32 },
  { name: 'Archipel des Écailles (Crocuzko)', region: 'Écailles', x: -83, y: -15 },
  { name: 'Atoll des Possédés', region: 'Écailles', x: -67, y: 29 },
  { name: 'Nimotopia', region: 'Nimotopia', x: -55, y: -21 },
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
