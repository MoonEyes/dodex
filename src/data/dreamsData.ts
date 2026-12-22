export interface DreamModifier {
  id: string;
  name: string;
  tier: 'Rêve' | 'Paradoxe' | 'Cauchemar';
  danger: 'Sûr' | 'Prudence' | 'Mortel';
  effect: string;
  counter: string;
}

export interface DreamBossTier {
  name: string;
  tier: 'Free Loot' | 'Gérable' | 'À éviter 300+';
  reason: string;
  dangerWith?: string[];
}

export const DREAM_MODIFIERS: DreamModifier[] = [
  { id: 'r-iop', name: 'Rêve de Iop', tier: 'Rêve', danger: 'Sûr', effect: 'Les alliés et ennemis gagnent des dommages supplémentaires en mêlée.', counter: 'Très rentable en compo mêlée ou si vous tuez vite T1–T2 avant le contact.' },
  { id: 'r-eni', name: "Rêve d'Eniripsa", tier: 'Rêve', danger: 'Sûr', effect: 'Soins augmentés sur le terrain et bonus régénération en début de tour.', counter: 'Salle très confortable, idéale pour monter rapidement les étages.' },
  { id: 'r-cra', name: 'Rêve de Crâ', tier: 'Rêve', danger: 'Sûr', effect: 'Augmente la portée et les dommages à distance en début de combat.', counter: 'Gratuit pour les équipes distance (Crâ, Forgelance, Enutrof, Féca).' },
  { id: 'r-eca', name: "Rêve d'Ecaflip", tier: 'Rêve', danger: 'Prudence', effect: 'Bonus aléatoire de Coups Critiques et dommages variables chaque tour.', counter: 'Évitez de laisser un monstre survivre à 5% PV : sécurisez vos kills.' },
  { id: 'p-xelor', name: 'Paradoxe de Xélor', tier: 'Paradoxe', danger: 'Prudence', effect: 'Renvoie une partie des entités à leur position précédente ou ajoute des téléfrags/PA.', counter: 'Ne comptez pas sur un placement figé au T1 ; vérifiez les cases de retour.' },
  { id: 'p-sram', name: 'Paradoxe de Sram', tier: 'Paradoxe', danger: 'Prudence', effect: 'Les monstres deviennent invisibles ou posent des pièges/poisons en subissant des dégâts.', counter: 'Prévoyez des sorts de zone (Forgelance, Crâ, Pandawa) et gardez un œil sur les PM.' },
  { id: 'p-pandawa', name: 'Paradoxe de Pandawa', tier: 'Paradoxe', danger: 'Prudence', effect: 'Les monstres échangent ou projettent les personnages au contact en fin de tour.', counter: 'Évitez les bords de map et ne regroupez jamais 2 alliés en ligne.' },
  { id: 'p-roublard', name: 'Paradoxe de Roublard', tier: 'Paradoxe', danger: 'Mortel', effect: 'Fait apparaître des bombes explosives sur le terrain ou à la mort des ennemis.', counter: 'Éloignez-vous avant d’achever un monstre ou nettoyez la bombe immédiatement.' },
  { id: 'p-ouginak', name: "Paradoxe d'Ouginak", tier: 'Paradoxe', danger: 'Prudence', effect: 'Applique de l’érosion et des bonus PM aux monstres blessés.', counter: 'Focus un monstre jusqu’à sa mort au lieu d’entamer toute la salle.' },
  { id: 'p-feca', name: 'Paradoxe de Féca', tier: 'Paradoxe', danger: 'Prudence', effect: 'Pose des glyphes de réduction ou de dégâts sous les ennemis.', counter: 'Sortez les monstres des glyphes défensifs avant votre tour de burst.' },
  { id: 'c-sacrieur', name: 'Cauchemar de Sacrieur', tier: 'Cauchemar', danger: 'Mortel', effect: 'Plus les monstres perdent de PV, plus ils gagnent de dommages finaux massifs et de boucliers.', counter: 'Ne laissez JAMAIS un boss low HP jouer son tour : burst propre ou esquivez la salle.' },
  { id: 'c-eliotrope', name: "Cauchemar d'Eliotrope", tier: 'Cauchemar', danger: 'Mortel', effect: 'Ouvre des portails aléatoires permettant aux monstres mêlée de frapper à travers toute la map.', counter: 'Extrêmement dangereux avec des boss lourds (Harebourg, Servitude, Bethel) : à éviter 300+.' },
  { id: 'c-feca', name: 'Cauchemar de Féca', tier: 'Cauchemar', danger: 'Mortel', effect: 'Invulnérabilité périodique ou réductions massives en mêlée/distance selon les tours.', counter: 'Vérifiez l’état sur chaque monstre avant d’investir vos gros sorts à cooldown.' },
  { id: 'c-sadida', name: 'Cauchemar de Sadida', tier: 'Cauchemar', danger: 'Prudence', effect: 'Infection partagée et retrait PM massif à chaque tour.', counter: 'Prenez du débuff / libération et privilégiez le jeu longue distance.' },
  { id: 'c-zobal', name: 'Cauchemar de Zobal', tier: 'Cauchemar', danger: 'Prudence', effect: 'Gros boucliers récurrents sur les monstres et dégâts de poussée accrus.', counter: 'Débuff boucliers (Enutrof, Sadida, Panda) ou gros Do Crit pour percer rapidement.' },
  { id: 'c-osamodas', name: "Cauchemar d'Osamodas", tier: 'Cauchemar', danger: 'Mortel', effect: 'Les monstres ressuscitent ou invoquent des renforts boostés à la mort d’un allié.', counter: 'Tuez d’abord le monstre le plus gênant et gardez du clean de zone disponible.' },
];

