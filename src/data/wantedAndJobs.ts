import facts from './wantedFacts.json';

/** Avis de recherche du jeu, tirés de DofusDB (`npm run build:wanted`). */
export interface WantedMonster {
  id: string;
  questId: number;
  name: string;
  level: number;
  region: string;
  subarea: string;
  /** Milieu de la zone ; absent quand elle n'est pas sur la carte du monde. */
  spawnCoord?: { x: number; y: number };
  /** Milice où enfermer la cible ; absente quand DofusDB ne la donne pas. */
  questCoord?: { x: number; y: number };
  rewards: { name: string; count: number }[];
}

export interface JobStep {
  range: string;
  action: string;
  spot: string;
  coord?: { x: number; y: number };
  tip: string;
}

export interface DofusJobGuide {
  id: string;
  name: string;
  kind: 'Récolte' | 'Artisanat';
  accent: string;
  profitability: 'Très élevée' | 'Élevée' | 'Moyenne';
  summary: string;
  steps: JobStep[];
}

export const WANTED_MONSTERS: WantedMonster[] = facts;

/** « 5 Kamas de glace + 2 040 Avitons » */
export const rewardText = (w: WantedMonster): string =>
  w.rewards.map((r) => `${r.count.toLocaleString('fr-FR')} ${r.name}${r.count > 1 ? 's' : ''}`.replace('Kama de glaces', 'Kamas de glace')).join(' + ');

const OLD_WANTED: Record<string, number> = {
  'w-fouduglen': 34, 'w-frako': 30, 'w-ogivol': 35, 'w-brumen': 33, 'w-qilbil': 32, 'w-marzwel': 117, 'w-aermyne': 119,
  'w-musha': 116, 'w-rok': 115, 'w-padgref': 29, 'w-katigrou': 546, 'w-predagob': 1857, 'w-katrepat': 548, 'w-yechti': 549,
  'w-fuji': 550, 'w-dremoan': 551, 'w-flasho': 552, 'w-viti': 553, 'w-chevalier': 1292, 'w-sylargh-w': 1290, 'w-psyko': 1291,
  'w-nileza-w': 1332, 'w-gein': 1563, 'w-xelorium': 1674, 'w-abyssal': 1436,
};

/** Reprend les captures cochées avant la 2.13, quand l'avis existe vraiment. */
export const currentWantedIds = (ids: string[]): string[] =>
  [...new Set(ids.map((id) => (OLD_WANTED[id] ? `w-${OLD_WANTED[id]}` : id)))].filter((id) => WANTED_MONSTERS.some((w) => w.id === id));

