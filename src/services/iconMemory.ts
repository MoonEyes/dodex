import type { CaptureGrid, CaptureSlot, OwnedItem } from '../types/dofus';
import type { CaptureCatalog, StorageRole } from './captureImport';
// Numéros d'icônes que leur empreinte ne départage pas (images identiques, ou runes qui ne diffèrent que par
// un signe sous la quantité). Calculés hors de l'application sur les icônes publiques de DofusDB ; aucune image ici.
import * as lookalikeIcons from '../data/lookalikeIcons.json';

/** Empreintes des icônes déjà nommées par le joueur, apprises sur son ordinateur. */
export type IconMemory = [itemId: number, print: string][];

export interface IconStack {
  key: number;
  print: number[];
  icon: string;
  /** `null` : quantité illisible, à vérifier. */
  qty: number | null;
  /** Une lecture au moins n'a pas donné ce nombre : à vérifier. */
  atLeast?: boolean;
  /** `null` : à nommer, ou à confirmer si `guesses` propose des objets. Rien n'est alors enregistré. */
  itemId: number | null;
  /** Objets auxquels l'icône ressemble sans certitude, le plus proche d'abord. */
  guesses?: number[];
  /** Lectures où la case a été vue. Deux piles vues ensemble sont bien deux piles. */
  shots: number[];
  /** Rang de la case dans chacune de ces lectures. */
  at?: Record<number, number>;
  /** Dernier nombre lu, que le joueur ait corrigé la quantité ou non. */
  read?: number | null;
  /** Avec `sameAs` : la quantité qu'avait l'autre pile, rendue si les deux se revoient ensemble. */
  kept?: { qty: number | null; atLeast?: boolean };
  /** Piles que le joueur dit différentes de celle-ci. */
  apart?: number[];
  /** Le joueur dit que c'est une pile déjà comptée : sa clé. */
  sameAs?: number;
  /** Quantité saisie par le joueur : les lectures suivantes ne la changent plus. */
  edited?: boolean;
  /** Pile ressemblante conservée parce que la continuité de la grille n'est pas prouvée. */
  unproven?: number[];
  /** Une page déjà observée a été revue sans continuité attestée. Le total reste un minimum. */
  possibleRepeat?: boolean;
  /** Groupes de relectures exactes non encore arbitrés par le joueur. */
  repeatRefs?: number[];
  /** Retirée par le joueur : gardée pour ne pas réapparaître à la lecture suivante. */
  removed?: boolean;
}

export interface Recognition {
  /** Objet certain, ou `null` : c'est au joueur de répondre. */
  id: number | null;
  guesses: number[];
}

export const ICON_MEMORY_KEY = 'dodex_icon_prints_v1';
// Une empreinte a trois parties (voir `fingerprint`, electron/slots.cjs) : l'ancienne, la fine, puis le garde-fou. La
// mémoire les garde ; une réponse d'avant n'a que l'ancienne et reste lue avec l'ancienne comparaison.
const OLD_SIZE = 400;
const FINE_SIZE = 256;
const PLAIN_SIZE = 144;
const PRINT_SIZE = OLD_SIZE + FINE_SIZE + PLAIN_SIZE;
const MAX_ICONS = 1500;
const PRINTS_PER_ITEM = 4;
// Des icônes différentes peuvent être très proches. La comparaison fine ne suffit pas à les départager : selon la couleur
// des cases, des images différentes passent sous son seuil. Un objet n'est donc nommé sans demander que si le garde-fou,
// qui garde la taille et ne pèse pas le contraste, concorde aussi. Cela a été mesuré sur des icônes publiques et des
// fonds simulés, pas sur le jeu : ce n'est pas une preuve.
/** Seuils de chaque comparaison : objet nommé sans demander, objet proposé, avance exigée sur le deuxième. */
const FINE = { sure: 5.5, like: 45, clear: 4 };
const OLD = { sure: 1.5, like: 45, clear: 8 };
/** Case relue : deux images plus éloignées restent deux piles, sauf si les cases voisines ont défilé avec elle. */
const SAME = 1.5;
/** Écart du garde-fou au-delà duquel ce sont peut-être deux images différentes. */
const PLAIN = 6;
/** Le même, pour des cases qui ont défilé ensemble : un décalage d'une fraction de point le fait monter. */
const PLAIN_MOVED = 16;
/** Écarts déjà admis par le lecteur pour des cases déplacées (inchangés). */
const MOVED = 6;
const MOVED_UNSURE = 5;
const MAX_GUESSES = 3;

/**
 * Images du catalogue qui ressemblent de très près à une autre image (écart fin de 9 au plus, mesuré de 48 à 100
 * points, à plusieurs positions et sur des fonds colorés) : numéros d'images triés, chacun écrit en base 36 comme l'écart au précédent.
 * Une image ajoutée au jeu après cette mesure n'y est pas.
 */
