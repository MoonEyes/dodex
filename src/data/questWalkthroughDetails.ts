import { Coord } from '../types/dofus';

export interface ExactObjectiveHint {
  coords: Coord[];
  tip: string;
}

interface LandmarkRule {
  patterns: RegExp[];
  // Sous-ensemble de motifs désignant un interlocuteur/personnage, et non son lieu ou un objet.
  recipientPatterns?: RegExp[];
  // Une institution peut être destinataire mais aussi le lieu d'un récit.
  institutionPatterns?: RegExp[];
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
    patterns: [],
    recipientPatterns: [/sp[ée]cialiste.*anomalie/i, /m[ée]riana/i, /sorci[èe]re.*mar[ée]cage/i],
    coords: [{ x: -6, y: -3, label: 'Maison de Mériana' }],
    tip: 'Entre dans la maison de Mériana en [-6,-3] (Marécages nauséabonds, Zaap Village d’Amakna [-2,0] ou Montagne des Craqueleurs [-5,-8]).',
  },
  {
    patterns: [/sanctuaire.*dragoeuf/i, /presqu['’][îi]le.*dragoeuf/i, /parangon/i],
    recipientPatterns: [/gardienne.*dragoeuf/i],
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
    patterns: [],
    recipientPatterns: [/fallanster/i],
    institutionPatterns: [/conseil d['’]astrub/i],
    coords: [{ x: 4, y: -19, label: 'Conseil d’Astrub' }],
    tip: 'Entre dans la Tour du Conseil d’Astrub en [4,-19] (1 map au nord-ouest du Zaap Astrub [5,-18]).',
  },
  {
    patterns: [/brocante/i],
    recipientPatterns: [/kerubim/i],
    coords: [{ x: 6, y: -16, label: 'Brocante Kerubim' }],
    tip: 'Entre dans la maison de Kerubim Crépin en [6,-16] (sud-est du Zaap Astrub [5,-18]).',
  },
  {
    patterns: [/tour du monde/i],
    recipientPatterns: [/metag robill/i],
    coords: [{ x: 1, y: -15, label: 'Metag Robill' }],
    tip: 'Parle à Metag Robill dans la maison en [1,-15] (ouest d’Astrub) — prends toujours ses quêtes avant d’enchaîner tes donjons !',
  },
  {
    patterns: [],
    recipientPatterns: [/badufron/i],
    institutionPatterns: [/milice d['’]astrub/i, /mercenaires d['’]astrub/i],
    coords: [{ x: 5, y: -19, label: 'Milice d’Astrub' }],
    tip: 'Entre dans le bâtiment de la Milice juste au nord du Zaap d’Astrub en [5,-19].',
  },
  {
    patterns: [/taverne d['’]astrub/i],
    recipientPatterns: [/tek abir/i],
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
    patterns: [/for[êe]t mal[ée]fique/i, /labyrinthe.*mal[ée]fique/i],
    recipientPatterns: [/dark vlad/i],
    coords: [{ x: -1, y: 13, label: 'Zaap Forêt Maléfique' }],
    tip: 'Point de départ au Zaap Bord de la Forêt Maléfique [-1,13].',
  },
  {
    patterns: [/biblioth[èe]que d['’]amakna/i, /archives.*amakna/i],
    recipientPatterns: [/harry saf/i],
    coords: [{ x: 4, y: 1, label: 'Bibliothèque d’Amakna' }],
    tip: 'Entre dans la Bibliothèque d’Amakna en [4,1] (est du Zaap Village d’Amakna [-2,0]).',
  },
  {
    patterns: [/ch[âa]teau d['’]amakna/i],
    recipientPatterns: [/roi allister/i, /allister/i],
    coords: [{ x: 4, y: -6, label: 'Château d’Amakna' }],
    tip: 'Zaap Château d’Amakna [3,-5] puis 1 Est, 1 Nord pour entrer dans la salle du trône [4,-6].',
  },
  {
    patterns: [/arbre hakam/i, /canop[ée]e/i, /[ée]ternelle moisson/i],
    recipientPatterns: [/otoma[ïi]/i],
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
    patterns: [/(?<![\p{L}\p{N}])almanax(?![\p{L}\p{N}])/iu, /bibliotemple/i],
    recipientPatterns: [/m[ée]ryde/i, /th[ée]odoran/i],
    coords: [{ x: -4, y: -24, label: 'Sanctuaire Almanax' }],
    tip: 'Entre dans le Bibliotemple en [-4,-24] (Zaap Plaines Rocheuses [-17,-47] ou Astrub [5,-18]).',
  },

  // Bonta / Brâkmar / Alignement / Ivoire / Ébène
  {
    patterns: [/tour des ordres.*bonta/i],
    recipientPatterns: [/amayiro/i],
    institutionPatterns: [/milice de bonta/i],
    coords: [{ x: -33, y: -56, label: 'Milice de Bonta' }],
    tip: 'Juste à gauche du Zaap Bonta [-32,-56] : entre dans la Milice en [-33,-56] et parle à Amayiro.',
  },
  {
    patterns: [/tour de br[âa]kmar/i],
    recipientPatterns: [/oto mustam/i],
    institutionPatterns: [/milice de br[âa]kmar/i],
    coords: [{ x: -26, y: 36, label: 'Milice de Brâkmar' }],
    tip: '1 map au sud du Zaap Brâkmar [-26,35] : entre dans la Milice en [-26,36] et parle à Oto Mustam.',
  },
  {
    patterns: [/djaul/i, /tour de la clepsydre/i, /jiva/i, /sanctuaire.*ivoire/i],
    coords: [{ x: -33, y: -56, label: 'Bonta (Ivoire)' }, { x: -26, y: 36, label: 'Brâkmar (Ivoire)' }],
    tip: 'Trame Dofus Ivoire : progresse en parallèle de tes quêtes d’alignement 1→100.',
  },
  {
    patterns: [/port de madrestam/i, /embarcad[èe]re/i],
    recipientPatterns: [/capitaine.*bateau/i],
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
    patterns: [/(?<![\p{L}\p{N}])moon(?![\p{L}\p{N}])/iu, /dokoko/i, /kanniboul/i, /chouque/i, /tortue/i],
    coords: [{ x: 35, y: 12, label: 'Zaap Plage Tortue (Moon)' }, { x: 33, y: 5, label: 'Jungle de Moon' }],
    tip: 'Accès via le canon en [11,10] (casque + ailes en bois la 1re fois) ou directement au Zaap [35,12].',
  },
  {
    patterns: [/bourgade.*frigost/i, /frigost/i, /royalmouth/i],
    recipientPatterns: [/maire cantille/i],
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
    patterns: [/sufokia/i, /abyss/i, /merkator/i, /dantin[ée]a/i, /koutoulou/i, /(?<![\p{L}\p{N}])m[ée]no(?![\p{L}\p{N}])/iu],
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

function hasPattern(rule: LandmarkRule, text: string): boolean {
  return rule.patterns.some(pattern => pattern.test(text))
    || Boolean(rule.recipientPatterns?.some(pattern => pattern.test(text)))
    || Boolean(rule.institutionPatterns?.some(pattern => pattern.test(text)));
}

function namesRecipient(text: string, allowInstitution: boolean): boolean {
  return KNOWN_DOFUS_LANDMARKS.some(rule => rule.recipientPatterns?.some(pattern => pattern.test(text))
    || (allowInstitution && rule.institutionPatterns?.some(pattern => pattern.test(text))));
}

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
    .filter(rule => hasPattern(rule, text))
    .map(rule => ({ rule, specific: true })));
  if (specific !== undefined) return specific;
  return selectMatches(KNOWN_DOFUS_LANDMARKS
    .filter(rule => hasPattern(rule, text))
    .map(rule => ({ rule, specific: false })));
}

function matchTier(fields: Array<string | undefined>, questRules: LandmarkRule[]): HintMatch | null | undefined {
  const values = fields.map(field => (field || '').normalize('NFC').trim()).filter(Boolean);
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


// Analyser d'abord les propositions et leurs rôles, puis seulement
// consulter le catalogue. Une mention faible n'est pas une destination.
type ObjectiveSlot = { text: string; kind: 'destination' | 'named' | 'mention' | 'ambiguous' };
const TRANSFER = /^(?:montrer|montrez|pr[ée]senter|pr[ée]sentez|ramener|ramenez|rapporter|rapportez|apporter|apportez|donner|donnez|remettre|remettez|livrer|livrez|transmettre|transmettez|restituer|restituez|envoyer|envoyez|vendre|vendez|offrir|offrez|rendre|rendez|confier|confiez)\s+/iu;
const NARRATE = /^(?:raconter|racontez|annoncer|annoncez|expliquer|expliquez|demander|demandez|signaler|signalez|dire|dites|r[ée]pondre|r[ée]pondez|ob[ée]ir|ob[ée]issez|[ée]voquer|[ée]voquez|mentionner|mentionnez)\s+/iu;
const DIALOGUE = /^(?:parler|parlez|discuter|discutez|s['’]entretenir|s['’]entretenez|[ée]changer|[ée]changez|converser|conversez)\s+/iu;
const DIRECT = /^(?:interroger|interrogez|questionner|questionnez|revoir|revoyez|consulter|consultez|rencontrer|rencontrez|retrouver|retrouvez)\s+/iu;
const SPATIAL = /^(?:vaincre|combattre|combattez|affronter|affrontez|battre|tuer|explorer|explorez|rejoindre|rejoignez|aller|allez|atteindre|atteignez|se rendre|rendez-vous|d[ée]couvrir|d[ée]couvrez|entrer|entrez|sortir|sortez|visiter|visitez|retourner|retournez|se diriger|traverser|traversez|d[ée]barquer|d[ée]barquez|arriver|arrivez|acc[ée]der|acc[ée]dez|terminer|terminez)\s+/iu;
const NOMINAL_LOCATION = /^(?:(?:le|la|les|un|une)\s+|l['’])?(?:zaap|port|sanctuaire|village|milice|tour|château|maison|temple|laboratoire|taverne|bourgade|crypte|île|forêt|donjon)\b/iu;
const MENTION_ACTION = /^(?:(?:re)?lire|(?:re)?lisez|v[ée]rifier|v[ée]rifiez|examiner|examinez|observer|observez|inspecter|inspectez|fouiller|fouillez|obtenir|obtenez|r[ée]cup[ée]rer|r[ée]cup[ée]rez|r[ée]colter|r[ée]coltez|acheter|achetez|fabriquer|fabriquez|confectionner|confectionnez|utiliser|utilisez|activer|activez|identifier|identifiez)\s+/iu;
const RECIPIENT_PREPOSITION = /(?:^|\s)(?:à|au|aux)\s+/giu;
// Suite d'une même action dont le verbe n'est pas dans les cadres
// ci-dessus (« et lui remettre… », « puis revenir »). Un pronom renvoie
// au destinataire déjà nommé. Les noms propres gardent leur majuscule.
const PRONOUN_ACTION = /^(?:(?:lui|leur|y|en)\s+|l['’](?:aider|aidez|accompagner|accompagnez|[ée]couter|[ée]coutez|escorter|escortez|suivre|suivez|affronter|affrontez)(?=[\s,.!?]|$))/u;
const OTHER_ACTION = /^(?:s['’]|se\s+)?[\p{Ll}-]{2,}(?:er|ir|ez|ttre|dre|vre|ire)(?=[\s,.!?]|$)/u;
const startsAction = (text: string) => [TRANSFER, NARRATE, DIALOGUE, DIRECT, SPATIAL, MENTION_ACTION].some(pattern => pattern.test(text));


// Noyau volontairement limité : les cadres d'action ci-dessus ne sont
// pas un analyseur universel du français. Les citations sont des
// contenus opaques lors du découpage ; le slot entier peut toutefois
// être un nom de destinataire cité.
const QUOTE_TOKEN = /\uE000(\d+)\uE001/u;
function lexQuoted(text: string): { text: string; quoted: string[] } {
  const quoted: string[] = [];
  const masked = text.replace(/«([^»]*)»|“([^”]*)”|"([^"]*)"/gu, (_all, french, curly, straight) => {
    quoted.push((french ?? curly ?? straight).trim());
    return '\uE000' + (quoted.length - 1) + '\uE001';
  });
  return { text: masked, quoted };
}
// null = preuve de coordination/ambiguïté explicite, distincte
// d'un destinataire simple mais inconnu (chaîne vide). Cela interdit
// de masquer une contradiction par un indice de contexte.
function materializeRecipient(text: string, quoted: string[], questRules: LandmarkRule[],
  mode: 'front' | 'post' | 'dialogue' = 'post'): string | null {
  const clean = text.trim();
  const coordinated = (value: string): boolean => {
    // Une coordination dans le slot désigne plusieurs cibles possibles,
    // y compris si l'une ne figure pas au catalogue.
    if (/\S\s*,?\s+(?:et|ou|puis)(?:\s|[,.!?]|$)/iu.test(value)) return true;
    const comma = /,\s*(?=\S)/u.exec(value);
    if (!comma) return false;
    const left = value.slice(0, comma.index).trim(), right = value.slice(comma.index + comma[0].length).trim();
    // Une virgule seule reste ponctuation si elle ne réunit pas deux
    // noms plausibles, contrairement à une coordination explicite.
    return Boolean(left && right && (QUOTE_TOKEN.test(left) || matchText(left, questRules) !== undefined)
      && (QUOTE_TOKEN.test(right) || matchText(right, questRules) !== undefined));
  };
  const token = QUOTE_TOKEN.exec(clean);
  if (!token) return coordinated(clean) ? null : clean;
  const before = clean.slice(0, token.index).trim();
  const after = clean.slice(token.index + token[0].length).trim();
  if (before) {
    // Une citation séparée après un destinataire est l'objet cité,
    // sauf si un connecteur l'intègre dans la coordination du slot.
    if (/(?:\s(?:et|ou|puis)|,)\s*$/iu.test(before)) return null;
    return coordinated(before) ? null : before;
  }
  const value = quoted[Number(token[1])] || '';
  if (!value || /\s(?:à|au|aux|avec)\s/iu.test(value)) return '';
  if (coordinated(value)) return null;
  if (!after || /^[.!?]+$/u.test(after) || /^:/u.test(after)) return value;
  if (/^(?:et|ou|puis)(?:\s|$)|^,\s*\S/iu.test(after)) return null;
  if (QUOTE_TOKEN.test(after)) return mode === 'front' ? value : null;
  // Un vrai adjoint de lieu après un nom cité demeure une preuve
  // indépendante, éventuellement contradictoire avec ce destinataire.
  if (/^(?:à|au|aux|chez|dans|devant|pr[èe]s)\s+/iu.test(after)) return value + ' ' + after;
  return ''; // forme non prouvée, pas de choix arbitraire
}
function afterAction(text: string, length: number): string {
  return text.slice(length).replace(/^(?:(?:ensuite|alors|puis|finalement|de nouveau|à nouveau|encore une fois|encore)(?:\s*,\s*|\s+))+/iu, '').trim();
}

function patternsOf(rule: LandmarkRule): RegExp[] {
  return [...rule.patterns, ...(rule.recipientPatterns || []), ...(rule.institutionPatterns || [])];
}

function compoundAt(text: string, boundary: number, questRules: LandmarkRule[]): boolean {
  // Un motif composé qui chevauche la coupure reste une seule entité
  // (p. ex. « Gardienne des Dragoeufs », « Milice de Bonta »).
  return [...questRules, ...KNOWN_DOFUS_LANDMARKS].some(rule =>
    patternsOf(rule).some(pattern => {
      const match = pattern.exec(text);
      return match && match.index < boundary && match.index + match[0].length > boundary;
    }));
}

function recipientHead(text: string, questRules: LandmarkRule[], mode: 'front' | 'post' | 'dialogue', quoted: string[]): string | null {
  let head = text.trim();
  const hardTopic = /\s*[:;]|\s+(?:au sujet (?:de|du|des)|à propos (?:de|du|des)|concernant|de la situation|de votre voyage|pour|afin de)\b/iu.exec(head);
  if (hardTopic) head = head.slice(0, hardTopic.index).trim();

  // Après un destinataire fronté, un autre groupe nominal introduit
  // l'objet (même si le destinataire est absent du catalogue).
  // En dialogue, « sur » introduit le sujet de la question.
  const boundaries = mode === 'front'
    ? /\s+(?:de|du|des|un|une|le|la|les|votre|vos|son|sa|ses|[x×]?\d+)\s+|\s+l['’]/giu
    : mode === 'dialogue'
      ? /\s+(?:de|du|des|sur)\s+|\s+de l['’]/giu
      : /\s+(?:de|du|des)\s+|\s+de l['’]/giu;
  for (const boundary of head.matchAll(boundaries)) {
    const prefix = head.slice(0, boundary.index).trim();
    // Une coordination de destinataires ou un lieu exprimé après le
    // destinataire demeure un indice explicite, potentiellement conflictuel.
    if (/\s(?:et|ou|puis|à|au|aux|chez|dans|devant)(?:\s|$)/iu.test(prefix)) continue;
    const nominalComplement = /^\s+(?:de|du|des)\b/iu.test(boundary[0]);
    if (nominalComplement && compoundAt(head, boundary.index, questRules)) continue;
    // Un titre de PNJ inconnu peut être suivi d'un véritable adjoint
    // locatif (« près du [lieu] »), distinct du complément nominal.
    // Ne jamais récupérer un lieu dans le sujet explicite d'une question
    // ni dans l'objet d'un échange.
    if (mode === 'dialogue' && nominalComplement) {
      const tail = head.slice(boundary.index);
      const location = /\s+(?:pr[èe]s (?:de|du|des)|à proximité (?:de|du|des)|à côté (?:de|du|des)|devant|chez|dans)\s+/iu.exec(tail);
      if (location && !/\s+sur\s+/iu.test(tail.slice(0, location.index))) return materializeRecipient(prefix + tail.slice(location.index), quoted, questRules, mode);
    }
    return materializeRecipient(prefix, quoted, questRules, mode);
  }
  return materializeRecipient(head, quoted, questRules, mode);
}

function postposedRecipient(rest: string, prepositions: RegExpMatchArray[], questRules: LandmarkRule[], quoted: string[]): string | null {
  let index = prepositions.length - 1;
  while (index > 0) {
    const previous = prepositions[index - 1], current = prepositions[index];
    const between = rest.slice(previous.index! + previous[0].length, current.index);
    if (!/(?:\s(?:et|ou|puis)|,)\s*$/iu.test(between)) break;
    index--;
  }
  const recipient = prepositions[index];
  return recipientHead(rest.slice(recipient.index! + recipient[0].length), questRules, 'post', quoted);
}

function exactNominal(text: string, questRules: LandmarkRule[]): boolean {
  const clean = text.replace(/^(?:le|la|les|un|une)\s+|^l['’]/iu, '').replace(/[.!?]\s*$/u, '').trim();
  return [...questRules, ...KNOWN_DOFUS_LANDMARKS].some(rule =>
    patternsOf(rule).some(pattern => {
      const match = pattern.exec(clean);
      return match && match.index === 0 && match[0].length === clean.length;
    }));
}

// « Prévenir Kerubim », « Boss : Crocabulia », « Fouiller la Crypte… » :
// le lieu ou le PNJ est l'objet direct de l'action, quel que soit le verbe.
// Un nom plus loin dans la phrase (« un carnet de Kerubim ») reste faible.
function namedTarget(text: string, questRules: LandmarkRule[], quoted: string[]): string | undefined {
  const frame = /^(?:[\p{L}’'-]+(?:er|ir|re|ez)\s+|[^:\uE000]{1,20}\s*:\s*)/iu.exec(text);
  if (!frame) return undefined;
  const target = text.slice(frame[0].length);
  if (NOMINAL_LOCATION.test(target)) return target;
  const bare = target.replace(/^(?:(?:le|la|les)\s+|l['’])/iu, '');
  const direct = [...questRules, ...KNOWN_DOFUS_LANDMARKS].some(rule =>
    patternsOf(rule).some(pattern => pattern.exec(bare)?.index === 0));
  if (!direct) return undefined;
  return recipientHead(target, questRules, 'dialogue', quoted) ?? target;
}

function parseProposal(proposal: string, questRules: LandmarkRule[], quoted: string[], knownNpc: boolean): ObjectiveSlot {
  // « après avoir vaincu Y » rappelle une étape passée, pas la destination.
  const text = proposal.split(/\s+(?:après (?:avoir|être)|avant (?:de|d['’]))/iu)[0] || proposal;
  const destination = (value: string | null): ObjectiveSlot => value === null
    ? { text: '', kind: 'ambiguous' } : { text: value, kind: 'destination' };
  const mention = (value: string): ObjectiveSlot => ({ text: value, kind: 'mention' });
  const transfer = TRANSFER.exec(text), narrative = NARRATE.exec(text);
  if (transfer || narrative) {
    const rest = afterAction(text, (transfer || narrative)![0].length);
    const prepositions = [...rest.matchAll(RECIPIENT_PREPOSITION)];
    if (!prepositions.length) {
      // Une règle propre à la quête peut décrire l'obtention d'un objet
      // (et non une conversation). Ne pas perdre cette indication précise.
      return destination(transfer && questRules.some(rule => hasPattern(rule, text)) ? text : '');
    }
    if (prepositions[0].index === 0) return destination(recipientHead(rest.slice(prepositions[0][0].length), questRules, 'front', quoted));
    const value = postposedRecipient(rest, prepositions, questRules, quoted);
    // Dans un récit, le complément « à [lieu] » peut qualifier le
    // récit lui-même ; exiger une entité reconnue comme interlocuteur.
    if (value === null) return destination(null);
    return destination(narrative && !namesRecipient(value, !knownNpc) ? '' : value);
  }
  const dialogue = DIALOGUE.exec(text);
  if (dialogue) {
    const rest = afterAction(text, dialogue[0].length);
    const prep = /^(?:à|au|aux|avec)\s+/iu.exec(rest);
    if (prep) return destination(recipientHead(rest.slice(prep[0].length), questRules, 'dialogue', quoted));
    // Dans « discuter du sujet avec X », le partenaire est postposé.
    // Ne jamais prendre le sujet avant « avec » pour une destination.
    const partners = [...rest.matchAll(/(?:^|\s)avec\s+/giu)];
    return destination(partners.length ? postposedRecipient(rest, partners, questRules, quoted) : '');
  }
  const direct = DIRECT.exec(text);
  if (direct) return destination(recipientHead(afterAction(text, direct[0].length), questRules, 'dialogue', quoted));
  // Un cadre inconnu suivi d'un slot prépositionnel apparent peut être
  // une action ou un intitulé d'objet. N'inférer aucun destinataire dans
  // ce cas ambigu plutôt que lire le nom d'un éventuel objet transporté.
  const unrecognizedFront = /^[\p{L}’'-]+(?:er|ir|re|ez)\s+(?:à|au|aux|avec)\s+/iu;
  if (!SPATIAL.test(text) && unrecognizedFront.test(text)) return destination('');
  const spatial = SPATIAL.exec(text);
  if (spatial) {
    const rest = afterAction(text, spatial[0].length);
    // « Aller parler à X », « Aller voir X avec… » : même découpage que
    // l'action seule, pour ne pas confondre X avec l'objet ou le sujet.
    if (startsAction(rest)) return parseProposal(rest, questRules, quoted, knownNpc);
    const visit = /^voir\s+/iu.exec(rest);
    if (visit && !NOMINAL_LOCATION.test(rest.slice(visit[0].length))) {
      return destination(recipientHead(rest.slice(visit[0].length).split(/\s+avec\s+/iu)[0], questRules, 'dialogue', quoted));
    }
    // « la Crypte de X à Y » : Y situe la crypte, ce n'est pas un second but.
    const located = /^(.+?)\s+(?:à|au|aux|dans|en)\s+\S/iu.exec(rest);
    if (located && NOMINAL_LOCATION.test(rest) && !/\s(?:et|ou|puis)(?:\s|$)|,/iu.test(rest)
        && matchText(located[1], questRules)) return destination(located[1]);
    const prep = /^(?:à|au|aux|chez|dans|vers|sur)\s+/iu.exec(rest);
    const target = prep ? rest.slice(prep[0].length) : rest;
    if (/^\uE000/u.test(target)) return destination(materializeRecipient(target, quoted, questRules));
    return destination(text);
  }
  if (NOMINAL_LOCATION.test(text) || exactNominal(text, questRules)
      || questRules.some(rule => hasPattern(rule, text))) return destination(text);
  // « Libérer l'âme de X chez Y », « Prendre le bateau vers Y » : Y est l'endroit où aller.
  const home = /\s(?:chez|vers|auprès d(?:e|u|es)|jusqu['’](?:à|au|aux))\s+(.+)$/iu.exec(text)
    ?? /^part(?:ir|ez)\s+(?:pour|à|au|aux)\s+(.+)$/iu.exec(text);
  if (home) return destination(NOMINAL_LOCATION.test(home[1]) ? home[1] : recipientHead(home[1], questRules, 'dialogue', quoted));
  const named = namedTarget(text, questRules, quoted);
  if (named !== undefined) return { text: named, kind: 'named' };
  // Les objets, sujets et actions sans destinataire/lieu explicite
  // peuvent servir d'indice faible, mais ne contredisent pas un PNJ
  // structuré ni une destination réelle. Pas besoin d'une liste
  // exhaustive de verbes faibles pour ce classement.
  // Une citation sans cadre de destination peut encore être un ancien
  // indice faible. La restituer seulement dans le dernier repli texte,
  // jamais lors de la résolution d'un destinataire.
  return mention(text.replace(/\uE000(\d+)\uE001/gu, (_token, index) => quoted[Number(index)] || ''));
}

function objectiveSlots(text: string, questRules: LandmarkRule[], knownNpc: boolean): ObjectiveSlot[] {
  const lexed = lexQuoted(text.normalize('NFC').trim());
  const normalized = lexed.text;
  const clauses: Array<{ text: string; follow: 'action' | 'pronoun' | 'other' }> = [];
  let follow: 'action' | 'pronoun' | 'other' = 'action';
  let start = 0;
  // Les connecteurs composés sont consommés en une fois. Un simple
  // « et/ou » entre noms ne sépare jamais les deux destinataires.
  for (const boundary of normalized.matchAll(/(?:\s*;\s*|(?:\s*,\s*|\s+)(?:et|ou|puis|ensuite)(?:(?:\s*,\s*|\s+)(?:et|ou|puis|ensuite|alors))*(?:\s*,\s*|\s+))/giu)) {
    const next = boundary.index! + boundary[0].length;
    const tail = normalized.slice(next);
    const kind = startsAction(tail) ? 'action' : PRONOUN_ACTION.test(tail) ? 'pronoun' : OTHER_ACTION.test(tail) ? 'other' : null;
    if (!kind) continue;
    clauses.push({ text: normalized.slice(start, boundary.index), follow });
    follow = kind;
    start = next;
  }
  clauses.push({ text: normalized.slice(start), follow });
  const slots: ObjectiveSlot[] = [];
  for (const clause of clauses) {
    const reached = slots.some(slot => slot.kind === 'destination' && matchText(slot.text, questRules));
    if (reached && clause.follow === 'pronoun') continue;
    // Après une destination connue, un autre lieu nommé reste une seconde
    // cible possible : ne pas choisir entre les deux.
    if (reached && clause.follow === 'other') {
      if (matchText(clause.text, questRules) !== undefined) slots.push({ text: '', kind: 'ambiguous' });
      continue;
    }
    slots.push(parseProposal(clause.text, questRules, lexed.quoted, knownNpc));
  }
  return slots;
}

function resolveObjective(slots: ObjectiveSlot[], npcName: string | undefined, subAreaName: string | undefined,
  stageTitle: string | undefined, questRules: LandmarkRule[]): HintMatch | null | undefined {
  if (slots.some(slot => slot.kind === 'ambiguous')) return null;
  const destinations = slots.filter(slot => slot.kind === 'destination');
  const named = slots.filter(slot => slot.kind === 'named').map(slot => slot.text);
  const mentions = slots.filter(slot => slot.kind === 'mention' || slot.kind === 'named').map(slot => slot.text);
  const explicit = matchTier([...destinations.map(slot => slot.text), npcName], questRules);
  if (explicit !== undefined) return explicit;
  // Les seuls motifs composés entre champs faibles et PNJ structurés
  // sont permis à l'intérieur du niveau explicite, sans fusion avec
  // une zone ou un titre d'étape (ex. « spécialiste » + « anomalie »).
  if (!destinations.length && npcName?.trim() && matchTier(mentions, questRules) === undefined) {
    const composed = matchTier([...mentions, npcName], questRules);
    if (composed !== undefined) return composed;
  }
  // Un lieu ou un PNJ visé par l'objectif passe avant la zone et l'étape,
  // qui restent souvent celles d'un autre moment de la quête.
  if (!destinations.length && named.length) {
    const target = matchTier(named, questRules);
    if (target !== undefined) return target;
  }
  const context = matchTier([subAreaName, stageTitle], questRules);
  if (context !== undefined) return context;
  // Un destinataire explicite inconnu ne doit jamais être remplacé
  // par le nom d'un objet ou d'un thème. Sans destination ni PNJ,
  // conserver l'ancien indice textuel isolé comme dernier recours.
  return destinations.length || npcName?.trim() ? undefined : matchTier(mentions, questRules);
}

export function matchExactObjectiveHint(
  questId: number,
  objectiveText: string,
  npcName?: string,
  subAreaName?: string,
  stageTitle?: string
): ExactObjectiveHint | null {
  const questRules = QUEST_SPECIFIC_HINTS[questId] || [];
  const knownNpc = matchText((npcName || '').normalize('NFC').trim(), questRules) !== undefined;
  const match = resolveObjective(objectiveSlots(objectiveText, questRules, knownNpc), npcName, subAreaName, stageTitle, questRules);
  return match ? { coords: match.rule.coords, tip: match.rule.tip } : null;
}