export const DOFUS_JOB_GUIDES: DofusJobGuide[] = [
  {
    id: 'alchimiste',
    name: 'Alchimiste',
    kind: 'Récolte',
    accent: '#10b981',
    profitability: 'Très élevée',
    summary: 'Le métier le plus fluide en monocompte : potions de rappel, énergie, substrats et consommables toujours demandés.',
    steps: [
      { range: '1 → 40', action: 'Ortie + Sauge + Potions de Rappel', spot: "Forêt d'Astrub / Champs", coord: { x: 2, y: -23 }, tip: 'Craft des Potions de Rappel dès le Niv. 20 : zéro perte en HDV.' },
      { range: '40 → 80', action: 'Trèfle à 5 feuilles + Menthe Sauvage', spot: 'Plaines de Cania / Amakna', coord: { x: -16, y: -24 }, tip: 'Transforme en Potions de Cité (Bonta/Brâkmar) très liquides.' },
      { range: '80 → 120', action: 'Orchidée Freyesque + Edelweiss', spot: 'Montagne des Koalaks / Pandala', coord: { x: -17, y: 8 }, tip: 'Craft les Substrats de Bosquet pour doubler ton XP métier.' },
      { range: '120 → 160', action: 'Graine de Pandouille + Ginseng', spot: 'Pandala / Otomaï', coord: { x: 22, y: -32 }, tip: 'Les Potions d’Énergie 120+ partent instantanément par lots de 100.' },
      { range: '160 → 200', action: 'Belladone + Mandragore + Perce-Neige', spot: 'Frigost / Cania / Saharach', coord: { x: -75, y: -42 }, tip: 'Perce-Neige sur Frigost : grosse valeur unitaire et Substrats Endgame.' },
    ],
  },
  {
    id: 'paysan',
    name: 'Paysan',
    kind: 'Récolte',
    accent: '#f59e0b',
    profitability: 'Élevée',
    summary: 'Source d’autofinancement royale en pain/énergie et indispensable pour les Substrats & quêtes Almanax.',
    steps: [
      { range: '1 → 40', action: 'Blé + Orge + Farines simples', spot: "Champs d'Astrub / Bonta", coord: { x: 5, y: -25 }, tip: 'Les Champs de Cania Sud sont moins contestés qu’Astrub.' },
      { range: '40 → 80', action: 'Avoine + Houblon + Lin', spot: 'Champs de Cania', coord: { x: -27, y: -36 }, tip: 'Craft les pains multi-céréales qui se vendent vite aux joueurs PvM.' },
      { range: '80 → 120', action: 'Seigle + Malt + Riz', spot: 'Akwadala (Pandala) / Bonta', coord: { x: 24, y: -35 }, tip: 'Le Riz de Pandala donne une boucle ultra-dense et rapide.' },
      { range: '120 → 160', action: 'Chanvre + Maïs + Millet', spot: 'Plaine des Scarafeuilles / Saharach', coord: { x: 1, y: 26 }, tip: 'Combine récolte + craft de consommables 500+ PV.' },
      { range: '160 → 200', action: 'Frostiz + Quisnoa', spot: 'Champs de Glace (Frigost)', coord: { x: -74, y: -40 }, tip: 'Le Frostiz est constamment demandé pour les pains 200 et les crafts Frigost.' },
    ],
  },
  {
    id: 'chasseur',
    name: 'Chasseur',
    kind: 'Récolte',
    accent: '#ef4444',
    profitability: 'Très élevée',
    summary: 'Le meilleur métier passif en monocompte : équipe ton arme de chasse et drop des viandes à chaque combat de quête/donjon !',
    steps: [
      { range: '1 → 40', action: 'Viande Intangible / Hachée', spot: 'Incarnam → Astrub / Bouftous', coord: { x: 2, y: -19 }, tip: 'Toujours garder une arme FM « Arme de chasse » équipée en PvM !' },
      { range: '40 → 80', action: 'Viande Faisandée / Tendre', spot: 'Amakna / Craqueleurs / Gelées', coord: { x: 10, y: 29 }, tip: 'Craft les viandes au fur et à mesure de tes quêtes Dofus.' },
      { range: '80 → 120', action: 'Viande Savoureuse / Minérale', spot: 'Cania / Pandala / Otomaï', coord: { x: -54, y: 15 }, tip: 'Énorme demande en viandes comestibles pour régénérer sans pain.' },
      { range: '120 → 160', action: 'Viande Saignante / Givrée', spot: 'Frigost I / Montagne Koalaks', coord: { x: -77, y: -42 }, tip: 'Les Boufmouths et Kaniglous dropent en continu avec de la PP.' },
      { range: '160 → 200', action: 'Viande Macérée / Séchée / Persillée', spot: 'Frigost II–III / Dimensions / Vulbis', coord: { x: -83, y: -15 }, tip: 'Zéro temps de récolte perdu : 100 % passif pendant tes donjons 200.' },
    ],
  },
  {
    id: 'bucheron',
    name: 'Bûcheron',
    kind: 'Récolte',
    accent: '#84cc16',
    profitability: 'Élevée',
    summary: 'Planches & Substrats : la colonne vertébrale économique de tous les crafts d’équipements.',
    steps: [
      { range: '1 → 40', action: 'Frêne + Châtaignier + Noyer', spot: "Forêt d'Astrub / Amakna", coord: { x: 4, y: 12 }, tip: 'Craft des Planches dès que possible pour rentabiliser le bois.' },
      { range: '40 → 80', action: 'Chêne + Bombu + Érable', spot: 'Bois de Litneg / Plaine Scarafeuilles', coord: { x: -16, y: -44 }, tip: 'Le Chêne et le Bombu partent très vite en Planches Contreplaquées.' },
      { range: '80 → 120', action: 'If + Bambou + Merisier', spot: 'Pandala / Bordure Brâkmar', coord: { x: 20, y: -29 }, tip: 'Boucle rapide à Pandala sur le Bambou.' },
      { range: '120 → 160', action: 'Noisetier + Ébène + Kaliptus', spot: 'Koalaks / Otomaï', coord: { x: -17, y: 8 }, tip: 'Les Substrats de Forêt/Futaie rapportent beaucoup en HDV.' },
      { range: '160 → 200', action: 'Charme + Orme + Tremble', spot: 'Forêt des Pins Perdus (Frigost)', coord: { x: -64, y: -56 }, tip: 'Le Tremble de Frigost est très prisé pour tous les crafts 190–200.' },
    ],
  },
  {
    id: 'mineur',
    name: 'Mineur',
    kind: 'Récolte',
    accent: '#a855f7',
    profitability: 'Très élevée',
    summary: 'Alliages, pierres précieuses et idoles/trophées : l’un des métiers les plus rentables à la revente.',
    steps: [
      { range: '1 → 40', action: 'Fer + Cuivre + Alliages de base', spot: "Mines d'Astrub / Amakna", coord: { x: 9, y: -23 }, tip: 'Fonds directement en Ferrite / Aluminites pour XP plus vite.' },
      { range: '40 → 80', action: 'Bronze + Kobalte + Manganèse', spot: 'Mine Sadida / Porcos', coord: { x: -3, y: 9 }, tip: 'Les mines secondaires d’Amakna sont souvent plus calmes.' },
      { range: '80 → 120', action: 'Étain + Silicate + Argent', spot: 'Mines Cania / Sidimote', coord: { x: -22, y: 24 }, tip: 'Les Alliages (Kouartz, Kriptonite) donnent un gros gain d’XP.' },
      { range: '120 → 160', action: 'Bauxite + Or + Dolomite', spot: 'Mine Sombre / Pandala', coord: { x: 22, y: -26 }, tip: 'Indispensable pour les Galets et Trophées majeurs.' },
      { range: '160 → 200', action: 'Obsidienne + Ruthénium', spot: 'Mine de Frigost (Larmes d’Ouronigride)', coord: { x: -72, y: -64 }, tip: 'L’Obsidienne est un pilier de l’économie 200.' },
    ],
  },
  {
    id: 'pecheur',
    name: 'Pêcheur',
    kind: 'Récolte',
    accent: '#06b6d4',
    profitability: 'Moyenne',
    summary: 'Très chill à monter en regardant une série : poissons comestibles, huiles et poissons rares recherchés.',
    steps: [
      { range: '1 → 40', action: 'Goujon + Truite + Crevette', spot: 'Rivière Kawaii / Lac Astrub', coord: { x: 6, y: -15 }, tip: 'Vide tes poissons en atelier pour gagner un bonus XP.' },
      { range: '40 → 80', action: 'Carpe d’Iem + Crabe + Truite', spot: 'Port de Madrestam / Sufokia', coord: { x: 13, y: 26 }, tip: 'Sufokia offre la plus grande densité de bancs côtiers.' },
      { range: '80 → 120', action: 'Sardine + Brochet + Kralamoure', spot: 'Côte d’Asse / Île d’Otomaï', coord: { x: -55, y: 15 }, tip: 'Les Kralamoures sont demandés pour l’accès Antre du Kralamoure.' },
      { range: '120 → 160', action: 'Anguille + Dorade + Perche', spot: 'Pandala / Rivage Sufokien', coord: { x: 25, y: -27 }, tip: 'Les poissons rares (Kralamoure Unique, etc.) financent tout le leveling.' },
      { range: '160 → 200', action: 'Poisskaille + Espadon + Morue', spot: 'Port de Givrefoux / Lac Gelé', coord: { x: -68, y: -52 }, tip: 'Les poissons Frigost servent aux consommables 200 et quêtes.' },
    ],
  },
  {
    id: 'bijoutier',
    name: 'Bijoutier / Joaillomage',
    kind: 'Artisanat',
    accent: '#ec4899',
    profitability: 'Très élevée',
    summary: 'Meilleur trio craft + brisage + FM (Exo PA/PM sur anneaux !) : indispensable en monocompte endgame.',
    steps: [
      { range: '1 → 60', action: 'Anneaux & Amulettes bas niveau (Recettes 3–4 cases)', spot: 'Atelier Bijoutiers Bonta', coord: { x: -34, y: -61 }, tip: 'Brise tes crafts pour récupérer des runes Vita/Sagesse et rembourser le coût !' },
      { range: '60 → 120', action: 'Panoplies Blop / Gelano / Akwadala', spot: 'Atelier Bijoutiers Bonta', coord: { x: -34, y: -61 }, tip: 'Débloque Joaillomage dès le niveau 65 pour FM tes propres items.' },
      { range: '120 → 160', action: 'Amulettes & Anneaux Frigost I / Meulou', spot: 'Atelier Bijoutiers Bonta', coord: { x: -34, y: -61 }, tip: 'Vise les items peu craftés pour profiter de gros coefficients de brisage.' },
      { range: '160 → 200', action: 'Anneaux 180–200 (Glours, Padgref, Strigide)', spot: 'Atelier Forgemages Bonta', coord: { x: -30, y: -57 }, tip: 'Une fois 200, la FM d’anneaux Exo PA/PM/Crit est une machine à Kamas.' },
    ],
  },
  {
    id: 'tailleur',
    name: 'Tailleur / Costumage',
    kind: 'Artisanat',
    accent: '#d4af6a',
    profitability: 'Très élevée',
    summary: 'Coiffes et Capes : les pièces les plus changées et les plus recherchées en Over Vita / Transcendance.',
    steps: [
      { range: '1 → 60', action: 'Coiffes & Capes Piou / Bouftou / Kwak', spot: 'Atelier Tailleurs Bonta', coord: { x: -29, y: -55 }, tip: 'Privilégie les recettes utilisant tes drops donjons.' },
      { range: '60 → 120', action: 'Coiffes Caracoiffe / Gelocoiffe / Renouveau', spot: 'Atelier Tailleurs Bonta', coord: { x: -29, y: -55 }, tip: 'Monte Costumage dès le Niv. 65 pour optimiser tes jets de stuff.' },
      { range: '120 → 160', action: 'Coiffes & Capes Frigost I / Royalmouth', spot: 'Atelier Tailleurs Bonta', coord: { x: -29, y: -55 }, tip: 'Teste le brisage sur 1 exemplaire avant de craft en série.' },
      { range: '160 → 200', action: 'Coiffes & Capes 180–200 (Tengu, Strigide, Cycloïde)', spot: 'Atelier Forgemages Bonta', coord: { x: -30, y: -57 }, tip: 'Fais des Over Vita propres en Costumage 200 pour revendre à forte marge.' },
    ],
  },
  {
    id: 'cordonnier',
    name: 'Cordonnier / Cordomage',
    kind: 'Artisanat',
    accent: '#fb923c',
    profitability: 'Élevée',
    summary: 'Bottes et Ceintures : facile à rentabiliser au brisage grâce aux runes PM, PO, Do Crit et % Rés.',
    steps: [
      { range: '1 → 60', action: 'Bottes & Ceintures Cuir bas niveau', spot: 'Atelier Cordonniers Bonta', coord: { x: -29, y: -58 }, tip: 'Les ceintures à bonus PO / Invoc ont souvent de bons taux au brisage.' },
      { range: '60 → 120', action: 'Ceintures des Vents / Bottes Blop / Rat Noir', spot: 'Atelier Cordonniers Bonta', coord: { x: -29, y: -58 }, tip: 'Active Cordomage au Niv. 65.' },
      { range: '120 → 160', action: 'Bottes & Ceintures Frigost I–II', spot: 'Atelier Cordonniers Bonta', coord: { x: -29, y: -58 }, tip: 'Les bottes PM + Do Crit sont idéales pour farmer les runes Do Crit.' },
      { range: '160 → 200', action: 'Bottes & Ceintures Endgame (Strigide, Padgref, Reine)', spot: 'Atelier Forgemages Bonta', coord: { x: -30, y: -57 }, tip: 'Grosse demande en FM propre sur les ceintures Crit / Do Crit.' },
    ],
  },
  {
    id: 'bricoleur',
    name: 'Bricoleur',
    kind: 'Artisanat',
    accent: '#38bdf8',
    profitability: 'Élevée',
    summary: 'Clés de donjons, objets d’élevage et prismes : ultra utile en monocompte pour ne plus jamais acheter tes clés !',
    steps: [
      { range: '1 → 60', action: 'Clés Donjons 20–60 (Bouftou, Ensablé, Squelettes)', spot: 'Atelier Bricoleurs Bonta', coord: { x: -28, y: -60 }, tip: 'Vends les surplus de clés demandées par les quêtes Tour du Monde.' },
      { range: '60 → 120', action: 'Clés Donjons 80–120 + Mangeoires / Abreuvoirs', spot: 'Atelier Bricoleurs Bonta', coord: { x: -28, y: -60 }, tip: 'Les clés Cania & Pandala partent très vite.' },
      { range: '120 → 160', action: 'Clés Frigost I–II + Objets d’élevage moyens', spot: 'Atelier Bricoleurs Bonta', coord: { x: -28, y: -60 }, tip: 'Craft tes propres clés Royalmouth / Mansot / Ben le Ripate.' },
      { range: '160 → 200', action: 'Clés Donjons 190–200 (Dimensions, Frigost III, Vulbis)', spot: 'Atelier Bricoleurs Bonta', coord: { x: -28, y: -60 }, tip: 'Économie massive en Kamas sur les donjons 200 farmés pour le Parangon.' },
    ],
  },
];

