import { Coord } from '../types/dofus';

export interface ExactObjectiveHint {
  coords: Coord[];
  tip: string;
}

interface LandmarkRule {
  patterns: RegExp[];
  coords: Coord[];
  tip: string;
}

/**
 * High-precision Dofus 3 Unity coordinate & action lookup for vague quest objectives
 * (when DofusDB says "Trouver une spécialiste...", "Explorer les environs...", etc. without map coords!)
 */
const KNOWN_DOFUS_LANDMARKS: LandmarkRule[] = [
  // Vulbis / Anomalies / Archipel des Écailles / Dragoeufs
  {
    patterns: [/sp[ée]cialiste.*anomalie/i, /m[ée]riana/i, /sorci[èe]re.*mar[ée]cage/i],
    coords: [{ x: -6, y: -3, label: 'Maison de Mériana' }],
    tip: 'Entre dans la maison de Mériana en [-6,-3] (Marécages nauséabonds, Zaap Village d’Amakna [-2,0] ou Montagne des Craqueleurs [-5,-8]).',
  },
  {
    patterns: [/gardienne.*dragoeuf/i, /sanctuaire.*dragoeuf/i, /presqu['’][îi]le.*dragoeuf/i, /parangon/i],
    coords: [{ x: -3, y: 24, label: 'Presqu’île Dragoeufs' }],
    tip: 'Prends le Zaap Plaine des Scarafeuilles [-1,24] puis 2 maps Ouest jusqu’en [-3,24].',
  },
  {
    patterns: [/crocabulia/i, /sanctuaire.*croco/i, /reine.*croco/i],
    coords: [{ x: -81, y: -17, label: 'Sanctuaire Crocabulia' }],
    tip: 'Depuis le Zaap Crocuzko [-83,-15], avance 2 Est et 2 Nord jusqu’au Sanctuaire de Crocabulia en [-81,-17].',
  },
  {
    patterns: [/crocuzko/i, /archipel des [ée]cailles/i, /crocodaille/i],
    coords: [{ x: -83, y: -15, label: 'Zaap Crocuzko' }, { x: -84, y: -14, label: 'Port Crocuzko' }],
    tip: 'Accès via le bateau depuis le Port de Madrestam [7,-4] ou directement par le Zaap Crocuzko [-83,-15].',
  },
  {
    patterns: [/anomalie temporelle/i, /faille temporelle/i, /perturbation.*temporel/i, /chronomag/i],
    coords: [{ x: -22, y: -24, label: 'Tour des Voyageurs' }],
    tip: 'Rends-toi à la Tour des Voyageurs Dimensionnels en [-22,-24] (Zaap Routes Rocailleuses [-20,-20]) pour enquêter sur les anomalies.',
  },
  {
    patterns: [/songe.*infini/i, /puits des songes/i, /draconiros/i, /cauchemar infini/i],
    coords: [{ x: -22, y: -24, label: 'Puits des Songes' }],
    tip: 'Accède au Puits des Songes Infinis depuis le menu dédié ou en [-22,-24] (Tour des Voyageurs).',
  },

  // Astrub & Incarnam
  {
    patterns: [/fallanster/i, /conseil d['’]astrub/i],
    coords: [{ x: 4, y: -19, label: 'Conseil d’Astrub' }],
    tip: 'Entre dans la Tour du Conseil d’Astrub en [4,-19] (1 map au nord-ouest du Zaap Astrub [5,-18]).',
  },
  {
    patterns: [/kerubim/i, /brocante/i],
    coords: [{ x: 6, y: -16, label: 'Brocante Kerubim' }],
    tip: 'Entre dans la maison de Kerubim Crépin en [6,-16] (sud-est du Zaap Astrub [5,-18]).',
  },
  {
    patterns: [/metag robill/i, /tour du monde/i],
    coords: [{ x: 1, y: -15, label: 'Metag Robill' }],
    tip: 'Parle à Metag Robill dans la maison en [1,-15] (ouest d’Astrub) — prends toujours ses quêtes avant d’enchaîner tes donjons !',
  },
  {
    patterns: [/milice d['’]astrub/i, /badufron/i, /mercenaires d['’]astrub/i],
    coords: [{ x: 5, y: -19, label: 'Milice d’Astrub' }],
    tip: 'Entre dans le bâtiment de la Milice juste au nord du Zaap d’Astrub en [5,-19].',
  },
  {
    patterns: [/taverne d['’]astrub/i, /tek abir/i],
    coords: [{ x: 6, y: -18, label: 'Taverne d’Astrub' }],
    tip: 'Taverne juste à droite du Zaap d’Astrub en [6,-18].',
  },
  {
    patterns: [/kardorim/i, /crypte/i],
    coords: [{ x: 4, y: 0, label: 'Crypte Kardorim (Incarnam)' }],
    tip: 'À l’est d’Incarnam en [4,0] (depuis le Zaap Incarnam [-1,-3] : 5 Est, 3 Sud).',
  },
  {
    patterns: [/incarnam/i, /route des [âa]mes/i, /temple c[ée]leste/i],
    coords: [{ x: -1, y: -3, label: 'Zaap Incarnam' }, { x: 4, y: -3, label: 'Portail vers Astrub' }],
    tip: 'Sur Incarnam : Zaap [-1,-3], Portail vers Astrub en [4,-3] (parle à Maître Anemo).',
  },

  // Amakna / Émeraude / Pourpre / Turquoise / Ocre
  {
    patterns: [/dark vlad/i, /for[êe]t mal[ée]fique/i, /labyrinthe.*mal[ée]fique/i],
    coords: [{ x: -1, y: 13, label: 'Zaap Forêt Maléfique' }],
    tip: 'Point de départ au Zaap Bord de la Forêt Maléfique [-1,13].',
  },
  {
    patterns: [/biblioth[èe]que d['’]amakna/i, /harry saf/i, /archives.*amakna/i],
    coords: [{ x: 4, y: 1, label: 'Bibliothèque d’Amakna' }],
    tip: 'Entre dans la Bibliothèque d’Amakna en [4,1] (est du Zaap Village d’Amakna [-2,0]).',
  },
  {
    patterns: [/ch[âa]teau d['’]amakna/i, /roi allister/i, /allister/i],
    coords: [{ x: 4, y: -6, label: 'Château d’Amakna' }],
    tip: 'Zaap Château d’Amakna [3,-5] puis 1 Est, 1 Nord pour entrer dans la salle du trône [4,-6].',
  },
  {
    patterns: [/otoma[ïi]/i, /arbre hakam/i, /canop[ée]e/i, /[ée]ternelle moisson/i],
    coords: [{ x: -55, y: 15, label: 'Labo d’Otomaï' }, { x: -54, y: 16, label: 'Zaap Canopée' }],
    tip: 'Prends le Zaap Village de la Canopée [-54,16] puis monte dans l’Arbre Hakam jusqu’au laboratoire d’Otomaï en [-55,15].',
  },
  {
    patterns: [/minotoror/i, /labyrinthe du minotoror/i, /totankama/i, /tablette.*totankama/i],
    coords: [{ x: -42, y: -17, label: 'Île du Minotoror' }],
    tip: 'Bateau vers l’Île du Minotoror depuis le rivage de Cania [-35,-10] jusqu’en [-42,-17].',
  },
  {
    patterns: [/bolgrot/i, /esprit de bolgrot/i, /larmes de bolgrot/i],
    coords: [{ x: -6, y: -3, label: 'Mériana (Turquoise)' }, { x: 4, y: 12, label: 'Cimetière / Bois' }],
    tip: 'Trame Dofus Turquoise : vérifie toujours ton étape chez Mériana en [-6,-3] avant de lancer les épreuves de Bolgrot.',
  },
  {
    patterns: [/almanax/i, /m[ée]ryde/i, /bibliotemple/i, /th[ée]odoran/i],
    coords: [{ x: -4, y: -24, label: 'Sanctuaire Almanax' }],
    tip: 'Entre dans le Bibliotemple en [-4,-24] (Zaap Plaines Rocheuses [-17,-47] ou Astrub [5,-18]).',
  },

  // Bonta / Brâkmar / Alignement / Ivoire / Ébène
  {
    patterns: [/amayiro/i, /milice de bonta/i, /tour des ordres.*bonta/i],
    coords: [{ x: -33, y: -56, label: 'Milice de Bonta' }],
    tip: 'Juste à gauche du Zaap Bonta [-32,-56] : entre dans la Milice en [-33,-56] et parle à Amayiro.',
  },
  {
    patterns: [/oto mustam/i, /milice de br[âa]kmar/i, /tour de br[âa]kmar/i],
    coords: [{ x: -26, y: 36, label: 'Milice de Brâkmar' }],
    tip: '1 map au sud du Zaap Brâkmar [-26,35] : entre dans la Milice en [-26,36] et parle à Oto Mustam.',
  },
  {
    patterns: [/djaul/i, /tour de la clepsydre/i, /jiva/i, /sanctuaire.*ivoire/i],
    coords: [{ x: -33, y: -56, label: 'Bonta (Ivoire)' }, { x: -26, y: 36, label: 'Brâkmar (Ivoire)' }],
    tip: 'Trame Dofus Ivoire : progresse en parallèle de tes quêtes d’alignement 1→100.',
  },
  {
    patterns: [/port de madrestam/i, /capitaine.*bateau/i, /embarcad[èe]re/i],
    coords: [{ x: 7, y: -4, label: 'Zaap Port Madrestam' }, { x: 10, y: -2, label: 'Quai Madrestam' }],
    tip: 'Zaap Port de Madrestam [7,-4], puis descends vers les quais à l’est pour prendre le bateau.',
  },

  // Îles : Wabbits, Moon, Frigost, Pandala, Sufokia, Saharach, Nimotopia
  {
    patterns: [/wa wabbit/i, /ch[âa]teau du wa/i, /terrier.*wabbit/i, /cawotte/i],
    coords: [{ x: 25, y: -4, label: 'Zaap Île Cawotte' }, { x: 24, y: -7, label: 'Château du Wa' }],
    tip: 'Prends le Zaap Île de la Cawotte [25,-4] (ou bateau depuis [9,-2] avec 3 ailes/objets d’accès) ; Château du Wa en [24,-7].',
  },
  {
    patterns: [/moon/i, /dokoko/i, /kanniboul/i, /chouque/i, /tortue/i],
    coords: [{ x: 35, y: 12, label: 'Zaap Plage Tortue (Moon)' }, { x: 33, y: 5, label: 'Jungle de Moon' }],
    tip: 'Accès via le canon en [11,10] (casque + ailes en bois la 1re fois) ou directement au Zaap [35,12].',
  },
  {
    patterns: [/maire cantille/i, /bourgade.*frigost/i, /frigost/i, /royalmouth/i],
    coords: [{ x: -78, y: -41, label: 'Zaap Frigost' }, { x: -77, y: -42, label: 'Mairie Frigost' }],
    tip: 'Bateau depuis [11,-2] la 1re fois, puis Zaap Bourgade [-78,-41]. La Mairie est en [-77,-42].',
  },
  {
    patterns: [/village enseveli/i, /comte harebourg/i, /frigost 3/i, /ch[âa]teau.*harebourg/i],
    coords: [{ x: -77, y: -73, label: 'Zaap Village Enseveli' }, { x: -67, y: -75, label: 'Château Harebourg' }],
    tip: 'Zaap Village Enseveli [-77,-73] pour Frigost II & III ; Château du Comte en [-67,-75].',
  },
  {
    patterns: [/pandala/i, /domakuro/i, /dorigami/i, /damadrya/i, /pandawa/i],
    coords: [{ x: 20, y: -29, label: 'Zaap Village Pandala' }, { x: 21, y: -29, label: 'Centre Pandala' }],
    tip: 'Passe le pont de Pandala en [12,-21] ou utilise le Zaap Village de Pandala [20,-29].',
  },
  {
    patterns: [/sufokia/i, /abyss/i, /merkator/i, /dantin[ée]a/i, /koutoulou/i, /m[ée]no/i],
    coords: [{ x: 13, y: 26, label: 'Zaap Sufokia' }, { x: 23, y: 24, label: 'Base Abyssale' }],
    tip: 'Zaap Sufokia [13,26] ; l’accès aux Profondeurs de Sufokia (Abyssal) se fait au sud-est vers [23,24].',
  },
  {
    patterns: [/saharach/i, /dunes des ossements/i, /castuc/i, /tal kasha/i],
    coords: [{ x: 15, y: -58, label: 'Zaap Saharach' }],
    tip: 'Rejoins Saharach via le Zaap Dunes des Ossements [15,-58].',
  },
  {
    patterns: [/nimotopia/i, /coeur immacul/i, /c[œo]ur.*nimotopia/i],
    coords: [{ x: -55, y: -21, label: 'Zaap Nimotopia' }],
    tip: 'Accès direct via le Zaap Nimotopia [-55,-21].',
  },
  {
    patterns: [/foire du trool/i, /trool/i],
    coords: [{ x: -11, y: -36, label: 'Foire du Trool' }],
    tip: 'Prends le Zaap Lac de Cania [-3,-42] ou Massif de Cania [-13,-28] jusqu’en [-11,-36].',
  },
  {
    patterns: [/enutrosor/i, /srambad/i, /x[ée]lorium/i, /[ée]caflipus/i, /dimension divine/i, /portail dimensionnel/i],
    coords: [{ x: -22, y: -24, label: 'Tour des Voyageurs' }],
    tip: 'Vérifie la position du portail dans l’onglet Accueil › Portails ou passe par la Tour des Voyageurs en [-22,-24].',
  },
];

/**
 * Specific per-quest step/objective pattern overrides for ultra-accurate walkthroughs
 */
const QUEST_SPECIFIC_HINTS: Record<number, LandmarkRule[]> = {
  // 2085: Perdu dans le temps (Vulbis)
  2085: [
    {
      patterns: [/sp[ée]cialiste.*anomalie/i, /anomalie/i],
      coords: [{ x: -6, y: -3, label: 'Mériana (Marécages)' }],
      tip: 'Rends-toi chez Mériana en [-6,-3] (entre dans sa maison) et demande-lui des informations sur les anomalies temporelles.',
    },
    {
      patterns: [/crocuzko/i, /archipel/i, /explor/i],
      coords: [{ x: -83, y: -15, label: 'Zaap Crocuzko' }, { x: -84, y: -14, label: 'Port Crocuzko' }],
      tip: 'Explore autour du port [-84,-14] et du centre de Crocuzko [-83,-15] — active le Zaap dès ton arrivée !',
    },
    {
      patterns: [/marais/i, /rivage/i, /berges/i, /trace/i, /indice/i],
      coords: [{ x: -81, y: -13, label: 'Marais Est' }, { x: -85, y: -16, label: 'Rivage Ouest' }],
      tip: 'Inspecte les éléments cliquables brillants sur les maps [-81,-13] et [-85,-16] (attention aux groupes de Crocodailles).',
    },
  ],
  // 2078: Amaknanomalie (Vulbis)
  2078: [
    {
      patterns: [/dragoeuf/i, /faille/i, /sanctuaire/i, /explor/i],
      coords: [{ x: -3, y: 24, label: 'Presqu’île Dragoeufs' }, { x: -4, y: 25, label: 'Sanctuaire' }],
      tip: 'Zaap Plaine des Scarafeuilles [-1,24] → 2 Ouest jusqu’en [-3,24], puis inspecte la faille en [-4,25].',
    },
  ],
  // 2079: La mère des Dragoeufs (Vulbis)
  2079: [
    {
      patterns: [/parangon/i, /donjon/i, /puissance/i],
      coords: [{ x: -78, y: -41, label: 'Zaap Frigost (Dj 200)' }, { x: 13, y: 26, label: 'Zaap Sufokia (Dj 200)' }],
      tip: 'Le Parangon de Puissance se drop sur n’importe quel Boss de donjon 200 (Dantinéa, Meno, Nidas, Merkator, Protozorreur...). Maximise ta Prospection + Challenges !',
    },
  ],
};

type HintMatch = { rule: LandmarkRule; specific: boolean };

// undefined = aucune correspondance ; null = plusieurs indices incompatibles.
// Une ambiguïté explicite ne doit jamais retomber sur un contexte moins fiable.
function selectMatches(matches: HintMatch[]): HintMatch | null | undefined {
  if (matches.length === 0) return undefined;
  const first = matches[0].rule;
  const sameLocations = (rule: LandmarkRule) =>
    rule.coords.length === first.coords.length
    && rule.coords.every((c, i) => c.x === first.coords[i].x && c.y === first.coords[i].y);
  if (!matches.every(m => sameLocations(m.rule))) return null;

  // Lorsque le PNJ générique confirme le lieu d'une règle de quête,
  // conserver le conseil plus précis de cette dernière. Des conseils
  // différents de même priorité ne sont pas arbitrés par l'ordre du tableau.
  const preferred = matches.some(m => m.specific) ? matches.filter(m => m.specific) : matches;
  const best = preferred[0];
  if (!preferred.every(m => m.rule === best.rule
      || (m.rule.tip === best.rule.tip && m.rule.coords.every((c, i) => c.label === best.rule.coords[i].label)))) return null;
  return best;
}

function matchText(text: string, questRules: LandmarkRule[]): HintMatch | null | undefined {
  if (!text) return undefined;
  // Les règles propres à la quête gardent leur priorité pour un même indice.
  const specific = selectMatches(questRules
    .filter(rule => rule.patterns.some(p => p.test(text)))
    .map(rule => ({ rule, specific: true })));
  if (specific !== undefined) return specific;
  return selectMatches(KNOWN_DOFUS_LANDMARKS
    .filter(rule => rule.patterns.some(p => p.test(text)))
    .map(rule => ({ rule, specific: false })));
}

function matchTier(fields: Array<string | undefined>, questRules: LandmarkRule[]): HintMatch | null | undefined {
  const values = fields.map(field => (field || '').trim()).filter(Boolean);
  const matches: HintMatch[] = [];
  for (const value of values) {
    const match = matchText(value, questRules);
    if (match === null) return null;
    if (match) matches.push(match);
  }
  if (matches.length > 0) return selectMatches(matches);
  // Conserver les motifs composés uniquement entre indices de même niveau,
  // sans fabriquer une correspondance en mélangeant objectif et contexte.
  return values.length > 1 ? matchText(values.join(' '), questRules) : undefined;
}

export function matchExactObjectiveHint(
  questId: number,
  objectiveText: string,
  npcName?: string,
  subAreaName?: string,
  stageTitle?: string
): ExactObjectiveHint | null {
  const questRules = QUEST_SPECIFIC_HINTS[questId] || [];
  const explicit = matchTier([objectiveText, npcName], questRules);
  const match = explicit === undefined ? matchTier([subAreaName, stageTitle], questRules) : explicit;
  return match ? { coords: match.rule.coords, tip: match.rule.tip } : null;
}
