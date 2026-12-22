import { DofusRoadmap } from '../types/dofus';

export const PROGRESSION_GUIDES: DofusRoadmap[] = [
  {
    id: 'guide-debutant-1-80',
    name: 'Guide Débutant — Premiers Pas (1 → 80)',
    subtitle: 'Pas à pas complet pour découvrir Dofus 3 Unity en monocompte sans jamais bloquer',
    category: 'Majeur',
    level: 1,
    difficulty: 1,
    estimatedHours: 'Découverte guidée',
    iconUrl: 'https://api.dofusdb.fr/img/items/25010.png',
    bannerAccent: '#22C55E',
    bonusText: 'Le parcours pensé pour les nouveaux joueurs : Incarnam 100%, Astrub, Chevalier d’Astrub, Dofus Argenté, Gelano Niv. 60, Dofus Cawotte et Dokoko.',
    prerequisites: [
      'Aucun prérequis — idéal dès le niveau 1 sur serveur monocompte (Dakal, Kourial, Mikhal…)',
      'Choisis 1 seul élément principal jusqu’au niveau 150 (réinitialisable gratuitement)',
      'Clique sur les pastilles [x, y] de DODEX pour te déplacer en 1 clic !',
    ],
    globalOptimizationTips: [
      'ASTUCE #1 : Fais les Challenges à chaque combat pour doubler ton XP et tes drops dès Incarnam.',
      'ASTUCE #2 : Dès 500 points de succès, équipe le Chevalier d’Astrub (Compagnon gratuit) pour doubler ta puissance en solo.',
      'ASTUCE #3 : Vends tes ressources de succès en Hôtel de Vente (jamais aux PNJ) pour financer ton Gelano (+1 PA) au niveau 60.',
    ],
    verifiedSources: [
      { name: 'Académie Débutant DODEX — Fiches illustrées', url: 'https://haylowof-pixel.github.io/dodex/' },
      { name: 'DofusDB — Encyclopédie Officielle', url: 'https://dofusdb.fr/fr/' },
    ],
    phases: [
      {
        id: 'deb-p1',
        title: 'Étape 1 — Incarnam (Niv. 1 → 20)',
        subtitle: 'Apprendre les bases du combat et boucler 100 % des succès d’Incarnam',
        optimizationTip: 'Vends tes drops d’Incarnam en HDV dès ton arrivée à Astrub : les ressources bas niveau partent vite pour les métiers !',
        quests: [
          {
            id: 'deb-q1',
            dofusdbId: 1621,
            name: 'Les bases d’Incarnam & Crypte de Kardorim',
            level: 10,
            zone: 'Incarnam',
            estimatedMinutes: 35,
            combatDifficulty: 'Facile',
            summary: 'Fais les quêtes du Temple, débloque le Zaap [-1,-3] et termine la Crypte de Kardorim [4,0] avec tes premiers succès.',
            steps: [
              {
                id: 'deb-q1-1',
                title: 'Zaap Incarnam & Quêtes de la Route des Âmes',
                description: 'Suis les PNJ du Temple et valide les combats rapides pour monter niveau 12.',
                coords: [{ x: -1, y: -3, label: 'Zaap Incarnam' }],
              },
              {
                id: 'deb-q1-2',
                title: 'Premier Donjon : Crypte de Kardorim',
                description: 'Entre dans la Crypte en [4,0] (solo ou à 2) et réussis les succès pour tes premiers Kamas.',
                coords: [{ x: 4, y: 0, label: 'Crypte de Kardorim' }, { x: 4, y: -3, label: 'Portail vers Astrub' }],
              },
            ],
          },
        ],
      },
      {
        id: 'deb-p2',
        title: 'Étape 2 — Astrub, Chevalier & Dofus Argenté (Niv. 20 → 50)',
        subtitle: 'Ton premier Dofus + le Tour du Monde + ton Compagnon solo gratuit',
        optimizationTip: 'Pense à sauvegarder le Zaap d’Astrub [5,-18] et à acheter quelques Potions de Rappel en HDV.',
        quests: [
          {
            id: 'deb-q2',
            dofusdbId: 2005,
            name: 'Lancer Le Tour du Monde & Conseil d’Astrub',
            level: 25,
            zone: 'Cité d’Astrub',
            estimatedMinutes: 60,
            combatDifficulty: 'Facile',
            summary: 'Prends « Le Tour du Monde » en [1,-15] puis enchaîne les quêtes principales d’Astrub pour débloquer ton Dofus Argenté.',
            steps: [
              {
                id: 'deb-q2-1',
                title: 'Parler à Metag Robill (Tour du Monde)',
                description: 'Cette quête te récompense pour chaque donjon du jeu : prends-la AVANT de faire les Champs ou le Bouftou !',
                coords: [{ x: 1, y: -15, label: 'Metag Robill' }, { x: 5, y: -18, label: 'Zaap Astrub' }],
              },
              {
                id: 'deb-q2-2',
                title: 'Conseil d’Astrub → Dofus Argenté',
                description: 'Termine les quêtes citoyennes d’Astrub pour récupérer le Dofus Argenté (soin automatique sous 20 % PV).',
                coords: [{ x: 4, y: -19, label: 'Conseil d’Astrub' }, { x: 6, y: -16, label: 'Brocante Kerubim' }],
              },
            ],
          },
        ],
      },
      {
        id: 'deb-p3',
        title: 'Étape 3 — Cap Niv. 60 : Gelano, Cawotte & Dokoko (Niv. 50 → 80)',
        subtitle: 'Passage en 8/9 PA, +60 Sagesse et régénération PV gratuite',
        optimizationTip: 'Ouvre l’onglet Équipements DODEX et sélectionne le palier Niveau 60 (mode Low-Cost si budget serré).',
        quests: [
          {
            id: 'deb-q3',
            dofusdbId: 834,
            name: 'Île des Wabbits (Cawotte) & Île de Moon (Dokoko)',
            level: 60,
            zone: 'Île Cawotte / Île de Moon',
            estimatedMinutes: 90,
            combatDifficulty: 'Donjon',
            summary: 'Enchaîne le Dofus Cawotte (+60 Sagesse) puis le Dokoko (soin 10 % PV) pour préparer ton entrée vers le Niveau 100.',
            steps: [
              {
                id: 'deb-q3-1',
                title: 'Île des Wabbits — Dofus Cawotte',
                description: 'Sauvegarde le Zaap [25,-4] et boucle les 2 donjons Wa Wabbit.',
                coords: [{ x: 25, y: -4, label: 'Zaap Cawotte' }, { x: 24, y: -7, label: 'Château du Wa' }],
              },
              {
                id: 'deb-q3-2',
                title: 'Île de Moon — Dokoko',
                description: 'Rejoins le Zaap [35,12] vers le niveau 75-80 pour débloquer le Dokoko.',
                coords: [{ x: 35, y: 12, label: 'Zaap Moon' }],
              },
            ],
          },
        ],
      },
    ],
  },
  {
    id: 'guide-route-1-200',
    name: 'Route Ultime 1 → 200',
    subtitle: 'Le Mega-Guide Optimisé (XP + Kamas + Dofus en parallèle)',
    category: 'Majeur',
    level: 1,
    difficulty: 2,
    estimatedHours: 'Progression complète',
    iconUrl: 'https://api.dofusdb.fr/img/items/23025.png',
    bannerAccent: '#E5A93C',
    bonusText: 'Enchaîne les meilleures zones et quêtes du jeu dans l\'ordre exact pour maximiser ton XP, tes Kamas et débloquer tous tes Dofus sans aucun aller-retour inutile.',
    prerequisites: [
      'Fonctionne en Solo comme en Team (1 à 8 comptes)',
      'Pense à activer chaque Zaap croisé dès le passage sur la map',
      'Lance « L\'éternelle moisson » (Ocre) dès le niveau 40 !',
    ],
    globalOptimizationTips: [
      'OPT #1 : Incarnam + Astrub + Tour du Monde 1-50 te propulsent niveau 60+ avec tes premiers millions de kamas en succès.',
      'OPT #2 : Dès le niveau 60-80, fais Cawotte + Dokoko : +60 Sagesse et 10% regen PV changent tout pour le leveling.',
      'OPT #3 : Niv. 100-150 : Enchaîne Frigost 1 (Royalmouth, Mansot, Ben) + Émeraude + Pourpre + Pandala.',
      'OPT #4 : Niv. 180-200 : Lance Vulbis (Parangon) + Abyssal + Ébène + Ivoire EN MÊME TEMPS pour rentabiliser chaque donjon 200.',
    ],
    verifiedSources: [
      { name: 'Dofus Pour Les Noobs — Guide de Progression', url: 'https://www.dofuspourlesnoobs.com/' },
      { name: 'DofusDB — Encyclopédie Live', url: 'https://dofusdb.fr/fr/' },
    ],
    phases: [
      {
        id: 'r200-p1',
        title: 'Palier 1 — Niv. 1 à 50 : Incarnam, Astrub & Tour du Monde',
        subtitle: 'Départ canon : Dofus Argenté + premiers succès donjons',
        optimizationTip: 'Prends les quêtes du Tour du Monde chez Metag Robill [1,-15] dès le niveau 20 pour doubler les récompenses de tes donjons !',
        quests: [
          {
            id: 'r200-q1',
            dofusdbId: 2005,
            name: 'Le tour du monde',
            level: 20,
            zone: 'Astrub / Monde des Douze',
            estimatedMinutes: 30,
            combatDifficulty: 'Donjon',
            summary: 'Lance la série de donjons du Tour du Monde qui t\'offre d\'énormes bonus XP/Kamas jusqu\'au niveau 200.',
            steps: [
              {
                id: 'r200-q1-1',
                title: 'Parler à Metag Robill',
                description: 'Rendez-vous en [1,-15] (Astrub) pour démarrer la série des donjons.',
                coords: [{ x: 1, y: -15, label: 'Metag Robill' }, { x: 5, y: -18, label: 'Zaap Astrub' }],
              },
            ],
          },
          {
            id: 'r200-q2',
            dofusdbId: 1958,
            name: 'Astrub 100% — Vers le Dofus Argenté',
            level: 20,
            zone: 'Cité d\'Astrub',
            estimatedMinutes: 45,
            combatDifficulty: 'Facile',
            summary: 'Boucle les quêtes principales d\'Astrub pour débloquer le Dofus Argenté et +200 000 kamas de succès.',
            steps: [
              {
                id: 'r200-q2-1',
                title: 'Conseil d\'Astrub & Quêtes citoyennes',
                description: 'Enchaîne les quêtes de Fallanster, Kerubim et de la Milice autour d\'Astrub.',
                coords: [{ x: 4, y: -19, label: 'Conseil d\'Astrub' }, { x: 6, y: -16, label: 'Brocante Kerubim' }],
              },
            ],
          },
        ],
      },
      {
        id: 'r200-p2',
        title: 'Palier 2 — Niv. 50 à 110 : Wabbits, Moon & Émeraude',
        subtitle: 'Cawotte (+60 Sagesse) → Dokoko → Dofus Émeraude',
        optimizationTip: 'Passe par l\'Arbre Hakam [-55,15] dès le niveau 40+ pour lancer l\'Ocre en tâche de fond.',
        quests: [
          {
            id: 'r200-q3',
            dofusdbId: 834,
            name: 'Île des Wabbits — Dofus Cawotte',
            level: 60,
            zone: 'Île de la Cawotte',
            estimatedMinutes: 60,
            combatDifficulty: 'Donjon',
            summary: 'Fais les deux donjons Wa Wabbit et récupère tes +60 Sagesse gratuits.',
            steps: [
              {
                id: 'r200-q3-1',
                title: 'Zaap Cawotte & Château du Wa',
                description: 'Direction [25,-4] puis Château du Wa [24,-7] et Terrier [24,-13].',
                coords: [{ x: 25, y: -4, label: 'Zaap Cawotte' }, { x: 24, y: -7, label: 'Château du Wa' }],
              },
            ],
          },
          {
            id: 'r200-q4',
            dofusdbId: 1670,
            name: 'Île de Moon — Dokoko',
            level: 80,
            zone: 'Île de Moon',
            estimatedMinutes: 60,
            combatDifficulty: 'Donjon',
            summary: 'Débloque le Dokoko qui rendra tous tes combats solo suivants 2x plus simples.',
            steps: [
              {
                id: 'r200-q4-1',
                title: 'Plage de la Tortue & Jungle de Moon',
                description: 'Passe par le Zaap [35,12] et boucle les quêtes Kannibouls + Moon.',
                coords: [{ x: 35, y: 12, label: 'Zaap Moon' }, { x: 31, y: 8, label: 'Donjon Moon' }],
              },
            ],
          },
        ],
      },
      {
        id: 'r200-p3',
        title: 'Palier 3 — Niv. 110 à 175 : Frigost, Pourpre & Pandala',
        subtitle: 'XP massive, Kamas via succès Frigost & premiers Dofus majeurs',
        quests: [
          {
            id: 'r200-q5',
            dofusdbId: 1521,
            name: 'Dofus Pourpre & Frigost I',
            level: 120,
            zone: 'Frigost / Minotoror',
            estimatedMinutes: 90,
            combatDifficulty: 'Donjon',
            summary: 'Combine les quêtes de la Bourgade de Frigost [-78,-41] avec ton Dofus Pourpre (+80 Puissance).',
            steps: [
              {
                id: 'r200-q5-1',
                title: 'Débarquer à la Bourgade de Frigost',
                description: 'Prends le bateau en [-34,-16] ou le Zaap [-78,-41] et lance « Bienvenue à Frigost ».',
                coords: [{ x: -78, y: -41, label: 'Zaap Frigost' }, { x: -78, y: -42, label: 'Maire Cantille' }],
              },
            ],
          },
        ],
      },
      {
        id: 'r200-p4',
        title: 'Palier 4 — Niv. 180 à 200 : Le Quatuor Endgame',
        subtitle: 'Vulbis + Abyssal + Ébène + Ivoire en synergie',
        quests: [
          {
            id: 'r200-q6',
            dofusdbId: 2079,
            name: 'Synergie Parangon & Donjons 200',
            level: 200,
            zone: 'Monde des Douze (Donjons 200)',
            estimatedMinutes: 180,
            combatDifficulty: 'Donjon',
            summary: 'Active la quête du Parangon de Puissance puis fais les donjons 200 de l\'Abyssal, Ébène, Ivoire et Frigost 3.',
            steps: [
              {
                id: 'r200-q6-1',
                title: 'Activer le Parangon + Base Abyssale',
                description: 'Lance en [-3,24] (Vulbis) puis enchaîne Sufokia [23,24] (Dantinéa / Meno / Koutoulou).',
                coords: [{ x: -3, y: 24, label: 'Dragoeufs (Parangon)' }, { x: 23, y: 24, label: 'Abysses Sufokia' }],
              },
            ],
          },
        ],
      },
    ],
  },

  {
    id: 'guide-frigost',
    name: 'Île de Frigost (I, II & III)',
    subtitle: 'Du Royalmouth jusqu\'au Comte Harebourg & Dofus des Glaces',
    category: 'Majeur',
    level: 110,
    difficulty: 4,
    estimatedHours: '15 – 25 h',
    iconUrl: 'https://api.dofusdb.fr/img/items/23005.png',
    bannerAccent: '#60A5FA',
    bonusText: 'Débloque le Dofus des Glaces (+25 Dommages fixes dans tous les éléments), des millions de kamas en succès et les meilleurs donjons XP.',
    prerequisites: [
      'Niveau 110 pour Frigost I, 150 pour Frigost II, 190+ pour Frigost III',
      'Accès bateau en [-34,-16] (Port de Givrefoux)',
    ],
    globalOptimizationTips: [
      'OPT #1 : Valide la quête « La marche de l\'impératrice » et les quêtes journalières de la bourgade pour monter tes Kamas de Glace sans effort.',
      'OPT #2 : Garde tes ressources de boss Frigost II & III — elles se revendent très bien ou servent aux crafts endgame (Strigide, Padgref, Cycloïde).',
    ],
    verifiedSources: [
      { name: 'Dofus Pour Les Noobs — Dofus des Glaces', url: 'https://www.dofuspourlesnoobs.com/dofus-des-glaces.html' },
    ],
    phases: [
      {
        id: 'frig-p1',
        title: 'Frigost I — La Bourgade & Royalmouth → Ben le Ripate',
        subtitle: 'Ouverture de l\'île et premiers donjons glacés',
        quests: [
          {
            id: 'fg-1',
            dofusdbId: 910,
            name: 'Tour d\'horizon (Frigost I)',
            level: 110,
            zone: 'Bourgade de Frigost',
            estimatedMinutes: 35,
            combatDifficulty: 'Donjon',
            summary: 'Battez le Royalmouth, Mansot Royal, Ben le Ripate et l\'Obsidiantre pour débloquer Frigost II.',
            steps: [
              {
                id: 'fg-1-1',
                title: 'Serre du Royalmouth & Bourgade',
                description: 'Rejoignez le Zaap Bourgade [-78,-41] puis la Serre du Royalmouth en [-74,-32].',
                coords: [{ x: -78, y: -41, label: 'Zaap Bourgade' }, { x: -74, y: -32, label: 'Donjon Royalmouth' }],
              },
            ],
          },
        ],
      },
      {
        id: 'frig-p2',
        title: 'Frigost III — Château du Comte Harebourg',
        subtitle: 'Nileza, Missiz Frizz, Sylargh, Klime & Comte Harebourg',
        quests: [
          {
            id: 'fg-2',
            dofusdbId: 917,
            name: 'Assaut sur le Château de Harebourg',
            level: 200,
            zone: 'Château de Frigost',
            estimatedMinutes: 90,
            combatDifficulty: 'Donjon',
            summary: 'Vainquez les 4 lieutenants puis le Comte Harebourg pour décrocher le Dofus des Glaces !',
            steps: [
              {
                id: 'fg-2-1',
                title: 'Accès Donjon Comte Harebourg',
                description: 'Rendez-vous au Village Enseveli [-77,-73] puis au Château de Harebourg en [-66,-75].',
                coords: [{ x: -77, y: -73, label: 'Zaap Enseveli' }, { x: -66, y: -75, label: 'Donjon Harebourg' }],
                combatTip: 'Consulte l\'onglet Boss & Strat pour le schéma exact des rotations horaires (Pi/2, Pi, 3Pi/2) du Comte Harebourg !',
              },
            ],
          },
        ],
      },
    ],
  },

  {
    id: 'guide-pandala',
    name: 'Île de Pandala (3 Dofus)',
    subtitle: 'Domakuro, Dorigami & Dofus Tacheté',
    category: 'Majeur',
    level: 100,
    difficulty: 4,
    estimatedHours: '12 – 22 h',
    iconUrl: 'https://api.dofusdb.fr/img/items/23008.png',
    bannerAccent: '#10B981',
    bonusText: 'Une seule grande zone magnifique qui te récompense avec 3 Dofus ultra-puissants : Domakuro (Niv. 120), Dorigami (Niv. 150) et Dofus Tacheté (Niv. 180) !',
    prerequisites: [
      'Quête d\'accès pont de Pandala [12,-21]',
      'Niv. 120 pour Domakuro, 150 pour Dorigami, 200 pour Tacheté (Amirukam & Imagami)',
    ],
    globalOptimizationTips: [
      'OPT #1 : Les quêtes de Pandala suivent un fil narratif ultra fluide autour du Zaap [20,-29] : fais les donjons de chaque quartier élémentaire dans l\'ordre (Feudala → Akwadala → Terrdala → Aerdala).',
    ],
    verifiedSources: [
      { name: 'Dofus Pour Les Noobs — Pandala', url: 'https://www.dofuspourlesnoobs.com/pandala.html' },
    ],
    phases: [
      {
        id: 'pand-p1',
        title: 'L\'Éveil de Pandala — Domakuro & Dorigami',
        subtitle: 'Les 4 quartiers élémentaires & esprits de Pandala',
        quests: [
          {
            id: 'pd-1',
            dofusdbId: 1781,
            name: 'Arrivée à Pandala & Esprits Élémentaires',
            level: 100,
            zone: 'Village de Pandala',
            estimatedMinutes: 45,
            combatDifficulty: 'Moyen',
            summary: 'Active le Zaap de Pandala [20,-29] et débloque les trames du Domakuro et Dorigami.',
            steps: [
              {
                id: 'pd-1-1',
                title: 'Pont & Village de Pandala',
                description: 'Traversez le pont en [12,-21] et activez le Zaap en [20,-29].',
                coords: [{ x: 12, y: -21, label: 'Pont de Pandala' }, { x: 20, y: -29, label: 'Zaap Pandala' }],
              },
            ],
          },
        ],
      },
    ],
  },

  {
    id: 'guide-alignement',
    name: 'Alignement Bonta / Brâkmar (1 → 100)',
    subtitle: 'Prérequis obligatoire du Dofus Ivoire + Ornement',
    category: 'Endgame',
    level: 100,
    difficulty: 4,
    estimatedHours: '15 – 25 h',
    iconUrl: 'https://api.dofusdb.fr/img/items/23011.png',
    bannerAccent: '#38BDF8',
    bonusText: 'Débloque l\'accès au Dofus Ivoire (+40 Résistances fixes & -50% dégâts 1re attaque) ainsi que les ordres d\'alignement et ornements exclusifs.',
    prerequisites: [
      'Choisir sa cité : Bonta [-32,-56] (Amayiro) ou Brâkmar [-26,35] (Oto Mustam)',
      'Prévoir un peu de budget pour les ressources d\'artisanat & potions de cité',
    ],
    globalOptimizationTips: [
      'OPT #1 : Garde toujours des Potions de Bonta / Brâkmar en raccourci rapide : tu vas faire des dizaines d\'allers-retours à la Milice.',
      'OPT #2 : Fais les quêtes d\'alignement par tranches de 10 en parallèle de tes autres sessions pour ne jamais saturer.',
    ],
    verifiedSources: [
      { name: 'Dofus Pour Les Noobs — Quêtes d\'Alignement', url: 'https://www.dofuspourlesnoobs.com/quetes-dalignement.html' },
    ],
    phases: [
      {
        id: 'align-p1',
        title: 'Milices de Bonta & Brâkmar (Quêtes 1 à 100)',
        subtitle: 'Lancement auprès d\'Amayiro ou Oto Mustam',
        quests: [
          {
            id: 'al-1',
            dofusdbId: 1905,
            name: 'Milice & Progression 1 → 100',
            level: 100,
            zone: 'Bonta / Brâkmar',
            estimatedMinutes: 120,
            combatDifficulty: 'Moyen',
            summary: 'Rejoignez la milice de votre cité pour lancer et enchaîner les 100 quêtes d\'alignement.',
            steps: [
              {
                id: 'al-1-1',
                title: 'Rejoindre la Milice de votre cité',
                description: 'Bonta : Milice en [-33,-56] (Amayiro) • Brâkmar : Tour de Brâkmar en [-26,34] (Oto Mustam).',
                coords: [{ x: -33, y: -56, label: 'Milice Bonta' }, { x: -26, y: 34, label: 'Tour Brâkmar' }],
              },
            ],
          },
        ],
      },
    ],
  },
];