// Official Dofus rune sink weights for the Brisage / Rune ROI Calculator
export const RUNE_WEIGHT_MAP: Record<number, { label: string; weight: number; defaultPricePerSink: number }> = {
  1: { label: 'Ga Pa (PA)', weight: 100, defaultPricePerSink: 380 },
  23: { label: 'Ga Pme (PM)', weight: 90, defaultPricePerSink: 320 },
  19: { label: 'Po (Portée)', weight: 51, defaultPricePerSink: 210 },
  26: { label: 'Invo', weight: 30, defaultPricePerSink: 180 },
  18: { label: 'Cri (Critique)', weight: 10, defaultPricePerSink: 140 },
  86: { label: 'Do Cri', weight: 5, defaultPricePerSink: 260 },
  16: { label: 'Do (Dommages)', weight: 20, defaultPricePerSink: 130 },
  88: { label: 'Do Terre', weight: 5, defaultPricePerSink: 110 },
  89: { label: 'Do Feu', weight: 5, defaultPricePerSink: 110 },
  90: { label: 'Do Eau', weight: 5, defaultPricePerSink: 110 },
  91: { label: 'Do Air', weight: 5, defaultPricePerSink: 110 },
  92: { label: 'Do Neutre', weight: 5, defaultPricePerSink: 95 },
  49: { label: 'So (Soins)', weight: 10, defaultPricePerSink: 90 },
  78: { label: 'Fui (Fuite)', weight: 4, defaultPricePerSink: 120 },
  79: { label: 'Tac (Tacle)', weight: 4, defaultPricePerSink: 125 },
  33: { label: 'Ré Per Terre', weight: 6, defaultPricePerSink: 165 },
  34: { label: 'Ré Per Feu', weight: 6, defaultPricePerSink: 170 },
  35: { label: 'Ré Per Eau', weight: 6, defaultPricePerSink: 165 },
  36: { label: 'Ré Per Air', weight: 6, defaultPricePerSink: 165 },
  37: { label: 'Ré Per Neutre', weight: 6, defaultPricePerSink: 155 },
  12: { label: 'Sa (Sagesse)', weight: 3, defaultPricePerSink: 75 },
  25: { label: 'Pui (Puissance)', weight: 2, defaultPricePerSink: 95 },
  10: { label: 'Fo (Force)', weight: 1, defaultPricePerSink: 65 },
  15: { label: 'Ine (Intelligence)', weight: 1, defaultPricePerSink: 65 },
  13: { label: 'Cha (Chance)', weight: 1, defaultPricePerSink: 65 },
  14: { label: 'Age (Agilité)', weight: 1, defaultPricePerSink: 65 },
  48: { label: 'Prospe', weight: 3, defaultPricePerSink: 80 },
  11: { label: 'Vi (Vitalité)', weight: 0.2, defaultPricePerSink: 70 },
};
