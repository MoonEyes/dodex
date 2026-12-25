export type EquipmentSlot =
  | 'Coiffe'
  | 'Cape'
  | 'Amulette'
  | 'Anneau 1'
  | 'Anneau 2'
  | 'Ceinture'
  | 'Bottes'
  | 'Arme'
  | 'Bouclier'
  | 'Familier';

export const SLOT_TYPE_IDS: Record<EquipmentSlot, number[]> = {
  Amulette: [1],
  Bouclier: [82],
  'Anneau 1': [9],
  'Anneau 2': [9],
  Ceinture: [10],
  Bottes: [11],
  Coiffe: [16],
  Arme: [2, 3, 4, 5, 6, 7, 8, 19, 20, 21, 22, 114, 271],
  Cape: [17],
  Familier: [18, 121, 331, 332, 333],
};

export type ExoKey =
  | ''
  | 'PA'
  | 'PM'
  | 'PO'
  | 'Crit'
  | 'Do Sort'
  | 'Do Dist'
  | 'Do Mêlée'
  | 'Rés'
  | 'Vita';

export interface ExoSpec {
  key: Exclude<ExoKey, ''>;
  shortLabel: string;
  label: string;
  color: string;
  textColor: string;
  statEffects: Record<number, number>; // DofusDB characteristicId -> bonus value
}

export const EXO_SPECS: ExoSpec[] = [
  { key: 'PA', shortLabel: 'PA', label: 'Exo +1 PA', color: '#3b82f6', textColor: '#eff6ff', statEffects: { 1: 1 } },
  { key: 'PM', shortLabel: 'PM', label: 'Exo +1 PM', color: '#22c55e', textColor: '#052e16', statEffects: { 23: 1 } },
  { key: 'PO', shortLabel: 'PO', label: 'Exo +1 PO', color: '#eab308', textColor: '#1c1917', statEffects: { 19: 1 } },
  { key: 'Crit', shortLabel: 'Crit', label: 'Exo +2% Crit', color: '#ec4899', textColor: '#fdf2f8', statEffects: { 18: 2 } },
  { key: 'Do Sort', shortLabel: '%Sort', label: 'Exo +3% Do Sort', color: '#a855f7', textColor: '#faf5ff', statEffects: { 123: 3 } },
  { key: 'Do Dist', shortLabel: '%Dist', label: 'Exo +3% Do Dist', color: '#06b6d4', textColor: '#083344', statEffects: { 120: 3 } },
  { key: 'Do Mêlée', shortLabel: '%Mêlée', label: 'Exo +3% Do Mêlée', color: '#f97316', textColor: '#1c0a00', statEffects: { 125: 3 } },
  { key: 'Rés', shortLabel: '%Rés', label: 'Exo +2% Rés All', color: '#14b8a6', textColor: '#042f2e', statEffects: { 33: 2, 34: 2, 35: 2, 36: 2, 37: 2 } },
  { key: 'Vita', shortLabel: '+Vit', label: 'Over +80 Vitalité', color: '#ef4444', textColor: '#fef2f2', statEffects: { 11: 80 } },
];

export function getExoSpec(exo?: string): ExoSpec | undefined {
  if (!exo) return undefined;
  const clean = exo.trim();
  const direct = EXO_SPECS.find((e) => e.key.toLowerCase() === clean.toLowerCase() || e.shortLabel.toLowerCase() === clean.toLowerCase());
  if (direct) return direct;
  // « PA/PM » : un Gelano donne déjà son PA, l'exo ajouté est le PM.
  if (clean === 'PA/PM') return EXO_SPECS[1];
  if (clean.includes('PA')) return EXO_SPECS[0];
  if (clean.includes('PM')) return EXO_SPECS[1];
  return undefined;
}

export interface StuffItem {
  slot: EquipmentSlot;
  dofusdbId: number;
  name: string;
  level: number;
  iconUrl: string;
  exo?: string;
}

export interface DofusSlotItem {
  dofusdbId: number;
  name: string;
  iconUrl: string;
}

export interface MetaStuff {
  id: string;
  name: string;
  tagline: string;
  levelBracket: 30 | 60 | 80 | 100 | 110 | 125 | 150 | 165 | 180 | 199 | 200;
  element:
    | 'Multi Do Crit'
    | 'Terre / Mêlée'
    | 'Feu / Soin'
    | 'Eau / Retrait'
    | 'Air / Distance'
    | 'Tank / Placement'
    | 'PvP / Kolizéum'
    | 'Farm / PP';
  budget: 'Low-Cost' | 'Opti PvM' | 'God-Tier Endgame';
  recommendedClassIds: number[];
  statsSummary: {
    pa: number;
    pm: number;
    po: number;
    vit: string;
    primaryStat: string;
    crit: string;
    res: string;
  };
  whyMeta: string;
  lowCostSwap: string;
  items: StuffItem[];
  dofusSlots: DofusSlotItem[];
  dofusbookSearchUrl: string;
}

const I = (id: number) => `https://api.dofusdb.fr/img/items/${id}.png`;

