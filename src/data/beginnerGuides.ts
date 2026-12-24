import { DOFUS_STAT_ICONS, DOFUS_UI_ICONS } from './uiIcons';

export interface BeginnerVisualTile {
  title: string;
  subtitle: string;
  badge?: string;
  accent: string;
  iconUrl: string;
}

export interface BeginnerLesson {
  id: 'combat' | 'elements' | 'classes' | 'stuff' | 'kamas' | 'world';
  title: string;
  shortTitle: string;
  tagline: string;
  iconUrl: string;
  accent: string;
  summary: string;
  visualTiles: BeginnerVisualTile[];
  goldenRules: Array<{ title: string; text: string }>;
  quickMistake: { bad: string; good: string };
}

export interface BeginnerStageMilestone {
  id: string;
  label: string;
  detail: string;
  coord?: { x: number; y: number; label: string };
}

export interface BeginnerStage {
  id: string;
  levelRange: string;
  title: string;
  subtitle: string;
  iconUrl: string;
  accent: string;
  rewardLabel: string;
  roadmapId?: string;
  stuffBracket?: number;
  milestones: BeginnerStageMilestone[];
}

export const BEGINNER_LESSONS: BeginnerLesson[] = [
  {
    id: 'combat',
    title: 'Combat Tactique : PA, PM, PO & Ligne de Vue',
    shortTitle: 'Combat PA/PM',
    tagline: 'Comprends ton tour de jeu en 30 secondes chrono',
    iconUrl: DOFUS_STAT_ICONS.pa,
    accent: '#60a5fa',
    summary:
      'Dofus 3 Unity est un jeu tactique au tour par tour sur grille isométrique. Chaque tour, tu disposes d’un budget d’actions (PA) et de déplacements (PM) à dépenser intelligemment avant la fin du chrono.',
    visualTiles: [
      {
        title: 'PA — Points d’Action',
        subtitle: 'Servent à lancer tes sorts et ton arme. Objectif rapide : 8 PA (niv. 60), 10 PA (niv. 100), puis 11 PA.',
        badge: 'Base : 6 PA',
        accent: '#60a5fa',
        iconUrl: DOFUS_STAT_ICONS.pa,
      },
      {
        title: 'PM — Points de Mouvement',
        subtitle: 'Chaque PM te déplace d’1 case. Indispensable pour esquiver les ennemis ou prendre une ligne de vue.',
        badge: 'Base : 3 PM',
        accent: '#4ade80',
        iconUrl: DOFUS_STAT_ICONS.pm,
      },
      {
        title: 'PO — Portée des Sorts',
        subtitle: 'Agrandit la distance à laquelle tes sorts à portée modifiable peuvent toucher. Crucial sur les classes distance.',
        badge: 'Max : +6 PO',
        accent: '#fbbf24',
        iconUrl: DOFUS_STAT_ICONS.po,
      },
      {
        title: 'Critiques & Initiative',
        subtitle: 'Le % Critique booste fortement tes dégâts. L’Initiative détermine qui joue en premier au tour 1.',
        badge: 'Crit + Do Crit',
        accent: '#c084fc',
        iconUrl: DOFUS_STAT_ICONS.crit,
      },
    ],
    goldenRules: [
      {
        title: 'Regarde toujours la Ligne de Vue (LDV)',
        text: 'Un obstacle ou un monstre bloque la trajectoire de la plupart des sorts distance. Déplace-toi de 1 ou 2 cases avant de taper pour contourner un pilier.',
      },
      {
        title: 'Utilise les Challenges à chaque combat',
        text: 'Les petits objectifs en haut à gauche (ex. « Économe », « Focus ») doublent ton XP et ton drop gratuitement !',
      },
      {
        title: 'Attention au Tacle en mêlée',
        text: 'Si tu es collé à un monstre avec plus de Tacle que ta Fuite, partir de sa zone te coûtera des PA et des PM.',
      },
    ],
    quickMistake: {
      bad: 'Courir au corps-à-corps sans regarder les PM du monstre et finir encerclé.',
      good: 'Clique sur un monstre pour voir sa zone de déplacement (cases vertes) et termine ton tour hors de sa portée !',
    },
  },
  {
    id: 'elements',
    title: 'Les 4 Éléments, Puissance & Résistances',
    shortTitle: '4 Éléments',
    tagline: 'Comment fonctionnent tes dégâts et pourquoi choisir 1 élément au début',
    iconUrl: DOFUS_STAT_ICONS.power,
    accent: '#a855f7',
    summary:
      'Chaque sort inflige des dégâts dans un élément précis (Terre, Feu, Eau, Air ou Neutre). En montant la caractéristique correspondante, tu augmentes tes dégâts ET un bonus secondaire utile !',
    visualTiles: [
      {
        title: 'Force (Élément Terre & Neutre)',
        subtitle: 'Augmente les dégâts Terre/Neutre + te donne des Pods (capacité d’inventaire) pour porter plus de ressources.',
        badge: 'Terre + Pods',
        accent: '#d97706',
        iconUrl: DOFUS_STAT_ICONS.strength,
      },
      {
        title: 'Intelligence (Élément Feu)',
        subtitle: 'Augmente les dégâts Feu + booste tes sorts de Soins. Souvent associée aux dégâts de zone.',
        badge: 'Feu + Soins',
        accent: '#ef4444',
        iconUrl: DOFUS_STAT_ICONS.intelligence,
      },
      {
        title: 'Chance (Élément Eau)',
        subtitle: 'Augmente les dégâts Eau + te donne de la Prospection (meilleur taux de drop sur les monstres !).',
        badge: 'Eau + Drop',
        accent: '#38bdf8',
        iconUrl: DOFUS_STAT_ICONS.chance,
      },
      {
        title: 'Agilité (Élément Air)',
        subtitle: 'Augmente les dégâts Air + te donne du Tacle (bloquer les ennemis) et de la Fuite (t’échapper).',
        badge: 'Air + Mobilité',
        accent: '#22c55e',
        iconUrl: DOFUS_STAT_ICONS.agility,
      },
    ],
    goldenRules: [
      {
        title: 'Mono-élément de 1 à 150, Multi vers 199-200',
        text: 'Investis 200 à 300 points dans UN seul élément, puis le reste en Vitalité. C’est infiniment plus fort et moins cher qu’un stuff éparpillé.',
      },
      {
        title: '1 Puissance = +1 dans TOUS les éléments',
        text: 'La Puissance (ex. Dofus Pourpre +80) compte comme 80 Force, 80 Intel, 80 Chance et 80 Agilité en même temps (sans les bonus secondaires).',
      },
      {
        title: 'Vérifie les résistances des monstres',
        text: 'Un monstre avec 40 % de résistance Feu subit presque moitié moins de dégâts Feu : surveille les boucliers élémentaires avant de choisir ta zone.',
      },
    ],
    quickMistake: {
      bad: 'Mettre 50 points en Force, 50 en Intel, 50 en Chance et 50 en Agilité au niveau 40.',
      good: 'Focus 1 seul élément (celui de tes meilleurs sorts) : tu peux réinitialiser tes stats GRATUITEMENT et à l’infini sur Dofus 3 !',
    },
  },
  {
    id: 'classes',
    title: 'Bien choisir sa Classe en Monocompte',
    shortTitle: 'Classes Solo',
    tagline: 'Toutes les classes sont viables, mais certaines rendent l’aventure solo ultra fluide',
    iconUrl: DOFUS_UI_ICONS.adventurerHat,
    accent: '#ec4899',
    summary:
      'En monocompte, privilégie une classe qui possède de bons dégâts + soit de la portée, soit de la régénération / boucliers pour gérer facilement les combats de quêtes en solo.',
    visualTiles: [
      {
        title: 'Crâ — Roi de la Distance',
        subtitle: 'Énorme portée, dégâts massifs, repousse les ennemis avant qu’ils ne t’approchent. Parfait pour farmer vite.',
        badge: 'Très facile · Distance',
        accent: '#22c55e',
        iconUrl: './unity-avatars/avatar_9.jpg',
      },
      {
        title: 'Forgelance — Polyvalent Moderne',
        subtitle: 'Dégâts de zone propres, boucliers, mobilité avec la Lance et excellent confort dans tous les donjons.',
        badge: 'Facile · Zone & Tank',
        accent: '#38bdf8',
        iconUrl: './unity-avatars/avatar_20.jpg',
      },
      {
        title: 'Féca — Armure & Contrôle',
        subtitle: 'Réduit massivement les dégâts reçus avec ses glyphes et armures. Idéal pour passer les quêtes solo sans stress.',
        badge: 'Facile · Protection',
        accent: '#f59e0b',
        iconUrl: './unity-avatars/avatar_1.jpg',
      },
      {
        title: 'Sacrieur — Mêlée & Vol de Vie',
        subtitle: 'Plus tu prends de coups, plus tu frappes fort et tu te soignes. Ultra rentable du niveau 1 au niveau 180.',
        badge: 'Facile · Mêlée / Regen',
        accent: '#ef4444',
        iconUrl: './unity-avatars/avatar_11.jpg',
      },
      {
        title: 'Iop — Burst & Simplicité',
        subtitle: 'Le guerrier iconique : boosts simples, énormes dégâts en un tour et prise en main immédiate.',
        badge: 'Facile · Burst',
        accent: '#f97316',
        iconUrl: './unity-avatars/avatar_8.jpg',
      },
      {
        title: 'Bellaphone (3.8) — Nouvelle Classe',
        subtitle: 'Style dynamique et polyvalent de la mise à jour 3.8 : excellente synergie dégâts, tempo et placements.',
        badge: 'Dofus 3.8 · Polyvalent',
        accent: '#a855f7',
        iconUrl: './unity-avatars/avatar_21.jpg',
      },
    ],
    goldenRules: [
      {
        title: 'Joue une classe dont le gameplay te plaît',
        text: 'En PvM monocompte, les 20 classes peuvent faire 100 % des quêtes Dofus. Le plaisir de jeu prime sur la tier-list !',
      },
      {
        title: 'Pense aux Compagnons (Chevalier d’Astrub)',
        text: 'Dès 500 points de succès, tu débloques gratuitement le Chevalier d’Astrub : un allié contrôlable en combat solo qui te double ta puissance !',
      },
      {
        title: 'Garde un mode Distance même sur une classe Mêlée',
        text: 'Certains boss endgame punissent le corps-à-corps : DODEX propose des builds distance dans l’Atelier Équipements.',
      },
    ],
    quickMistake: {
      bad: 'Changer de classe 5 fois avant le niveau 60 parce que tes sorts de départ semblent faibles.',
      good: 'Attends au moins le niveau 60–80 : c’est là que les variantes de sorts et le premier vrai stuff 8/9 PA révèlent ta classe.',
    },
  },
  {
    id: 'stuff',
    title: 'Équipements, Panoplies, Trophées & Exos',
    shortTitle: 'Stuffs & Exos',
    tagline: 'Comment t’équiper efficacement sans gaspiller tes Kamas à chaque niveau',
    iconUrl: DOFUS_UI_ICONS.equipmentShield,
    accent: '#f59e0b',
    summary:
      'Ne rachète pas un équipement tous les 5 niveaux ! Sur Dofus 3, les bons joueurs changent de stuff par grands paliers (30 → 60 → 100 → 150 → 199 → 200) en utilisant les Trophées PA/PM.',
    visualTiles: [
      {
        title: 'Niv. 1 → 30 : Aventurier / Bouftou',
        subtitle: 'La panoplie Aventurier (Niv. 1) puis Bouftou ou Piou (Niv. 20) te donnent de quoi rouler sur Incarnam & Astrub.',
        badge: 'Départ canon',
        accent: '#22c55e',
        iconUrl: DOFUS_UI_ICONS.adventurerHat,
      },
      {
        title: 'Niv. 60 : Gelano + Caracoiffe',
        subtitle: 'Le Gelano (+1 PA) est l’anneau légendaire que tu garderas parfois jusqu’au niveau 180 !',
        badge: 'Passage 8–9 PA',
        accent: '#60a5fa',
        iconUrl: 'https://api.dofusdb.fr/img/items/9001.png',
      },
      {
        title: 'Niv. 100 : Trophées Remueur & Nomade',
        subtitle: 'Condition « Bonus de panoplie < 2 » : en portant max 2 items d’une même panoplie, tu gagnes +1 PA et +1 PM faciles !',
        badge: 'Passage 11 PA / 6 PM',
        accent: '#a855f7',
        iconUrl: DOFUS_UI_ICONS.trophyGold,
      },
      {
        title: 'Forgemagie & Exos (PA / PM)',
        subtitle: 'Un « Exo PA » signifie qu’un forgemage a ajouté +1 PA sur un anneau qui n’en a pas de base. Indispensable au niveau 200.',
        badge: 'Endgame Opti',
        accent: '#ec4899',
        iconUrl: DOFUS_UI_ICONS.runeGaPa,
      },
    ],
    goldenRules: [
      {
        title: 'Ne néglige jamais la Vitalité et les PA/PM',
        text: 'Un build 11 PA / 6 PM avec 2 500 PV est souvent bien plus agréable qu’un build 9 PA qui tape un peu plus fort mais meurt tour 2.',
      },
      {
        title: 'Utilise le bouton « Low-Cost » dans DODEX',
        text: 'Dans l’Atelier Équipements, bascule en mode Low-Cost pour voir immédiatement une alternative économique sans Dofus chers ni Exos.',
      },
      {
        title: 'Compare toujours le prix de craft vs HDV',
        text: 'Le bouton « Craft HDV » de DODEX te calcule le coût réel des ressources pour savoir s’il vaut mieux crafter ou acheter.',
      },
    ],
    quickMistake: {
      bad: 'Porter 3 objets de la même panoplie en même temps que le Trophée Remueur (+1 PA) → le Trophée se désactive !',
      good: 'Avec Remueur / Nomade, ne dépasse jamais 2 pièces d’une même panoplie (1 seul bonus de panoplie actif max).',
    },
  },
  {
    id: 'kamas',
    title: 'Kamas & Économie Monocompte (Sans payer)',
    shortTitle: 'Kamas & HDV',
    tagline: 'Les 4 sources les plus rentables pour financer tes stuffs et ton abonnement',
    iconUrl: DOFUS_UI_ICONS.hdvBourse,
    accent: '#10b981',
    summary:
      'Tu n’as pas besoin de farmer des heures des bouftous pour devenir riche ! Sur Dofus 3, les quêtes, les succès de donjons et les activités quotidiennes génèrent des millions naturellement.',
    visualTiles: [
      {
        title: 'Succès de Donjons & Quêtes',
        subtitle: 'Chaque donjon réussi avec ses succès rapporte des Kamas bruts + des ressources de boss qui se vendent très cher en HDV.',
        badge: 'N°1 du Niv. 1 à 200',
        accent: '#10b981',
        iconUrl: DOFUS_UI_ICONS.dungeonKey,
      },
      {
        title: 'Almanax & Routines Quotidiennes',
        subtitle: '2 minutes par jour en [-4,-24] : des milliers de Kamas, de l’XP gratuite et des Almatons échangeables contre des Galets.',
        badge: '2 min / jour',
        accent: '#a855f7',
        iconUrl: DOFUS_UI_ICONS.hdvBourse,
      },
      {
        title: 'Chasses au Trésor (Roses des Sables)',
        subtitle: 'Accessible dès le niveau 20 en [-25,-36]. Utilise l’onglet Chasse de DODEX pour farmer des Roses et coffres en solo.',
        badge: '100 % Solo',
        accent: '#fbbf24',
        iconUrl: DOFUS_UI_ICONS.treasureChest,
      },
      {
        title: 'Avis de Recherche & Brisage',
        subtitle: 'Les Avis rapportent des Doplons (parchemins de stats revendables), et le Brisage transforme les crafts rentables en runes.',
        badge: 'Astuce Pro',
        accent: '#f43f5e',
        iconUrl: DOFUS_UI_ICONS.doplon,
      },
    ],
    goldenRules: [
      {
        title: 'Vends TOUTES tes ressources de succès en HDV',
        text: 'Ne laisse pas dormir 2 millions de kamas en banque : vends tes drops de boss et ressources inutiles par lots de 1, 10 ou 100.',
      },
      {
        title: 'Anticipe l’Almanax sur 7 jours',
        text: 'Sur l’Accueil DODEX, clique « + Panier HDV (7j) » pour acheter les offrandes en avance avant que les prix ne montent le jour J.',
      },
      {
        title: 'Méfie-toi des arnaques en échange / canal commerce',
        text: 'Vérifie toujours le prix moyen HDV avant d’acheter un objet hors HDV, et ne clique jamais sur un lien externe inconnu.',
      },
    ],
    quickMistake: {
      bad: 'Brader ses ressources à moitié prix ou tout revendre aux PNJ (les PNJ rachètent à 1 kama !).',
      good: 'Passe toujours par les Hôtels de Vente (Astrub, Bonta ou Brâkmar) et aligne-toi 1 kama sous le prix du marché.',
    },
  },
  {
    id: 'world',
    title: 'Zaaps, Auto-Travel, Donjons & Succès',
    shortTitle: 'Zaaps & Monde',
    tagline: 'Navigue comme un vétéran dans le Monde des Douze',
    iconUrl: DOFUS_UI_ICONS.zaapPortal,
    accent: '#14b8a6',
    summary:
      'Le Monde des Douze est immense, mais avec les Zaaps, les potions de rappel et l’Auto-Travel 1-clic de DODEX, tu peux traverser tout le continent sans effort.',
    visualTiles: [
      {
        title: 'Zaaps — Téléportation Instantanée',
        subtitle: 'Dès que tu croises un portail Zaap bleu, clique dessus une fois pour le sauvegarder définitivement dans ton réseau.',
        badge: 'Sauvegarde-les tous',
        accent: '#38bdf8',
        iconUrl: DOFUS_UI_ICONS.zaapPortal,
      },
      {
        title: 'Auto-Travel 1-clic DODEX',
        subtitle: 'Clique sur n’importe quelle pastille [x, y] dans DODEX : ton perso reçoit /travel x y directement en jeu !',
        badge: 'Autopilote Niv. 10+',
        accent: '#a855f7',
        iconUrl: DOFUS_UI_ICONS.treasureCompass,
      },
      {
        title: 'Trousseau de Clefs (1 gratuit / semaine)',
        subtitle: 'Tu as 1 entrée GRATUITE par semaine pour chaque donjon grâce au Trousseau de Clefs ! Pense à l’utiliser avant d’acheter une clef.',
        badge: 'Économie de Kamas',
        accent: '#f59e0b',
        iconUrl: DOFUS_UI_ICONS.dungeonKey,
      },
      {
        title: 'Quête Éternelle Moisson (Dofus Ocre)',
        subtitle: 'Lance-la tôt chez Otomaï ! Chaque fois que tu croises un Archimonstre (étoile jaune), capture-le ou garde-le pour plus tard.',
        badge: 'Pense-y dès Niv. 40',
        accent: '#eab308',
        iconUrl: DOFUS_UI_ICONS.dofusOcre,
      },
    ],
    goldenRules: [
      {
        title: 'Garde toujours des Potions de Rappel + Bonta/Brâkmar',
        text: 'Elles coûtent presque rien et te ramènent instantanément à ton Zaap sauvegardé ou devant les Hôtels de Vente.',
      },
      {
        title: 'Active l’Overlay HUD Compact (Alt+H)',
        text: 'Garde DODEX en petit par-dessus Dofus 3 : suis tes quêtes étape par étape sans jamais faire Alt+Tab.',
      },
      {
        title: 'Rejoins une guilde active en monocompte',
        text: 'Une bonne guilde te permet de trouver facilement un groupe pour tes donjons et d’accéder aux enclos / conseils en direct.',
      },
    ],
    quickMistake: {
      bad: 'Marcher 25 maps à pied alors qu’un Zaap se trouve à 3 cases de ta destination.',
      good: 'Utilise la section Zaaps Favoris de DODEX ou le calculateur de Zaap le plus proche dans l’onglet Chasse !',
    },
  },
];

