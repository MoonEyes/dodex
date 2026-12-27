// Official Dofus 3 assets from DofusDB + official in-game characteristic icons
const STAT_BASE = './media/icons/characteristics';

export const DOFUS_UI_ICONS = {
  dodexLogo: './dodex-icon.png',
  guidesDofus: './media/icons/items/23004.png', // Dofus Vulbis
  questsScroll: './media/icons/items/13025.png', // Parchemin Doré (Quêtes)
  dungeonKey: './media/icons/items/84751.png', // Clef Donjon officielle
  bossCrown: './media/icons/monsters/479.png', // Crocabulia / Boss
  equipmentShield: './media/icons/items/82255.png', // Forteresse de Guerre
  equipmentHat: './media/icons/items/16349.png', // Coiffe de Padgref
  oracleMagic: './media/icons/items/23020.png', // Dofus des Veilleurs (Oracle IA)
  zaapPortal: './media/icons/items/23023.png', // Dofus Abyssal / Portail
  trophyGold: './media/icons/items/151254.png', // Remueur (Trophée)
  kamasBag: './media/icons/items/1235.png', // Amulette Strigide
  treasureChest: './media/icons/items/24056.png', // Coffre au trésor
  treasureCompass: './media/icons/items/126014.png', // Boussole de Mériana
  roseDesSables: './media/icons/items/50720.png', // Rose des sables
  dofusOcre: './media/icons/items/23012.png', // Dofus Ocre (Éternelle Moisson)
  doplon: './media/icons/items/148008.png', // Doplon / Aviton officiel (Avis de Recherche)
  songesInfinis: './media/icons/items/148013.png', // Pièce Onirique officielle (Songes Infinis)
  refletOnirique: './media/icons/items/164149.png', // Reflet Onirique officiel (Songes Infinis)
  runeGaPa: './media/icons/items/78055.png', // Rune Ga Pa officielle (Forgemagie & Brisage)
  poutchIngball: './media/icons/monsters/278.png', // Poutch Ingball officiel (Simulateur DPS)
  hdvBourse: './media/icons/items/24243.png', // Bourse de Kamas officielle (Panier HDV & Craft)
  orichor: './media/icons/items/15883.png', // Orichor officiel (Portails Dimensionnels)
  dimEnutrosor: './media/icons/items/148021.png', // Orichor Enrichi d'Enutrosor
  dimSrambad: './media/icons/items/148022.png', // Orichor Enrichi de Srambad
  dimXelorium: './media/icons/items/148023.png', // Orichor Enrichi du Xélorium
  dimEcaflipus: './media/icons/items/148020.png', // Orichor Enrichi d'Écaflipus
  beginnerManual: './media/icons/items/25010.png', // Manuel du débutant officiel
  adventurerHat: './media/icons/items/16044.png', // Chapeau de l'Aventurier officiel
  dofusEmeraude: './media/icons/items/23002.png',
  dofusPourpre: './media/icons/items/23001.png',
  dofusTurquoise: './media/icons/items/23003.png',
  dofusIvoire: './media/icons/items/23011.png',
  dofusEbene: './media/icons/items/23007.png',
  dofusGlaces: './media/icons/items/23005.png',
  dofusDomakuro: './media/icons/items/23008.png',
  dofusCawotte: './media/icons/items/23006.png',
  dofusDokoko: './media/icons/items/23022.png',
  dofusArgente: './media/icons/items/23025.png',
  dofusSylvestre: './media/icons/items/23036.png',
  dofusCauchemar: './media/icons/items/23034.png',
};

import type { QuestActionKind } from '../types/dofus';

export function getOfficialActionIcon(kind?: QuestActionKind): string {
  switch (kind) {
    case 'fight':
      return DOFUS_STAT_ICONS.damage;
    case 'dungeon':
      return DOFUS_UI_ICONS.dungeonKey;
    case 'bring_item':
      return DOFUS_UI_ICONS.hdvBourse;
    case 'craft':
      return DOFUS_UI_ICONS.runeGaPa;
    case 'travel':
    case 'discover':
      return DOFUS_UI_ICONS.treasureCompass;
    case 'escort':
      return DOFUS_UI_ICONS.equipmentShield;
    case 'interact':
      return DOFUS_UI_ICONS.trophyGold;
    case 'talk':
    default:
      return DOFUS_UI_ICONS.questsScroll;
  }
}