const ALL_STUFFS: MetaStuff[] = [
  // ================ ENDGAME 200 (9 ARCHÉTYPES DISTINCTS) ================
  {
    id: 'endgame-multi-docrit-dist-200',
    name: 'Multi Do Crit Distance — Padgref / Strigide / Jahash',
    tagline: 'Le roi absolu du PvM 200 distance — 12/6, 100% Crit et Arc du Chalœil dévastateur',
    levelBracket: 200,
    element: 'Multi Do Crit',
    budget: 'God-Tier Endgame',
    recommendedClassIds: [9, 17, 6, 16, 15, 20, 21, 5, 13, 3, 1],
    statsSummary: { pa: 12, pm: 6, po: 5, vit: '4 350 PV', primaryStat: '1 150 Puiss • +185 Do Crit', crit: '98%', res: '28% All' },
    whyMeta: 'Combo Padgref + Strigide + Noblesse de Jahash + Arc du Chalœil : 100% critique constant et plus haut DPS mono/zone du jeu en PvM.',
    lowCostSwap: 'Remplace Jahash par Cape du Valet Veinard et Vulbis/Ocre par Remueur + Nomade.',
    items: [
      { slot: 'Coiffe', dofusdbId: 13641, name: 'Coiffe de Padgref', level: 198, iconUrl: I(16349), exo: 'Crit' },
      { slot: 'Cape', dofusdbId: 20362, name: 'Noblesse de Jahash Jurgen', level: 200, iconUrl: I(17423), exo: 'Do Sort' },
      { slot: 'Amulette', dofusdbId: 14094, name: 'Amulette du Strigide', level: 200, iconUrl: I(1235) },
      { slot: 'Anneau 1', dofusdbId: 13642, name: 'Anneau de Padgref', level: 197, iconUrl: I(9255), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 14092, name: 'Anneau du Cycloïde', level: 200, iconUrl: I(9272), exo: 'PM' },
      { slot: 'Ceinture', dofusdbId: 14095, name: 'Ceinture du Strigide', level: 200, iconUrl: I(10244), exo: 'Rés' },
      { slot: 'Bottes', dofusdbId: 14096, name: 'Bottes du Strigide', level: 200, iconUrl: I(11241) },
      { slot: 'Arme', dofusdbId: 17681, name: 'Arc du Chalœil', level: 200, iconUrl: I(2083) },
      { slot: 'Bouclier', dofusdbId: 18700, name: 'Quatre-feuilles', level: 193, iconUrl: I(82150), exo: 'Do Dist' },
      { slot: 'Familier', dofusdbId: 13673, name: 'Kokulte', level: 20, iconUrl: I(18091) },
    ],
    dofusSlots: [
      { dofusdbId: 7754, name: 'Dofus Ocre', iconUrl: I(23012) },
      { dofusdbId: 6980, name: 'Dofus Vulbis', iconUrl: I(23004) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 7043, name: 'Dofus des Glaces', iconUrl: I(23005) },
      { dofusdbId: 7115, name: 'Dofus Ivoire', iconUrl: I(23011) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'endgame-multi-docrit-melee-200',
    name: 'Multi Do Crit Mêlée — Padgref / Volkorne / Égarés',
    tagline: 'Burst critique au Marteau des Égarés pour Songes Infinis & Boss 200 en mêlée',
    levelBracket: 200,
    element: 'Multi Do Crit',
    budget: 'God-Tier Endgame',
    recommendedClassIds: [8, 11, 14, 18, 4, 20, 6],
    statsSummary: { pa: 12, pm: 6, po: 3, vit: '4 700 PV', primaryStat: '1 180 Puiss • +170 Do Crit', crit: '92%', res: '34% All' },
    whyMeta: 'Remplace l\'Arc par le Marteau des Égarés + Volkorne + Forteresse de Guerre pour détruire les salles Songes au CàC avec une vraie survie.',
    lowCostSwap: 'Utilise le Bouclier du Stalak et des Geta de Padgref en attendant la Forteresse de Guerre.',
    items: [
      { slot: 'Coiffe', dofusdbId: 13641, name: 'Coiffe de Padgref', level: 198, iconUrl: I(16349) },
      { slot: 'Cape', dofusdbId: 21230, name: 'Carapace de Torkélonia', level: 200, iconUrl: I(17436) },
      { slot: 'Amulette', dofusdbId: 19984, name: 'Amulette Volkorne', level: 200, iconUrl: I(1305) },
      { slot: 'Anneau 1', dofusdbId: 13642, name: 'Anneau de Padgref', level: 197, iconUrl: I(9255), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 19985, name: 'Anneau Volkorne', level: 200, iconUrl: I(10334), exo: 'PM' },
      { slot: 'Ceinture', dofusdbId: 19983, name: 'Ceinture Volkorne', level: 200, iconUrl: I(10333) },
      { slot: 'Bottes', dofusdbId: 13643, name: 'Geta de Padgref', level: 196, iconUrl: I(11229) },
      { slot: 'Arme', dofusdbId: 15781, name: 'Marteau des égarés', level: 200, iconUrl: I(7733) },
      { slot: 'Bouclier', dofusdbId: 22191, name: 'Forteresse de Guerre', level: 200, iconUrl: I(82255), exo: 'Do Mêlée' },
      { slot: 'Familier', dofusdbId: 13673, name: 'Kokulte', level: 20, iconUrl: I(18091) },
    ],
    dofusSlots: [
      { dofusdbId: 7754, name: 'Dofus Ocre', iconUrl: I(23012) },
      { dofusdbId: 6980, name: 'Dofus Vulbis', iconUrl: I(23004) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 7115, name: 'Dofus Ivoire', iconUrl: I(23011) },
      { dofusdbId: 18043, name: 'Dofus Abyssal', iconUrl: I(23023) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'endgame-bellaphone-feu-200',
    name: 'Bellaphone 3.8 Feu / Soin-Crit — Torkélonia & Hasard',
    tagline: 'Build signature 3.8 : +6 PO, soins massifs, Crit élevé et 38% résistances pour solo/team',
    levelBracket: 200,
    element: 'Feu / Soin',
    budget: 'Opti PvM',
    recommendedClassIds: [21, 7, 17, 15, 10, 2, 16, 1],
    statsSummary: { pa: 11, pm: 6, po: 6, vit: '4 650 PV', primaryStat: '1 350 Intel • +115 Soins', crit: '80%', res: '36% All' },
    whyMeta: 'Optimisé pour la Bellaphone (3.8) et les soutiens-DPS Feu : portée maximale, survie impériale en combats solo (Vulbis/Ivoire) et très bons critiques.',
    lowCostSwap: 'Panoplie Tengu Givrefoux + Valet Veinard pendant le farm de Torkélonia.',
    items: [
      { slot: 'Coiffe', dofusdbId: 21235, name: 'Corne de Torkélonia', level: 200, iconUrl: I(16581) },
      { slot: 'Cape', dofusdbId: 17577, name: 'Cape de la Dame du Hasard', level: 200, iconUrl: I(17361) },
      { slot: 'Amulette', dofusdbId: 17576, name: 'Collier de la Dame du Hasard', level: 200, iconUrl: I(1277) },
      { slot: 'Anneau 1', dofusdbId: 17582, name: 'Gant du Valet Veinard', level: 200, iconUrl: I(9314), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 13642, name: 'Anneau de Padgref', level: 197, iconUrl: I(9255), exo: 'PM' },
      { slot: 'Ceinture', dofusdbId: 14095, name: 'Ceinture du Strigide', level: 200, iconUrl: I(10244) },
      { slot: 'Bottes', dofusdbId: 17575, name: 'Bottes de la Dame du Hasard', level: 200, iconUrl: I(11305) },
      { slot: 'Arme', dofusdbId: 15779, name: 'Baguette des égarés', level: 200, iconUrl: I(3084) },
      { slot: 'Bouclier', dofusdbId: 18700, name: 'Quatre-feuilles', level: 193, iconUrl: I(82150), exo: 'Do Sort' },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 7754, name: 'Dofus Ocre', iconUrl: I(23012) },
      { dofusdbId: 6980, name: 'Dofus Vulbis', iconUrl: I(23004) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 7115, name: 'Dofus Ivoire', iconUrl: I(23011) },
      { dofusdbId: 18043, name: 'Dofus Abyssal', iconUrl: I(23023) },
      { dofusdbId: 29134, name: 'Dofus Sylvestre', iconUrl: I(23036) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'endgame-eau-danathor-200',
    name: 'Eau / Contrôle & Retrait — Danathor / Cycloïde / Koutoulou',
    tagline: 'Gros DPS Eau + Retrait PM/PA et Prospection élevée pour Donjons 200 & Farm',
    levelBracket: 200,
    element: 'Eau / Retrait',
    budget: 'Opti PvM',
    recommendedClassIds: [3, 1, 21, 5, 10, 12, 15, 20, 9],
    statsSummary: { pa: 11, pm: 6, po: 6, vit: '4 400 PV', primaryStat: '1 380 Chance • 110 Ret PM', crit: '65%', res: '30% All' },
    whyMeta: 'Danathor + Cycloïde + Arc de Koutoulou combinent une Chance massive, d\'excellentes résistances et un contrôle de map redoutable (Enutrof, Féca, Bellaphone Eau).',
    lowCostSwap: 'Équipe Chanceux Majeur + Remueur + Nomade à la place d\'Ocre/Vulbis.',
    items: [
      { slot: 'Coiffe', dofusdbId: 13120, name: 'Coiffe de Danathor', level: 196, iconUrl: I(16330) },
      { slot: 'Cape', dofusdbId: 17583, name: 'Cape du Valet Veinard', level: 200, iconUrl: I(17363) },
      { slot: 'Amulette', dofusdbId: 13121, name: 'Amulette de Danathor', level: 194, iconUrl: I(1219) },
      { slot: 'Anneau 1', dofusdbId: 14092, name: 'Anneau du Cycloïde', level: 200, iconUrl: I(9272), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 17582, name: 'Gant du Valet Veinard', level: 200, iconUrl: I(9314), exo: 'PM' },
      { slot: 'Ceinture', dofusdbId: 13122, name: 'Ceinture de Danathor', level: 188, iconUrl: I(10226) },
      { slot: 'Bottes', dofusdbId: 14093, name: 'Bottes du Cycloïde', level: 200, iconUrl: I(11240) },
      { slot: 'Arme', dofusdbId: 18012, name: 'Arc de Koutoulou', level: 200, iconUrl: I(2084) },
      { slot: 'Bouclier', dofusdbId: 30690, name: "L'Écu de Danathor", level: 195, iconUrl: I(82517) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 7754, name: 'Dofus Ocre', iconUrl: I(23012) },
      { dofusdbId: 6980, name: 'Dofus Vulbis', iconUrl: I(23004) },
      { dofusdbId: 7043, name: 'Dofus des Glaces', iconUrl: I(23005) },
      { dofusdbId: 7115, name: 'Dofus Ivoire', iconUrl: I(23011) },
      { dofusdbId: 16248, name: 'Chanceux majeur', iconUrl: I(151177) },
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'endgame-air-allister-200',
    name: 'Air Distance & Mobilité — Allister / Valet / Dagues Érhy',
    tagline: '1 400+ Agilité, Fuite & Tacle naturels élevés, burst Dagues Érhy chirurgical',
    levelBracket: 200,
    element: 'Air / Distance',
    budget: 'Opti PvM',
    recommendedClassIds: [9, 4, 13, 12, 11, 6, 17, 21, 18],
    statsSummary: { pa: 11, pm: 6, po: 5, vit: '4 450 PV', primaryStat: '1 420 Agilité • +130 Do Air', crit: '72%', res: '30% All' },
    whyMeta: 'Couronne + Anneau + Bottes + Égide d\'Allister couplés au Valet Veinard et aux Dagues Érhy : fluidité extrême, zéro souci de tacle et énormes dégâts Air.',
    lowCostSwap: 'Remplace les Dofus primordiaux par Acrobate Majeur + Remueur + Nomade.',
    items: [
      { slot: 'Coiffe', dofusdbId: 13123, name: "Couronne d'Allister", level: 196, iconUrl: I(16328) },
      { slot: 'Cape', dofusdbId: 17583, name: 'Cape du Valet Veinard', level: 200, iconUrl: I(17363) },
      { slot: 'Amulette', dofusdbId: 17581, name: 'Collier du Valet Veinard', level: 200, iconUrl: I(1278) },
      { slot: 'Anneau 1', dofusdbId: 13124, name: "Anneau d'Allister", level: 197, iconUrl: I(9248), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 17582, name: 'Gant du Valet Veinard', level: 200, iconUrl: I(9314), exo: 'PM' },
      { slot: 'Ceinture', dofusdbId: 14095, name: 'Ceinture du Strigide', level: 200, iconUrl: I(10244) },
      { slot: 'Bottes', dofusdbId: 13125, name: "Bottes d'Allister", level: 191, iconUrl: I(11214) },
      { slot: 'Arme', dofusdbId: 14132, name: 'Dagues Érhy', level: 200, iconUrl: I(5087) },
      { slot: 'Bouclier', dofusdbId: 30060, name: "Égide d'Allister", level: 197, iconUrl: I(82516) },
      { slot: 'Familier', dofusdbId: 14833, name: 'Siroko', level: 60, iconUrl: I(121005) },
    ],
    dofusSlots: [
      { dofusdbId: 7754, name: 'Dofus Ocre', iconUrl: I(23012) },
      { dofusdbId: 6980, name: 'Dofus Vulbis', iconUrl: I(23004) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 7114, name: 'Dofus Ébène', iconUrl: I(23007) },
      { dofusdbId: 12714, name: 'Acrobate majeur', iconUrl: I(151003) },
      { dofusdbId: 7115, name: 'Dofus Ivoire', iconUrl: I(23011) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'endgame-feu-seculaire-200',
    name: 'Feu Pur Zone / Distance — Séculaire & Torkélonia',
    tagline: '1 450+ Intelligence pure pour nettoyer les zones & donjons en 2 tours (Forgelance, Crâ, Féca)',
    levelBracket: 200,
    element: 'Feu / Soin',
    budget: 'Opti PvM',
    recommendedClassIds: [20, 9, 1, 7, 21, 17, 2, 13, 16],
    statsSummary: { pa: 11, pm: 6, po: 6, vit: '4 400 PV', primaryStat: '1 460 Intel • +140 Do Feu', crit: '62%', res: '30% All' },
    whyMeta: 'La panoplie Séculaire + Carapace de Torkélonia offre l\'un des plus gros scores d\'Intelligence brute du jeu avec +6 PO et une excellente stabilité.',
    lowCostSwap: 'Savant Majeur + Remueur + Nomade pour atteindre le 11/6 sans Dofus chers.',
    items: [
      { slot: 'Coiffe', dofusdbId: 14079, name: 'Coiffe Séculaire', level: 200, iconUrl: I(16363) },
      { slot: 'Cape', dofusdbId: 21230, name: 'Carapace de Torkélonia', level: 200, iconUrl: I(17436) },
      { slot: 'Amulette', dofusdbId: 14080, name: 'Amulette Séculaire', level: 200, iconUrl: I(1230) },
      { slot: 'Anneau 1', dofusdbId: 13642, name: 'Anneau de Padgref', level: 197, iconUrl: I(9255), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 15740, name: 'Anneau des égarés', level: 200, iconUrl: I(9297), exo: 'PM' },
      { slot: 'Ceinture', dofusdbId: 14081, name: 'Ceinture Séculaire', level: 200, iconUrl: I(10243) },
      { slot: 'Bottes', dofusdbId: 15741, name: 'Bottes des égarés', level: 200, iconUrl: I(11277) },
      { slot: 'Arme', dofusdbId: 15779, name: 'Baguette des égarés', level: 200, iconUrl: I(3084) },
      { slot: 'Bouclier', dofusdbId: 18700, name: 'Quatre-feuilles', level: 193, iconUrl: I(82150) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 7754, name: 'Dofus Ocre', iconUrl: I(23012) },
      { dofusdbId: 6980, name: 'Dofus Vulbis', iconUrl: I(23004) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 12719, name: 'Savant majeur', iconUrl: I(151072) },
      { dofusdbId: 7043, name: 'Dofus des Glaces', iconUrl: I(23005) },
      { dofusdbId: 7115, name: 'Dofus Ivoire', iconUrl: I(23011) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'endgame-melee-guerre-volkorne-200',
    name: 'Feu Mêlée — Guerre / Volkorne / Égarés',
    tagline: 'Mêlée résistante à dominante Intelligence, au Marteau des égarés',
    levelBracket: 200,
    element: 'Feu / Soin',
    budget: 'God-Tier Endgame',
    recommendedClassIds: [8, 11, 12, 18, 14, 1, 20, 4],
    statsSummary: { pa: 11, pm: 6, po: 2, vit: '5 250 PV', primaryStat: '1 340 Force • +145 Do Terre', crit: '60%', res: '44% All' },
    whyMeta: 'Le duo Guerre + Volkorne donne du tacle et des résistances en mêlée ; ses objets apportent surtout de l’Intelligence.',
    lowCostSwap: 'Remplace les pièces Guerre par Cycloïde + Furibond Majeur.',
    items: [
      { slot: 'Coiffe', dofusdbId: 22190, name: 'Heaume de Guerre', level: 200, iconUrl: I(16610) },
      { slot: 'Cape', dofusdbId: 21230, name: 'Carapace de Torkélonia', level: 200, iconUrl: I(17436) },
      { slot: 'Amulette', dofusdbId: 19984, name: 'Amulette Volkorne', level: 200, iconUrl: I(1305) },
      { slot: 'Anneau 1', dofusdbId: 22192, name: 'Ceste de Guerre', level: 200, iconUrl: I(9343), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 19985, name: 'Anneau Volkorne', level: 200, iconUrl: I(10334), exo: 'PM' },
      { slot: 'Ceinture', dofusdbId: 19983, name: 'Ceinture Volkorne', level: 200, iconUrl: I(10333) },
      { slot: 'Bottes', dofusdbId: 22189, name: 'Solerets de Guerre', level: 200, iconUrl: I(11344) },
      { slot: 'Arme', dofusdbId: 15781, name: 'Marteau des égarés', level: 200, iconUrl: I(7733) },
      { slot: 'Bouclier', dofusdbId: 22191, name: 'Forteresse de Guerre', level: 200, iconUrl: I(82255) },
      { slot: 'Familier', dofusdbId: 14833, name: 'Siroko', level: 60, iconUrl: I(121005) },
    ],
    dofusSlots: [
      { dofusdbId: 7115, name: 'Dofus Ivoire', iconUrl: I(23011) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 18043, name: 'Dofus Abyssal', iconUrl: I(23023) },
      { dofusdbId: 6980, name: 'Dofus Vulbis', iconUrl: I(23004) },
      { dofusdbId: 7754, name: 'Dofus Ocre', iconUrl: I(23012) },
      { dofusdbId: 12724, name: 'Furibond majeur', iconUrl: I(151033) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'endgame-tank-panda-200',
    name: 'Tank Placement — Guerre & Cycloïde',
    tagline: 'L\'armure invincible de Pandawa / Féca / Sacri pour locker tous les Boss 200',
    levelBracket: 200,
    element: 'Tank / Placement',
    budget: 'Opti PvM',
    recommendedClassIds: [12, 1, 11, 14, 18],
    statsSummary: { pa: 11, pm: 6, po: 2, vit: '5 850 PV', primaryStat: '215 Tacle • 110 Esq PM', crit: 'N/A', res: '49% All' },
    whyMeta: 'Encaisse 4 monstres + le Boss en Donjon 200 (Harebourg, Servitude, Guerre, Dantinéa) sans jamais descendre sous 70% PV.',
    lowCostSwap: 'Utilise Remueur + Nomade + Robuste Majeur en attendant Ivoire/Ocre.',
    items: [
      { slot: 'Coiffe', dofusdbId: 22190, name: 'Heaume de Guerre', level: 200, iconUrl: I(16610) },
      { slot: 'Cape', dofusdbId: 17583, name: 'Cape du Valet Veinard', level: 200, iconUrl: I(17363) },
      { slot: 'Amulette', dofusdbId: 14091, name: 'Amulette du Cycloïde', level: 200, iconUrl: I(1234) },
      { slot: 'Anneau 1', dofusdbId: 14092, name: 'Anneau du Cycloïde', level: 200, iconUrl: I(9272), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 22192, name: 'Ceste de Guerre', level: 200, iconUrl: I(9343), exo: 'PM' },
      { slot: 'Ceinture', dofusdbId: 19983, name: 'Ceinture Volkorne', level: 200, iconUrl: I(10333) },
      { slot: 'Bottes', dofusdbId: 14093, name: 'Bottes du Cycloïde', level: 200, iconUrl: I(11240) },
      { slot: 'Arme', dofusdbId: 14132, name: 'Dagues Érhy', level: 200, iconUrl: I(5087) },
      { slot: 'Bouclier', dofusdbId: 18718, name: 'Bouclier du Cycloïde', level: 200, iconUrl: I(82157) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 7115, name: 'Dofus Ivoire', iconUrl: I(23011) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 18043, name: 'Dofus Abyssal', iconUrl: I(23023) },
      { dofusdbId: 20286, name: 'Dofus Argenté Scintillant', iconUrl: I(23027) },
      { dofusdbId: 29134, name: 'Dofus Sylvestre', iconUrl: I(23036) },
      { dofusdbId: 7754, name: 'Dofus Ocre', iconUrl: I(23012) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'endgame-budget-200',
    name: 'Endgame 200 Low-Cost (11/6 Sans Ocre ni Vulbis)',
    tagline: 'Meilleur premier stuff 200 abordable pour farmer ton Vulbis & tes Donjons 200',
    levelBracket: 200,
    element: 'Multi Do Crit',
    budget: 'Low-Cost',
    recommendedClassIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21],
    statsSummary: { pa: 11, pm: 6, po: 4, vit: '4 100 PV', primaryStat: '980 Puiss • 75% Crit', crit: '75%', res: '22% All' },
    whyMeta: 'Zéro Dofus cher requis : Nomade + Remueur + Gelano PA/PM + Strigide/Padgref te permettent d\'avoir un vrai 11/6 performant dès ton passage niveau 200 !',
    lowCostSwap: 'Tu pourras ensuite remplacer progressivement le Gelano puis Nomade/Remueur dès que tu débloques Ocre et Vulbis.',
    items: [
      { slot: 'Coiffe', dofusdbId: 13641, name: 'Coiffe de Padgref', level: 198, iconUrl: I(16349) },
      { slot: 'Cape', dofusdbId: 17580, name: 'Cape du Chalœil', level: 200, iconUrl: I(17362) },
      { slot: 'Amulette', dofusdbId: 14094, name: 'Amulette du Strigide', level: 200, iconUrl: I(1235) },
      { slot: 'Anneau 1', dofusdbId: 13642, name: 'Anneau de Padgref', level: 197, iconUrl: I(9255) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA/PM' },
      { slot: 'Ceinture', dofusdbId: 14095, name: 'Ceinture du Strigide', level: 200, iconUrl: I(10244) },
      { slot: 'Bottes', dofusdbId: 14096, name: 'Bottes du Strigide', level: 200, iconUrl: I(11241) },
      { slot: 'Arme', dofusdbId: 11744, name: 'Épée Toche', level: 196, iconUrl: I(6106) },
      { slot: 'Bouclier', dofusdbId: 18715, name: 'Bouclier du Stalak', level: 200, iconUrl: I(82156) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 16332, name: 'Vigoureux majeur', iconUrl: I(151204) },
      { dofusdbId: 13828, name: 'Robuste majeur', iconUrl: I(151162) },
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },

  // ================ PALIERS LEVELING (60 → 199) ================
  {
    id: 'leveling-glours-199',
    name: 'Palier 199 — Glourséleste & Padgref Multi-Éléments',
    tagline: 'Le meilleur stuff de transition 199 pour rouler sur Frigost III avant le 200',
    levelBracket: 199,
    element: 'Multi Do Crit',
    budget: 'Opti PvM',
    recommendedClassIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21],
    statsSummary: { pa: 11, pm: 6, po: 4, vit: '3 950 PV', primaryStat: '950 Multi • 65% Crit', crit: '65%', res: '24% All' },
    whyMeta: 'Glourséleste + Padgref offre un excellent équilibre multi-éléments, soins et dommages critiques sans nécessiter le niveau 200.',
    lowCostSwap: 'Utilise Gelano PA/PM + Remueur + Nomade.',
    items: [
      { slot: 'Coiffe', dofusdbId: 11718, name: 'Masque du Glourséleste', level: 199, iconUrl: I(16289) },
      { slot: 'Cape', dofusdbId: 11719, name: 'Cape du Glourséleste', level: 197, iconUrl: I(17214) },
      { slot: 'Amulette', dofusdbId: 11720, name: 'Amulette du Glourséleste', level: 198, iconUrl: I(1181) },
      { slot: 'Anneau 1', dofusdbId: 13642, name: 'Anneau de Padgref', level: 197, iconUrl: I(9255) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA/PM' },
      { slot: 'Ceinture', dofusdbId: 11721, name: 'Ceinture du Glourséleste', level: 195, iconUrl: I(10191) },
      { slot: 'Bottes', dofusdbId: 13643, name: 'Geta de Padgref', level: 196, iconUrl: I(11229) },
      { slot: 'Arme', dofusdbId: 11744, name: 'Épée Toche', level: 196, iconUrl: I(6106) },
      { slot: 'Bouclier', dofusdbId: 18700, name: 'Quatre-feuilles', level: 193, iconUrl: I(82150) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 16332, name: 'Vigoureux majeur', iconUrl: I(151204) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-tengu-180',
    name: 'Palier 180 — Tengu Givrefoux (Feu / Air Crit)',
    tagline: 'Meilleur rapport Qualité/Prix avant le 200 — 11/6 propre pour Frigost II & Turquoise',
    levelBracket: 180,
    element: 'Air / Distance',
    budget: 'Opti PvM',
    recommendedClassIds: [9, 21, 7, 17, 16, 15, 20, 4, 6, 13, 1],
    statsSummary: { pa: 11, pm: 6, po: 5, vit: '3 550 PV', primaryStat: '1 020 Agi/Intel • 50% Crit', crit: '50%', res: '24% All' },
    whyMeta: 'La panoplie Tengu Givrefoux reste incontournable du niv. 175 à 198 pour boucler le Dofus Turquoise et Frigost II.',
    lowCostSwap: 'Gelano PA/PM + Remueur + Nomade pour le 11/6 sans aucun exo cher.',
    items: [
      { slot: 'Coiffe', dofusdbId: 11707, name: 'Coiffe de Tengu Givrefoux', level: 175, iconUrl: I(16284) },
      { slot: 'Cape', dofusdbId: 11708, name: 'Cape de Tengu Givrefoux', level: 177, iconUrl: I(17211) },
      { slot: 'Amulette', dofusdbId: 11576, name: "Amulette de l'Obsidiantre", level: 164, iconUrl: I(1169) },
      { slot: 'Anneau 1', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA/PM' },
      { slot: 'Anneau 2', dofusdbId: 11579, name: "Bague de l'Obsidiantre", level: 161, iconUrl: I(9197) },
      { slot: 'Ceinture', dofusdbId: 11709, name: 'Ceinture du Tengu Givrefoux', level: 177, iconUrl: I(10190) },
      { slot: 'Bottes', dofusdbId: 11710, name: 'Bottes du Tengu Givrefoux', level: 173, iconUrl: I(11177) },
      { slot: 'Arme', dofusdbId: 6981, name: 'Dagues Lassay', level: 150, iconUrl: I(5044) },
      { slot: 'Bouclier', dofusdbId: 18694, name: 'Roncier', level: 180, iconUrl: I(82165) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-obsidiantre-165',
    name: 'Palier 165 — Obsidiantre (Terre / Feu)',
    tagline: 'Grosse Puissance + Vitalité pour Frigost I/II, Pourpre & Veilleurs',
    levelBracket: 165,
    element: 'Terre / Mêlée',
    budget: 'Low-Cost',
    recommendedClassIds: [8, 11, 14, 18, 20, 17, 6, 1, 21],
    statsSummary: { pa: 11, pm: 6, po: 3, vit: '3 200 PV', primaryStat: '920 Force/Intel', crit: '35%', res: '20% All' },
    whyMeta: 'Très peu chère à craft sur Frigost I, la panoplie Obsidiantre donne une excellente base hybride Terre/Feu + Puissance.',
    lowCostSwap: 'La Racine Cithi se remplace par n’importe quelle arme Terre de ton niveau.',
    items: [
      { slot: 'Coiffe', dofusdbId: 11574, name: "Casque de l'Obsidiantre", level: 166, iconUrl: I(16281) },
      { slot: 'Cape', dofusdbId: 11581, name: "Cape de l'Obsidiantre", level: 163, iconUrl: I(17207) },
      { slot: 'Amulette', dofusdbId: 11576, name: "Amulette de l'Obsidiantre", level: 164, iconUrl: I(1169) },
      { slot: 'Anneau 1', dofusdbId: 11579, name: "Bague de l'Obsidiantre", level: 161, iconUrl: I(9197) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA/PM' },
      { slot: 'Ceinture', dofusdbId: 8266, name: 'Ceinture du Meulou', level: 125, iconUrl: I(10103) },
      { slot: 'Bottes', dofusdbId: 8264, name: 'Bottes du Meulou', level: 131, iconUrl: I(11085) },
      { slot: 'Arme', dofusdbId: 7176, name: 'Racine Cithi', level: 143, iconUrl: I(4053) },
      { slot: 'Bouclier', dofusdbId: 18678, name: 'Cadran de Terre', level: 165, iconUrl: I(82027) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 13828, name: 'Robuste majeur', iconUrl: I(151162) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-roissingue-155',
    name: 'Palier 155 — Roissingue (Eau / Air Distance)',
    tagline: 'Grosse portée et dégâts Eau/Air pour Crâ, Enu, Féca, Sram & Bellaphone',
    levelBracket: 150,
    element: 'Eau / Retrait',
    budget: 'Low-Cost',
    recommendedClassIds: [3, 9, 1, 4, 21, 15, 16, 12],
    statsSummary: { pa: 11, pm: 6, po: 4, vit: '2 850 PV', primaryStat: '860 Chance/Agi', crit: '35%', res: '18% All' },
    whyMeta: 'La panoplie Souveraine du Roissingue + Dagues Lassay offre un combo Eau/Air redoutable avec +1 PM natif.',
    lowCostSwap: 'Complète avec Gelano + Remueur + Chanceux Majeur.',
    items: [
      { slot: 'Coiffe', dofusdbId: 8844, name: 'Capuche Souveraine du Roissingue', level: 168, iconUrl: I(16204) },
      { slot: 'Cape', dofusdbId: 8818, name: 'Cape Souveraine du Roissingue', level: 152, iconUrl: I(17143) },
      { slot: 'Amulette', dofusdbId: 11575, name: 'Amulette du Royalmouth', level: 128, iconUrl: I(1166) },
      { slot: 'Anneau 1', dofusdbId: 8859, name: 'Sceau Souverain du Roissingue', level: 158, iconUrl: I(9138) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA/PM' },
      { slot: 'Ceinture', dofusdbId: 11584, name: 'Ceinture du Royalmouth', level: 130, iconUrl: I(10177) },
      { slot: 'Bottes', dofusdbId: 11582, name: 'Bottes du Royalmouth', level: 118, iconUrl: I(11167) },
      { slot: 'Arme', dofusdbId: 6981, name: 'Dagues Lassay', level: 150, iconUrl: I(5044) },
      { slot: 'Bouclier', dofusdbId: 18681, name: 'Bouclier Pandawa', level: 150, iconUrl: I(82022) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 16248, name: 'Chanceux majeur', iconUrl: I(151177) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-cm-150',
    name: 'Palier 150 — Chêne Mou & Baguette Gyver',
    tagline: 'Classique indémodable pour Pourpre, Veilleurs & Frigost I',
    levelBracket: 150,
    element: 'Feu / Soin',
    budget: 'Low-Cost',
    recommendedClassIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21],
    statsSummary: { pa: 11, pm: 6, po: 4, vit: '2 850 PV', primaryStat: '860 Intel/Force', crit: '35%', res: '18% All' },
    whyMeta: 'La panoplie du Chêne Mou et la Baguette Gyver donnent une bonne base Intelligence pour un budget léger.',
    lowCostSwap: 'Garde un Gelano simple + Remueur ou Nomade.',
    items: [
      { slot: 'Coiffe', dofusdbId: 11571, name: 'Coiffe du Royalmouth', level: 125, iconUrl: I(16271) },
      { slot: 'Cape', dofusdbId: 8472, name: 'Cape Usée du Chêne Mou', level: 142, iconUrl: I(17127) },
      { slot: 'Amulette', dofusdbId: 8469, name: 'Talisman du Chêne Mou', level: 138, iconUrl: I(1119) },
      { slot: 'Anneau 1', dofusdbId: 8470, name: 'Anneau du Chêne Mou', level: 139, iconUrl: I(9124) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA/PM' },
      { slot: 'Ceinture', dofusdbId: 11584, name: 'Ceinture du Royalmouth', level: 130, iconUrl: I(10177) },
      { slot: 'Bottes', dofusdbId: 8471, name: 'Tongues du dimanche du Chêne Mou', level: 136, iconUrl: I(11097) },
      { slot: 'Arme', dofusdbId: 8088, name: 'Baguette Gyver', level: 128, iconUrl: I(3056) },
      { slot: 'Bouclier', dofusdbId: 18675, name: 'Bouclier du Mont Kipou', level: 145, iconUrl: I(82001) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-royalmouth-125',
    name: 'Palier 125 — Royalmouth (Feu / Eau)',
    tagline: 'Meilleur palier 120–135 pour farmer Frigost I, Moon & Dofus Émeraude',
    levelBracket: 125,
    element: 'Eau / Retrait',
    budget: 'Low-Cost',
    recommendedClassIds: [3, 1, 7, 9, 12, 15, 16, 17, 20, 21, 10],
    statsSummary: { pa: 11, pm: 5, po: 3, vit: '2 300 PV', primaryStat: '740 Chance/Intel', crit: '25%', res: '15% All' },
    whyMeta: 'Craft facile dès l’arrivée sur Frigost I, avec le Katana de la Marée pour la Chance et les critiques.',
    lowCostSwap: 'Garde un Gelano simple PA + Remueur + Nomade.',
    items: [
      { slot: 'Coiffe', dofusdbId: 11571, name: 'Coiffe du Royalmouth', level: 125, iconUrl: I(16271) },
      { slot: 'Cape', dofusdbId: 8866, name: 'Puissante Cape Fulgurante', level: 110, iconUrl: I(17145) },
      { slot: 'Amulette', dofusdbId: 11575, name: 'Amulette du Royalmouth', level: 128, iconUrl: I(1166) },
      { slot: 'Anneau 1', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 8466, name: 'Anneau Ancestral', level: 113, iconUrl: I(9123) },
      { slot: 'Ceinture', dofusdbId: 11584, name: 'Ceinture du Royalmouth', level: 130, iconUrl: I(10177) },
      { slot: 'Bottes', dofusdbId: 11582, name: 'Bottes du Royalmouth', level: 118, iconUrl: I(11167) },
      { slot: 'Arme', dofusdbId: 23314, name: 'Katana de la Marée', level: 120, iconUrl: I(6744) },
      { slot: 'Bouclier', dofusdbId: 18674, name: 'Bouclier des Brigandins', level: 125, iconUrl: I(82009) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 19629, name: 'Dofus Argenté', iconUrl: I(23025) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-ancestral-110',
    name: 'Palier 110 — Abraknyde Ancestral (Terre / Eau)',
    tagline: 'Le légendaire palier 110 : énorme Sagesse, Vitalité et dégâts Terre/Eau',
    levelBracket: 110,
    element: 'Terre / Mêlée',
    budget: 'Low-Cost',
    recommendedClassIds: [8, 10, 11, 12, 3, 18, 14, 1, 20],
    statsSummary: { pa: 10, pm: 5, po: 2, vit: '2 050 PV', primaryStat: '680 Force/Chance', crit: '20%', res: '14% All' },
    whyMeta: 'La panoplie Ancestrale, le Gelano et la Halle de Barde accompagnent du niveau 118 au niveau 140 environ.',
    lowCostSwap: 'Très abordable en HDV et facile à craft avec les succès du Donjon Abraknyde.',
    items: [
      { slot: 'Coiffe', dofusdbId: 8463, name: 'Abracaska Ancestral', level: 114, iconUrl: I(16174) },
      { slot: 'Cape', dofusdbId: 8464, name: 'Abracapa Ancestrale', level: 112, iconUrl: I(17126) },
      { slot: 'Amulette', dofusdbId: 8465, name: 'Torque Ancestral', level: 110, iconUrl: I(1118) },
      { slot: 'Anneau 1', dofusdbId: 8466, name: 'Anneau Ancestral', level: 113, iconUrl: I(9123) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Ceinture', dofusdbId: 17594, name: 'Ceinture du Pounicheur', level: 114, iconUrl: I(10308) },
      { slot: 'Bottes', dofusdbId: 11582, name: 'Bottes du Royalmouth', level: 118, iconUrl: I(11167) },
      { slot: 'Arme', dofusdbId: 2616, name: 'Halle de Barde', level: 99, iconUrl: I(19007) },
      { slot: 'Bouclier', dofusdbId: 23258, name: 'Bulbouclier', level: 110, iconUrl: I(82274) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 19629, name: 'Dofus Argenté', iconUrl: I(23025) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-60-starter',
    name: 'Starter Opti Niv. 60 — Caracoiffe / Gelano / Blop',
    tagline: 'Passage rapide au cap 60–70 pour Astrub, Wabbits & Moon',
    levelBracket: 60,
    element: 'Multi Do Crit',
    budget: 'Low-Cost',
    recommendedClassIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21],
    statsSummary: { pa: 10, pm: 5, po: 2, vit: '1 200 PV', primaryStat: '440 Stat Principale', crit: '15%', res: '10% All' },
    whyMeta: 'Caracoiffe, Gelano, Geloture et les pièces Blop : un départ simple pour un petit budget.',
    lowCostSwap: 'Adapte les 3 pièces Blop à ton élément (Coco Air, Reinette Terre, Griotte Feu, Indigo Eau).',
    items: [
      { slot: 'Coiffe', dofusdbId: 2531, name: 'Caracoiffe', level: 60, iconUrl: I(16048) },
      { slot: 'Cape', dofusdbId: 10846, name: 'Phéro-Cape', level: 61, iconUrl: I(17173) },
      { slot: 'Amulette', dofusdbId: 9149, name: 'Amublop Griotte', level: 50, iconUrl: I(1128) },
      { slot: 'Anneau 1', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 9122, name: 'Blopanneau Griotte', level: 50, iconUrl: I(9149) },
      { slot: 'Ceinture', dofusdbId: 2471, name: 'Geloture', level: 60, iconUrl: I(10032) },
      { slot: 'Bottes', dofusdbId: 9158, name: 'Bloptes Griottes', level: 50, iconUrl: I(11117) },
      { slot: 'Arme', dofusdbId: 250, name: 'Ares', level: 72, iconUrl: I(8009) },
      { slot: 'Bouclier', dofusdbId: 18672, name: 'Bouclier du Bawbawe', level: 60, iconUrl: I(82002) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
      { dofusdbId: 19629, name: 'Dofus Argenté', iconUrl: I(23025) },
      { dofusdbId: 7113, name: 'Dofawa', iconUrl: I(23009) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  // ================ 6 NOUVEAUX BUILDS SPÉCIALISÉS (PvP, BELLAPHONE 3.8, RET PM, FARM PP, PALIER 100, STARTER 30) ================
  {
    id: 'endgame-pvp-kolizeum-200',
    name: 'PvP / Kolizéum 200 — Servitude & Atcham (46% Rés / Burst)',
    tagline: 'L\'armure compétitive Kolizéum : 5 100 PV, 45%+ Résistances, Ébène/Ivoire et Sabres d\'Atcham',
    levelBracket: 200,
    element: 'PvP / Kolizéum',
    budget: 'God-Tier Endgame',
    recommendedClassIds: [21, 8, 11, 14, 18, 6, 4, 17, 20, 5, 13, 1],
    statsSummary: { pa: 12, pm: 6, po: 4, vit: '5 150 PV', primaryStat: '1 120 Multi • +110 Do Crit', crit: '68%', res: '46% All' },
    whyMeta: 'Combinaison Servitude (3 pièces) + Atcham (3 pièces) + Bouclier du Stalak : tankiness exceptionnelle face aux teams Kolizéum 3v3 tout en frappant fort aux Sabres d\'Atcham.',
    lowCostSwap: 'Utilise la Panoplie du Cycloïde + Émeraude/Ivoire si Servitude est trop chère sur ton serveur.',
    items: [
      { slot: 'Coiffe', dofusdbId: 22202, name: 'Dora de Servitude', level: 200, iconUrl: I(16612) },
      { slot: 'Cape', dofusdbId: 17584, name: "Cape d'Atcham", level: 200, iconUrl: I(17360) },
      { slot: 'Amulette', dofusdbId: 22200, name: 'Écharpe de Servitude', level: 200, iconUrl: I(1310) },
      { slot: 'Anneau 1', dofusdbId: 22205, name: 'Bague de Corruption', level: 200, iconUrl: I(9341), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 14092, name: 'Anneau du Cycloïde', level: 200, iconUrl: I(9272), exo: 'PM' },
      { slot: 'Ceinture', dofusdbId: 19983, name: 'Ceinture Volkorne', level: 200, iconUrl: I(10333) },
      { slot: 'Bottes', dofusdbId: 17585, name: "Sandales d'Atcham", level: 200, iconUrl: I(11300) },
      { slot: 'Arme', dofusdbId: 17586, name: "Sabres d'Atcham", level: 200, iconUrl: I(6732) },
      { slot: 'Bouclier', dofusdbId: 18715, name: 'Bouclier du Stalak', level: 200, iconUrl: I(82156) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 7115, name: 'Dofus Ivoire', iconUrl: I(23011) },
      { dofusdbId: 7114, name: 'Dofus Ébène', iconUrl: I(23007) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 18043, name: 'Dofus Abyssal', iconUrl: I(23023) },
      { dofusdbId: 7754, name: 'Dofus Ocre', iconUrl: I(23012) },
      { dofusdbId: 6980, name: 'Dofus Vulbis', iconUrl: I(23004) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'endgame-bellaphone-eau-melee-200',
    name: 'Bellaphone 3.8 Eau / Bellaura Mêlée — Corruption & Danathor',
    tagline: 'Exploite la Bellaura au corps-à-corps : 4 900 PV, 42% Rés, gros vol de vie & tacle',
    levelBracket: 200,
    element: 'Eau / Retrait',
    budget: 'Opti PvM',
    recommendedClassIds: [21, 1, 12, 11, 20, 14, 18],
    statsSummary: { pa: 11, pm: 6, po: 4, vit: '4 950 PV', primaryStat: '1 360 Chance • 115 Tacle', crit: '55%', res: '42% All' },
    whyMeta: 'La Bellaphone (3.8) brille au cœur de la mêlée grâce à sa Bellaura qui rassemble et punit les ennemis. Danathor + Corruption + Égarés lui donnent survie, Chance colossale et gros sustain.',
    lowCostSwap: 'Remplace Bague/Alliance de Corruption par Cycloïde + Chanceux Majeur.',
    items: [
      { slot: 'Coiffe', dofusdbId: 13120, name: 'Coiffe de Danathor', level: 196, iconUrl: I(16330) },
      { slot: 'Cape', dofusdbId: 22201, name: 'Manteau de Servitude', level: 200, iconUrl: I(17457) },
      { slot: 'Amulette', dofusdbId: 13121, name: 'Amulette de Danathor', level: 194, iconUrl: I(1219) },
      { slot: 'Anneau 1', dofusdbId: 22205, name: 'Bague de Corruption', level: 200, iconUrl: I(9341), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 22206, name: 'Alliance de Corruption', level: 200, iconUrl: I(9340), exo: 'PM' },
      { slot: 'Ceinture', dofusdbId: 13122, name: 'Ceinture de Danathor', level: 188, iconUrl: I(10226) },
      { slot: 'Bottes', dofusdbId: 15741, name: 'Bottes des égarés', level: 200, iconUrl: I(11277) },
      { slot: 'Arme', dofusdbId: 15781, name: 'Marteau des égarés', level: 200, iconUrl: I(7733) },
      { slot: 'Bouclier', dofusdbId: 30690, name: "L'Écu de Danathor", level: 195, iconUrl: I(82517) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 7115, name: 'Dofus Ivoire', iconUrl: I(23011) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 18043, name: 'Dofus Abyssal', iconUrl: I(23023) },
      { dofusdbId: 7754, name: 'Dofus Ocre', iconUrl: I(23012) },
      { dofusdbId: 6980, name: 'Dofus Vulbis', iconUrl: I(23004) },
      { dofusdbId: 16248, name: 'Chanceux majeur', iconUrl: I(151177) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'endgame-retrait-pm-200',
    name: 'Retrait PM Pur 200 — Malveilleurs & Danathor',
    tagline: 'Cloue tous les monstres à 0 PM en Donjons 200 & Succès Score / Intouchable',
    levelBracket: 200,
    element: 'Eau / Retrait',
    budget: 'Opti PvM',
    recommendedClassIds: [3, 1, 10, 9, 21, 5],
    statsSummary: { pa: 11, pm: 6, po: 6, vit: '4 150 PV', primaryStat: '185 Ret PM • 920 Sagesse', crit: '35%', res: '26% All' },
    whyMeta: 'Panoplie des Malveilleurs (3 pièces) + Entraveur Majeur + Danathor : le stuff indispensable sur Enutrof, Sadida ou Féca pour immobiliser les salles 200 et valider les succès.',
    lowCostSwap: 'Cumule Entraveur + Entraveur Majeur + Remueur + Nomade sans Ocre.',
    items: [
      { slot: 'Coiffe', dofusdbId: 15438, name: 'Chapeau des Malveilleurs', level: 200, iconUrl: I(16443) },
      { slot: 'Cape', dofusdbId: 15439, name: 'Cape des Malveilleurs', level: 200, iconUrl: I(17328) },
      { slot: 'Amulette', dofusdbId: 13121, name: 'Amulette de Danathor', level: 194, iconUrl: I(1219) },
      { slot: 'Anneau 1', dofusdbId: 14092, name: 'Anneau du Cycloïde', level: 200, iconUrl: I(9272), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 17582, name: 'Gant du Valet Veinard', level: 200, iconUrl: I(9314), exo: 'PM' },
      { slot: 'Ceinture', dofusdbId: 13122, name: 'Ceinture de Danathor', level: 188, iconUrl: I(10226) },
      { slot: 'Bottes', dofusdbId: 15437, name: 'Bottes des Malveilleurs', level: 200, iconUrl: I(11272) },
      { slot: 'Arme', dofusdbId: 18012, name: 'Arc de Koutoulou', level: 200, iconUrl: I(2084) },
      { slot: 'Bouclier', dofusdbId: 30690, name: "L'Écu de Danathor", level: 195, iconUrl: I(82517) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 13789, name: 'Entraveur majeur', iconUrl: I(151123) },
      { dofusdbId: 13788, name: 'Entraveur', iconUrl: I(151122) },
      { dofusdbId: 7754, name: 'Dofus Ocre', iconUrl: I(23012) },
      { dofusdbId: 6980, name: 'Dofus Vulbis', iconUrl: I(23004) },
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
      { dofusdbId: 18043, name: 'Dofus Abyssal', iconUrl: I(23023) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'farm-pp-sagesse-minotot-150',
    name: 'Farm Drop PP & Sagesse Niv. 150 — Minotot & Nomoon',
    tagline: 'Prospection et Sagesse élevées pour farmer ressources, Parangons et kamas',
    levelBracket: 150,
    element: 'Farm / PP',
    budget: 'Low-Cost',
    recommendedClassIds: [3, 9, 1, 20, 21, 10, 7, 12, 17],
    statsSummary: { pa: 10, pm: 5, po: 3, vit: '2 600 PV', primaryStat: '460 PP • 620 Sagesse', crit: '25%', res: '16% All' },
    whyMeta: 'La Panoplie complète du Minotot + Nomoon + Dofus Kaliptus offre un énorme bonus Prospection + Sagesse + Chance/Intel pour farmer les zones rentables et monter tes métiers/kamas.',
    lowCostSwap: 'Le Nomoon et le Kaliptus sont quasi gratuits via leurs quêtes respectives !',
    items: [
      { slot: 'Coiffe', dofusdbId: 8284, name: 'Coiffe du Minotot', level: 157, iconUrl: I(16151) },
      { slot: 'Cape', dofusdbId: 8280, name: 'Cape du Minotot', level: 156, iconUrl: I(17116) },
      { slot: 'Amulette', dofusdbId: 8272, name: 'Collier du Minotot', level: 158, iconUrl: I(1111) },
      { slot: 'Anneau 1', dofusdbId: 8270, name: 'Bracelet du Minotot', level: 149, iconUrl: I(9116) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Ceinture', dofusdbId: 8283, name: 'Ceinture du Minotot', level: 149, iconUrl: I(10105) },
      { slot: 'Bottes', dofusdbId: 8277, name: 'Sandales du Minotot', level: 160, iconUrl: I(11088) },
      { slot: 'Arme', dofusdbId: 8275, name: 'Sceptre du Minotot', level: 151, iconUrl: I(4067) },
      { slot: 'Bouclier', dofusdbId: 18681, name: 'Bouclier Pandawa', level: 150, iconUrl: I(82022) },
      { slot: 'Familier', dofusdbId: 6716, name: 'Nomoon', level: 20, iconUrl: I(18011) },
    ],
    dofusSlots: [
      { dofusdbId: 8072, name: 'Dofus Kaliptus', iconUrl: I(23010) },
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 16248, name: 'Chanceux majeur', iconUrl: I(151177) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-rat-blanc-100',
    name: 'Palier 100 — Rat Blanc & Choudini (Feu / Eau)',
    tagline: 'Panoplie du Rat Blanc complète pour passer le cap 100 en Intelligence / Chance',
    levelBracket: 100,
    element: 'Feu / Soin',
    budget: 'Low-Cost',
    recommendedClassIds: [9, 4, 13, 12, 11, 6, 17, 18, 21, 20],
    statsSummary: { pa: 11, pm: 5, po: 3, vit: '1 850 PV', primaryStat: '650 Agilité • +65 Do Air', crit: '22%', res: '12% All' },
    whyMeta: 'La panoplie du Rat Blanc, Gelano et le Bouclier de Choudini donnent autant d’Intelligence que de Chance.',
    lowCostSwap: 'Très rentable à craft directement avec les ressources des donjons Bonta/Brâkmar.',
    items: [
      { slot: 'Coiffe', dofusdbId: 8451, name: 'Couvre-chef du Rat Blanc', level: 105, iconUrl: I(16160) },
      { slot: 'Cape', dofusdbId: 8452, name: 'Cape du Rat Blanc', level: 102, iconUrl: I(17124) },
      { slot: 'Amulette', dofusdbId: 8453, name: 'Collier du Rat Blanc', level: 102, iconUrl: I(1116) },
      { slot: 'Anneau 1', dofusdbId: 8454, name: 'Gant du Rat Blanc', level: 101, iconUrl: I(9121) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Ceinture', dofusdbId: 8455, name: 'Ceinture du Rat Blanc', level: 102, iconUrl: I(10110) },
      { slot: 'Bottes', dofusdbId: 8456, name: 'Bottes du Rat Blanc', level: 99, iconUrl: I(11094) },
      { slot: 'Arme', dofusdbId: 8450, name: 'Rapière du Rat Blanc', level: 109, iconUrl: I(6071) },
      { slot: 'Bouclier', dofusdbId: 19084, name: 'Bouclier de Choudini', level: 90, iconUrl: I(82171) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
      { dofusdbId: 19629, name: 'Dofus Argenté', iconUrl: I(23025) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'starter-bouftou-30',
    name: 'Débutant Niv. 20–45 — Panoplie du Bouftou Complète',
    tagline: 'Le premier vrai stuff 8 PA pour débloquer Astrub, le Dofus Argenté et tes premiers donjons',
    levelBracket: 30,
    element: 'Terre / Mêlée',
    budget: 'Low-Cost',
    recommendedClassIds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 21],
    statsSummary: { pa: 8, pm: 4, po: 1, vit: '480 PV', primaryStat: '220 Force / Intel', crit: '8%', res: '5% All' },
    whyMeta: 'La Panoplie du Bouftou complète (7 pièces) donne +1 PA en bonus de panoplie dès le niveau 20 : imbattable pour nettoyer Incarnam, Astrub et le Donjon des Champs.',
    lowCostSwap: 'Dropable directement sur les Bouftous d\'Amakna ou craftable pour quelques milliers de kamas.',
    items: [
      { slot: 'Coiffe', dofusdbId: 2411, name: 'Coiffe du Bouftou', level: 20, iconUrl: I(16041) },
      { slot: 'Cape', dofusdbId: 2414, name: 'Cape Bouffante', level: 20, iconUrl: I(17044) },
      { slot: 'Amulette', dofusdbId: 2425, name: 'Amulette du Bouftou', level: 20, iconUrl: I(1048) },
      { slot: 'Anneau 1', dofusdbId: 2419, name: 'Anneau de Bouze le Clerc', level: 20, iconUrl: I(9044) },
      { slot: 'Anneau 2', dofusdbId: 103, name: 'Anneau de Sagesse', level: 9, iconUrl: I(9007) },
      { slot: 'Ceinture', dofusdbId: 2428, name: 'Ceinture du Bouftou', level: 20, iconUrl: I(10029) },
      { slot: 'Bottes', dofusdbId: 2422, name: 'Boufbottes', level: 20, iconUrl: I(11026) },
      { slot: 'Arme', dofusdbId: 2416, name: 'Marteau du Bouftou', level: 20, iconUrl: I(7023) },
      { slot: 'Bouclier', dofusdbId: 18691, name: "Bouclier Fi'Squale", level: 50, iconUrl: I(82035) },
      { slot: 'Familier', dofusdbId: 6716, name: 'Nomoon', level: 20, iconUrl: I(18011) },
    ],
    dofusSlots: [
      { dofusdbId: 19629, name: 'Dofus Argenté', iconUrl: I(23025) },
      { dofusdbId: 7113, name: 'Dofawa', iconUrl: I(23009) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },

  // ================ CATALOGUE COMPLET TOUTES TRANCHES & TOUTES CLASSES ================
  {
    id: 'starter-toady-air-30',
    name: 'Débutant Niv. 30 — Toady / Carnivore & Cape Tofu Fou (Air)',
    tagline: 'Gros DPS Agilité + 5 PM dès le niveau 30 pour speedrun Incarnam, Astrub et premiers donjons',
    levelBracket: 30,
    element: 'Air / Distance',
    budget: 'Low-Cost',
    recommendedClassIds: [9, 4, 13, 12, 11, 6, 17, 18, 20, 21, 5, 16, 15, 2],
    statsSummary: { pa: 7, pm: 5, po: 2, vit: '420 PV', primaryStat: '260 Agilité • +1 PM Cape', crit: '12%', res: '4% All' },
    whyMeta: 'Combo Toady + Bâton Carnivore + Cape du Tofu Fou : dégâts Air absurdes pour le niveau 30 avec 5 PM natifs pour kite tous les mobs.',
    lowCostSwap: 'Accessible dès les premiers kamas d’Astrub ou en pano Akwadala / Aventurier.',
    items: [
      { slot: 'Coiffe', dofusdbId: 2531, name: 'Toady', level: 30, iconUrl: I(16048) },
      { slot: 'Cape', dofusdbId: 2414, name: 'Cape du Tofu Fou', level: 36, iconUrl: I(17044) },
      { slot: 'Amulette', dofusdbId: 2425, name: 'Amulette du Bandit', level: 25, iconUrl: I(1048) },
      { slot: 'Anneau 1', dofusdbId: 2419, name: 'Anneau du Tofu', level: 30, iconUrl: I(9044) },
      { slot: 'Anneau 2', dofusdbId: 103, name: 'Anneau de Sagesse', level: 9, iconUrl: I(9007) },
      { slot: 'Ceinture', dofusdbId: 2428, name: 'Ceinture du Tofu', level: 30, iconUrl: I(10029) },
      { slot: 'Bottes', dofusdbId: 2422, name: 'Sandales Titude', level: 35, iconUrl: I(11026) },
      { slot: 'Arme', dofusdbId: 2416, name: 'Bâton Carnivore', level: 30, iconUrl: I(7023) },
      { slot: 'Bouclier', dofusdbId: 18691, name: "Bouclier Fi'Squale", level: 50, iconUrl: I(82035) },
      { slot: 'Familier', dofusdbId: 6716, name: 'Nomoon', level: 20, iconUrl: I(18011) },
    ],
    dofusSlots: [
      { dofusdbId: 19629, name: 'Dofus Argenté', iconUrl: I(23025) },
      { dofusdbId: 7113, name: 'Dofawa', iconUrl: I(23009) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-60-eau-indigo',
    name: 'Palier 60 — Blop Indigo & Gelano (Eau / Prospection 10/5)',
    tagline: 'Meilleur stuff Eau + Drop niveau 60 pour Enutrof, Féca, Pandawa, Forgelance & Bellaphone',
    levelBracket: 60,
    element: 'Eau / Retrait',
    budget: 'Low-Cost',
    recommendedClassIds: [3, 1, 12, 20, 21, 11, 15, 17, 5, 10],
    statsSummary: { pa: 10, pm: 5, po: 3, vit: '1 180 PV', primaryStat: '450 Chance • +160 PP', crit: '14%', res: '10% All' },
    whyMeta: 'Panoplie Blop Indigo + Caracoiffe + Gelano + Ares (+1 PA) : 10/5 fluide, grosse Prospection pour autofinancer la suite de ton aventure.',
    lowCostSwap: 'Le Gelano sert jusqu’au niveau 150+, investissement 100 % rentable !',
    items: [
      { slot: 'Coiffe', dofusdbId: 2531, name: 'Caracoiffe', level: 60, iconUrl: I(16048) },
      { slot: 'Cape', dofusdbId: 967, name: 'Cape Fulgurante', level: 55, iconUrl: I(17078) },
      { slot: 'Amulette', dofusdbId: 9149, name: 'Amublop Indigo', level: 50, iconUrl: I(1128) },
      { slot: 'Anneau 1', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 9122, name: 'Blopanneau Indigo', level: 50, iconUrl: I(9149) },
      { slot: 'Ceinture', dofusdbId: 968, name: 'Ceinture Blop Indigo', level: 50, iconUrl: I(10010) },
      { slot: 'Bottes', dofusdbId: 9158, name: 'Bloptes Indigo', level: 50, iconUrl: I(11117) },
      { slot: 'Arme', dofusdbId: 250, name: 'Ares', level: 72, iconUrl: I(8009) },
      { slot: 'Bouclier', dofusdbId: 18672, name: 'Bouclier du Bawbawe', level: 60, iconUrl: I(82002) },
      { slot: 'Familier', dofusdbId: 6716, name: 'Nomoon', level: 20, iconUrl: I(18011) },
    ],
    dofusSlots: [
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
      { dofusdbId: 19629, name: 'Dofus Argenté', iconUrl: I(23025) },
      { dofusdbId: 7113, name: 'Dofawa', iconUrl: I(23009) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-80-blop-royal-terre',
    name: 'Palier 80 — Blop Reinette Royal & Terrdala (Terre 10/5)',
    tagline: 'Cap niveau 80 ultra-solide pour boucler Moon (Dokoko), Cawotte et donjons 70–100',
    levelBracket: 80,
    element: 'Terre / Mêlée',
    budget: 'Low-Cost',
    recommendedClassIds: [8, 10, 4, 14, 11, 18, 12, 6, 17, 1, 15],
    statsSummary: { pa: 10, pm: 5, po: 2, vit: '1 520 PV', primaryStat: '540 Force • +45 Do Terre', crit: '18%', res: '12% All' },
    whyMeta: 'La Panoplie Blop Reinette Royale + Gelano + Ceinture Fulgurante offre Vitalité, Force et 10/5 stables pour enchaîner jusqu’à l’Ancestral 110.',
    lowCostSwap: 'Craft facile avec les ressources des donjons Blop / Terrdala.',
    items: [
      { slot: 'Coiffe', dofusdbId: 2531, name: 'Coiffe Terrdala', level: 80, iconUrl: I(16048) },
      { slot: 'Cape', dofusdbId: 967, name: 'Cape Terrdala', level: 80, iconUrl: I(17078) },
      { slot: 'Amulette', dofusdbId: 9149, name: 'Amublop Reinette Royale', level: 80, iconUrl: I(1128) },
      { slot: 'Anneau 1', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 9122, name: 'Blopanneau Reinette Royal', level: 80, iconUrl: I(9149) },
      { slot: 'Ceinture', dofusdbId: 2369, name: 'Puissante Ceinture Fulgurante', level: 80, iconUrl: I(10026) },
      { slot: 'Bottes', dofusdbId: 9158, name: 'Bloptes Reinette Royales', level: 80, iconUrl: I(11117) },
      { slot: 'Arme', dofusdbId: 250, name: 'Hache Terrdala', level: 80, iconUrl: I(8009) },
      { slot: 'Bouclier', dofusdbId: 19084, name: 'Bouclier de Choudini', level: 90, iconUrl: I(82171) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 19629, name: 'Dofus Argenté', iconUrl: I(23025) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-80-blop-royal-feu',
    name: 'Palier 80 — Blop Griotte Royal & Feudala (Feu / Soin 10/5)',
    tagline: 'Gros burst Feu/Zone & soins pour Crâ, Eniripsa, Forgelance, Huppermage, Osamodas & Bellaphone',
    levelBracket: 80,
    element: 'Feu / Soin',
    budget: 'Low-Cost',
    recommendedClassIds: [9, 7, 20, 21, 17, 16, 15, 2, 13, 1, 6, 10],
    statsSummary: { pa: 10, pm: 5, po: 4, vit: '1 480 PV', primaryStat: '535 Intel • +40 Soins', crit: '16%', res: '12% All' },
    whyMeta: 'Combo Blop Griotte Royal + Feudala + Gelano : portée confortable, gros dégâts zone et autonomie totale en solo sur l’Île de Moon.',
    lowCostSwap: 'Garde ton Gelano et passe directement sur Baguette des Limbes au niveau 105.',
    items: [
      { slot: 'Coiffe', dofusdbId: 2531, name: 'Coiffe Feudala', level: 80, iconUrl: I(16048) },
      { slot: 'Cape', dofusdbId: 967, name: 'Cape Feudala', level: 80, iconUrl: I(17078) },
      { slot: 'Amulette', dofusdbId: 9149, name: 'Amublop Griotte Royale', level: 80, iconUrl: I(1128) },
      { slot: 'Anneau 1', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 9122, name: 'Blopanneau Griotte Royal', level: 80, iconUrl: I(9149) },
      { slot: 'Ceinture', dofusdbId: 2369, name: 'Puissante Ceinture Fulgurante', level: 80, iconUrl: I(10026) },
      { slot: 'Bottes', dofusdbId: 9158, name: 'Bloptes Griottes Royales', level: 80, iconUrl: I(11117) },
      { slot: 'Arme', dofusdbId: 180, name: 'Baguette Feudala', level: 80, iconUrl: I(3007) },
      { slot: 'Bouclier', dofusdbId: 19084, name: 'Bouclier Feudala', level: 80, iconUrl: I(82171) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 19629, name: 'Dofus Argenté', iconUrl: I(23025) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-100-feu-limbes',
    name: 'Palier 105 — Baguette des Limbes & Vassale (Feu 11/6)',
    tagline: 'Le mode 11/6 mythique dès le niveau 105 grâce à la Baguette des Limbes (+1 PA / +1 PM / +1 PO)',
    levelBracket: 100,
    element: 'Feu / Soin',
    budget: 'Opti PvM',
    recommendedClassIds: [9, 7, 16, 17, 20, 21, 15, 2, 13, 1, 10, 5],
    statsSummary: { pa: 11, pm: 6, po: 5, vit: '1 900 PV', primaryStat: '680 Intel • +55 Do Feu', crit: '22%', res: '14% All' },
    whyMeta: 'La Baguette des Limbes change complètement le gameplay dès le niveau 105 : 11 PA / 6 PM sans aucun exo coûteux !',
    lowCostSwap: 'Combinée avec Remueur + Nomade, elle reste jouable jusqu’au niveau 150.',
    items: [
      { slot: 'Coiffe', dofusdbId: 11580, name: 'Casque de la Vassale', level: 105, iconUrl: I(16266) },
      { slot: 'Cape', dofusdbId: 11581, name: 'Cape d’Elya Wood', level: 105, iconUrl: I(17194) },
      { slot: 'Amulette', dofusdbId: 11583, name: 'Amulette de la Vassale', level: 105, iconUrl: I(1176) },
      { slot: 'Anneau 1', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Anneau 2', dofusdbId: 8466, name: 'Alliance de Silimelle', level: 100, iconUrl: I(9123) },
      { slot: 'Ceinture', dofusdbId: 11584, name: 'Ceinture de la Vassale', level: 105, iconUrl: I(10177) },
      { slot: 'Bottes', dofusdbId: 11582, name: 'Bottes Animales', level: 105, iconUrl: I(11167) },
      { slot: 'Arme', dofusdbId: 180, name: 'La Baguette des Limbes', level: 105, iconUrl: I(3007) },
      { slot: 'Bouclier', dofusdbId: 18674, name: 'Bouclier des Brigandins', level: 125, iconUrl: I(82009) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 19629, name: 'Dofus Argenté', iconUrl: I(23025) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-125-chene-mou-feu-terre',
    name: 'Palier 130–145 — Chêne Mou & Limbes (Terre / Feu 11/6)',
    tagline: 'Un classique indémodable pour Frigost I, Émeraude & Pourpre : 2 600 PV et double élément',
    levelBracket: 125,
    element: 'Feu / Soin',
    budget: 'Opti PvM',
    recommendedClassIds: [8, 9, 10, 6, 17, 15, 20, 21, 7, 16, 13, 1, 2],
    statsSummary: { pa: 11, pm: 6, po: 4, vit: '2 550 PV', primaryStat: '780 Intel/Force • +75 Do', crit: '26%', res: '18% All' },
    whyMeta: 'La Panoplie du Chêne Mou + Baguette des Limbes + Remueur/Nomade permet d’écraser Frigost I (Royalmouth, Mansot, Ben) et la quête du Pourpre.',
    lowCostSwap: 'Très économique à craft après un passage au Donjon du Chêne Mou.',
    items: [
      { slot: 'Coiffe', dofusdbId: 8284, name: 'Coiffe du Chêne Mou', level: 145, iconUrl: I(16151) },
      { slot: 'Cape', dofusdbId: 8280, name: 'Cape du Chêne Mou', level: 145, iconUrl: I(17116) },
      { slot: 'Amulette', dofusdbId: 8272, name: 'Collier du Chêne Mou', level: 142, iconUrl: I(1111) },
      { slot: 'Anneau 1', dofusdbId: 8270, name: 'Anneau du Chêne Mou', level: 138, iconUrl: I(9116) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Ceinture', dofusdbId: 8283, name: 'String Automnal du Chêne Mou', level: 141, iconUrl: I(10105) },
      { slot: 'Bottes', dofusdbId: 8277, name: 'Tongs du Dimanche du Chêne Mou', level: 136, iconUrl: I(11088) },
      { slot: 'Arme', dofusdbId: 180, name: 'La Baguette des Limbes', level: 105, iconUrl: I(3007) },
      { slot: 'Bouclier', dofusdbId: 18689, name: 'Ftalmo', level: 90, iconUrl: I(82005) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-150-meulou-terre',
    name: 'Palier 150 — Meulou Complet & Ftalmo (Terre Pur 11/6)',
    tagline: 'Burst Terre massif pour Iop, Sadida, Sram, Zobal, Sacrieur, Ouginak & Ecaflip',
    levelBracket: 150,
    element: 'Terre / Mêlée',
    budget: 'Opti PvM',
    recommendedClassIds: [8, 10, 4, 14, 11, 18, 6, 12, 17, 1, 15, 20],
    statsSummary: { pa: 11, pm: 6, po: 3, vit: '2 850 PV', primaryStat: '920 Force • +95 Do Terre', crit: '34%', res: '20% All' },
    whyMeta: 'Panoplie du Meulou + Gelano PA/PM + Remueur/Nomade : un pic de puissance phénoménal au niveau 143–165 en mêlée et mi-distance.',
    lowCostSwap: 'Utilise la Panoplie du Meulou avec Pourpre + Émeraude sans aucun exo cher.',
    items: [
      { slot: 'Coiffe', dofusdbId: 8463, name: 'Coiffe du Meulou', level: 143, iconUrl: I(16174) },
      { slot: 'Cape', dofusdbId: 8464, name: 'Cape du Meulou', level: 143, iconUrl: I(17126) },
      { slot: 'Amulette', dofusdbId: 8465, name: 'Amulette du Meulou', level: 142, iconUrl: I(1118) },
      { slot: 'Anneau 1', dofusdbId: 8466, name: 'Anneau du Meulou', level: 135, iconUrl: I(9123) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Ceinture', dofusdbId: 11584, name: 'Ceinture du Meulou', level: 140, iconUrl: I(10177) },
      { slot: 'Bottes', dofusdbId: 11582, name: 'Bottes du Meulou', level: 138, iconUrl: I(11167) },
      { slot: 'Arme', dofusdbId: 8450, name: 'Épée Nice / Hache Zoth', level: 145, iconUrl: I(6071) },
      { slot: 'Bouclier', dofusdbId: 18689, name: 'Ftalmo', level: 90, iconUrl: I(82005) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-150-cantile-air',
    name: 'Palier 155 — Cantile & Phossile (Air / Mobilité 11/6)',
    tagline: 'Ultra-agile et nerveux : 11/6, gros Tacle/Fuite et DPS Air pour Sram, Roublard, Crâ, Sacrieur & Panda',
    levelBracket: 150,
    element: 'Air / Distance',
    budget: 'Opti PvM',
    recommendedClassIds: [4, 13, 9, 11, 12, 18, 6, 17, 21, 20, 5, 16, 2],
    statsSummary: { pa: 11, pm: 6, po: 4, vit: '2 800 PV', primaryStat: '900 Agilité • +90 Do Air', crit: '38%', res: '20% All' },
    whyMeta: 'Combo Cantile + Bottes Harry / Phossile : excellente Agilité, critiques réguliers et mobilité de rêve pour soloter Frigost II.',
    lowCostSwap: 'Utilise Remueur + Nomade + Gelano pour rester à petit budget.',
    items: [
      { slot: 'Coiffe', dofusdbId: 8451, name: 'Coiffe de Cantile', level: 158, iconUrl: I(16160) },
      { slot: 'Cape', dofusdbId: 8452, name: 'Cape de Cantile', level: 156, iconUrl: I(17124) },
      { slot: 'Amulette', dofusdbId: 8453, name: 'Amulette de Cantile', level: 154, iconUrl: I(1116) },
      { slot: 'Anneau 1', dofusdbId: 8454, name: 'Anneau de Cantile', level: 152, iconUrl: I(9121) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Ceinture', dofusdbId: 8455, name: 'Ceinture Sula / Frigostine', level: 155, iconUrl: I(10110) },
      { slot: 'Bottes', dofusdbId: 8456, name: 'Bottes Harry', level: 150, iconUrl: I(11094) },
      { slot: 'Arme', dofusdbId: 8450, name: 'Dagues Lassay', level: 150, iconUrl: I(6071) },
      { slot: 'Bouclier', dofusdbId: 18681, name: 'Bouclier Pandawa', level: 150, iconUrl: I(82022) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-165-obsidiantre-feu',
    name: 'Palier 165 — Obsidiantre & Limbes (Feu / Puissance 11/6)',
    tagline: 'Grosse Vitalité (3 400 PV) et dégâts Feu/Puissance pour enchaîner Frigost II & Dofus Turquoise',
    levelBracket: 165,
    element: 'Feu / Soin',
    budget: 'Opti PvM',
    recommendedClassIds: [9, 7, 16, 17, 20, 21, 15, 13, 1, 2, 10, 6],
    statsSummary: { pa: 11, pm: 6, po: 5, vit: '3 350 PV', primaryStat: '980 Intel • +110 Do Feu', crit: '40%', res: '24% All' },
    whyMeta: 'La Panoplie de l’Obsidiantre combinée à la Baguette des Limbes reste le roi qualité/prix du palier 165–185.',
    lowCostSwap: 'Très accessible via les ressources du Donjon Obsidiantre.',
    items: [
      { slot: 'Coiffe', dofusdbId: 11707, name: 'Coiffe de l’Obsidiantre', level: 165, iconUrl: I(16284) },
      { slot: 'Cape', dofusdbId: 11708, name: 'Cape de l’Obsidiantre', level: 165, iconUrl: I(17211) },
      { slot: 'Amulette', dofusdbId: 11583, name: 'Amulette de l’Obsidiantre', level: 163, iconUrl: I(1176) },
      { slot: 'Anneau 1', dofusdbId: 8270, name: 'Anneau de l’Obsidiantre', level: 162, iconUrl: I(9116) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Ceinture', dofusdbId: 11584, name: 'Ceinture de l’Obsidiantre', level: 164, iconUrl: I(10177) },
      { slot: 'Bottes', dofusdbId: 11582, name: 'Bottes de l’Obsidiantre', level: 161, iconUrl: I(11167) },
      { slot: 'Arme', dofusdbId: 180, name: 'La Baguette des Limbes', level: 105, iconUrl: I(3007) },
      { slot: 'Bouclier', dofusdbId: 18689, name: 'Ftalmo', level: 90, iconUrl: I(82005) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-180-tengu-feu-eau',
    name: 'Palier 180 — Tengu Givrefoux & Korriandre (Feu / Eau 11/6)',
    tagline: 'Bi-élément Feu/Eau ultra-polyvalent pour passer le cap 180 → 200 (Donjons Frigost II & Pandala)',
    levelBracket: 180,
    element: 'Feu / Soin',
    budget: 'Opti PvM',
    recommendedClassIds: [9, 7, 17, 15, 16, 20, 21, 1, 3, 10, 2, 6, 5],
    statsSummary: { pa: 11, pm: 6, po: 5, vit: '3 750 PV', primaryStat: '1 050 Intel/Chance', crit: '48%', res: '26% All' },
    whyMeta: 'Tengu Givrefoux + pièces Korriandre : énorme souplesse élémentaire, grosse portée et soins confortables pour préparer le passage niveau 200.',
    lowCostSwap: 'Parfait en transition avant Torkélonia / Séculaire au niveau 200.',
    items: [
      { slot: 'Coiffe', dofusdbId: 11707, name: 'Coiffe de Tengu Givrefoux', level: 175, iconUrl: I(16284) },
      { slot: 'Cape', dofusdbId: 11708, name: 'Cape de Tengu Givrefoux', level: 177, iconUrl: I(17211) },
      { slot: 'Amulette', dofusdbId: 13121, name: 'Amulette de Tengu Givrefoux', level: 178, iconUrl: I(1219) },
      { slot: 'Anneau 1', dofusdbId: 14092, name: 'Anneau de Korriandre', level: 182, iconUrl: I(9272) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Ceinture', dofusdbId: 13122, name: 'Ceinture de Korriandre', level: 181, iconUrl: I(10226) },
      { slot: 'Bottes', dofusdbId: 13643, name: 'Bottes de Tengu Givrefoux', level: 176, iconUrl: I(11229) },
      { slot: 'Arme', dofusdbId: 180, name: 'La Baguette des Limbes', level: 105, iconUrl: I(3007) },
      { slot: 'Bouclier', dofusdbId: 18715, name: 'Bouclier du Stalak', level: 200, iconUrl: I(82156) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-180-fuji-terre-air',
    name: 'Palier 180 — Fuji Givrefoux & Bworker (Terre / Air 11/6)',
    tagline: 'Combo mêlée/mi-distance explosif pour Iop, Sram, Sacrieur, Zobal, Ouginak, Ecaflip & Panda',
    levelBracket: 180,
    element: 'Terre / Mêlée',
    budget: 'Opti PvM',
    recommendedClassIds: [8, 4, 11, 14, 18, 6, 12, 10, 13, 20, 21],
    statsSummary: { pa: 11, pm: 6, po: 3, vit: '3 850 PV', primaryStat: '1 080 Force/Agi • +115 Do', crit: '46%', res: '26% All' },
    whyMeta: 'Fuji Givrefoux donne PA, PM, Force et Agilité en un seul bloc — parfait pour soloter tous les combats de quêtes 180–199.',
    lowCostSwap: 'Très rentable jusqu’au passage direct sur Volkorne / Padgref niveau 200.',
    items: [
      { slot: 'Coiffe', dofusdbId: 13641, name: 'Coiffe de Fuji Givrefoux', level: 186, iconUrl: I(16349) },
      { slot: 'Cape', dofusdbId: 11708, name: 'Cape de Fuji Givrefoux', level: 185, iconUrl: I(17211) },
      { slot: 'Amulette', dofusdbId: 13121, name: 'Amulette du Bworker', level: 184, iconUrl: I(1219) },
      { slot: 'Anneau 1', dofusdbId: 13642, name: 'Anneau de Fuji Givrefoux', level: 183, iconUrl: I(9255) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Ceinture', dofusdbId: 13122, name: 'Ceinture du Brouce / Bworker', level: 185, iconUrl: I(10226) },
      { slot: 'Bottes', dofusdbId: 13643, name: 'Bottes de Fuji Givrefoux', level: 184, iconUrl: I(11229) },
      { slot: 'Arme', dofusdbId: 15781, name: 'Épée Kari / Dagues Hirr', level: 185, iconUrl: I(7733) },
      { slot: 'Bouclier', dofusdbId: 18715, name: 'Bouclier du Stalak', level: 200, iconUrl: I(82156) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-199-danathor-eau',
    name: 'Palier 199 — Danathor & Glourséleste (Eau / Retrait 11/6)',
    tagline: 'Build 199 ultra-rentable sans items 200 chers : 4 100 PV, 1 180 Chance & 30% Résistances',
    levelBracket: 199,
    element: 'Eau / Retrait',
    budget: 'Opti PvM',
    recommendedClassIds: [3, 1, 12, 20, 21, 10, 15, 5, 11, 17, 9],
    statsSummary: { pa: 11, pm: 6, po: 5, vit: '4 100 PV', primaryStat: '1 180 Chance • +120 Do Eau', crit: '55%', res: '30% All' },
    whyMeta: 'La Panoplie de Danathor est équipable dès le niveau 196 : elle te permet de faire quasiment tous les donjons 200 sans payer le prix d’un stuff 200 complet.',
    lowCostSwap: 'Se combine à merveille avec Remueur + Nomade + Pourpre + Émeraude.',
    items: [
      { slot: 'Coiffe', dofusdbId: 13120, name: 'Coiffe de Danathor', level: 196, iconUrl: I(16330) },
      { slot: 'Cape', dofusdbId: 11708, name: 'Cape du Glourséleste', level: 197, iconUrl: I(17211) },
      { slot: 'Amulette', dofusdbId: 13121, name: 'Amulette de Danathor', level: 194, iconUrl: I(1219) },
      { slot: 'Anneau 1', dofusdbId: 13642, name: 'Anneau du Glourséleste', level: 195, iconUrl: I(9255) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Ceinture', dofusdbId: 13122, name: 'Ceinture de Danathor', level: 188, iconUrl: I(10226) },
      { slot: 'Bottes', dofusdbId: 13643, name: 'Bottes du Glourséleste', level: 196, iconUrl: I(11229) },
      { slot: 'Arme', dofusdbId: 18012, name: 'Bâton Brageut / Pelle Shattkitou', level: 196, iconUrl: I(2084) },
      { slot: 'Bouclier', dofusdbId: 30690, name: "L'Écu de Danathor", level: 195, iconUrl: I(82517) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 739, name: 'Dofus Turquoise', iconUrl: I(23003) },
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 16248, name: 'Chanceux majeur', iconUrl: I(151177) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
  {
    id: 'leveling-199-tank-panda-feca',
    name: 'Palier 199 — Tank / Tacle PvM Accessible (4 800 PV / 40% Rés)',
    tagline: 'Pour placer et tanker les donjons 200 (Panda, Féca, Sacrieur, Zobal, Ouginak) sans budget Servitude',
    levelBracket: 199,
    element: 'Tank / Placement',
    budget: 'Low-Cost',
    recommendedClassIds: [12, 1, 11, 14, 18, 20, 21],
    statsSummary: { pa: 11, pm: 5, po: 2, vit: '4 850 PV', primaryStat: '155 Tacle • 40% Rés', crit: '15%', res: '40% All' },
    whyMeta: 'Combine des pièces Tank 195–199 très accessibles pour offrir à ton Pandawa ou Féca un tacle infranchissable et une survie royale en donjon 200.',
    lowCostSwap: 'Émeraude + Dokoko + Remueur suffisent largement pour commencer.',
    items: [
      { slot: 'Coiffe', dofusdbId: 13120, name: 'Coiffe de Missiz Frizz / Glours', level: 198, iconUrl: I(16330) },
      { slot: 'Cape', dofusdbId: 17583, name: 'Cape du Valet Veinard', level: 199, iconUrl: I(17363) },
      { slot: 'Amulette', dofusdbId: 13121, name: 'Amulette de Nileza', level: 198, iconUrl: I(1219) },
      { slot: 'Anneau 1', dofusdbId: 13642, name: 'Alliance Gloursonne', level: 198, iconUrl: I(9255) },
      { slot: 'Anneau 2', dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' },
      { slot: 'Ceinture', dofusdbId: 13122, name: 'Ceinture de Klime', level: 198, iconUrl: I(10226) },
      { slot: 'Bottes', dofusdbId: 13643, name: 'Bottes de Missiz Frizz', level: 198, iconUrl: I(11229) },
      { slot: 'Arme', dofusdbId: 15781, name: 'Bâton Brageut / Marteau Possédé', level: 196, iconUrl: I(7733) },
      { slot: 'Bouclier', dofusdbId: 18715, name: 'Bouclier du Stalak', level: 200, iconUrl: I(82156) },
      { slot: 'Familier', dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) },
    ],
    dofusSlots: [
      { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
      { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
      { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
      { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
      { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
      { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
    ],
    dofusbookSearchUrl: 'https://www.dofusbook.net/fr/membre/equipements',
  },
];

export interface ClassStuffProfile {
  classId: number;
  bestLeveling: string;
  bestEndgame: string;
  advice: string;
}

// Masqués : des noms d'objets ne correspondent pas à leur identifiant DofusDB (vérifié le 24/12/2026),
// et plusieurs objets annoncés n'existent pas. À réactiver seulement une fois revus.
const UNVERIFIED_STUFF_IDS = new Set([
  'starter-toady-air-30', 'leveling-60-eau-indigo', 'leveling-80-blop-royal-terre', 'leveling-80-blop-royal-feu',
  'leveling-100-feu-limbes', 'leveling-125-chene-mou-feu-terre', 'leveling-150-meulou-terre', 'leveling-150-cantile-air',
  'leveling-165-obsidiantre-feu', 'leveling-180-tengu-feu-eau', 'leveling-180-fuji-terre-air',
  'leveling-199-danathor-eau', 'leveling-199-tank-panda-feca',
]);
// Les chiffres écrits dans les textes (« 12/6 », « 45% Rés », « 4 700 PV ») contredisent souvent
// les stats calculées : on les retire de l'affichage.
const CLAIM = /\d+\s*\/\s*\d+|\d\s*(PA|PM|PO)\b|\d\s*%|\d\+?\s*(PV|Agilité|Force|Intel)/i;

export const META_STUFFS: MetaStuff[] = ALL_STUFFS.filter((s) => !UNVERIFIED_STUFF_IDS.has(s.id)).map((s) => ({
  ...s,
  name: s.name.replace(/\s*\([^)]*\)/g, (part) => (CLAIM.test(part) ? '' : part)),
  tagline: CLAIM.test(s.tagline) ? '' : s.tagline,
  whyMeta: CLAIM.test(s.whyMeta) ? '' : s.whyMeta,
}));

/** Niveau réel nécessaire pour porter tout l'équipement. */
export function requiredLevel(stuff: MetaStuff): number {
  return Math.max(...stuff.items.map((i) => i.level));
}

export const CLASS_STUFF_PROFILES: Record<number, ClassStuffProfile> = {
  1: { classId: 1, bestLeveling: 'Eau / Feu', bestEndgame: 'Eau Retrait / Multi Crit', advice: 'Féca brille en Eau Distance pour soloter en sécurité, ou en Multi Do Crit / Tank en Donjons 200.' },
  2: { classId: 2, bestLeveling: 'Feu / Air', bestEndgame: 'Feu Soin / Air Mobilité', advice: 'Privilégie les stats pures & Invocations : Feu pour soigner en team, Air pour kite en solo.' },
  3: { classId: 3, bestLeveling: 'Eau / PP', bestEndgame: 'Retrait PM / Eau Crit', advice: 'Eau/Prospection pour financer ton aventure en leveling, puis Retrait PM ou Multi Crit au 200.' },
  4: { classId: 4, bestLeveling: 'Air / Terre', bestEndgame: 'Terre Réseau / Air Poison / Multi', advice: 'Air en leveling pour la fuite et les poisons, Terre ou Multi Do Crit Mêlée au 200 pour OS les boss.' },
  5: { classId: 5, bestLeveling: 'Air / Eau', bestEndgame: 'Multi Do Crit / Eau Retrait', advice: 'Maximise PA/PM et Fuite pour enchaîner les téléfrags ; Multi Do Crit excelle en PvM 200.' },
  6: { classId: 6, bestLeveling: 'Terre / Air', bestEndgame: 'Multi Do Crit / Feu Soin', advice: 'Classe ultra-polyvalente : Terre/Air très simple en leveling, Multi Do Crit redoutable au 200.' },
  7: { classId: 7, bestLeveling: 'Feu / Eau', bestEndgame: 'Feu Soin-Crit / Multi', advice: 'Feu Soin-Crit avec bonne PO pour cumuler gros dégâts de zone et maintien de toute l’équipe.' },
  8: { classId: 8, bestLeveling: 'Terre / Air', bestEndgame: 'Multi Do Crit Mêlée / Terre Pur', advice: 'Terre/Mêlée jusqu’au 180 (Meulou/Fuji), puis Multi Do Crit Égarés ou Terre Pur en endgame.' },
  9: { classId: 9, bestLeveling: 'Feu / Air', bestEndgame: 'Multi Do Crit Distance', advice: 'Feu (Limbes) ou Air dès le niv. 100, puis Padgref/Strigide/Arc Chalœil (le roi du farm PvM 200).' },
  10: { classId: 10, bestLeveling: 'Terre / Feu', bestEndgame: 'Retrait PM / Terre-Eau', advice: 'Infection + gros dégâts zone : Terre/Feu en leveling puis Retrait PM ou Multi au 200.' },
  11: { classId: 11, bestLeveling: 'Air / Eau', bestEndgame: 'Tank Mêlée / Multi Do Crit', advice: 'Vol de vie colossal : Air ou Eau en solo, Tank/Mêlée ou Multi Égarés pour clean les Songes 200.' },
  12: { classId: 12, bestLeveling: 'Eau / Air', bestEndgame: 'Tank Placement / Air Distance', advice: 'Eau ou Air pour XP vite en solo, et un stuff Tank Tacle au 199/200 indispensable en Donjons 200.' },
  13: { classId: 13, bestLeveling: 'Air / Feu', bestEndgame: 'Feu / Air / Multi Bombes', advice: 'Air pour la mobilité en leveling, Feu ou Multi Do Crit au 200 pour des murs de bombes dévastateurs.' },
  14: { classId: 14, bestLeveling: 'Terre / Air', bestEndgame: 'Multi Do Crit Mêlée / Tank', advice: 'Boucliers + mêlée : Terre (Meulou/Fuji) puis Volkorne/Égarés ou Tank/PvP au niveau 200.' },
  15: { classId: 15, bestLeveling: 'Feu / Eau', bestEndgame: 'Multi Do Crit / Feu Soin', advice: 'Tourelles + flexibilité : Feu/Soin en solo ou Multi Do Crit Distance pour DPS + soutien.' },
  16: { classId: 16, bestLeveling: 'Feu / Air', bestEndgame: 'Multi Do Crit / Feu Pur', advice: 'Feu (Baguette des Limbes 105) très confortable à travers portails, puis Multi Do Crit au 200.' },
  17: { classId: 17, bestLeveling: 'Feu / Air / Multi', bestEndgame: 'Multi Do Crit Distance', advice: 'L’Huppermage exploite parfaitement le Multi Do Crit dès le 180/200 grâce à ses combinaisons élémentaires.' },
  18: { classId: 18, bestLeveling: 'Eau / Terre / Air', bestEndgame: 'Multi Mêlée / Eau Tank', advice: 'Très fort en solo grâce à la proie et aux boucliers : Terre/Air en leveling, Mêlée/Tank au 200.' },
  20: { classId: 20, bestLeveling: 'Feu / Eau', bestEndgame: 'Multi Do Crit / Feu Zone', advice: 'Énormes zones dès le bas niveau en Feu ou Eau, puis Multi Do Crit ou Feu Zone en endgame.' },
  21: { classId: 21, bestLeveling: 'Feu / Eau / Air', bestEndgame: 'Feu Soin-Crit / Eau Bellaura Mêlée', advice: 'La Bellaphone (3.8) excelle en Feu Soin-Crit (Torkélonia/Hasard) ou en Eau Bellaura Mêlée (Corruption/Danathor).' },
};

// Real Budget / Low-Cost Item & Trophy Replacements (verified DofusDB IDs & icons)
export const LOW_COST_ITEM_SWAPS: Record<number, Omit<StuffItem, 'slot'>> = {
  20362: { dofusdbId: 17583, name: 'Cape du Valet Veinard', level: 200, iconUrl: I(17363) }, // Noblesse de Jahash -> Valet Veinard
  22191: { dofusdbId: 18715, name: 'Bouclier du Stalak', level: 200, iconUrl: I(82156) }, // Forteresse de Guerre -> Stalak
  18700: { dofusdbId: 18689, name: 'Ftalmo', level: 90, iconUrl: I(82005) }, // Quatre-feuilles -> Ftalmo
  13673: { dofusdbId: 13182, name: 'Kramkram', level: 60, iconUrl: I(121002) }, // Kokulte -> Kramkram
  21235: { dofusdbId: 11707, name: 'Coiffe de Tengu Givrefoux', level: 175, iconUrl: I(16284) }, // Corne de Torkélonia -> Tengu
  21230: { dofusdbId: 11708, name: 'Cape de Tengu Givrefoux', level: 177, iconUrl: I(17211) }, // Carapace de Torkélonia -> Tengu
  17681: { dofusdbId: 18012, name: 'Arc de Koutoulou', level: 200, iconUrl: I(2084) }, // Arc du Chalœil -> Arc de Koutoulou
  14092: { dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' }, // Anneau Cycloïde exo PM -> Gelano PA
  19985: { dofusdbId: 2469, name: 'Gelano', level: 60, iconUrl: I(9047), exo: 'PA' }, // Anneau Volkorne -> Gelano PA
};

export const LOW_COST_DOFUS_FALLBACKS: DofusSlotItem[] = [
  { dofusdbId: 16333, name: 'Remueur', iconUrl: I(151254) },
  { dofusdbId: 16335, name: 'Nomade', iconUrl: I(151257) },
  { dofusdbId: 694, name: 'Dofus Pourpre', iconUrl: I(23001) },
  { dofusdbId: 737, name: 'Dofus Émeraude', iconUrl: I(23002) },
  { dofusdbId: 17078, name: 'Dokoko', iconUrl: I(23022) },
  { dofusdbId: 972, name: 'Dofus Cawotte', iconUrl: I(23006) },
];

const EXPENSIVE_DOFUS_IDS = new Set([7754, 6980, 7115, 7114, 18043, 29134, 7043]);

export interface LowCostVariantResult {
  items: StuffItem[];
  dofusSlots: DofusSlotItem[];
  swappedSlots: Set<EquipmentSlot>;
  swappedDofusCount: number;
}

export function buildLowCostVariant(stuff: MetaStuff): LowCostVariantResult {
  const swappedSlots = new Set<EquipmentSlot>();
  const items: StuffItem[] = stuff.items.map((it) => {
    const replacement = LOW_COST_ITEM_SWAPS[it.dofusdbId];
    if (replacement) {
      swappedSlots.add(it.slot);
      return { ...replacement, slot: it.slot };
    }
    // In Low-Cost mode, drop expensive Forgemagie exos (except Gelano PA)
    if (it.exo && it.dofusdbId !== 2469) {
      swappedSlots.add(it.slot);
      return { ...it, exo: undefined };
    }
    return { ...it };
  });

  const usedDofus = new Set<number>();
  let fallbackIdx = 0;
  let swappedDofusCount = 0;

  const dofusSlots: DofusSlotItem[] = stuff.dofusSlots.map((d) => {
    if (!EXPENSIVE_DOFUS_IDS.has(d.dofusdbId)) {
      usedDofus.add(d.dofusdbId);
      return d;
    }
    while (fallbackIdx < LOW_COST_DOFUS_FALLBACKS.length && usedDofus.has(LOW_COST_DOFUS_FALLBACKS[fallbackIdx].dofusdbId)) {
      fallbackIdx++;
    }
    const sub = LOW_COST_DOFUS_FALLBACKS[fallbackIdx];
    if (sub) {
      usedDofus.add(sub.dofusdbId);
      fallbackIdx++;
      swappedDofusCount++;
      return sub;
    }
    return d;
  });

  return { items, dofusSlots, swappedSlots, swappedDofusCount };
}