export const DREAM_BOSS_TIERS: DreamBossTier[] = [
  { name: 'Chêne Mou', tier: 'Free Loot', reason: 'Peu de PV, mécanique très simple et rapide à tomber T2–T3.' },
  { name: 'Tengu Givrefoux', tier: 'Free Loot', reason: 'Délock trivial (pousser + diagonal/ligne selon état), zéro menace en distance.' },
  { name: 'Mansot Royal', tier: 'Free Loot', reason: 'Délock au soin/glyphe rapide, très rentable pour farmer des Reflets Oniriques.' },
  { name: 'Obsidiantre', tier: 'Free Loot', reason: 'Délock par poussée simple, excellente salle pour grimper les étages.' },
  { name: 'Ougah', tier: 'Free Loot', reason: 'Se contrôle parfaitement au retrait PM / placement.' },
  { name: 'Crocabulia', tier: 'Free Loot', reason: 'Vulnérable dès le T1, excellent farm points/reflets en équipe distance.' },
  { name: 'Bworker', tier: 'Free Loot', reason: 'Très peu de mécaniques punitives, se burst rapidement.' },
  { name: 'Comte Harebourg', tier: 'Gérable', reason: 'Mécanique de Pi (rotation) : très faisable si la team connaît les angles, mais punit les erreurs.', dangerWith: ['Reine des Voleurs', 'Servitude', 'Cauchemar Eliotrope'] },
  { name: 'Dantinéa', tier: 'Gérable', reason: 'Gérable avec bon placement, attention aux coquillages et dégâts de poussée.', dangerWith: ['Larve de Koutoulou', 'Capitaine Meno'] },
  { name: 'Protozorreur', tier: 'Gérable', reason: 'Exige une gestion stricte des lignes/soins mais rapide si bien exécuté.', dangerWith: ['Nidas', 'Solar'] },
  { name: 'Ilyzaelle', tier: 'À éviter 300+', reason: 'Délock long + états contraignants qui s’allongent énormément avec les PV des étages élevés.', dangerWith: ['Solar', 'Bethel Akama', 'Servitude'] },
  { name: 'Servitude', tier: 'À éviter 300+', reason: 'Extrêmement punitif en étage élevé (dégâts massifs, contraintes de placement strictes).', dangerWith: ['Comte Harebourg', 'Bethel Akama'] },
  { name: 'Larve de Koutoulou', tier: 'À éviter 300+', reason: 'Folie cumulée + dégâts imprévisibles très risqués en pick-up monocompte.', dangerWith: ['Dantinéa', 'Cauchemar Eliotrope'] },
  { name: 'Solar', tier: 'À éviter 300+', reason: 'Délock cyclique long et dégâts lourds si un allié se place mal.', dangerWith: ['Bethel Akama', 'Ilyzaelle'] },
  { name: 'Reine des Voleurs', tier: 'À éviter 300+', reason: 'Bombes + invisibilité + gros dégâts combinés à d’autres boss : haut risque de wipe.', dangerWith: ['Comte Harebourg', 'Paradoxe Roublard'] },
];

export const DREAM_BONUS_PRIORITIES: Record<'distance' | 'melee' | 'tank', { stat: string; priority: string; why: string }[]> = {
  distance: [
    { stat: 'Dommages Finaux / Puissance', priority: 'S+ Priorité #1', why: 'Permet de one-turn les monstres clés avant qu’ils ne traversent la map.' },
    { stat: 'Vitalité & Boucliers', priority: 'A — Indispensable 300+', why: 'Absorbe les sorts à portée globale et les poisons inévitables.' },
    { stat: 'Coups Critiques / Do Crit', priority: 'A — Scaling énorme', why: 'Synergise directement avec les stuffs Multi Do Crit 200.' },
    { stat: 'Retrait PM / Portée', priority: 'B — Confort', why: 'Sécurise totalement les salles contre les monstres mêlée.' },
  ],
  melee: [
    { stat: 'Vitalité & Résistances %', priority: 'S+ Priorité #1', why: 'Essentiel pour survivre au contact passé l’étage 270+.' },
    { stat: 'Dommages Mêlée / Puissance', priority: 'S — Burst', why: 'Raccourcit les combats et limite l’érosion subie.' },
    { stat: 'Vol de Vie / Soins', priority: 'A — Sustain', why: 'Permet d’enchaîner les salles sans dépendre d’un soigneur pur.' },
    { stat: 'Tacle / Esquive PM', priority: 'B — Contrôle', why: 'Verrouille les boss mobiles sur la case voulue.' },
  ],
  tank: [
    { stat: 'Vitalité % & Résistances', priority: 'S+ Priorité #1', why: 'Tu es le pilier qui absorbe 80 % des coups en étage élevé.' },
    { stat: 'Tacle & Esquive PA/PM', priority: 'S — Verrouillage', why: 'Empêche les boss de s’échapper vers tes DPS distance.' },
    { stat: 'Points de Mouvement (PM)', priority: 'A — Placement', why: 'Donne l’amplitude nécessaire pour placer 2 à 3 monstres par tour.' },
    { stat: 'Boucliers début de tour', priority: 'A — Anti-érosion', why: 'Protège tes PV max sur les longs combats de boss.' },
  ],
};