const NEAR_ICONS = [
  'td n 1 2n n6 3 2 h 9 2 3 7 c 1 1 o 1 5 2 p4 1 2 2 5 q 1 1 1 1 1 1 2 3 2 2 2 5 3 x 1 p3 2 1 1 1 2 1 2 6 l 1 1 1 2',
  '6 1 1 1 1 1 1 2 4 2 1 1 1 3 3 4 1 3 5 3 8 2 4 4 8 4 1 b a 1 3 1 1g1 11 1 1 1 ii 1 i 1 3 1 9 6 6n c 12 k im 8n p',
  'pv a 1 1 c 5s 52 gf 1 z 1 9 4s i 2g j5 1 r 1 9a h1 d 15 7 1 1 1 2 1z 1 e 4 11 1 fb 72 1 3 si p 5 1 4 1 5 1 x 1 1',
  '1 1 pb 5 t 1v 20 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1o 1 c 4p 1 11 15 12 1a a 24 18 l b b t 28 h 2z 2 1 1q h v 32 i 23',
  '57 28 3 e 1 2 1 1b 3 1 1 2 1 i g 82 8 8 j 3 d 2 3 d 5 1 1 j 3 m 3 i 1 2 6 l 2 2 7 9 3 1 9 e 8 1h 2 7 14 5 g 8 n',
  '7 5 1 9 9 j 6 4 5 2 1 9 3 n 4 1 4 9 f i 6 3 g 2 1 k 1g a 6 9 s 1 7 e dv 1s 1 kg 1 s5 1u 1h6 6 5 1j4 7 3 2 g 8 a',
  '4 1 1 4 6 3 h 1 4 1 7 4 h 8 1 p p g 13 y 3w 2n 1i 1v 1v i 9 3 1 l 4 9 1 1 1 4 5 3 x 4 3 o 4 2 a 2 1k 4 1 16 2 b',
  '2 1 11 3 1 45 17 2 o 18 kp 1jj 5 1 1 2cz 2cf 9v fu 2n 1e 1 2q l8 gy 7 14t 1 f0 k1 108 10w 3y 1 1 m 1 1l 3ba e3',
  'bp 4w 4d 1i y1 1 5 1 pq 153 4 1ej 8t 7 f 9i 57 9z 32 1 f h 9 4 8f 30 2 24 l 8t 5g oo gi nn 9f z1 2 1jn 3j2 1 2 4',
  '1n0 5wm 1 8 1 2 1 1k6 2 a 1 9 1 1 1 2k 1 1 1 1 1 5 1 1 1 1 1 5 1 1 1 3 3 1 1 4 1 5 1 2 1 2 1 1 1 1 1 1 1 1 1 1 1',
  'f 1 1 1 1 g 2 2 2 2 2 2 2 2 ju 5 ro 13 1pw v 8i 12s 6 3um 382 2 1 e 1 1 1 1 1 4 1 e 1 1 1 1 1 1g 1 1 4 1 1 7 1 1',
  '2 2 4 2 jc 8 8 2az c 1 1 1 1 1 2 a 1 2 1 1 1 1 4 2 3 1 4 1 2 3 2 3 1 1 3 1 5 1 1 1 1 2 1 1 3 5 5 6 3 1 1 1 1 2 1',
  '3 5 2 1 1 2 b 7 2 1 9 1 1 4 f 2 2 4 1 1 1 1 3 4 1 2 2 2 1 2 1 2 1 2 2 3 1 1 2 1 3 1 2 1 3 2 1 1 1 1 1 1 1 1 2 2',
  '1 2 1 2 1 1 1 1 2 2 3 1 1 1 1 2 2 1 3 1 1 1 1 2 2 1 3 1 1 2 1 2 2 2 1 1 1 2 2 3 1 3 1 2 2 5 1 2 1 2 2 5 1 2 2 2',
  '5 1 oj 3pe 1 203 s4 3xm 1 1qs 1 1 1 1 3us 2 8 2 1ku 1 2 a 1 i 2 1 w 1 2 b 1e 3rw e 9 1 v 6 a 283 5gd z c 1 275 1',
  '2 1 1 1 1 3 1 1 2 5 2 1 1 1 1 1 1 2 3 1 1 1 6xe 2 g 1 2ec 1 8 1 9x4 1a 4p 9 8 l m 1 a3 1 y 5 i s 1 j 1 5 1h 2 1q',
  'j b 8 1 r 1p 1 5 5 1 1 1 1 1 a l 2 4g 2xe 4 8 1 1 1 5dw 3 33c 1 1m4 p0 7 2 2 1 1 2 1 1 r7 1 1 1 1 1 1 1 1 1 1 1',
  '1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 2 1 1 1 1 1 2 2 8 2 2 3 5 5 f 2 1 2 1 1 1 1 1 1 2 1 2 1 1 1 1 1 2 1',
  '1 1 1 1 1 1 2 1 1 2 1 1 t 1 c 2 1 1 1 2 1 1 1 1 1 1 1 2 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 m7w 6xz',
  '5 290j 3 1 2 1 1 1 7 2',
].join(' ');

export const nearIcons: ReadonlySet<number> = (() => {
  let at = 0;
  return new Set(NEAR_ICONS.split(' ').map((step) => (at += parseInt(step, 36))));
})();

/**
 * Objets que l'image lue ne suffit pas à désigner : ceux de `lookalikes`, et ceux dont l'image ressemble de très près
 * à une autre sans lui être identique. La reconnaissance ne les nomme jamais sans demander.
 */
export function askedItems(catalog: Pick<CaptureCatalog, 'items'>): Set<number> {
  return new Set([...lookalikes(catalog).keys(), ...catalog.items.filter((i) => nearIcons.has(i[2])).map((i) => i[0])]);
}

const fineOf = (p: readonly number[]): readonly number[] | null => (p.length === PRINT_SIZE ? p.slice(OLD_SIZE, OLD_SIZE + FINE_SIZE) : null);

/** Écart du garde-fou : moyenne des trois blocs de couleur les plus différents. */
function plainGap(a: readonly number[], b: readonly number[]): number {
  if (a.length !== PRINT_SIZE || b.length !== PRINT_SIZE) return Infinity;
  const gaps = [];
  for (let i = PRINT_SIZE - PLAIN_SIZE; i < PRINT_SIZE; i += 3) {
    gaps.push((Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2])) / 3);
  }
  gaps.sort((x, y) => y - x);
  return (gaps[0] + gaps[1] + gaps[2]) / 3;
}

/**
 * Écart entre deux empreintes. Fin : écart quadratique moyen par bloc. Ancien, quand l'une des deux n'a pas de partie
 * fine : écart moyen par bloc. Aucun bloc n'est écarté : une rune ne se distingue souvent d'une autre que par son signe.
 */
function compare(a: readonly number[], b: readonly number[]): { d: number; fine: boolean } {
  const [x, y] = [fineOf(a), fineOf(b)];
  if (x && y) {
    let sum = 0;
    for (let i = 0; i < FINE_SIZE; i += 1) sum += (x[i] - y[i]) ** 2;
    return { d: Math.sqrt(sum / (FINE_SIZE / 4)), fine: true };
  }
  const size = Math.min(a.length, b.length, OLD_SIZE);
  if (!size || (size < OLD_SIZE && a.length !== b.length)) return { d: Infinity, fine: false };
  let sum = 0;
  for (let i = 0; i < size; i += 1) sum += Math.abs(a[i] - b[i]);
  return { d: sum / (size / 4), fine: false };
}

export const distance = (a: readonly number[], b: readonly number[]): number => compare(a, b).d;

/** Deux cases lues presque identiques, sur les deux parties de l'empreinte : un petit signe peut n'en changer qu'une. */
const almostSame = (a: readonly number[], b: readonly number[]) =>
  distance(a, b) <= SAME && distance(a.slice(0, OLD_SIZE), b.slice(0, OLD_SIZE)) <= SAME;

const encode = (print: number[]) => btoa(String.fromCharCode(...print));
const decode = (text: string) => Array.from(atob(text), (c) => c.charCodeAt(0));

export function isLearned(e: unknown): e is IconMemory[number] {
  if (!Array.isArray(e) || !Number.isInteger(e[0]) || typeof e[1] !== 'string') return false;
  try {
    const size = decode(e[1]).length;
    return size === OLD_SIZE || size === PRINT_SIZE;
  } catch {
    return false;
  }
}