export function getOfficialQuestCategoryIcon(name?: string): string {
  const low = (name || '').toLowerCase();
  if (low.includes('vulbis') || low.includes('écaille') || low.includes('ecaille') || low.includes('crocuz')) return DOFUS_UI_ICONS.guidesDofus;
  if (low.includes('frigost') || low.includes('glace')) return DOFUS_UI_ICONS.dofusGlaces;
  if (low.includes('pandala') || low.includes('domakuro') || low.includes('dorigami')) return DOFUS_UI_ICONS.dofusDomakuro;
  if (low.includes('astrub') || low.includes('argent')) return DOFUS_UI_ICONS.dofusArgente;
  if (low.includes('incarnam') || low.includes('débutant') || low.includes('debutant')) return DOFUS_UI_ICONS.beginnerManual;
  if (low.includes('wabbit') || low.includes('cawotte')) return DOFUS_UI_ICONS.dofusCawotte;
  if (low.includes('moon') || low.includes('dokoko')) return DOFUS_UI_ICONS.dofusDokoko;
  if (low.includes('ocre') || low.includes('moisson') || low.includes('otoma')) return DOFUS_UI_ICONS.dofusOcre;
  if (low.includes('émeraude') || low.includes('emeraude') || low.includes('cania')) return DOFUS_UI_ICONS.dofusEmeraude;
  if (low.includes('pourpre') || low.includes('minotoror')) return DOFUS_UI_ICONS.dofusPourpre;
  if (low.includes('turquoise')) return DOFUS_UI_ICONS.dofusTurquoise;
  if (low.includes('ivoire') || low.includes('alignement') || low.includes('bonta') || low.includes('brâkmar') || low.includes('brakmar')) return DOFUS_UI_ICONS.dofusIvoire;
  if (low.includes('ébène') || low.includes('ebene')) return DOFUS_UI_ICONS.dofusEbene;
  if (low.includes('abyss') || low.includes('sufokia')) return DOFUS_UI_ICONS.zaapPortal;
  if (low.includes('enutrosor')) return DOFUS_UI_ICONS.dimEnutrosor;
  if (low.includes('srambad')) return DOFUS_UI_ICONS.dimSrambad;
  if (low.includes('xélorium') || low.includes('xelorium') || low.includes('veilleur')) return DOFUS_UI_ICONS.dimXelorium;
  if (low.includes('écaflipus') || low.includes('ecaflipus')) return DOFUS_UI_ICONS.dimEcaflipus;
  if (low.includes('dimension')) return DOFUS_UI_ICONS.orichor;
  if (low.includes('sylvestre') || low.includes('foret') || low.includes('forêt')) return DOFUS_UI_ICONS.dofusSylvestre;
  if (low.includes('cauchemar') || low.includes('songe')) return DOFUS_UI_ICONS.dofusCauchemar;
  if (low.includes('donjon') || low.includes('tour du monde')) return DOFUS_UI_ICONS.dungeonKey;
  if (low.includes('avis') || low.includes('recherch')) return DOFUS_UI_ICONS.doplon;
  if (low.includes('saharach') || low.includes('désert') || low.includes('desert')) return DOFUS_UI_ICONS.roseDesSables;
  return DOFUS_UI_ICONS.questsScroll;
}

// 100% Official In-Game Dofus Stat Icons (verified HTTP 200 on DofusDB)
export const DOFUS_STAT_ICONS = {
  pa: `${STAT_BASE}/tx_actionPoints.png`,
  pm: `${STAT_BASE}/tx_movementPoints.png`,
  po: `${STAT_BASE}/tx_range.png`,
  crit: `${STAT_BASE}/tx_crit.png`,
  vitality: `${STAT_BASE}/tx_vitality.png`,
  power: `${STAT_BASE}/tx_damagesPercent.png`,
  strength: `${STAT_BASE}/tx_strength.png`,
  intelligence: `${STAT_BASE}/tx_intelligence.png`,
  chance: `${STAT_BASE}/tx_chance.png`,
  agility: `${STAT_BASE}/tx_agility.png`,
  neutral: `${STAT_BASE}/tx_neutral.png`,
  wisdom: `${STAT_BASE}/tx_wisdom.png`,
  prospecting: `${STAT_BASE}/tx_prospecting.png`,
  heal: `${STAT_BASE}/tx_heal.png`,
  damage: `${STAT_BASE}/tx_damage.png`,
  critDamage: `${STAT_BASE}/tx_criticalDamage.png`,
  tackle: `${STAT_BASE}/tx_tackle.png`,
  escape: `${STAT_BASE}/tx_escape.png`,
  initiative: `${STAT_BASE}/tx_initiative.png`,
  dodgeAP: `${STAT_BASE}/tx_dodgeAP.png`,
  dodgeMP: `${STAT_BASE}/tx_dodgeMP.png`,
  resNeutral: `${STAT_BASE}/tx_res_neutral.png`,
  resEarth: `${STAT_BASE}/tx_res_earth.png`,
  resFire: `${STAT_BASE}/tx_res_fire.png`,
  resWater: `${STAT_BASE}/tx_res_water.png`,
  resAir: `${STAT_BASE}/tx_res_air.png`,
};
