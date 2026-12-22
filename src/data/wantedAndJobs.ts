export interface WantedMonster {
  id: string;
  name: string;
  level: number;
  region: string;
  subarea: string;
  spawnCoord: { x: number; y: number };
  questCoord: { x: number; y: number; npc: string };
  doplons: number;
  kamas: number;
  dofusTag?: string;
  tip: string;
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

export const WANTED_MONSTERS: WantedMonster[] = [
  { id: 'w-fouduglen', name: 'Fouduglen le Écureuil', level: 30, region: 'Astrub', subarea: "Forêt d'Astrub", spawnCoord: { x: 2, y: -23 }, questCoord: { x: 5, y: -19, npc: "Milice d'Astrub" }, doplons: 30, kamas: 4200, tip: 'Respawn rapide en Forêt d’Astrub. Parfait pour les premiers Doplons en monocompte.' },
  { id: 'w-frako', name: 'Frakacia Leukocytine', level: 30, region: 'Astrub', subarea: "Champs d'Astrub", spawnCoord: { x: 5, y: -26 }, questCoord: { x: 5, y: -19, npc: "Milice d'Astrub" }, doplons: 30, kamas: 4200, tip: 'Fait partie des 3 avis faciles autour d’Astrub, faisable solo très tôt.' },
  { id: 'w-ogivol', name: 'Ogivol Scalarcin', level: 50, region: 'Amakna', subarea: 'Campement des Bworks', spawnCoord: { x: -4, y: 7 }, questCoord: { x: 5, y: -19, npc: "Milice d'Astrub" }, doplons: 60, kamas: 9800, tip: 'Surveille les maps au nord du Campement Bwork, tape fort au CàC.' },
  { id: 'w-brumen', name: 'Brumen Tinctorias', level: 50, region: 'Amakna', subarea: 'Landes de Sidimote', spawnCoord: { x: -24, y: 12 }, questCoord: { x: 5, y: -19, npc: "Milice d'Astrub" }, doplons: 60, kamas: 9800, tip: 'Aussi requis pour une quête de l’alignement Brâkmar.' },
  { id: 'w-qilbil', name: 'Qil Bil', level: 60, region: 'Astrub', subarea: 'Souterrains profonds', spawnCoord: { x: 4, y: -18 }, questCoord: { x: 5, y: -19, npc: "Milice d'Astrub" }, doplons: 75, kamas: 12500, tip: 'Zone fermée petite : facile à trouver en faisant une boucle rapide.' },
  { id: 'w-marzwel', name: 'Marzwel le Gobelin', level: 60, region: 'Cania', subarea: 'Campement des Gobelins', spawnCoord: { x: -5, y: 4 }, questCoord: { x: 5, y: -19, npc: "Milice d'Astrub" }, doplons: 75, kamas: 12500, tip: 'Prends l’avis avant d’aller farm les Bworks/Gobelins.' },
  { id: 'w-aermyne', name: 'Aermyne Braco Scalptaras', level: 80, region: 'Amakna', subarea: "Forêt d'Amakna", spawnCoord: { x: 4, y: 12 }, questCoord: { x: -33, y: -56, npc: 'Milice de Bonta' }, doplons: 110, kamas: 22000, dofusTag: 'Émeraude', tip: 'Très utile pour les Doplons du début de serveur et la quête Émeraude (avis).' },
  { id: 'w-musha', name: "Musha l'Oni", level: 90, region: 'Amakna', subarea: 'Territoire des Bandits', spawnCoord: { x: 13, y: 18 }, questCoord: { x: -33, y: -56, npc: 'Milice de Bonta' }, doplons: 130, kamas: 26000, tip: 'Faisable en duo ou solo distance dès le niveau 100.' },
  { id: 'w-rok', name: 'Rok Gnorok', level: 90, region: 'Amakna', subarea: 'Péninsule des Gelées', spawnCoord: { x: 10, y: 29 }, questCoord: { x: -33, y: -56, npc: 'Milice de Bonta' }, doplons: 130, kamas: 26000, tip: 'Zone très petite : rentable à vérifier à chaque passage aux Gelées.' },
  { id: 'w-zatman', name: 'Zatman', level: 100, region: 'Cania', subarea: 'Plaines Rocheuses', spawnCoord: { x: -20, y: -25 }, questCoord: { x: -33, y: -56, npc: 'Milice de Bonta' }, doplons: 160, kamas: 34000, dofusTag: 'Émeraude', tip: 'Un des avis les plus accessibles pour la quête Émeraude.' },
  { id: 'w-padgref', name: 'Padgref Demoël', level: 110, region: 'Cania', subarea: 'Bois de Litneg', spawnCoord: { x: -16, y: -44 }, questCoord: { x: -33, y: -56, npc: 'Milice de Bonta' }, doplons: 180, kamas: 38000, dofusTag: 'Émeraude', tip: 'Excellent ratio Doplons/temps : vérifie Litneg autour du Zaap Bonta.' },
  { id: 'w-shushu', name: 'Shushu de Rushu', level: 110, region: 'Amakna', subarea: 'Cimetière des Torturés', spawnCoord: { x: -13, y: 36 }, questCoord: { x: -26, y: 36, npc: 'Milice de Brâkmar' }, doplons: 180, kamas: 38000, tip: 'Attention aux renvois et poisons : prévois du clean rapide.' },
  { id: 'w-nomekop', name: 'Nomekop le Crapoteur', level: 120, region: 'Cania', subarea: 'Routes Rocailleuses', spawnCoord: { x: -24, y: -20 }, questCoord: { x: -33, y: -56, npc: 'Milice de Bonta' }, doplons: 210, kamas: 44000, dofusTag: 'Émeraude', tip: 'Fréquemment annoncé en canal Recrutement : prends toujours l’avis à l’avance !' },
  { id: 'w-edasse', name: 'Edasse le Trouble Fête', level: 120, region: 'Cania', subarea: 'Plaine des Porkass', spawnCoord: { x: -5, y: -24 }, questCoord: { x: -33, y: -56, npc: 'Milice de Bonta' }, doplons: 210, kamas: 44000, dofusTag: 'Émeraude', tip: 'Se croise souvent pendant les Chasses au Trésor autour des Porkass.' },
  { id: 'w-katigrou', name: 'Katigrou', level: 120, region: 'Otomaï', subarea: 'Plaine Herbeuse', spawnCoord: { x: -54, y: 15 }, questCoord: { x: -55, y: 15, npc: 'Village Côtier' }, doplons: 220, kamas: 46000, tip: 'Très rentable pendant le farm Archimonstres sur Otomaï.' },
  { id: 'w-predagob', name: 'Prédagob', level: 130, region: 'Frigost I', subarea: 'Bourgade / Champs de Glace', spawnCoord: { x: -75, y: -42 }, questCoord: { x: -77, y: -42, npc: 'Milice de Frigost' }, doplons: 250, kamas: 55000, dofusTag: 'Glaces', tip: 'Prends tous les avis de la Milice de Frigost en arrivant à la Bourgade !' },
  { id: 'w-yoshi', name: 'Yosh', level: 130, region: 'Pandala', subarea: 'Akwadala / Plantala', spawnCoord: { x: 22, y: -28 }, questCoord: { x: 20, y: -29, npc: 'Village Pandala' }, doplons: 250, kamas: 55000, dofusTag: 'Domakuro', tip: 'Vérifie la zone pendant tes quêtes journalières Pandala.' },
  { id: 'w-katrepat', name: 'Vengeuse Masquée', level: 140, region: 'Frigost I', subarea: 'Forêt des Pins Perdus', spawnCoord: { x: -64, y: -56 }, questCoord: { x: -77, y: -42, npc: 'Milice de Frigost' }, doplons: 280, kamas: 62000, dofusTag: 'Glaces', tip: 'Garde tes distances ou retire des PM : très dangereuse au corps-à-corps.' },
  { id: 'w-yechti', name: "Yech'Ti", level: 140, region: 'Frigost I', subarea: 'Lac Gelé', spawnCoord: { x: -68, y: -52 }, questCoord: { x: -77, y: -42, npc: 'Milice de Frigost' }, doplons: 280, kamas: 62000, dofusTag: 'Glaces', tip: 'Tape fort en mêlée, facile en équipe pick-up 4 joueurs.' },
  { id: 'w-fuji', name: 'Fuji Givrefoux Nourricière', level: 160, region: 'Frigost II', subarea: 'Caverne Givrefoux', spawnCoord: { x: -77, y: -72 }, questCoord: { x: -77, y: -42, npc: 'Milice de Frigost' }, doplons: 360, kamas: 78000, dofusTag: 'Glaces', tip: 'Donne énormément de Doplons + drops utiles pour les stuffs 180–199.' },
  { id: 'w-dremoan', name: 'Dremoan', level: 160, region: 'Frigost II', subarea: 'Forêt Pétrifiée', spawnCoord: { x: -75, y: -67 }, questCoord: { x: -77, y: -42, npc: 'Milice de Frigost' }, doplons: 360, kamas: 78000, dofusTag: 'Glaces', tip: 'Attention aux poisons et soins : focus rapide ou érosion conseillée.' },
  { id: 'w-flasho', name: 'Flasho', level: 170, region: 'Frigost II', subarea: 'Crevasse Perge', spawnCoord: { x: -75, y: -81 }, questCoord: { x: -77, y: -42, npc: 'Milice de Frigost' }, doplons: 400, kamas: 85000, dofusTag: 'Glaces', tip: 'Recule les joueurs et tape en ligne : évite les alignements.' },
  { id: 'w-viti', name: 'Viti Glourson', level: 180, region: 'Frigost II', subarea: 'Ruche des Gloursons', spawnCoord: { x: -64, y: -74 }, questCoord: { x: -77, y: -42, npc: 'Milice de Frigost' }, doplons: 460, kamas: 95000, dofusTag: 'Glaces', tip: 'Zone très farmée : annonce-le en canal Commerce/Recrutement pour trouver un groupe en 10s.' },
  { id: 'w-chevalier', name: 'Chevalier de Glace', level: 190, region: 'Frigost III', subarea: 'Bastion des Froides Légions', spawnCoord: { x: -62, y: -79 }, questCoord: { x: -68, y: -75, npc: 'Tour de la Clepsydre' }, doplons: 540, kamas: 118000, dofusTag: 'Glaces', tip: 'Gros montant de Doplons (galets brasiliants faciles en monocompte !).' },
  { id: 'w-sylargh-w', name: 'Mekamouth', level: 190, region: 'Frigost III', subarea: 'Tannerie Écarlate', spawnCoord: { x: -67, y: -83 }, questCoord: { x: -68, y: -75, npc: 'Tour de la Clepsydre' }, doplons: 540, kamas: 118000, dofusTag: 'Glaces', tip: 'Pense à contrôler ses invocations et ses déplacements.' },
  { id: 'w-psyko', name: 'Psykopat', level: 200, region: 'Frigost III', subarea: 'Jardins d’Hiver', spawnCoord: { x: -65, y: -84 }, questCoord: { x: -68, y: -75, npc: 'Tour de la Clepsydre' }, doplons: 640, kamas: 145000, tip: 'Ultra rentable en Doplons/Galets sur serveur pionnier.' },
  { id: 'w-cire', name: 'Gobreu', level: 200, region: 'Saharach', subarea: 'Canyon Sauvage', spawnCoord: { x: 15, y: -62 }, questCoord: { x: 15, y: -58, npc: 'Campement Saharach' }, doplons: 620, kamas: 138000, tip: 'Prends l’avis avant d’entamer les quêtes Saharach / Ivoire.' },
  { id: 'w-nileza-w', name: 'Docteur Eggob', level: 200, region: 'Dimensions', subarea: 'Enutrosor — Retraite Éternelle', spawnCoord: { x: -3, y: -5 }, questCoord: { x: -2, y: -2, npc: 'Base Enutrosor' }, doplons: 680, kamas: 155000, tip: 'Pense à surveiller les portails dimensionnels ouverts.' },
  { id: 'w-gein', name: 'Gein', level: 200, region: 'Dimensions', subarea: 'Srambad — Catacombres', spawnCoord: { x: 2, y: 2 }, questCoord: { x: 1, y: 1, npc: 'Avant-poste Srambad' }, doplons: 720, kamas: 165000, tip: 'Un des meilleurs avis 200 pour farmer les Orichors & Doplons.' },
  { id: 'w-xelorium', name: 'Trukikol', level: 200, region: 'Dimensions', subarea: 'Xélorium — Présent', spawnCoord: { x: 4, y: 3 }, questCoord: { x: 2, y: 2, npc: 'Avant-poste Xélorium' }, doplons: 720, kamas: 165000, tip: 'Attention au retour de position Xélorium : joue sécurisé à distance.' },
  { id: 'w-ecaflipus', name: 'Crapaud Mufle', level: 200, region: 'Dimensions', subarea: 'Ecaflipus — Chalœil', spawnCoord: { x: -1, y: 5 }, questCoord: { x: -1, y: 2, npc: 'Avant-poste Ecaflipus' }, doplons: 740, kamas: 170000, tip: 'Gros jackpot d’Orichors et Kamas : à faire en équipe de 4.' },
  { id: 'w-abyssal', name: 'Amy l’Empoisonneuse', level: 200, region: 'Sufokia', subarea: 'Profondeurs de Sufokia', spawnCoord: { x: 21, y: 26 }, questCoord: { x: 23, y: 24, npc: 'Base Abyssale' }, doplons: 680, kamas: 158000, dofusTag: 'Abyssal', tip: 'Prends l’avis dès ton accès aux Profondeurs pendant la quête du Dofus Abyssal.' },
];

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