export function loadIconMemory(): IconMemory {
  try {
    const raw = JSON.parse(localStorage.getItem(ICON_MEMORY_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter(isLearned) : [];
  } catch {
    return [];
  }
}

export function saveIconMemory(memory: IconMemory) {
  try {
    localStorage.setItem(ICON_MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // stockage plein : les icônes seront à nommer de nouveau
  }
}

/**
 * Ajoute les icônes nommées. Seule une image presque identique du même objet est remplacée : deux objets à la même
 * image sont gardés tous les deux, et le joueur sera interrogé.
 */
export function learnIcons(memory: IconMemory, stacks: IconStack[]): IconMemory {
  const named = stacks.filter((s) => s.itemId !== null && !s.removed)
    .map((s) => ({ id: s.itemId!, print: s.print, encoded: encode(s.print) }));
  const kept = memory.filter(([id, print]) => {
    const old = decode(print);
    return !named.some((s) => s.id === id && (s.encoded === print || distance(s.print, old) <= SAME));
  });
  const all = [...kept, ...named.map((s): IconMemory[number] => [s.id, s.encoded])];
  // Quelques images par objet, les plus récentes
  const count = new Map<number, number>();
  const recent = all.reverse().filter(([id]) => {
    count.set(id, (count.get(id) ?? 0) + 1);
    return count.get(id)! <= PRINTS_PER_ITEM;
  }).reverse();
  // Mémoire pleine : retirer d'abord les images en double, pour oublier le moins d'objets possible
  let excess = recent.length - MAX_ICONS;
  const trimmed = recent.filter(([id]) => {
    if (excess <= 0 || count.get(id)! < 2) return true;
    count.set(id, count.get(id)! - 1);
    excess -= 1;
    return false;
  });
  return trimmed.slice(-MAX_ICONS);
}

/** Pour chaque objet que son image ne suffit pas à désigner : tous les objets qui ont la même, lui compris. */
export function lookalikes(catalog: Pick<CaptureCatalog, 'items'>): Map<number, number[]> {
  const group = new Map<number, number>();
  for (const icons of lookalikeIcons.groups) for (const icon of icons) group.set(icon, icons[0]);
  const items = new Map<number, number[]>();
  for (const [id, , icon] of catalog.items) {
    const at = group.get(icon) ?? icon;
    items.set(at, [...(items.get(at) ?? []), id]);
  }
  return new Map([...items.values()].filter((ids) => ids.length > 1).flatMap((ids) => ids.map((id): [number, number[]] => [id, ids])));
}

/** Certain seulement pour une image presque identique, sans rival proche ni objet à la même icône. */
export function createRecognizer(memory: IconMemory, twins: Pick<ReadonlySet<number>, 'has'> = new Set()): (print: number[]) => Recognition {
  // Les réponses les plus récentes d'abord
  const known = memory.map(([id, print]) => ({ id, print: decode(print) })).reverse();
  return (print) => {
    const near = known.map(({ id, print: p }) => {
      const { d, fine } = compare(print, p);
      return { id, d, limits: fine ? FINE : OLD, stored: p };
    }).filter((n) => n.d <= n.limits.like)
      // Les deux comparaisons n'ont pas la même échelle
      .sort((a, b) => a.d / a.limits.sure - b.d / b.limits.sure);
    const best = near[0];
    if (!best) return { id: null, guesses: [] };
    let rival = near.some((n) => n.id !== best.id && n.d - (n.limits === best.limits ? best.d : n.limits.sure) < n.limits.clear);
    // Réponse d'avant : comme avant, tout objet proche sur l'ancienne partie fait demander, même appris depuis
    if (best.limits === OLD) {
      rival ||= known.some((n) => n.id !== best.id && distance(print.slice(0, OLD_SIZE), n.print.slice(0, OLD_SIZE)) - best.d < OLD.clear);
    }
    // Une réponse d'avant n'a pas de garde-fou : elle garde la règle d'avant, ni plus ni moins sûre
    const agreed = near.some((n) => n.id === best.id && n.d <= n.limits.sure && (n.limits === OLD || plainGap(print, n.stored) <= PLAIN));
    const sure = agreed && !twins.has(best.id) && !rival;
    return sure ? { id: best.id, guesses: [] } : { id: null, guesses: [...new Set(near.map((n) => n.id))].slice(0, MAX_GUESSES) };
  };
}

type Count = { qty: number | null; atLeast?: boolean };
/** Même case relue : le plus grand nombre lu, à vérifier si les deux lectures diffèrent. */
function bestOf(old: Count, now: Count): Count {
  if (old.qty === null) return { qty: now.qty, atLeast: now.atLeast };
  if (now.qty === null) return { qty: old.qty, atLeast: old.atLeast };
  return { qty: Math.max(old.qty, now.qty), atLeast: old.atLeast || now.atLeast || old.qty !== now.qty };
}

/** Une vue, gardée en mémoire seulement dans la boîte de lecture. Le rôle et le rang viennent du lecteur de grille. */
export interface GridView extends CaptureGrid { role: StorageRole }
interface SeenGrid { grid: GridView; keys: number[] }
export interface RepeatPage { id: number; view: SeenGrid; priorKeys: number[]; names: (number | null)[]; count: number; partial?: boolean }
export interface ReviewOverlap { id: number; pairs: [key: number, previous: number][] }
export interface GridReadState {
  stacks: IconStack[]; views: SeenGrid[]; pages?: SeenGrid[];
  repeatPages?: RepeatPage[]; reviewOverlaps?: ReviewOverlap[]; nextReviewId?: number;
}
const MAX_SEEN_PAGES = 32;
const MAX_PENDING_PAGES = 16;
export const emptyGridRead = (): GridReadState => ({ stacks: [], views: [], pages: [], repeatPages: [], reviewOverlaps: [], nextReviewId: 1 });
/** Une interruption annule le défilement continu, pas les réponses d'une page exactement revue. */
export const interruptGridRead = (state: GridReadState): GridReadState => state.views.length ? { ...state, views: [] } : state;
function unresolvedKeys(stack: IconStack, stacks: IconStack[]): number[] {
  const byKey = new Map(stacks.map((s) => [s.key, s]));
  const uncertain = new Set<number>();
  for (const key of stack.unproven ?? []) {
    let other = byKey.get(key);
    const seen = new Set<number>();
    // Une image d'une pile réunie à une autre reste un indice de celle-ci, même si sa clé est retirée.
    while (other?.removed && other.sameAs !== undefined && !seen.has(other.key)) {
      seen.add(other.key);
      other = byKey.get(other.sameAs);
    }
    if (!other || seen.has(other.key)) { uncertain.add(key); continue; } // lien absent/cycle : ne pas effacer le doute
    if (other.key === stack.key) continue;
    // Un retrait manuel n'est pas une preuve d'identité ; la nouvelle case exige une nomination explicite.
    if (other.removed) { if (stack.itemId === null) uncertain.add(other.key); continue; }
    // Une réponse « piles différentes » lève le doute physique, pas celui du nom inconnu.
    if (stack.itemId === null || other.itemId === null || (stack.itemId === other.itemId && !together(stack, other))) uncertain.add(other.key);
  }
  return [...uncertain];
}
const hasUnproven = (stack: IconStack, stacks: IconStack[]): boolean => unresolvedKeys(stack, stacks).length > 0;
export const unprovenPiles = (stacks: IconStack[]): number => stacks.filter((s) => !s.removed && (s.possibleRepeat || !!s.repeatRefs?.length || hasUnproven(s, stacks))).length;

// Une ressemblance est un motif de doute, pas une preuve. Les seuils de l'empreinte et du garde-fou sont ceux de #8.
const similarImage = (a: readonly number[], b: readonly number[], limit = MOVED): boolean => {
  const { d, fine } = compare(a, b);
  return d <= limit && (!fine || plainGap(a, b) <= PLAIN_MOVED);
};
const strictImage = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === PRINT_SIZE && b.length === PRINT_SIZE && almostSame(a, b) && plainGap(a, b) <= PLAIN;
const compatibleCounts = (a: CaptureSlot, b: CaptureSlot): boolean => a.qty === null || b.qty === null || a.qty === b.qty;
const exactImage = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === PRINT_SIZE && b.length === PRINT_SIZE && a.every((v, k) => v === b[k]);

function ranked(grid: GridView): Map<number, number> | null {
  const { columns, rows, side, area } = grid;
  // Le lecteur n'émet que des grilles d'au moins 3 colonnes, 4 rangées et 26 points par case.
  // L'aire OCR est agrandie (pas réduite) par rapport aux points de la grille : vérifier seulement une borne inférieure.
  if (!Number.isSafeInteger(columns) || columns! < 3 || !Number.isSafeInteger(rows) || rows! < 4
    || !Number.isSafeInteger(side) || side! < 26 || !area || ![area.x0, area.x1, area.y0, area.y1].every(Number.isFinite)
    || area.x1 - area.x0 < columns! * (side! - 1) || area.y1 - area.y0 < rows! * (side! - 1)) return null;
  const out = new Map<number, number>();
  for (const [i, slot] of grid.slots.entries()) {
    const r = slot.rank;
    if (!Number.isSafeInteger(r) || r! < 0 || r! >= columns! * rows! || out.has(r!)) return null;
    out.set(r!, i);
  }
  return out.size ? out : null;
}

// L'arrondi seul est toléré. Le rôle et le coin de la grille empêchent de confondre deux panneaux de même taille.
const sameGrid = (a: GridView, b: GridView): boolean => a.role === b.role && a.columns === b.columns && a.rows === b.rows
  && Math.abs(a.side! - b.side!) <= 1 && Math.abs(a.area.x0 - b.area.x0) <= 1 && Math.abs(a.area.y0 - b.area.y0) <= 1
  && Math.abs(a.area.x1 - b.area.x1) <= 1 && Math.abs(a.area.y1 - b.area.y1) <= 1;

/** Une page exacte est une observation, pas une preuve d'identité physique après une interruption.
 * Comparer les rangs réellement occupés, y compris les rangées incomplètes ; jamais les compacter. */
function exactPage(old: SeenGrid, now: GridView, byKey: Map<number, IconStack>, strictQty = false): Map<number, number> | null {
  const before = ranked(old.grid), after = ranked(now);
  if (!before || !after || !sameGrid(old.grid, now) || old.grid.dim !== now.dim || before.size !== after.size) return null;
  const pairs = new Map<number, number>();
  for (const [rank, i] of before) {
    const j = after.get(rank), key = old.keys[i];
    if (j === undefined || key === undefined || !byKey.has(key)) return null;
    const a = old.grid.slots[i], b = now.slots[j], remembered = byKey.get(key)!;
    const last = remembered.read === undefined ? remembered.qty : remembered.read;
    if (!exactImage(a.print, b.print) || !compatibleCounts(a, b) || (strictQty && a.qty !== b.qty)
      || (last != null && b.qty !== null && last !== b.qty)) return null;
    pairs.set(j, key);
  }
  return new Set(pairs.values()).size === pairs.size ? pairs : null;
}

/** Trois ancres réellement distinctes sur au moins deux rangées justifient le retour d'une page entière.
 * Une vue minuscule ou répétitive ne suffit pas à reconnaître une page plus ancienne. */
function historicalPage(grid: GridView): boolean {
  const ranks = ranked(grid);
  if (!ranks) return false;
  const anchors = [...ranks.entries()].filter(([, i]) =>
    grid.slots[i].print.length === PRINT_SIZE &&
    !grid.slots.some((s, j) => i !== j && similarImage(grid.slots[i].print, s.print)));
  return anchors.length >= 3 && new Set(anchors.map(([rank]) => Math.floor(rank / grid.columns!))).size >= 2;
}

function seenPage(grid: GridView, keys: number[], keepIcons = false): SeenGrid {
  // Le cache n'est jamais persisté : pas d'image PNG ni de donnée IPC supplémentaire.
  return { grid: { ...grid, area: { ...grid.area }, slots: grid.slots.map(s => ({ ...s, icon: keepIcons ? s.icon : '', print: [...s.print] })) }, keys: [...keys] };
}
function equalPairs(a: Map<number, number>, b: Map<number, number>): boolean {
  return a.size === b.size && [...a].every(([i, key]) => b.get(i) === key);
}

/** Les ancres démontrent le déplacement, pas le contenu individuel d’une case. Une case remplacée
 * reste une nouvelle observation ; seules les empreintes exactes ou deux reconnaissances certaines
 * du même objet permettent un lien, jamais un nom transmis par simple ressemblance. */
function rowMatches(old: SeenGrid, now: GridView, recognize: (print: number[]) => Recognition,
  known: { id: number; print: number[] }[], twins: Pick<ReadonlySet<number>, 'has'>, byKey: Map<number, IconStack>
): { pairs: Map<number, number>; uncertain: Set<number>; review: Map<number, number> } {
  const none = () => ({ pairs: new Map<number, number>(), uncertain: new Set<number>(), review: new Map<number, number>() });
  const before = ranked(old.grid), after = ranked(now);
  if (!before || !after || !sameGrid(old.grid, now) || old.grid.dim !== now.dim) return none();
  const cols = now.columns!;
  const prev = old.grid.slots, curr = now.slots;
  const nRows = (ranks: Map<number, number>) => Math.floor(Math.max(...ranks.keys()) / cols) + 1;
  const [aRows, bRows] = [nRows(before), nRows(after)];
  const anchor = (i: number, j: number): boolean => {
    const [a, b] = [prev[i].print, curr[j].print];
    if (!strictImage(a, b)) return false;
    const [left, right] = [recognize(a).id, recognize(b).id];
    if (left !== right || (left !== null && twins.has(left))) return false;
    if (left !== null && !known.some((s) => s.id === left && strictImage(a, s.print) && strictImage(b, s.print))) return false;
    if (prev.some((s, k) => k !== i && (similarImage(a, s.print) || similarImage(b, s.print)))
      || curr.some((s, k) => k !== j && (similarImage(a, s.print) || similarImage(b, s.print)))) return false;
    return !known.some((s) => s.id !== left && (similarImage(a, s.print) || similarImage(b, s.print)));
  };
  const possible: { pairs: Map<number, number>; uncertain: Set<number>; review: Map<number, number> }[] = [];
  for (let offset = 1 - aRows; offset < bRows; offset += 1) {
    const first = Math.max(0, -offset), last = Math.min(aRows, bRows - offset);
    const pairs = new Map<number, number>(), uncertain = new Set<number>(), anchorRows = new Set<number>(), review = new Map<number, number>();
    const drifts: number[][] = [];
    let anchors = 0, supported = 0, observed = 0;
    for (let r = first; r < last; r += 1) for (let c = 0; c < cols; c += 1) {
      const i = before.get(r * cols + c), j = after.get((r + offset) * cols + c);
      if (i === undefined && j === undefined) continue;
      observed += 1;
      if (i === undefined || j === undefined || old.keys[i] === undefined) continue;
      const a = prev[i], b = curr[j], key = old.keys[i], remembered = byKey.get(key);
      const lastRead = remembered?.read === undefined ? remembered?.qty : remembered.read;
      const ar = recognize(a.print).id, br = recognize(b.print).id;
      if (!remembered || (lastRead != null && b.qty !== null && lastRead !== b.qty) || !compatibleCounts(a, b)
        || ar !== br || !similarImage(a.print, b.print, ar === null ? MOVED_UNSURE : MOVED)) continue;
      supported += 1;
      if (anchor(i, j)) { anchors += 1; anchorRows.add(r); }

      const exact = exactImage(a.print, b.print);
      const confirmed = remembered.itemId;
      // Un nom confirmé pour le premier dessin n'est pas une preuve pour un dessin proche.
      // L'indépendance exige deux reconnaissances, deux variantes exactement apprises du même nom,
      // et aucun objet connu comme sosie. Une nouvelle empreinte proche ne suffit pas.
      const independent = confirmed !== null && ar === confirmed && br === confirmed && !twins.has(confirmed)
        && known.some(k => k.id === confirmed && exactImage(a.print, k.print))
        && known.some(k => k.id === confirmed && exactImage(b.print, k.print));
      if (confirmed !== null && (twins.has(confirmed) || (br !== null && br !== confirmed))) continue;
      if (!exact && !independent) {
        // Le contexte peut proposer une question groupée *sans fusion* ; aucune case
        // voisine connue, ni un nom indépendant contradictoire, n'entre dans ce groupe.
        if (a.print.length === PRINT_SIZE && b.print.length === PRINT_SIZE && rootKey([...byKey.values()], key) !== null
          && !prev.some((s, k) => k !== i && similarImage(b.print, s.print))
          && !curr.some((s, k) => k !== j && similarImage(a.print, s.print))
          && !known.some(k => k.id !== confirmed && (similarImage(a.print, k.print) || similarImage(b.print, k.print)))) {
          review.set(j, key);
          drifts.push(a.print.map((v, k) => b.print[k] - v));
        }
        continue;
      }
      // Une paire de noms contradictoires pour exactement la même image interdit elle aussi l'héritage.
      if (confirmed !== null && ([...byKey.values()].some(s => !s.removed && s.itemId !== null && s.itemId !== confirmed && exactImage(s.print, b.print))
        || known.some(s => s.id !== confirmed && exactImage(s.print, b.print)))) continue;
      pairs.set(j, key);
      if (!exact) uncertain.add(j);
    }
    // Une majorité des places communes doit soutenir un déplacement unique, et ses ancres
    // être réparties sur deux rangées. Une seule rangée ne suffit que si toutes ses places
    // effectivement observées sont individuellement prouvées (bas de sac / grand saut).
    if (anchors >= 3 && supported * 2 > observed && new Set(pairs.values()).size === pairs.size
      && (anchorRows.size >= 2 || (last - first === 1 && pairs.size === observed))) {
      // Un soupçon local isolé, un trou ou une contradiction ne doit pas devenir
      // un bouton trompeur « tout pareil ». Proposer en bloc seulement plusieurs correspondances
      // cohérentes d'un contexte où TOUTES les places comparées concordent et où les
      // empreintes changées partagent exactement le même vecteur de dérive (pas un seuil élargi).
      const commonDrift = drifts.length >= 2 && drifts.every(d => d.every((v, i) => v === drifts[0][i]));
      const canReview = commonDrift && review.size >= 2 && supported === observed && pairs.size + review.size === observed
        && new Set([...pairs.values(), ...review.values()]).size === observed;
      if (offset === 0 && pairs.size * 2 <= observed) {
        // Trois ancres immobiles dans un contenu majoritairement changé ne prouvent même
        // pas le tri de ces cases. Au mieux le joueur peut certifier le contenu inchangé.
        possible.push({ pairs: new Map(), uncertain: new Set(), review: canReview ? new Map([...pairs, ...review]) : new Map() });
      } else {
        possible.push({ pairs, uncertain, review: canReview ? review : new Map() });
      }
    }
  }
  return possible.length === 1 ? possible[0] : none();
}

/** Lit les grilles successives sans les aplatir avant la preuve ; aucune fusion en l'absence de métadonnées. */
export function createGridReader(memory: IconMemory, twins: Pick<ReadonlySet<number>, 'has'> = new Set()) {
  const naming = createRecognizer(memory, twins);
  const known = memory.map(([id, print]) => ({ id, print: decode(print) }));
  return (state: GridReadState, grids: GridView[]): GridReadState => {
    const cache = new Map<number[], Recognition>();
    const recognize = (print: number[]) => {
      if (!cache.has(print)) cache.set(print, naming(print));
      return cache.get(print)!;
    };
    const index = new Map(state.stacks.map((s, i) => [s.key, i]));
    const byKey = new Map(state.stacks.map((s) => [s.key, s]));
    const matched = new Map<number, number>(), unresolved = new Map<number, number[]>(), named = new Map<number, number>();
    const repeat = new Set<number>();
    const repeatViews = new Map<number, { priorKeys: number[]; positions: number[] }>(), reviewViews = new Map<number, Map<number, number>>();
    const slots: CaptureSlot[] = [];
    const pages = state.pages ?? state.views;
    let nextReviewId = state.nextReviewId ?? 1;
    const repeatPages = [...(state.repeatPages ?? [])], reviewOverlaps = [...(state.reviewOverlaps ?? [])];
    for (const [viewIndex, grid] of grids.entries()) {
      const start = slots.length;
      const same = state.views.filter((v) => ranked(v.grid) && ranked(grid) && sameGrid(v.grid, grid));
      const unique = ranked(grid) && grids.filter(g => ranked(g) && sameGrid(grid, g)).length === 1 && same.length <= 1;
      let pairs = new Map<number, number>(), uncertain = new Set<number>(), review = new Map<number, number>();
      let repeatPrior: number[] = [], repeatPositions: number[] = [];
      if (unique) {
        const immediate = same.length === 1 ? exactPage(same[0], grid, byKey) : null;
        if (immediate) {
          pairs = immediate; // La même vue continue, y compris sa rangée partielle.
        } else {
          const earlier = historicalPage(grid) ? pages.flatMap(p => {
            const found = exactPage(p, grid, byKey, true);
            return found ? [found] : [];
          }) : [];
          if (earlier.length && earlier.every(p => {
            if (equalPairs(p, earlier[0])) return true;
            // Des pages identiques déjà confirmées distinctes peuvent avoir plusieurs jeux de clés.
            // N'utiliser un représentant que si les anciennes réponses restent équivalentes.
            return [...p].every(([j, key]) => {
              const a = byKey.get(key), b = byKey.get(earlier[0].get(j)!);
              return a && b && !a.removed && !b.removed && a.itemId === b.itemId && a.qty === b.qty && a.edited === b.edited;
            });
          })) {
            // Les pages physiques suivantes peuvent être indiscernables de la précédente.
            // Garder les noms/quantités déjà attestés, le total reste un minimum.
            for (const [j, key] of earlier[0]) {
              const remembered = byKey.get(key)!;
              if (remembered.itemId !== null && twins.has(remembered.itemId)) continue;
              pairs.set(j, key);
              uncertain.add(j);
            }
            // Les sosies exclus restent des questions locales. Les autres rangs exacts
            // forment un groupe résoluble même si la page n'est pas entièrement réutilisable.
            if (pairs.size && repeatPages.length + repeatViews.size < MAX_PENDING_PAGES) {
              repeatPositions = [...pairs.keys()].sort((a, b) => a - b);
              repeatPrior = [...new Set(earlier.flatMap(p => repeatPositions.map(j => p.get(j)!)))];
              uncertain = new Set();
            } else {
              // Ne laisser aucun minimum de répétition sans action possible si la file est pleine.
              pairs = new Map();
              uncertain = new Set();
            }
          } else if (!earlier.length) {
            // Le retour après coupure peut être exactement le même dessin, mais une
            // quantité illisible n'est pas la même observation qu'une valeur. Les rangs
            // aux quantités stables peuvent être proposés en groupe, jamais liés seuls.
            const compatible = historicalPage(grid) ? pages.flatMap(p => {
              const found = exactPage(p, grid, byKey);
              return found ? [{ page: p, pairs: found }] : [];
            }) : [];
            if (compatible.length && compatible.every(p => equalPairs(p.pairs, compatible[0].pairs))) {
              const currentRanks = ranked(grid)!;
              const oldRanks = compatible.map(p => ranked(p.page.grid)!);
              for (const [rank, j] of currentRanks) {
                const key = compatible[0].pairs.get(j)!;
                const remembered = byKey.get(key);
                if (!remembered || rootKey(state.stacks, key) === null ||
                  (remembered.itemId !== null && twins.has(remembered.itemId))) continue;
                if (compatible.every((p, i) => p.page.grid.slots[oldRanks[i].get(rank)!].qty === grid.slots[j].qty)) review.set(j, key);
              }
              const roots = [...review.values()].map(key => rootKey(state.stacks, key));
              if (review.size < 2 || new Set(roots).size !== roots.length) review.clear();
            } else if (same.length === 1) {
              ({ pairs, uncertain, review } = rowMatches(same[0], grid, recognize, known, twins, byKey));
            }
          }
        }
      }
      // Une paire absente ou déjà utilisée invalide la preuve pour la grille entière.
      if ([...pairs.values()].every((key) => index.has(key) && ![...matched.values()].includes(index.get(key)!))) {
        for (const [j, key] of pairs) {
          matched.set(start + j, index.get(key)!);
          if (uncertain.has(j)) repeat.add(start + j);
        }
        if (repeatPrior.length) repeatViews.set(viewIndex, { priorKeys: repeatPrior, positions: repeatPositions });
        if (review.size && reviewOverlaps.length + reviewViews.size < MAX_PENDING_PAGES) reviewViews.set(viewIndex, review);
      }
      slots.push(...grid.slots);
    }
    // Une ressemblance peut poser une question d'identité physique sans invalider un nom confirmé.
    // Ne reutiliser un nom que si le dessin est exact, le nom sans rival et hors catalogue de sosies.
    const present = new Set(matched.values());
    slots.forEach((s, j) => {
      if (matched.has(j)) return;
      const rivals = state.stacks.filter((old, i) => !present.has(i) && similarImage(old.print, s.print)).map((old) => old.key);
      if (!rivals.length) return;
      unresolved.set(j, rivals);
      const exactNames = new Set([
        ...state.stacks.flatMap(old => !old.removed && old.itemId !== null && exactImage(old.print, s.print) ? [old.itemId] : []),
        ...known.flatMap(k => exactImage(k.print, s.print) ? [k.id] : []),
      ]);
      // Une suppression/alias exact ne permet pas de réintroduire cet objet sans réponse.
      if (state.stacks.some(old => old.removed && exactImage(old.print, s.print))) return;
      if (exactNames.size !== 1) return;
      const id = [...exactNames][0], rec = recognize(s.print);
      if (!twins.has(id) && (rec.id === null || rec.id === id) && rec.guesses.every(g => g === id)) named.set(j, id);
    });
    let next = applySlotMatches(state.stacks, slots, recognize, matched, unresolved, named, repeat);
    let start = 0;
    const views = grids.map((grid) => {
      const keys = next.keys.slice(start, start + grid.slots.length);
      start += grid.slots.length;
      return seenPage(grid, keys);
    });
    // Une réapparition exacte est un groupe révisable, jamais N questions de nommage.
    for (const [i, { priorKeys, positions }] of repeatViews) {
      // Ne pas incorporer au choix une case sosie déjà traitée individuellement.
      const current = seenPage({ ...grids[i], slots: positions.map(j => grids[i].slots[j]) }, positions.map(j => views[i].keys[j]), true);
      const partial = positions.length < grids[i].slots.length;
      const byCurrent = new Map(next.stacks.map(s => [s.key, s]));
      const currentPairs = new Map(current.keys.map((key, j) => [j, key]));
      const old = repeatPages.findIndex(p => {
        const found = exactPage(p.view, current.grid, byCurrent, true);
        return found && equalPairs(found, currentPairs);
      });
      const names = current.keys.map(key => byCurrent.get(rootKey(next.stacks, key) ?? -1)?.itemId ?? null);
      const entry = old >= 0
        ? { ...repeatPages[old], count: repeatPages[old].count + 1, view: current, names, partial,
            priorKeys: [...new Set([...repeatPages[old].priorKeys, ...priorKeys])] }
        : { id: nextReviewId++, view: current, priorKeys, names, count: 1, partial };
      if (old >= 0) repeatPages[old] = entry; else repeatPages.push(entry);
      const roots = new Set(entry.priorKeys.map(key => rootKey(next.stacks, key)).filter(key => key !== null));
      next = { ...next, stacks: next.stacks.map(s => roots.has(s.key)
        ? { ...s, repeatRefs: [...new Set([...(s.repeatRefs ?? []), entry.id])] } : s) };
    }
    for (const [i, review] of reviewViews) {
      const pairs: [number, number][] = [...review].map(([j, key]) => [views[i].keys[j], key]);
      if (pairs.every(([key, old]) => key !== undefined && key !== old) && reviewOverlaps.length < MAX_PENDING_PAGES)
        reviewOverlaps.push({ id: nextReviewId++, pairs });
    }
    const remembered = [...pages];
    const afterByKey = new Map(next.stacks.map(s => [s.key, s]));
    for (const view of views) {
      if (!historicalPage(view.grid) || views.filter(v => ranked(v.grid) && sameGrid(v.grid, view.grid)).length !== 1) continue;
      const current = new Map(view.keys.map((key, j) => [j, key]));
      const identical = remembered.findIndex(p => {
        const found = exactPage(p, view.grid, afterByKey, true);
        return found && equalPairs(found, current);
      });
      if (identical >= 0) remembered.splice(identical, 1);
      remembered.push(view);
    }
    return { stacks: next.stacks, views, pages: remembered.slice(-MAX_SEEN_PAGES), repeatPages, reviewOverlaps, nextReviewId };
  };
}

/** Résoudre un alias sans boucle ni résurrection d'une suppression manuelle. */
function rootKey(stacks: IconStack[], key: number): number | null {
  const visited = new Set<number>();
  let found = stacks.find(s => s.key === key);
  while (found?.removed && found.sameAs !== undefined) {
    if (visited.has(found.key)) return null;
    visited.add(found.key);
    found = stacks.find(s => s.key === found!.sameAs);
  }
  return found && !found.removed ? found.key : null;
}
function removeRepeatRef(stacks: IconStack[], id: number): IconStack[] {
  return stacks.map(s => s.repeatRefs?.includes(id) ? { ...s, repeatRefs: s.repeatRefs.filter(ref => ref !== id) } : s);
}

/** Choix EXPLICITE d'une observation entière indiscernable : soit toutes les relectures
 * de ce groupe étaient une page déjà comptée, soit le joueur certifie UNE page supplémentaire.
 * Ne jamais multiplier automatiquement les quantités. */
export function resolveRepeatPage(state: GridReadState, id: number, different: boolean, expectedCount?: number): GridReadState {
  const group = state.repeatPages?.find(p => p.id === id);
  if (!group || !Number.isSafeInteger(group.count) || group.count < 1 || (expectedCount !== undefined && expectedCount !== group.count)) return state;
  if (!different) return {
    ...state, stacks: removeRepeatRef(state.stacks, id),
    repeatPages: state.repeatPages!.filter(p => p.id !== id),
  };
  if (group.view.grid.slots.length !== group.view.keys.length) return state;
  const roots = group.view.keys.map(key => rootKey(state.stacks, key));
  // Le joueur certifie une NOUVELLE page d'observations. Une ancienne pile supprimée,
  // un alias ambigu ou une clé disparue n'empêche pas de compter ses nouvelles cases.
  // En revanche ils ne peuvent transmettre aucun nom ni aucune quantité à ces cases.
  // Les anciennes piles ne sont jamais ressuscitées.
  const prior = [...new Set([...group.priorKeys, ...group.priorKeys.flatMap(key => {
    const root = rootKey(state.stacks, key);
    return root === null ? [] : [root];
  })])];
  let key = state.stacks.reduce((max, s) => Math.max(max, s.key), 0);
  const shot = state.stacks.reduce((max, s) => Math.max(max, ...s.shots), 0) + 1;
  const remaining = group.count - 1;
  const added = group.view.grid.slots.map((slot, j): IconStack => {
    const root = roots[j];
    const old = root !== null && roots.filter(k => k === root).length === 1 ? state.stacks.find(s => s.key === root) : undefined;
    const itemId = old && old.itemId === group.names[j] ? old.itemId : null;
    const unresolved = old?.key ?? group.view.keys[j];
    return {
      key: ++key, print: [...slot.print], icon: slot.icon, qty: slot.qty, read: slot.qty,
      itemId, shots: [shot], at: { [shot]: j }, apart: prior,
      ...(itemId === null && state.stacks.some(p => p.key === unresolved) ? { unproven: [unresolved] } : {}),
      ...(remaining ? { repeatRefs: [id] } : {}),
    };
  });
  const newKeys = added.map(s => s.key), view = seenPage(group.view.grid, newKeys);
  // Si cette page est encore affichée, les relectures suivantes suivent les nouvelles clés.
  const groupRanks = ranked(group.view.grid);
  const updatedViews = state.views.map(v => {
    const ranks = ranked(v.grid);
    if (!groupRanks || !ranks || !sameGrid(v.grid, group.view.grid)) return v;
    const keys = [...v.keys];
    for (const [rank, i] of groupRanks) {
      const j = ranks.get(rank);
      if (j === undefined || v.keys[j] !== group.view.keys[i] ||
        !exactImage(v.grid.slots[j].print, group.view.grid.slots[i].print) ||
        v.grid.slots[j].qty !== group.view.grid.slots[i].qty) return v;
      keys[j] = newKeys[i];
    }
    return { ...v, keys };
  });
  const stacks = [...state.stacks, ...added];
  return {
    ...state, stacks: remaining ? stacks : removeRepeatRef(stacks, id),
    views: updatedViews,
    pages: [...(state.pages ?? []), ...updatedViews.filter((v, i) => v !== state.views[i]), view].slice(-MAX_SEEN_PAGES),
    repeatPages: state.repeatPages!.flatMap(p => p.id !== id ? [p] : remaining
      ? [{ ...p, count: remaining, priorKeys: [...new Set([...p.priorKeys, ...newKeys])] }] : []),
  };
}

/** L'utilisateur confirme que les cases proposées sont bien les mêmes piles inchangées,
 * ou qu'elles sont distinctes. Les liens ne sont jamais appliqués si une correction
 * ou une nouvelle vue a rendu le groupe contradictoire depuis sa proposition. */
export function resolveReviewOverlap(state: GridReadState, id: number, same: boolean): GridReadState {
  const group = state.reviewOverlaps?.find(p => p.id === id);
  if (!group) return state;
  const without = { ...state, reviewOverlaps: state.reviewOverlaps!.filter(p => p.id !== id) };
  const pairs = group.pairs.map(([key, old]) => [rootKey(state.stacks, key), rootKey(state.stacks, old)] as const);
  if (pairs.some(([key, old]) => key === null || old === null)) return without;
  const distinct = pairs.filter(([key, old]) => key !== old) as [number, number][];
  if (new Set(distinct.flat()).size !== distinct.length * 2) return without;
  if (same && distinct.some(([key, old]) => {
    const a = state.stacks.find(s => s.key === key)!, b = state.stacks.find(s => s.key === old)!;
    return together(a, b) || (a.itemId !== null && b.itemId !== null && a.itemId !== b.itemId)
      || (a.read != null && b.read != null && a.read !== b.read)
      || (a.edited && b.edited && a.qty !== b.qty);
  })) return without;
  let stacks = state.stacks;
  for (const [key, old] of distinct) {
    const a = stacks.find(s => s.key === key)!, b = stacks.find(s => s.key === old)!;
    if (!same) {
      // Si un nom est encore inconnu, conserver le doute nominatif même si les piles
      // physiques sont confirmées distinctes.
      stacks = a.itemId === null || b.itemId === null
        ? stacks.map(s => s.key === key ? { ...s, apart: [...new Set([...(s.apart ?? []), old])] } : s)
        : otherPile(stacks, key, old);
      continue;
    }
    if (b.itemId === null && a.itemId !== null) stacks = stacks.map(s => s.key === old ? { ...s, itemId: a.itemId } : s);
    stacks = samePile(stacks, key, old);
  }
  return { ...without, stacks };
}

/** Applique la preuve déjà calculée ; chaque pile ne sert qu'une fois. Exposé pour tester les corrections manuelles. */
export function applySlotMatches(stacks: IconStack[], slots: CaptureSlot[], recognize: (print: number[]) => Recognition,
  matched: Map<number, number>, unresolved = new Map<number, number[]>(), named = new Map<number, number>(),
  repeat = new Set<number>()): { stacks: IconStack[]; keys: number[] } {
  const shot = stacks.reduce((max, s) => Math.max(max, ...s.shots), 0) + 1;
  const next = [...stacks];
  const keys: number[] = [];
  const present = new Set(matched.values());
  let key = stacks.reduce((max, s) => Math.max(max, s.key), 0);
  slots.forEach((slot, i) => {
    const j = matched.get(i);
    if (j === undefined) {
      const { id, guesses } = recognize(slot.print);
      // Une nouvelle case ressemblante sans preuve ne peut ni disparaître, ni hériter d'un nom automatique.
      const unproven = unresolved.get(i);
      const proposed = unproven && id !== null ? [id, ...guesses] : guesses;
      key += 1;
      next.push({ key, print: slot.print, icon: slot.icon, qty: slot.qty, read: slot.qty, shots: [shot], at: { [shot]: i }, itemId: unproven ? named.get(i) ?? null : id, ...(unproven ? { unproven } : {}), ...(proposed.length && !named.has(i) ? { guesses: proposed } : {}) });
      keys.push(key);
      return;
    }
    keys.push(next[j].key);
    next[j] = { ...next[j], shots: [...next[j].shots, shot], at: { ...next[j].at, [shot]: i }, read: slot.qty ?? next[j].read };
    // Une pile que le joueur a réunie à une autre compte pour elle
    const into = next[j].sameAs === undefined ? -1 : next.findIndex((s) => s.key === next[j].sameAs);
    if (into >= 0 && present.has(into)) {
      // Les deux sont à l'écran en même temps : ce sont bien deux piles
      const { kept, sameAs, ...pile } = next[j];
      next[j] = { ...pile, removed: false };
      if (kept && !next[into].edited) next[into] = { ...next[into], ...kept };
    }
    const at = into >= 0 && !present.has(into) ? into : j;
    if (at !== j) next[at] = { ...next[at], shots: [...next[at].shots, shot] };
    if (!next[at].edited) next[at] = { ...next[at], ...bestOf(next[at], slot) };
    if (repeat.has(i)) next[at] = { ...next[at], possibleRepeat: true };
  });
  return { stacks: next, keys };
}

/** Sans géométrie, ce sont des observations distinctes : aucune fusion implicite. */
export function addSlots(stacks: IconStack[], slots: CaptureSlot[], recognize: (print: number[]) => Recognition): IconStack[] {
  return applySlotMatches(stacks, slots, recognize, new Map()).stacks;
}

const together = (a: IconStack, b: IconStack) =>
  a.shots.some((s) => b.shots.includes(s)) || !!a.apart?.includes(b.key) || !!b.apart?.includes(a.key);

/**
 * Piles d'un même objet jamais vues ensemble : la seconde est peut-être la première, relue. Le joueur répond.
 * Une question par pile, avec la première pile qui pose le doute.
 */
export function doubleDoubts(stacks: IconStack[]): Map<number, IconStack> {
  const named = stacks.filter((s) => s.itemId !== null && !s.removed);
  const doubts = new Map<number, IconStack>();
  named.forEach((b, i) => {
    const a = named.slice(0, i).find((o) => o.itemId === b.itemId && !together(o, b));
    if (a) doubts.set(b.key, a);
  });
  return doubts;
}

/** « C'est la même pile » : elle ne compte qu'une fois. */
export function samePile(stacks: IconStack[], key: number, into: number): IconStack[] {
  const gone = stacks.find((s) => s.key === key);
  if (!gone) return stacks;
  return stacks.map((s) => {
    if (s.key === into) return { ...s, shots: [...new Set([...s.shots, ...gone.shots])], ...(s.edited ? {} : bestOf(s, gone)), ...(gone.possibleRepeat ? { possibleRepeat: true } : {}), ...(gone.repeatRefs?.length ? { repeatRefs: [...new Set([...(s.repeatRefs ?? []), ...gone.repeatRefs])] } : {}) };
    if (s.key === key) {
      const other = stacks.find((o) => o.key === into)!;
      return { ...s, removed: true, unproven: [], sameAs: into, kept: { qty: other.qty, atLeast: other.atLeast } };
    }
    return s.sameAs === key ? { ...s, sameAs: into } : s;
  });
}

/** « C'est une pile en plus » : les deux s'additionnent. */
export function otherPile(stacks: IconStack[], key: number, from: number): IconStack[] {
  return stacks.map((s) => (s.key === key ? { ...s, unproven: s.unproven?.filter((k) => k !== from), apart: [...(s.apart ?? []), from] } : s));
}

/**
 * Objets certains ou confirmés, dont la quantité est connue ou saisie. Tant qu'une question reste ouverte sur un objet,
 * seul ce qui a été vu à la fois est compté, comme un minimum.
 */
export function stacksToItems(stacks: IconStack[], catalog: Pick<CaptureCatalog, 'items'>): OwnedItem[] {
  const byId = new Map(catalog.items.map((i) => [i[0], i]));
  const live = stacks.filter((s) => !s.removed);
  const doubts = doubleDoubts(stacks);
  // Une case sans réponse peut être n'importe lequel des objets proposés, ou leur sosie
  const same = lookalikes(catalog);
  const unsure = new Set(live.filter((s) => s.itemId === null).flatMap((s) => (s.guesses ?? []).flatMap((id) => same.get(id) ?? [id])));
  const uncertainKeys = new Set(live.flatMap((s) => {
    const refs = unresolvedKeys(s, stacks);
    return refs.length ? [s.key, ...refs] : [];
  }));
  const groups = new Map<number, IconStack[]>();
  for (const s of live) if (s.itemId !== null && byId.has(s.itemId)) groups.set(s.itemId, [...(groups.get(s.itemId) ?? []), s]);
  return [...groups].map(([id, group]) => {
    const sum = (list: IconStack[]) => list.reduce((total, s) => total + (s.qty ?? 0), 0);
    const doubtful = group.some((s) => doubts.has(s.key));
    const total = !doubtful ? sum(group)
      : Math.max(...[...new Set(group.flatMap((s) => s.shots))].map((shot) => sum(group.filter((s) => s.shots.includes(shot)))));
    const name = byId.get(id)![1];
    if (group.every((s) => s.qty === null)) return { id, name };
    const atLeast = doubtful || unsure.has(id) || group.some((s) => s.atLeast || s.possibleRepeat || !!s.repeatRefs?.length || s.qty === null || uncertainKeys.has(s.key));
    return { id, name, qty: total, ...(atLeast ? { atLeast: true } : {}) };
  });
}
