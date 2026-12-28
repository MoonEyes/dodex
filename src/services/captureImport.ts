import type { CaptureArea, CaptureLine, CaptureReading, CharacterProfile, DofusWindowInfo, OwnedItem } from '../types/dofus';

/** [id, nom, quêtes prouvées] : préalables d'une quête, ou quêtes qui composent un succès. */
type Entry = [id: number, name: string, quests: number[]];
export interface CaptureCatalog {
  quests: Entry[];
  achievements: Entry[];
  items: [id: number, name: string, iconId: number][];
}

export interface CaptureFindings {
  level: number | null;
  kamas: number | null;
  quests: number[];
  /** Quêtes lues sans savoir si l'onglet était « terminées » ou « en cours ». */
  pendingQuests: number[];
  /** Quêtes vues en cours : jamais terminées, mais leurs préalables le sont. */
  activeQuests: number[];
  achievements: number[];
  /** Succès lus sans preuve de réussite : montrés, jamais enregistrés. */
  unprovenAchievements: number[];
  items: OwnedItem[];
}

export const NO_FINDINGS: CaptureFindings = {
  level: null, kamas: null, quests: [], pendingQuests: [], activeQuests: [], achievements: [], unprovenAchievements: [], items: [],
};

export function normalize(text: string): string {
  return text.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Distance d'édition, abandonnée dès qu'elle dépasse `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      best = Math.min(best, row[j]);
    }
    if (best > max) return max + 1;
    previous = row;
  }
  return previous[b.length];
}

/** Badge affiché après le nom d'un succès ou d'une quête non terminés. */
const BADGE = / en ?cours$/;

const digits = (s: string) => s.replace(/\D/g, '');

/** Retrouve l'identifiant d'un nom lu à l'écran. Un nom ambigu ne donne rien : mieux vaut un oubli qu'une erreur. */
export function createMatcher(entries: readonly (readonly [number, string, ...unknown[]])[], fuzzy = true): (text: string) => number | null {
  const exact = new Map<string, number | null>();
  for (const [id, name] of entries) {
    const key = normalize(name);
    if (key) exact.set(key, exact.has(key) ? null : id);
  }
  const names = [...exact];

  return (text) => {
    const full = normalize(text).replace(BADGE, '');
    // Une icône est souvent lue comme une ou deux lettres avant le nom ; un niveau, ou un donjon lu « V », peut le suivre
    const variants = [full, full.replace(/^\S{1,2} /, ''), full.replace(/ (niv|niveau) \d+$/, ''), full.replace(/ [vy]$/, '')];
    for (const v of variants) if (exact.has(v)) return exact.get(v)!;
    if (!fuzzy || full.length < 8) return null;

    const max = Math.max(1, Math.floor(full.length * 0.1));
    let found: number | null = null;
    let best = max + 1;
    for (const [name, id] of names) {
      if (digits(name) !== digits(full)) continue;
      const d = distance(full, name, Math.min(max, best));
      if (d < best) [best, found] = [d, id];
      else if (d === best) found = null;
    }
    return found;
  };
}

/** Retrouve un nom dont la fin est cachée par une icône ou passée à la ligne : au moins trois mots, et un seul nom possible. */
function createStartMatcher(entries: readonly (readonly [number, string, ...unknown[]])[]): (text: string) => number | null {
  const names = entries.map(([id, name]) => [id, normalize(name)] as const);
  return (text) => {
    const start = normalize(text);
    if (start.length < 14 || start.split(' ').length < 3) return null;
    const found = names.filter(([, name]) => name.startsWith(start));
    return found.length === 1 ? found[0][0] : null;
  };
}

function toNumber(text: string): number {
  return Number(digits(text));
}

const AMOUNT = String.raw`\d{1,3}(?:[ .,\u00a0\u202f]\d{3})+`;

/**
 * Ne retient qu'un montant seul sur sa ligne : le chat et les phrases sont écartés.
 * L'inventaire affiche la valeur estimée du sac juste au-dessus des kamas : c'est la ligne la plus basse qui compte.
 */
function readKamas(lines: CaptureLine[], grids: CaptureArea[]): number | null {
  const named: { value: number; line: CaptureLine }[] = [];
  const alone = new Set<number>();
  const amounts: typeof named = [];
  const estimates = lines.filter((l) => /\bvisibles?\b/i.test(l.text));
  for (const line of lines) {
    const height = line.y1 - line.y0;
    // « Visible : 122 », et juste dessous la valeur estimée des objets affichés
    if (estimates.some((e) => line.y0 >= e.y0 && line.y0 - e.y1 < height * 1.5 && line.x0 < e.x1 + height * 4 && line.x1 > e.x0 - height * 8)) continue;
    // Le symbole des kamas est parfois lu comme un autre signe, ou comme un « 4 » collé : un groupe a trois chiffres, jamais quatre
    const text = line.text.trim().replace(new RegExp(`^(${AMOUNT})(?: ?[#%*&€¥]|4)$`), '$1 k');
    const withWord = new RegExp(`^(?:kamas?\\s*:?\\s*(${AMOUNT}|\\d+)|(${AMOUNT}|\\d+)\\s*(?:kamas?|₭|k))$`, 'i').exec(text);
    if (withWord) named.push({ value: toNumber(withWord[1] ?? withWord[2]), line });
    else if (new RegExp(`^${AMOUNT}$`).test(text)) {
      alone.add(toNumber(text));
      amounts.push({ value: toNumber(text), line });
    }
  }
  if (!named.length) {
    // « 67 998 » peut être le début d'un montant dont la fin est mal lue
    const cut = [...alone].some((v) => lines.some((l) => /^\d[\d .,]*\S{0,5}$/.test(l.text.trim()) && digits(l.text) !== String(v) && digits(l.text).includes(String(v))));
    // Les kamas finissent au bord droit de la grille : bien avant, il manque le dernier groupe de chiffres
    const short = amounts.some(({ line }) => grids.some((g) => line.x0 > g.x0 && line.x1 < g.x1 - (line.y1 - line.y0) * 1.5));
    return alone.size === 1 && !cut && !short ? [...alone][0] : null;
  }
  const lowest = named.reduce((a, b) => (b.line.y0 > a.line.y0 ? b : a));
  // Un montant abîmé plus bas est sans doute le vrai : celui du dessus n'est alors que la valeur estimée
  if (lines.some((l) => l.y0 >= lowest.line.y1 && /^\d{1,4}(?:[ .,]\d{3,4})+\D{0,2}$/.test(l.text.trim())
    && l.x0 < lowest.line.x1 + (lowest.line.x1 - lowest.line.x0) && l.x1 > lowest.line.x0)) return null;
  // Deux lectures différentes de la même ligne : le doute laisse le champ vide, sauf si l'une n'est qu'un morceau de l'autre
  const sameRow = [...named, ...amounts.filter(({ line }) => line.x0 < lowest.line.x1 && line.x1 > lowest.line.x0 && line.y0 < lowest.line.y1)]
    .filter(({ line }) => line.y1 > lowest.line.y0);
  const whole = Math.max(...sameRow.map(({ value }) => value));
  return sameRow.every(({ value }) => String(whole).includes(String(value))) ? whole : null;
}

/**
 * La banque affiche ses propres kamas à côté de ceux du sac : une ligne appartient à la fenêtre au titre le plus
 * proche en largeur. `null` si deux fenêtres portent le titre « Inventaire » : rien ne dit laquelle est le sac.
 */
function bagLines(lines: CaptureLine[]): CaptureLine[] | null {
  const middle = (l: CaptureLine) => (l.x0 + l.x1) / 2;
  const titles = lines.filter((l) => STORAGE_TITLE.test(normalize(l.text)));
  const bags = titles.filter((l) => INVENTORY_TITLE.test(normalize(l.text)));
  if (bags.some((b) => Math.abs(middle(b) - middle(bags[0])) > (b.x1 - b.x0))) return null;
  const others = titles.filter((l) => !bags.includes(l));
  const gap = (l: CaptureLine, t: CaptureLine) => Math.abs(middle(l) - middle(t));
  return lines.filter((l) => others.every((o) => bags.some((b) => gap(l, b) < gap(l, o))));
}

/** Le niveau n'est retenu que juste à côté du nom du personnage : monstres et objets affichent aussi le leur. */
function readLevel(lines: CaptureLine[], characterName: string): number | null {
  const name = normalize(characterName);
  if (!name) return null;
  const owners = lines.filter((l) => ` ${normalize(l.text)} `.includes(` ${name} `));
  const levels = new Set<number>();
  for (const line of lines) {
    const level = Number(/\bniv(?:eau|\.)\s*:?\s*(\d{1,3})\b/i.exec(line.text)?.[1]);
    const height = line.y1 - line.y0;
    const near = owners.some((o) => Math.abs(o.y0 - line.y0) < height * 4 && o.x0 - line.x1 < height * 8 && line.x0 - o.x1 < height * 8);
    if (level >= 1 && level <= 200 && near) levels.add(level);
  }
  return levels.size === 1 ? [...levels][0] : null;
}

function isPastDate(day: number, month: number, year: number): boolean {
  const date = new Date(year, month - 1, day);
  return year >= 2004 && date.getMonth() === month - 1 && date.getDate() === day && date.getTime() <= Date.now();
}

/** « 5/5 » ou une date prouvent la réussite, « 2/5 » ou le badge « EN COURS » la contredisent. */
function proofOf(text: string): boolean | null {
  const date = /\b(\d{2})[/.](\d{2})[/.](\d{4})\b/.exec(text);
  if (date) return isPastDate(Number(date[1]), Number(date[2]), Number(date[3])) ? true : null;
  if (BADGE.test(` ${normalize(text)}`)) return false;
  const ratio = /(?:^|\s)(\d{1,4})\s*\/\s*(\d{1,4})(?:\s|$)/.exec(text);
  // « 6/5 » n'existe pas dans le jeu : mal lu, il ne prouve rien
  if (!ratio || Number(ratio[2]) === 0 || Number(ratio[1]) > Number(ratio[2])) return null;
  return Number(ratio[1]) === Number(ratio[2]);
}

/** Associe chaque preuve au nom de la même ligne, à sa droite et dans la même fenêtre, ou juste au-dessus d'elle. */
function readRows(lines: CaptureLine[], match: (text: string) => number | null): Map<number, boolean | null> {
  const names = lines.map((line) => ({ line, id: match(line.text) })).filter((n): n is { line: CaptureLine; id: number } => n.id !== null);
  const rows = new Map<number, boolean | null>(names.map((n) => [n.id, null]));
  const middle = (l: CaptureLine) => (l.y0 + l.y1) / 2;
  for (const line of lines) {
    const proof = proofOf(line.text);
    if (proof === null) continue;
    const near = names
      .filter(({ line: name }) => {
        const height = name.y1 - name.y0;
        // Une autre colonne ou une autre fenêtre à la même hauteur ne prouve rien
        const beside = names.some((n) => n.line !== name && Math.abs(middle(n.line) - middle(name)) < height && n.line.x0 > name.x1 && n.line.x0 <= line.x0);
        return line.x1 > name.x0 && line.x0 - name.x1 < height * 45 && !beside;
      })
      .map((n) => ({ id: n.id, gap: Math.abs(middle(n.line) - middle(line)), height: n.line.y1 - n.line.y0 }))
      .sort((a, b) => a.gap - b.gap);
    const [first] = near;
    const second = near.find((n) => n.id !== first?.id);
    // Un « En cours » seul est un badge à côté du nom ; au-dessus, c'est un titre de liste
    const reach = BADGE.test(` ${normalize(line.text)}`) ? 0.8 : 1.6;
    if (!first || first.gap > first.height * reach || (second && second.gap === first.gap)) continue;
    // Deux preuves contraires sur la même ligne : on ne retient pas la réussite
    rows.set(first.id, rows.get(first.id) === false ? false : proof);
  }
  return rows;
}

/**
 * Liste « Quêtes suivies » affichée en permanence sur le bord gauche de l'écran de jeu. Son titre est petit et souvent
 * mal lu : des noms de quêtes alignés contre le bord suffisent, sauf si la fenêtre « Quêtes » est ouverte.
 */
function readFollowed(lines: CaptureLine[], match: (text: string) => number | null, matchStart: (text: string) => number | null) {
  const found = { ids: [] as number[], lines: new Set<CaptureLine>() };
  const title = lines.find((l) => /\bquetes suivies\b/.test(normalize(l.text)));
  const journal = lines.some((l) => QUESTS_TITLE.test(normalize(l.text)));
  const edge = Math.max(0, ...lines.map((l) => l.x1)) * 0.05;
  const column = lines.filter((l) => (title ? l.y0 > title.y0 && l.x0 >= title.x0 - (title.x1 - title.x0) && l.x0 <= title.x1 : l.x0 < edge));
  const find = (among: CaptureLine[], by: typeof match) => among.flatMap((line) => {
    const id = by(line.text);
    return id === null ? [] : [{ line, id }];
  });
  const named = find(column, match);
  if (!title && (journal || new Set(named.map((n) => n.id)).size < 2)) return found;
  // Un nom coupé doit commencer sous un nom entier : les objectifs, eux, sont en retrait
  const starts = named.map((n) => n.line.x0);
  named.push(...find(column.filter((l) => starts.some((x) => Math.abs(l.x0 - x) <= (l.y1 - l.y0) / 2)), matchStart));
  found.ids = [...new Set(named.map((n) => n.id))];
  // Les objectifs écrits sous chaque nom citent des objets et des monstres : toute la colonne est mise de côté
  const right = Math.max(title?.x1 ?? 0, ...named.map((n) => n.line.x1));
  const left = Math.min(title?.x0 ?? Infinity, ...named.map((n) => n.line.x0));
  const top = Math.min(title?.y0 ?? Infinity, ...named.map((n) => n.line.y0));
  for (const line of lines) {
    if (line.y0 >= top && line.x0 < right && line.x0 >= left - (line.y1 - line.y0) * 2) found.lines.add(line);
  }
  return found;
}

/** Sans la colonne des catégories de succès, reconnaissable à ses pourcentages, ni ce qui est à sa gauche. */
function besideCategories(lines: CaptureLine[]): CaptureLine[] {
  const percents = lines.filter((l) => /^\S?\d{1,3} ?%$/.test(l.text.trim())).map((l) => l.x1).sort((a, b) => a - b);
  if (percents.length < 4) return lines;
  const right = percents[percents.length >> 1];
  return lines.filter((l) => l.x0 >= right);
}

const union = (a: number[], b: Iterable<number>) => [...new Set([...a, ...b])];

/** Un bandeau de fenêtre se lit « icône Titre touche », par exemple « # Quêtes Q ». */
const titled = (word: string) => new RegExp(`^(\\S{1,2} )?(?:${word})( \\S{1,3})?$`);
const ACHIEVEMENTS_TITLE = titled('succes');
/** Textes propres à l'onglet des succès. */
const ACHIEVEMENTS_TAB = /\b(progression ?generale|succes deverrouilles)\b/;
const QUESTS_TITLE = titled('(?:(?:livre|journal|carnet) de )?quetes');
/**
 * Rubriques, filtre et cases à cocher du Dofusdex, qui liste les quêtes à faire comme les quêtes faites. Le bas de la
 * fenêtre reste affiché pendant le défilement. Son titre, « Objectifs », existe aussi dans le livre de quêtes.
 */
const DOFUSDEX = /^(\S{1,2} )?(dofusdex|prerequis|etapes|tous les types|masquer les (dofus obtenus|objectifs atteints))( \S{1,2})?$/;
/** Le chat et les objectifs de quête écrivent les objets entre crochets. */
const CITED = /[[\]{}]/;
/** Objets dont le nom exact est affiché, quel que soit le panneau : signe d'une infobulle ouverte. */
export function createNameSpotter(catalog: Pick<CaptureCatalog, 'items'>) {
  const match = createMatcher(catalog.items.filter(([, name]) => name.length > 4 && !/^(inventaire|sac|banque|coffre)$/i.test(name)), false);
  return (lines: CaptureLine[]) => lines.some((l) => !CITED.test(l.text) && match(l.text) !== null);
}

/** Prix, échanges et recettes affichent des objets et des montants qui ne sont pas à toi. */
// Le titre de l'hôtel de vente peut être mal lu : ses autres libellés suffisent
const FOREIGN = /\b((?:hotel )?des? ventes?|(?:mettre|mise|actuellement|lots?) en vente|prix du lot|echange|boutique|recettes?|mode marchand|concasseur)\b/;
/** Filtres placés juste au-dessus ou à côté du bouton « Recettes » de l'inventaire. */
const FILTERS = /\b(toutes categories|aucun tri|recherche)\b/;
export function showsForeignItems(lines: CaptureLine[]): boolean {
  const filters = lines.filter((l) => FILTERS.test(normalize(l.text)));
  return lines.some((line) => {
    const text = normalize(line.text);
    if (!FOREIGN.test(text)) return false;
    const height = line.y1 - line.y0;
    const isButton = /^(\S{1,2} )?recettes$/.test(text)
      && filters.some((f) => Math.abs(f.y0 - line.y0) < height * 6 && f.x0 < line.x1 + height * 20 && f.x1 > line.x0 - height * 20);
    return !isButton;
  });
}
// Le titre, en gras sur fond rouge, est souvent lu avec une ou deux lettres fausses : « Imventaire », « laventaire »
const INVENTORY = '[a-z]{1,3}venta[a-z]{1,2}e';
const INVENTORY_TITLE = titled(INVENTORY);
const STORAGE_TITLE = titled(`${INVENTORY}|banque|coffre`);
const BANK_TITLE = titled('banque');
/** Titres des autres fenêtres du jeu : ce qu'elles montrent ne prouve ni un succès ni un objet possédé. */
const OTHER_TITLE = titled('(?:mes )?sorts|personnage|metiers|amis|guilde|alliances?|montures?|elevage|hotel (?:de|des) ventes?|boutique|concasseur|bestiaire|echange|artisanat|atelier');
/** Éloignement d'un titre de fenêtre placé au-dessus de la grille, `Infinity` s'il ne peut pas être le sien. */
function titleDistance(l: CaptureLine, grid: CaptureArea): number {
  const width = grid.x1 - grid.x0;
  const middle = (l.x0 + l.x1) / 2;
  const up = grid.y0 - l.y1;
  if (up < l.y0 - l.y1 || up > width * 0.6) return Infinity;
  const away = Math.hypot(Math.max(0, grid.x0 - middle, middle - grid.x1), up);
  return away < width ? away : Infinity;
}

/**
 * Le titre de fenêtre le plus proche au-dessus de la grille est « Inventaire », « Banque » ou « Coffre ».
 * Un titre plus proche d'une autre grille ne compte pas : il nomme la fenêtre d'à côté.
 */
export type StorageRole = 'inventaire' | 'banque' | 'coffre';

export function storageGridRole(lines: CaptureLine[], grid: CaptureArea | undefined, others: CaptureArea[] = []): StorageRole | null {
  if (!grid) return null;
  let nearest: { away: number; role: StorageRole | null } = { away: Infinity, role: null };
  for (const l of lines) {
    const text = normalize(l.text);
    const role: StorageRole | null = STORAGE_TITLE.test(text)
      ? INVENTORY_TITLE.test(text) ? 'inventaire' : BANK_TITLE.test(text) ? 'banque' : 'coffre' : null;
    if (!role && !OTHER_TITLE.test(text)) continue;
    const away = titleDistance(l, grid);
    if (away === Infinity || others.some((o) => titleDistance(l, o) < away)) continue;
    if (away < nearest.away) nearest = { away, role };
    else if (away === nearest.away && role !== nearest.role) nearest = { away, role: null };
  }
  return nearest.role;
}

export function isStorageGrid(lines: CaptureLine[], grid: CaptureArea | undefined, others: CaptureArea[] = []): boolean {
  return storageGridRole(lines, grid, others) !== null;
}

/** Fenêtre à lire : celle choisie par le joueur, sinon celle qui porte le nom du personnage. Jamais devinée. */
export function pickDofusWindow(
  windows: DofusWindowInfo[], profile: Pick<CharacterProfile, 'name'>, chosen: string
): DofusWindowInfo | null {
  const name = normalize(profile.name);
  const found = windows.filter((w) => chosen !== '' && windowKey(w) === chosen);
  const linked = windows.filter((w) => normalize(w.MainWindowTitle.split(' - ')[0]) === name);
  const only = [found, linked].find((list) => list.length === 1)?.[0];
  return only && windowKey(only) ? only : null;
}

/** Identité d'une fenêtre : processus, identifiant Windows et titre. Vide s'il en manque un, elle n'est alors jamais lue. */
export const windowKey = ({ Id, Handle, MainWindowTitle }: DofusWindowInfo): string =>
  [Id, Handle].every((n) => Number.isSafeInteger(n) && n! > 0) && MainWindowTitle ? JSON.stringify([Id, Handle, MainWindowTitle]) : '';

/** La fenêtre lue est-elle encore ouverte, sans être remplacée ni avoir d'homonyme ? */
export function checkDofusWindow(windows: DofusWindowInfo[], read: DofusWindowInfo): 'same' | 'ambiguous' | 'searching' {
  const same = windows.filter((w) => w.MainWindowTitle === read.MainWindowTitle);
  if (same.length > 1) return 'ambiguous';
  return same.length === 1 && windowKey(read) !== '' && windowKey(same[0]) === windowKey(read) ? 'same' : 'searching';
}

export function createReader(catalog: CaptureCatalog) {
  const matchQuest = createMatcher(catalog.quests);
  const matchQuestStart = createStartMatcher(catalog.quests);
  // Deux ou trois lettres se lisent partout dans le décor
  const matchAchievement = createMatcher(catalog.achievements.filter(([, name]) => name.length > 3));
  // « Inventaire » et « Sac » sont aussi des objets, mais à l'écran ce sont des titres
  const matchItem = createMatcher(catalog.items.filter(([, name]) => !/^(inventaire|sac)$/i.test(name)), false);
  const itemById = new Map(catalog.items.map((i) => [i[0], i]));

  /** Reconnaît seul le panneau affiché et ajoute ce qu'il prouve aux relevés précédents. */
  return function read(lines: CaptureLine[], findings: CaptureFindings, characterName: string, questTab: CaptureReading['questTab'] = null, grids: CaptureArea[] = []): CaptureFindings {
    const followed = readFollowed(lines, matchQuest, matchQuestStart);
    // Une quête suivie à l'écran est commencée, quel que soit le panneau ouvert à côté
    let next = { ...findings, level: readLevel(lines, characterName) ?? findings.level };
    if (followed.ids.length) next = settleQuests(next, followed.ids, [], []);
    const outside = lines.filter((l) => !followed.lines.has(l));
    const labels = outside.map((l) => normalize(l.text));
    const has = (pattern: RegExp) => labels.some((t) => pattern.test(t));
    if (has(DOFUSDEX) && !has(QUESTS_TITLE) && !has(ACHIEVEMENTS_TITLE)) {
      // Seule la pastille verte prouve quelque chose : une ligne sans elle peut être à faire comme en cours
      const ticked = outside.filter((l) => l.ticked);
      const quests = [...readRows(ticked, matchQuest).keys()];
      const achievements = ticked.filter((l) => matchQuest(l.text) === null).map((l) => matchAchievement(l.text)).filter((id): id is number => id !== null);
      next.achievements = union(next.achievements, achievements);
      next.unprovenAchievements = next.unprovenAchievements.filter((id) => !next.achievements.includes(id));
      return settleQuests(next, [], quests, []);
    }

    // Dans Dofus 3, succès, quêtes et almanax sont trois onglets d'une même fenêtre : leurs noms y sont tous affichés
    const tabbed = has(ACHIEVEMENTS_TITLE) && has(QUESTS_TITLE);

    // Un panneau de succès cite aussi des quêtes : elles n'y disent rien de leur état
    const rows = readRows(besideCategories(outside), matchAchievement);
    const questRows = readRows(outside, matchQuest);
    const proven = [...rows.values()].filter((proof) => proof !== null).length;
    if (tabbed ? has(ACHIEVEMENTS_TAB) || rows.size > questRows.size : has(ACHIEVEMENTS_TITLE) || proven >= 2) {
      // Une autre fenêtre ouverte a ses propres « 5/5 » et ses dates : la réussite est alors demandée au joueur
      const trusted = (has(ACHIEVEMENTS_TITLE) || has(ACHIEVEMENTS_TAB)) && !has(OTHER_TITLE) && !has(STORAGE_TITLE);
      const pick = (value: boolean | null) => [...rows].filter(([, proof]) => (proof && !trusted ? null : proof) === value).map(([id]) => id);
      const refuted = pick(false);
      next.achievements = union(next.achievements, pick(true)).filter((id) => !refuted.includes(id));
      next.unprovenAchievements = union(findings.unprovenAchievements, pick(null))
        .filter((id) => !next.achievements.includes(id) && !refuted.includes(id));
      return next;
    }

    if (questTab && has(QUESTS_TITLE)) {
      // À droite de la liste, le détail peut encore montrer une quête de l'onglet précédent
      const listed = [...readRows(outside.filter((l) => l.x0 < questTab.right), matchQuest).keys()];
      if (questTab.name === 'hidden') return next;
      return settleQuests(next, questTab.name === 'running' ? listed : [], questTab.name === 'finished' ? listed : [], []);
    }

    if (has(QUESTS_TITLE) || (questRows.size >= 3 && !has(INVENTORY_TITLE))) {
      const finished = has(/\bterminees?\b/);
      // « En cours » à hauteur d'un nom est le badge de cette quête, pas le titre de la liste
      const named = outside.filter((l) => matchQuest(l.text) !== null);
      const running = outside.some((l) => /^en ?cours\b/.test(normalize(l.text))
        && !named.some((n) => n !== l && l.y0 < n.y1 && l.y1 > n.y0 && l.x0 >= n.x1));
      const found = [...questRows];
      const active = found.filter(([, proof]) => proof === false || (running && !finished)).map(([id]) => id);
      const rest = found.map(([id]) => id).filter((id) => !active.includes(id));
      return settleQuests(next, active, finished && !running ? rest : [], rest);
    }

    if (has(INVENTORY_TITLE) && !showsForeignItems(outside)) {
      const items = new Map(findings.items.map((i) => [i.id, i]));
      for (const { text } of outside) {
        if (CITED.test(text)) continue;
        const item = itemById.get(matchItem(text) ?? -1);
        // « Or » ou « Eau » sortent aussi du bruit lu sur les icônes : trop courts pour être crus
        if (item && item[1].length > 3) items.set(item[0], { id: item[0], name: item[1] });
      }
      return { ...next, kamas: readKamas(bagLines(outside) ?? [], grids) ?? findings.kamas, items: [...items.values()] };
    }
    return next;
  };
}

function settleQuests(findings: CaptureFindings, active: number[], done: number[], pending: number[]): CaptureFindings {
  const activeQuests = union(findings.activeQuests, active);
  const quests = union(findings.quests, done).filter((id) => !activeQuests.includes(id));
  return {
    ...findings,
    activeQuests,
    quests,
    pendingQuests: union(findings.pendingQuests, pending).filter((id) => !activeQuests.includes(id) && !quests.includes(id)),
  };
}

/** Réponse du joueur : l'onglet qu'il parcourait contenait des quêtes terminées ou en cours. */
export function settlePending(findings: CaptureFindings, finished: boolean): CaptureFindings {
  return finished
    ? settleQuests(findings, [], findings.pendingQuests, [])
    : settleQuests(findings, findings.pendingQuests, [], []);
}

/** Réponse du joueur : les succès lus sans badge « EN COURS » sont obtenus. */
export function settleAchievements(findings: CaptureFindings): CaptureFindings {
  return { ...findings, achievements: union(findings.achievements, findings.unprovenAchievements), unprovenAchievements: [] };
}

/** Toutes les quêtes que le jeu impose avant celles-ci, de proche en proche. */
export function questsBefore(ids: number[], catalog: Pick<CaptureCatalog, 'quests'>): number[] {
  const required = new Map(catalog.quests.map(([id, , quests]) => [id, quests]));
  const before = new Set<number>();
  const queue = ids.flatMap((id) => required.get(id) ?? []);
  while (queue.length) {
    const id = queue.pop()!;
    if (before.has(id)) continue;
    before.add(id);
    queue.push(...(required.get(id) ?? []));
  }
  return [...before];
}

/** Un succès réussi prouve ses quêtes, une quête faite ou commencée prouve ses préalables. */
export function provenQuests(findings: CaptureFindings, catalog: CaptureCatalog): number[] {
  const composed = new Map(catalog.achievements.map(([id, , quests]) => [id, quests]));
  const done = [...findings.quests, ...findings.achievements.flatMap((id) => composed.get(id) ?? [])];
  const proven = new Set([...done, ...questsBefore([...done, ...findings.activeQuests], catalog)]);
  // Une quête répétable peut être à la fois déjà terminée et en cours : le doute l'écarte
  for (const id of findings.activeQuests) proven.delete(id);
  return [...proven];
}

/** Ce que le joueur relit avant de valider. */
export interface CaptureDraft {
  level: number | null;
  kamas: number | null;
  quests: number[];
  achievements: number[];
  items: OwnedItem[];
}

export type DraftKey = `${'quests' | 'achievements' | 'items'}:${number}`;

/** `rejected` : lignes retirées par le joueur, qui ne reviennent pas à la lecture suivante. */
export function toDraft(findings: CaptureFindings, catalog: CaptureCatalog, rejected: ReadonlySet<DraftKey> = new Set()): CaptureDraft {
  const keptQuest = (id: number) => !rejected.has(`quests:${id}`);
  const kept = {
    ...findings,
    quests: findings.quests.filter(keptQuest),
    achievements: findings.achievements.filter((id) => !rejected.has(`achievements:${id}`)),
  };
  return {
    level: findings.level,
    kamas: findings.kamas,
    quests: provenQuests(kept, catalog).filter(keptQuest),
    achievements: kept.achievements,
    items: findings.items.filter((i) => !rejected.has(`items:${i.id}`)),
  };
}

/** Objets lus par leur nom puis par leur icône, sans ceux que le joueur a retirés, d'où qu'ils viennent. */
export function mergeItems(named: OwnedItem[], fromIcons: OwnedItem[], rejected: ReadonlySet<DraftKey>): OwnedItem[] {
  return [...new Map([...named, ...fromIcons].map((i) => [i.id, i])).values()].filter((i) => !rejected.has(`items:${i.id}`));
}

export interface LoweredItem {
  id: number;
  name: string;
  before: number;
  now: number;
}
/** L'accord porte sur les deux nombres affichés : si l'un change ensuite, il ne vaut plus. */
export const lowerKey = ({ id, before, now }: Pick<LoweredItem, 'id' | 'before' | 'now'>) => `${id}:${before}:${now}`;

/**
 * Objets dont la lecture montre moins que le total enregistré. Le coffre était peut-être fermé :
 * le joueur choisit, et sans réponse son total reste.
 */
export function loweredItems(owned: OwnedItem[] | undefined, read: OwnedItem[]): LoweredItem[] {
  const known = new Map((owned ?? []).map((i) => [i.id, i.qty]));
  return read.flatMap(({ id, name, qty, atLeast }) => {
    const before = known.get(id);
    return before !== undefined && qty !== undefined && !atLeast && qty < before ? [{ id, name, before, now: qty }] : [];
  });
}

/** Ajoute le brouillon validé au personnage. Un total ne baisse que si `lowered` contient l'accord du joueur (`lowerKey`). */
export function draftToPatch(
  profile: Pick<CharacterProfile, 'completedQuestIds' | 'completedAchievements' | 'ownedItems'>,
  draft: CaptureDraft,
  lowered: ReadonlySet<string> = new Set()
): Partial<CharacterProfile> {
  const items = new Map((profile.ownedItems ?? []).map((i) => [i.id, i]));
  // L'écran ne donne pas la quantité : celle déjà saisie est conservée
  for (const item of draft.items) {
    const old = items.get(item.id);
    // Une quantité connue reste, sauf si la lecture prouve qu'il y en a davantage ou si le joueur accepte la baisse
    if (old?.qty !== undefined && (item.qty === undefined || (item.atLeast ? item.qty <= old.qty : item.qty < old.qty && !lowered.has(lowerKey({ id: item.id, before: old.qty, now: item.qty }))))) continue;
    items.set(item.id, item);
  }
  return {
    completedQuestIds: union(profile.completedQuestIds, draft.quests),
    completedAchievements: [...new Set([...(profile.completedAchievements ?? []), ...draft.achievements.map((id) => `live-ach-${id}`)])],
    ownedItems: [...items.values()],
    ...(draft.level !== null ? { level: draft.level } : {}),
    ...(draft.kamas !== null ? { kamas: draft.kamas } : {}),
  };
}

/** Nom et classe du personnage, lus dans le titre de la fenêtre (« Nom - Classe - version »). */
export function readWindowTitle(title: string, classes: readonly { id: number; name: string }[]): { name: string; classId: number | null } {
  const [name = '', breed = ''] = title.split(' - ').map((part) => part.trim());
  const isGame = !name || /^dofus\b/i.test(name);
  return { name: isGame ? '' : name, classId: classes.find((c) => normalize(c.name) === normalize(breed))?.id ?? null };
}
