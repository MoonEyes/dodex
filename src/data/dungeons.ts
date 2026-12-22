export interface BossAchievement {
  id: string;
  name: string;
  difficulty: 'Facile' | 'Moyen' | 'Difficile' | 'Extrême';
  tip: string;
}

export interface DungeonBoss {
  id: string;
  name: string;
  dungeonName: string;
  level: number;
  zone: string;
  imgUrl: string;
  entrance: { x: number; y: number; label: string };
  difficulty: 1 | 2 | 3 | 4 | 5;
  delockSteps: string[];
  combatStrategy: string[];
  dangerAlerts: string[];
  recommendedClasses: string[];
  achievements: BossAchievement[];
  dplnUrl: string;
}

export const DUNGEON_BOSSES: DungeonBoss[] = [
  {
    id: 'crocabulia',
    name: 'Crocabulia',
    dungeonName: 'Sanctuaire de Dragoeufs / Crocabulia',
    level: 200,
    zone: 'Archipel des Écailles (Vulbis)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/479.png',
    entrance: { x: -81, y: -17, label: 'Donjon Crocabulia' },
    difficulty: 4,
    delockSteps: [
      'Crocabulia est vulnérable dès le début mais gagne des boosts massifs si vous laissez ses invocations/œufs éclore.',
      'Éliminez les monstres de soutien rapidement et contrôlez son placement (retrait PM / pesanteur utile).',
      'Évitez de rester aligné devant elle sous peine de subir son souffle de zone dévastateur.',
    ],
    combatStrategy: [
      'Gardez un placement écarté (minimum 3 cases entre alliés) pour éviter les dégâts de zone.',
      'Un Pandawa ou un Crâ/Féca rend le contrôle de la salle très confortable.',
      'Requis pour le Dofus Vulbis (quête « Elle n\'a pas fini d\'aimer la viande ») et excellent farm Parangon !',
    ],
    dangerAlerts: [
      'Ne laissez jamais plusieurs alliés en ligne avec Crocabulia.',
      'Attention à l\'érosion et aux gros coups mêlée si vous êtes mal protégé.',
    ],
    recommendedClasses: ['Pandawa', 'Crâ', 'Féca', 'Eniripsa', 'Bellaphone'],
    achievements: [
      { id: 'croc-duo', name: 'Duo (≤ 20 tours)', difficulty: 'Difficile', tip: 'Un duo Distance (Crâ + Enu/Féca) ou Panda Tank + DPS distance passe très bien en kitant.' },
      { id: 'croc-blitz', name: 'Blitzkrieg', difficulty: 'Moyen', tip: 'Focus un monstre à la fois et terminez-le dans le même tour avant qu\'il ne rejoue.' },
      { id: 'croc-hardi', name: 'Hardi', difficulty: 'Difficile', tip: 'Prévoyez des boucliers (Féca/Zobal/Émeraude) pour finir au CàC sans mourir.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/sanctuaire-de-dragoeufs.html',
  },
  {
    id: 'comte-harebourg',
    name: 'Comte Harebourg',
    dungeonName: 'Donjon du Comte Harebourg',
    level: 200,
    zone: 'Château de Frigost (Frigost III)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/993.png',
    entrance: { x: -66, y: -75, label: 'Château Harebourg' },
    difficulty: 5,
    delockSteps: [
      'Tour 1 à 4, le Comte applique une rotation horaire (Pi/2 = 90°, Pi = 180°, 3Pi/2 = 270°) autour de la cible quand vous tapez un ennemi !',
      'Pour rendre le Comte vulnérable : placez-vous de sorte qu\'un monstre ou allié finisse téléporté à l\'endroit exact requis ou utilisez sa mécanique de symétrie selon son état Pi.',
      'Tuez les monstres annexes (Strigide, Nocturlabe, Cycloïde) en priorité : leurs états compliquent la lecture de la map.',
    ],
    combatStrategy: [
      'Apprenez la règle des quarts de tour : Pi/2 = 90° sens horaire, Pi = symétrie centrale (180°), 3Pi/2 = 90° anti-horaire.',
      'En mode Pi (180°), tapez simplement en ligne ou diagonale pour prévoir exactement où vous atterrissez.',
      'Dofus Ivoire + bonnes résistances Critiques recommandés.',
    ],
    dangerAlerts: [
      'Si vous vous téléportez sur la case d\'un allié ou d\'un obstacle fatal, vous subissez de très lourds dégâts (ou OS).',
      'Vérifiez toujours l\'état Pi actuel du Comte en haut de sa barre d\'effets avant de taper !',
    ],
    recommendedClasses: ['Pandawa', 'Iop', 'Eliotrope', 'Crâ', 'Féca'],
    achievements: [
      { id: 'har-duo', name: 'Duo (≤ 20 tours)', difficulty: 'Extrême', tip: 'Eliotrope + Iop ou Panda + Roublard / Crâ : nettoyez les mobs très vite pour gérer Harebourg seul.' },
      { id: 'har-statue', name: 'Statue', difficulty: 'Difficile', tip: 'Terminez votre tour sur votre case de départ (attention aux téléportations Pi qui déplacent votre case !).' },
      { id: 'har-versatile', name: 'Versatile', difficulty: 'Moyen', tip: 'N\'utilisez jamais le même sort 2 fois dans le même tour (très facile en Multi-éléments).' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/donjon-du-comte-harebourg.html',
  },
  {
    id: 'dantinea',
    name: 'Dantinéa',
    dungeonName: 'Palais de Dantinéa',
    level: 200,
    zone: 'Profondeurs de Sufokia (Abyssal & Parangon)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/1321.png',
    entrance: { x: 23, y: 24, label: 'Base Abyssale Sufokia' },
    difficulty: 4,
    delockSteps: [
      'Dantinéa est invulnérable tant qu\'elle n\'a pas été touchée par la mécanique de ses Coquillages / Écume.',
      'Poussez ou déplacez Dantinéa / ses monstres selon les glyphes d\'eau pour briser son invulnérabilité pendant 1 tour.',
      'Une fois délock, burst massif en 1 à 2 tours !',
    ],
    combatStrategy: [
      'Un des MEILLEURS donjons 200 pour farmer le Parangon de Puissance (Vulbis) rapidement en team.',
      'Le retrait PM + placement (Pandawa, Enutrof, Crâ) rend la salle ultra propre.',
    ],
    dangerAlerts: [
      'Les monstres de la zone poussent et attirent beaucoup : ne restez pas collé aux murs si vous manquez de rési poussée.',
    ],
    recommendedClasses: ['Pandawa', 'Crâ', 'Enutrof', 'Féca', 'Forgelance'],
    achievements: [
      { id: 'dant-duo', name: 'Duo', difficulty: 'Difficile', tip: 'Crâ + Enu ou Panda + DPS distance : tenez les mobs à distance et délockez proprement.' },
      { id: 'dant-premier', name: 'Premier', difficulty: 'Difficile', tip: 'Focus Dantinéa dès le délock tour 2-3 avant de tuer les autres monstres.' },
      { id: 'dant-pusi', name: 'Pusillanime', difficulty: 'Moyen', tip: 'Ne terminez jamais au CàC d\'un ennemi — très naturel en compo distance.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/palais-de-dantinea.html',
  },
  {
    id: 'capitaine-meno',
    name: 'Capitaine Meno',
    dungeonName: 'Bateau du Chouque / Vaisseau du Capitaine Meno',
    level: 200,
    zone: 'Profondeurs de Sufokia (Abyssal & Parangon)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/1430.png',
    entrance: { x: 24, y: 26, label: 'Donjon Meno' },
    difficulty: 4,
    delockSteps: [
      'Le Capitaine Meno est invulnérable tant que vous ne l\'avez pas soigné ou fait subir sa mécanique de Crabe / Cible.',
      'Enlevez son invulnérabilité en gérant ses invocations et son placement près de ses alliés, puis burst.',
    ],
    combatStrategy: [
      'Donjon très prisé en farm rapide Parangon + Dofus Abyssal.',
      'Attention aux dommages de poussée et aux invocations qui gênent les lignes de vue.',
    ],
    dangerAlerts: [
      'Évitez de laisser le Capitaine Meno accumuler ses boosts de dommages en mêlée.',
    ],
    recommendedClasses: ['Pandawa', 'Iop', 'Crâ', 'Féca', 'Sacrieur'],
    achievements: [
      { id: 'meno-duo', name: 'Duo', difficulty: 'Moyen', tip: 'Très accessible en Duo Tank/Distance ou Panda + DPS.' },
      { id: 'meno-dernier', name: 'Dernier', difficulty: 'Facile', tip: 'Nettoyez tous les pirates d\'abord puis délockez et achevez Meno.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/vaisseau-du-capitaine-meno.html',
  },
  {
    id: 'koutoulou',
    name: 'Larve de Koutoulou',
    dungeonName: 'Temple de Koutoulou',
    level: 200,
    zone: 'Profondeurs de Sufokia (Abyssal & Ébène)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/1423.png',
    entrance: { x: 25, y: 23, label: 'Temple Koutoulou' },
    difficulty: 5,
    delockSteps: [
      'La Larve de Koutoulou gère une jauge de Folie : chaque sort lancé près d\'elle ou à distance influe sur votre état de Folie.',
      'Rendez-la vulnérable en gérant les seuils de Folie sans basculer en perte de contrôle, puis enchaînez le burst.',
    ],
    combatStrategy: [
      'Surveillez attentivement votre compteur de Folie à chaque tour (les alliés proches se transmettent des effets).',
      'Féca / Eniripsa / Bellaphone apportent une survie précieuse sur les vagues de dégâts.',
    ],
    dangerAlerts: [
      'Trop de Folie = perte de contrôle / gros dégâts subis ! Gardez vos distances entre alliés.',
    ],
    recommendedClasses: ['Pandawa', 'Féca', 'Crâ', 'Eniripsa', 'Bellaphone'],
    achievements: [
      { id: 'kout-duo', name: 'Duo', difficulty: 'Extrême', tip: 'Optimisez vos résistances et nettoyez rapidement les monstres de soutien.' },
      { id: 'kout-liberte', name: 'Liberté', difficulty: 'Moyen', tip: 'Ne retirez ni PA, ni PM, ni PO — privilégiez le pur DPS et le placement.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/temple-de-koutoulou.html',
  },
  {
    id: 'ilyzaelle',
    name: 'Ilyzaelle',
    dungeonName: 'Belvédère d\'Ilyzaelle',
    level: 200,
    zone: 'Cania (Ivoire & Ébène)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/1628.png',
    entrance: { x: -24, y: -33, label: 'Belvédère Ilyzaelle' },
    difficulty: 5,
    delockSteps: [
      'Ilyzaelle devient vulnérable lorsqu\'elle change de forme / subit la mécanique liée à ses totems et états élémentaires.',
      'Alternez vos placements autour de ses zones pour éviter son énorme burst et déclencher sa phase de vulnérabilité.',
    ],
    combatStrategy: [
      'Donjon à vagues / phases : gardez vos cooldowns de survie (Rempart, Trêve, Boucliers) pour l\'arrivée des renforts.',
      'Indispensable pour le Dofus Ivoire et le Dofus Ébène.',
    ],
    dangerAlerts: [
      'Ses dégâts augmentent drastiquement si vous ratez le délock ou laissez les monstres vivants.',
    ],
    recommendedClasses: ['Pandawa', 'Féca', 'Eliotrope', 'Iop', 'Crâ'],
    achievements: [
      { id: 'ily-duo', name: 'Duo', difficulty: 'Extrême', tip: 'Compo à très fort burst (Elio/Iop ou Panda/Roublard) pour gérer les phases sans être submergé.' },
      { id: 'ily-blitz', name: 'Blitzkrieg', difficulty: 'Difficile', tip: 'Coordonnez vos tours de burst pour finir chaque cible entamée dans le même tour.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/belvedere-dilyzaelle.html',
  },
  {
    id: 'solar',
    name: 'Solar',
    dungeonName: 'Tour de Solar',
    level: 200,
    zone: 'Tour de la Fratrie (Ivoire & Ébène)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/1661.png',
    entrance: { x: -16, y: -24, label: 'Tour de Solar' },
    difficulty: 5,
    delockSteps: [
      'Solar possède une mécanique de cycle Jour / Nuit (Éclipse) liée à ses monstres.',
      'Alignez l\'état des monstres ou déclenchez le changement de phase pour rendre Solar vulnérable et le focus.',
    ],
    combatStrategy: [
      'Le contrôle de map (Pandawa tank) simplifie énormément la gestion des états de Solar.',
      'Prévoyez du débuff et de bonnes résistances Feu/Air.',
    ],
    dangerAlerts: [
      'En phase Solaire active, Solar frappe extrêmement fort en zone : utilisez vos réductions de dégâts.',
    ],
    recommendedClasses: ['Pandawa', 'Féca', 'Crâ', 'Eniripsa', 'Huppermage'],
    achievements: [
      { id: 'sol-duo', name: 'Duo', difficulty: 'Extrême', tip: 'Panda Tank + DPS burst (Iop/Roublard/Sram) pour contrôler les cycles.' },
      { id: 'sol-dernier', name: 'Dernier', difficulty: 'Moyen', tip: 'Tuez tous les autres monstres de la salle avant de finir Solar.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/tour-de-solar.html',
  },
  {
    id: 'bethel',
    name: 'Bethel Akarna',
    dungeonName: 'Pyramide Maudite (Bethel)',
    level: 200,
    zone: 'Saharach (Ivoire & Ébène)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/1670.png',
    entrance: { x: 15, y: -58, label: 'Zaap Saharach' },
    difficulty: 5,
    delockSteps: [
      'Bethel alterne des glyphes de malédiction / sable sur la carte.',
      'Déplacez-le ou déclenchez le retrait de son invulnérabilité en respectant l\'ordre des glyphes puis focus.',
    ],
    combatStrategy: [
      'Très bonne mobilité indispensable (Vulbis / Abyssal / sorts de TP).',
      'Gardez vos distances avec ses monstres qui retirent beaucoup de PM/PA.',
    ],
    dangerAlerts: [
      'Ne terminez jamais sur les glyphes mortels de Bethel.',
    ],
    recommendedClasses: ['Pandawa', 'Crâ', 'Féca', 'Eliotrope', 'Forgelance'],
    achievements: [
      { id: 'beth-duo', name: 'Duo', difficulty: 'Extrême', tip: 'Duo mobile avec fort sustain ou burst portails.' },
      { id: 'beth-collant', name: 'Collant', difficulty: 'Difficile', tip: 'Terminez collé à un allié (ou une invocation) à chaque tour.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/pyramide-maudite.html',
  },
  {
    id: 'servitude',
    name: 'Servitude',
    dungeonName: 'Trône de Servitude',
    level: 200,
    zone: 'Cavaliers de l\'Eliocalypse',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/1958.png',
    entrance: { x: -25, y: 12, label: 'Zone Eliocalypse' },
    difficulty: 5,
    delockSteps: [
      'Servitude impose une mécanique stricte de Soumission / Révolte (ne pas dépasser certains seuils / respecter les ordres).',
      'Respectez la condition du tour (taper / ne pas bouger / utiliser un PA spécifique) pour casser son invulnérabilité sans être puni.',
    ],
    combatStrategy: [
      'Un des combats les plus techniques du jeu : lisez chaque état d\'ordre de Servitude au début de votre tour.',
      'Panda Tank + Féca + 2 gros DPS (ou Eliotrope/Iop) est la valeur sûre.',
    ],
    dangerAlerts: [
      'Désobéir à un ordre de Servitude déclenche une lourde punition sur toute l\'équipe.',
    ],
    recommendedClasses: ['Pandawa', 'Féca', 'Eliotrope', 'Iop', 'Bellaphone'],
    achievements: [
      { id: 'serv-duo', name: 'Duo', difficulty: 'Extrême', tip: 'Exige une maîtrise parfaite des ordres de Servitude — Elio/Iop ou Panda/Roublard.' },
      { id: 'serv-hardi', name: 'Hardi', difficulty: 'Extrême', tip: 'Terminez au CàC avec protection Féca / Émeraude / Ivoire.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/trone-de-servitude.html',
  },
  {
    id: 'guerre',
    name: 'Guerre',
    dungeonName: 'Bataille de Guerre',
    level: 200,
    zone: 'Cavaliers de l\'Eliocalypse',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/1985.png',
    entrance: { x: -25, y: 12, label: 'Zone Eliocalypse' },
    difficulty: 5,
    delockSteps: [
      'Guerre gagne en puissance à chaque coup et possède une invulnérabilité liée à son étendard / posture de combat.',
      'Contrôlez son étendard et ses déplacements pour le rendre vulnérable sans prendre son OS en mêlée.',
    ],
    combatStrategy: [
      'Un tank dédié (Pandawa / Sacrieur / Féca) qui encaisse Guerre pendant que l\'équipe nettoie les mobs.',
      'Les équipements de Guerre (Heaume, Solerets, Forteresse) sont parmi les meilleurs stuffs mêlée/tank du jeu !',
    ],
    dangerAlerts: [
      'Guerre tape extrêmement fort au CàC : ne laissez jamais un DPS fragile à sa portée.',
    ],
    recommendedClasses: ['Pandawa', 'Féca', 'Iop', 'Crâ', 'Zobal'],
    achievements: [
      { id: 'gue-duo', name: 'Duo', difficulty: 'Extrême', tip: 'Kiting extrême ou Panda Tank + gros DPS mono-cible.' },
      { id: 'gue-dernier', name: 'Dernier', difficulty: 'Moyen', tip: 'Tuez toute son armée d\'abord tout en gardant Guerre isolé.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/bataille-de-guerre.html',
  },
  {
    id: 'minotot',
    name: 'Minotot',
    dungeonName: 'Salle du Minotot',
    level: 160,
    zone: 'Île du Minotoror (Dofus Pourpre)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/459.png',
    entrance: { x: -42, y: -17, label: 'Labyrinthe Minotoror' },
    difficulty: 3,
    delockSteps: [
      'Pas d\'invulnérabilité complexe : tuez le Minotoror (s\'il est présent) ou les monstres de soutien rapidement.',
      'Attention : le Minotot renvoie des sorts/boosts et invoque des monstres pénibles si le combat traîne.',
    ],
    combatStrategy: [
      'Indispensable pour le Dofus Pourpre ! Restez à bonne distance et débuffez ses boosts.',
      'Un retrait PM (Enu/Crâ/Sadida) le rend totalement inoffensif.',
    ],
    dangerAlerts: [
      'Attention à son sort de dégâts de zone et au retrait PA/PM des monstres du labyrinthe.',
    ],
    recommendedClasses: ['Crâ', 'Enutrof', 'Iop', 'Féca', 'Forgelance'],
    achievements: [
      { id: 'tot-duo', name: 'Duo (≤ 20 tours)', difficulty: 'Facile', tip: 'Très simple à 2 persos niv. 150+ en gardant la distance.' },
      { id: 'tot-premier', name: 'Premier', difficulty: 'Moyen', tip: 'Focus le Minotot directement tour 1-3.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/salle-du-minotot.html',
  },
  {
    id: 'moon',
    name: 'Moon',
    dungeonName: 'Jungle Interdite (Moon)',
    level: 100,
    zone: 'Île de Moon (Dokoko)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/123.png',
    entrance: { x: 31, y: 8, label: 'Donjon Moon' },
    difficulty: 2,
    delockSteps: [
      'Moon invoque le Darkli Moon : tapez le Darkli Moon pour réduire les résistances de Moon et éviter ses énormes coups.',
      'Éliminez les Totems élémentaires qui boostent Moon.',
    ],
    combatStrategy: [
      'Requis pour le Dokoko ! Restez mobile pour éviter les marteaux de Moon au corps-à-corps.',
      'Très rentable en kamas grâce aux succès faciles.',
    ],
    dangerAlerts: [
      'Le marteau de Moon au CàC peut one-shot un personnage bas niveau : restez à distance !',
    ],
    recommendedClasses: ['Crâ', 'Féca', 'Eniripsa', 'Sadida', 'Bellaphone'],
    achievements: [
      { id: 'moon-duo', name: 'Duo', difficulty: 'Facile', tip: 'Facile dès le niveau 90-100 en jouant distance.' },
      { id: 'moon-pusi', name: 'Pusillanime', difficulty: 'Facile', tip: 'Ne finissez jamais au CàC d\'un ennemi : parfait pour ce combat.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/donjon-moon.html',
  },
  {
    id: 'misere',
    name: 'Misère',
    dungeonName: 'Sanctuaire de Misère',
    level: 200,
    zone: 'Cavaliers de l\'Eliocalypse',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/1966.png',
    entrance: { x: -25, y: 12, label: 'Zone Eliocalypse' },
    difficulty: 5,
    delockSteps: [
      'Misère alterne ses états d\'invulnérabilité selon les entités présentes et ses glyphes de souffrance.',
      'Neutralisez les monstres de soutien sans vous regrouper, puis appliquez le placement requis pour briser son invulnérabilité.',
    ],
    combatStrategy: [
      'Un des 4 Cavaliers : les résistances fixes (Ivoire) et le débuff sont précieux.',
      'Pandawa Tank + Féca + 2 DPS distance est la composition la plus sécurisante.',
    ],
    dangerAlerts: [
      'Attention aux dégâts massifs de zone si plusieurs alliés cumulent les malus de Misère.',
    ],
    recommendedClasses: ['Pandawa', 'Féca', 'Crâ', 'Eniripsa', 'Bellaphone'],
    achievements: [
      { id: 'mis-duo', name: 'Duo', difficulty: 'Extrême', tip: 'Compo à très haut sustain ou portails Eliotrope pour kiter les monstres.' },
      { id: 'mis-dernier', name: 'Dernier', difficulty: 'Difficile', tip: 'Nettoyez toute la salle avant d\'achever Misère.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/sanctuaire-de-misere.html',
  },
  {
    id: 'kabahal',
    name: 'Kabahal',
    dungeonName: 'Trône de Kabahal',
    level: 200,
    zone: 'Cauchemar des Ravageurs (Endgame)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/2192.png',
    entrance: { x: -25, y: 12, label: 'Cauchemar Ravageurs' },
    difficulty: 5,
    delockSteps: [
      'Kabahal impose une gestion stricte des portails / zones d\'ombre sur la carte.',
      'Utilisez le placement pour déclencher sa phase vulnérable et concentrez votre burst en 1 à 2 tours.',
    ],
    combatStrategy: [
      'Donjon très rentable pour les ressources endgame 200 et les succès Cauchemar.',
      'Prévoyez de fortes résistances Air/Terre et un bon retrait PM.',
    ],
    dangerAlerts: [
      'Ses attaques de fin de phase punissent sévèrement les personnages mal placés.',
    ],
    recommendedClasses: ['Pandawa', 'Féca', 'Crâ', 'Eliotrope', 'Forgelance'],
    achievements: [
      { id: 'kab-duo', name: 'Duo', difficulty: 'Extrême', tip: 'Optimisez vos tours de burst sur les fenêtres de délock.' },
      { id: 'kab-blitz', name: 'Blitzkrieg', difficulty: 'Extrême', tip: 'Terminez chaque cible entamée dans le même tour.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/trone-de-kabahal.html',
  },
  {
    id: 'reine-des-voleurs',
    name: 'Reine des Voleurs',
    dungeonName: 'Cour sombre (Srambad)',
    level: 200,
    zone: 'Dimension Srambad',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/1141.png',
    entrance: { x: -22, y: -24, label: 'Tour des Voyageurs' },
    difficulty: 5,
    delockSteps: [
      'Donjon à vagues de 5 tours ! La Reine des Voleurs invoque des Bombes : faites exploser une bombe sur elle ou poussez-la selon sa mécanique pour la rendre vulnérable.',
      'Gère les vagues rapidement pour ne jamais te faire déborder par les renforts Srambad.',
    ],
    combatStrategy: [
      'Le burst de zone (Forgelance, Crâ, Iop, Féca) est roi dans les donjons à vagues.',
      'Un Pandawa tank bloque facilement les vagues pendant le nettoyage.',
    ],
    dangerAlerts: [
      'Si tu tardes à tuer la vague 1 et 2, la salle devient vite ingérable à la vague 4.',
    ],
    recommendedClasses: ['Pandawa', 'Crâ', 'Forgelance', 'Iop', 'Féca'],
    achievements: [
      { id: 'rdv-duo', name: 'Duo', difficulty: 'Extrême', tip: 'Panda + Roublard ou Elio + Iop pour nettoyer les vagues instantanément.' },
      { id: 'rdv-dernier', name: 'Dernier', difficulty: 'Difficile', tip: 'Garde la Reine vivante jusqu\'à la dernière vague nettoyée.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/cour-sombre.html',
  },
  {
    id: 'chene-mou',
    name: 'Chêne Mou',
    dungeonName: 'Clairière du Chêne Mou',
    level: 140,
    zone: 'Forêt des Abraknydes (Turquoise & Stuff 150)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/147.png',
    entrance: { x: -9, y: -14, label: 'Donjon Chêne Mou' },
    difficulty: 3,
    delockSteps: [
      'Le Chêne Mou possède d\'énormes résistances tant que ses 2 Branches (Invocatrice & Soignante) sont en vie.',
      'Tuez les 2 Branches d\'abord : ses résistances chutent aussitôt !',
    ],
    combatStrategy: [
      'Requis pour le Dofus Turquoise et très rentable pour craft la panoplie Chêne Mou (niv. 145).',
      'Retrait PM très efficace sur le Chêne Mou qui tape très fort au CàC.',
    ],
    dangerAlerts: [
      'Ne restez pas au corps-à-corps du Chêne Mou s\'il est boosté.',
    ],
    recommendedClasses: ['Crâ', 'Enutrof', 'Féca', 'Iop', 'Bellaphone'],
    achievements: [
      { id: 'cm-duo', name: 'Duo', difficulty: 'Facile', tip: 'Très facile à 2 persos niv. 130+ en tuant les branches rapidement.' },
      { id: 'cm-pusi', name: 'Pusillanime', difficulty: 'Facile', tip: 'Restez à distance des branches et du Chêne Mou.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/clairiere-du-chene-mou.html',
  },
  {
    id: 'royalmouth',
    name: 'Royalmouth',
    dungeonName: 'Serre du Royalmouth',
    level: 120,
    zone: 'Frigost I (Dofus des Glaces)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/775.png',
    entrance: { x: -74, y: -32, label: 'Serre Royalmouth' },
    difficulty: 2,
    delockSteps: [
      'Le Royalmouth est invulnérable de base : pour le délock, il faut soit lui infliger des dommages de poussée, soit le soigner selon sa mécanique de salle.',
      'Une fois poussé contre un mur/allié, son invulnérabilité tombe pendant 1 tour !',
    ],
    combatStrategy: [
      'Premier donjon de Frigost I : indispensable pour débloquer la suite de l\'île et XP très rapidement.',
      'Prenez un sort de poussée (Flèche de Recul, Intimidation, Libération) pour le délock tour 1.',
    ],
    dangerAlerts: [
      'Attention à son sort de soin/renvoi si vous tapez sans l\'avoir délocké.',
    ],
    recommendedClasses: ['Iop', 'Crâ', 'Steamer', 'Zobal', 'Forgelance'],
    achievements: [
      { id: 'rm-duo', name: 'Duo', difficulty: 'Facile', tip: 'Bouclé en 5 tours avec un sort de poussée.' },
      { id: 'rm-premier', name: 'Premier', difficulty: 'Facile', tip: 'Délockez et focus le Royalmouth dès les tours 1-2.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/serre-du-royalmouth.html',
  },
  {
    id: 'dragon-cochon',
    name: 'Dragon Cochon',
    dungeonName: 'Labyrinthe du Dragon Cochon',
    level: 100,
    zone: 'Presqu\'île des Dragoeufs (Turquoise)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/60.png',
    entrance: { x: -1, y: 33, label: 'Antre Dragon Cochon' },
    difficulty: 2,
    delockSteps: [
      'Pas d\'invulnérabilité : attention à ses étourdissements / pertes de PA en zone et à ses poisons.',
    ],
    combatStrategy: [
      'Requis pour le Dofus Turquoise et très rapide à farmer pour ses ressources.',
      'Restez écarté pour éviter ses coups en zone.',
    ],
    dangerAlerts: [
      'Il retire beaucoup de PA au corps-à-corps : jouez à mi-distance si possible.',
    ],
    recommendedClasses: ['Crâ', 'Féca', 'Iop', 'Eniripsa', 'Bellaphone'],
    achievements: [
      { id: 'dc-duo', name: 'Duo', difficulty: 'Facile', tip: 'Très rapide à 2 personnages niveau 100+.' },
      { id: 'dc-blitz', name: 'Blitzkrieg', difficulty: 'Facile', tip: 'Focus un cochon à la fois puis le Dragon Cochon.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/antre-du-dragon-cochon.html',
  },
  {
    id: 'wa-wabbit',
    name: 'Wa Wabbit',
    dungeonName: 'Château du Wa Wabbit',
    level: 60,
    zone: 'Île de la Cawotte (Dofus Cawotte)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/101.png',
    entrance: { x: 24, y: -7, label: 'Château du Wa' },
    difficulty: 2,
    delockSteps: [
      'Pas d\'invulnérabilité complexe : éliminez les Wabbits qui soignent et bloquent les lignes de vue.',
    ],
    combatStrategy: [
      'Incontournable niveau 60 pour obtenir le Dofus Cawotte (+60 Sagesse) et la panoplie du Wa.',
    ],
    dangerAlerts: [
      'Le Wa Wabbit invoque des Cawottes qui soignent les ennemis proches : contournez-les ou poussez-le.',
    ],
    recommendedClasses: ['Crâ', 'Iop', 'Forgelance', 'Féca', 'Bellaphone'],
    achievements: [
      { id: 'wa-duo', name: 'Duo', difficulty: 'Facile', tip: 'Très accessible dès le niveau 55-60.' },
      { id: 'wa-dernier', name: 'Dernier', difficulty: 'Facile', tip: 'Nettoyez les Wabbits avant de finir le Wa.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/chateau-du-wa-wabbit.html',
  },
  {
    id: 'bouftou-royal',
    name: 'Bouftou Royal',
    dungeonName: 'Cour du Bouftou Royal',
    level: 30,
    zone: 'Coin des Bouftous (Tour du Monde)',
    imgUrl: 'https://api.dofusdb.fr/img/monsters/74.png',
    entrance: { x: 2, y: -34, label: 'Donjon Bouftou' },
    difficulty: 1,
    delockSteps: [
      'Pas d\'invulnérabilité : tuez les Bouftous annexes pour éviter qu\'il ne les soigne ou booste.',
    ],
    combatStrategy: [
      'Le premier grand donjon classique : énorme source de kamas faciles via les succès débutants.',
    ],
    dangerAlerts: [
      'Évitez de rester au CàC au niveau 25-30 sans bouclier.',
    ],
    recommendedClasses: ['Toutes les classes'],
    achievements: [
      { id: 'br-duo', name: 'Duo', difficulty: 'Facile', tip: 'Faisable dès le niveau 25-30.' },
      { id: 'br-blitz', name: 'Blitzkrieg', difficulty: 'Facile', tip: 'One-shot chaque Bouftou tour par tour.' },
    ],
    dplnUrl: 'https://www.dofuspourlesnoobs.com/donjon-des-bouftous.html',
  },
];