export const BEGINNER_ROADMAP_STAGES: BeginnerStage[] = [
  {
    id: 'stage-1-incarnam',
    levelRange: 'Niv. 1 → 20',
    title: 'Incarnam — Tes Premiers Pas',
    subtitle: 'Découvre ton perso, ton interface et termine 100 % de l’île céleste',
    iconUrl: DOFUS_UI_ICONS.adventurerHat,
    accent: '#22c55e',
    rewardLabel: 'Panoplie de départ + ~30 000 k + Niv. 20',
    roadmapId: 'guide-debutant-1-80',
    stuffBracket: 30,
    milestones: [
      {
        id: 'st1-m1',
        label: 'Faire le tutoriel & les quêtes d’Incarnam',
        detail: 'Suis les quêtes du Temple et de la Route des Âmes pour apprendre les combats sans difficulté.',
        coord: { x: -1, y: -3, label: 'Zaap Incarnam' },
      },
      {
        id: 'st1-m2',
        label: 'Compléter la Crypte de Kardorim (1er Donjon)',
        detail: 'Premier donjon du jeu ! Profites-en pour réussir les succès Premier / Blitzkrieg.',
        coord: { x: 4, y: 0, label: 'Crypte de Kardorim' },
      },
      {
        id: 'st1-m3',
        label: 'Descendre vers Astrub par le portail céleste',
        detail: 'Une fois les succès d’Incarnam bouclés, parle à Maître Anemo pour rejoindre le Monde des Douze.',
        coord: { x: 4, y: -3, label: 'Portail Astrub' },
      },
    ],
  },
  {
    id: 'stage-2-astrub',
    levelRange: 'Niv. 20 → 50',
    title: 'Astrub, Tour du Monde & Dofus Argenté',
    subtitle: 'Ton tout premier Dofus + déblocage du Chevalier d’Astrub',
    iconUrl: 'https://api.dofusdb.fr/img/items/23025.png',
    accent: '#a855f7',
    rewardLabel: 'Dofus Argenté + Chevalier d’Astrub + ~250 000 k',
    roadmapId: 'dofus-argente',
    stuffBracket: 30,
    milestones: [
      {
        id: 'st2-m1',
        label: 'Sauvegarder le Zaap Astrub & lancer « Le Tour du Monde »',
        detail: 'Va voir Metag Robill en [1,-15] : cette série te récompense en XP et Kamas sur TOUS les donjons du jeu !',
        coord: { x: 1, y: -15, label: 'Metag Robill' },
      },
      {
        id: 'st2-m2',
        label: 'Boucler les quêtes principales d’Astrub → Dofus Argenté',
        detail: 'Le Dofus Argenté te soigne de 20 % de tes PV max dès que tu passes sous 20 % de vie : un énorme filet de sécurité !',
        coord: { x: 4, y: -19, label: 'Conseil d’Astrub' },
      },
      {
        id: 'st2-m3',
        label: 'Atteindre 500 points de succès → Chevalier d’Astrub',
        detail: 'Équipe-le dans le slot Compagnon : il combat à tes côtés dans tous les combats solo.',
        coord: { x: 5, y: -18, label: 'Zaap Astrub' },
      },
    ],
  },
  {
    id: 'stage-3-cawotte',
    levelRange: 'Niv. 50 → 75',
    title: 'Île des Wabbits & Dofus Cawotte',
    subtitle: 'Passage au stuff Niv. 60 (Gelano) et +60 Sagesse permanents',
    iconUrl: 'https://api.dofusdb.fr/img/items/23006.png',
    accent: '#f97316',
    rewardLabel: 'Dofus Cawotte (+60 Sagesse) + Stuff 8–9 PA',
    roadmapId: 'dofus-cawotte',
    stuffBracket: 60,
    milestones: [
      {
        id: 'st3-m1',
        label: 'S’équiper au palier Niveau 60 (avec Gelano +1 PA)',
        detail: 'Consulte un build Niv. 60 dans l’Atelier Équipements DODEX pour passer en 8/9 PA et 4/5 PM.',
      },
      {
        id: 'st3-m2',
        label: 'Terminer les quêtes de l’Île des Wabbits',
        detail: 'Enchaîne le Château du Wa Wabbit et le Terrier pour débloquer ton Dofus Cawotte (+60 Sagesse = XP boostée !).',
        coord: { x: 25, y: -4, label: 'Zaap Île Cawotte' },
      },
      {
        id: 'st3-m3',
        label: 'Lancer « L’Éternelle Moisson » en tâche de fond',
        detail: 'Passe chez l’Assistante d’Otomaï pour démarrer la quête du Dofus Ocre tôt dans ton aventure.',
        coord: { x: -2, y: -4, label: 'Assistante d’Otomaï' },
      },
    ],
  },
  {
    id: 'stage-4-dokoko',
    levelRange: 'Niv. 75 → 100',
    title: 'Île de Moon, Dokoko & Cap Niveau 100',
    subtitle: 'Régénération PV gratuite et déblocage des Trophées 11 PA / 6 PM',
    iconUrl: 'https://api.dofusdb.fr/img/items/23022.png',
    accent: '#14b8a6',
    rewardLabel: 'Dokoko + +1 PA de base au Niv. 100 + Trophées',
    roadmapId: 'dofus-dokoko',
    stuffBracket: 100,
    milestones: [
      {
        id: 'st4-m1',
        label: 'Boucler les quêtes de l’Île de Moon → Dokoko',
        detail: 'Le Dokoko te soigne de 10 % de tes PV tous les 3 tours à partir du tour 4 : un incontournable en solo.',
        coord: { x: 35, y: 12, label: 'Zaap Île de Moon' },
      },
      {
        id: 'st4-m2',
        label: 'Fêter le Niveau 100 (+1 PA gratuit) & équiper Remueur / Nomade',
        detail: 'Au niveau 100, ton personnage gagne automatiquement +1 PA de base et accès aux Trophées majeurs.',
      },
    ],
  },
  {
    id: 'stage-5-emeraude-pourpre',
    levelRange: 'Niv. 100 → 130',
    title: 'Tes Premiers Dofus Primordiaux : Émeraude & Pourpre',
    subtitle: 'Boucliers en combat et +80 Puissance permanents',
    iconUrl: 'https://api.dofusdb.fr/img/items/23002.png',
    accent: '#10b981',
    rewardLabel: 'Dofus Émeraude + Dofus Pourpre (+80 Puissance)',
    roadmapId: 'dofus-emeraude',
    stuffBracket: 110,
    milestones: [
      {
        id: 'st5-m1',
        label: 'Compléter la série du Dofus Émeraude',
        detail: 'Enchaîne les quêtes de Mériana, l’élevage simplifié et Dark Vlad pour gagner +200 Vitalité et des boucliers.',
        coord: { x: -6, y: -3, label: 'Maison de Mériana' },
      },
      {
        id: 'st5-m2',
        label: 'Compléter la série du Dofus Pourpre (+80 Puissance)',
        detail: 'Combine les chasses aux trésors (Roses des Sables) et le Labyrinthe du Minotoror pour un énorme boost de dégâts.',
        coord: { x: -25, y: -36, label: 'Malle aux Trésors' },
      },
    ],
  },
  {
    id: 'stage-6-frigost-turquoise',
    levelRange: 'Niv. 130 → 165',
    title: 'Frigost I–II & Dofus Turquoise',
    subtitle: 'Le meilleur gisement d’XP, de Kamas et +10 % Coups Critiques',
    iconUrl: 'https://api.dofusdb.fr/img/items/23003.png',
    accent: '#06b6d4',
    rewardLabel: 'Dofus Turquoise (+10 % Crit) + Millions en succès Frigost',
    roadmapId: 'dofus-turquoise',
    stuffBracket: 150,
    milestones: [
      {
        id: 'st6-m1',
        label: 'Débarquer à la Bourgade de Frigost & enchaîner Frigost I',
        detail: 'Royalmouth, Mansot Royal, Ben le Ripate et Obsidiantre : XP colossale et quêtes ultra rentables.',
        coord: { x: -78, y: -41, label: 'Zaap Frigost' },
      },
      {
        id: 'st6-m2',
        label: 'Débloquer le Dofus Turquoise (+10 % Crit)',
        detail: 'Suis le guide DODEX : idoles remplacées par les épreuves de combat Dofus 3, accessible dès 150–160.',
        coord: { x: -6, y: -3, label: 'Mériana (Turquoise)' },
      },
    ],
  },
  {
    id: 'stage-7-pandala-veilleurs',
    levelRange: 'Niv. 165 → 195',
    title: 'Pandala, Dimensions & Palier 199',
    subtitle: 'Domakuro, Dorigami, Dofus des Veilleurs et montée au Niveau 199',
    iconUrl: 'https://api.dofusdb.fr/img/items/23020.png',
    accent: '#ec4899',
    rewardLabel: 'Domakuro + Dorigami + Veilleurs + Stuff 199',
    roadmapId: 'dofus-veilleurs',
    stuffBracket: 199,
    milestones: [
      {
        id: 'st7-m1',
        label: 'Explorer l’Île de Pandala (Domakuro & Dorigami)',
        detail: 'Excellente montée en XP 150→190 avec des quêtes magnifiques et deux Dofus très utiles en PvM.',
        coord: { x: 20, y: -29, label: 'Zaap Pandala' },
      },
      {
        id: 'st7-m2',
        label: 'Découvrir les Dimensions Divines & Dofus des Veilleurs',
        detail: 'Enutrosor, Srambad, Xélorium et Écaflipus : profite des Portails Dimensionnels sur l’Accueil DODEX.',
        coord: { x: -22, y: -24, label: 'Tour des Voyageurs' },
      },
    ],
  },
  {
    id: 'stage-8-endgame-200',
    levelRange: 'Niv. 195 → 200',
    title: 'Endgame Niveau 200 : Quatuor Légendaire & Songes',
    subtitle: 'Abyssal, Ivoire, Ébène, Vulbis, Ocre et Songes Infinis',
    iconUrl: 'https://api.dofusdb.fr/img/items/23004.png',
    accent: '#f59e0b',
    rewardLabel: 'Stuff 200 Opti + 6 Dofus Primordiaux + Songes 200',
    roadmapId: 'dofus-vulbis',
    stuffBracket: 200,
    milestones: [
      {
        id: 'st8-m1',
        label: 'Débloquer le Dofus Abyssal (+1 PA ou +1 PM chaque tour)',
        detail: 'Sufokia sous-marine : l’un des meilleurs Dofus PvM solo du jeu.',
        coord: { x: 13, y: 26, label: 'Zaap Sufokia' },
      },
      {
        id: 'st8-m2',
        label: 'Lancer Vulbis (Parangon) + Ivoire + Ébène en parallèle',
        detail: 'Rentabilise chaque donjon 200 en cumulant tes objectifs de Dofus endgame dans DODEX.',
        coord: { x: -2, y: -24, label: 'Archipel des Écailles' },
      },
      {
        id: 'st8-m3',
        label: 'Finaliser ton Stuff 200 & attaquer les Songes Infinis',
        detail: 'Utilise le simulateur Poutch DPS, l’Assistant Forgemagie et l’onglet Songes 200 de DODEX !',
      },
    ],
  },
];
