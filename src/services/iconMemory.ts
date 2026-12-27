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
export interface GridReadState { stacks: IconStack[]; views: SeenGrid[] }
export const emptyGridRead = (): GridReadState => ({ stacks: [], views: [] });
/** Une fenêtre masquée, une infobulle ou une autre page interrompt la preuve de continuité. */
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
    if (!stack.apart?.includes(other.key) && !other.apart?.includes(stack.key)
      && (stack.itemId === null || other.itemId === null || (stack.itemId === other.itemId && !together(stack, other)))) uncertain.add(other.key);
  }
  return [...uncertain];
}
const hasUnproven = (stack: IconStack, stacks: IconStack[]): boolean => unresolvedKeys(stack, stacks).length > 0;
export const unprovenPiles = (stacks: IconStack[]): number => stacks.filter((s) => !s.removed && hasUnproven(s, stacks)).length;

// Une ressemblance est un motif de doute, pas une preuve. Les seuils de l'empreinte et du garde-fou sont ceux de #8.
const similarImage = (a: readonly number[], b: readonly number[], limit = MOVED): boolean => {
  const { d, fine } = compare(a, b);
  return d <= limit && (!fine || plainGap(a, b) <= PLAIN_MOVED);
};
const strictImage = (a: readonly number[], b: readonly number[]): boolean =>
  a.length === PRINT_SIZE && b.length === PRINT_SIZE && almostSame(a, b) && plainGap(a, b) <= PLAIN;
const compatibleCounts = (a: CaptureSlot, b: CaptureSlot): boolean => a.qty === null || b.qty === null || a.qty === b.qty;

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

/** Cherche un seul déplacement de rangées. Toutes les cases communes, pas un sous-motif choisi, doivent convenir. */
function rowMatches(old: SeenGrid, now: GridView, recognize: (print: number[]) => Recognition,
  known: { id: number; print: number[] }[], twins: Pick<ReadonlySet<number>, 'has'>, byKey: Map<number, IconStack>): Map<number, number> {
  const before = ranked(old.grid), after = ranked(now);
  if (!before || !after || !sameGrid(old.grid, now)) return new Map();
  const cols = now.columns!;
  const prev = old.grid.slots, curr = now.slots;
  const nRows = (ranks: Map<number, number>) => Math.floor(Math.max(...ranks.keys()) / cols) + 1;
  const [aRows, bRows] = [nRows(before), nRows(after)];
  const anchor = (i: number, j: number): boolean => {
    const [a, b] = [prev[i].print, curr[j].print];
    if (!strictImage(a, b)) return false;
    const [left, right] = [recognize(a).id, recognize(b).id];
    if (left !== right || (left !== null && twins.has(left))) return false;
    // Un nom seulement proposé par une empreinte ancienne/voisine n'est pas une ancre connue. Une réponse stricte doit convenir aux deux images.
    if (left !== null && !known.some((s) => s.id === left && strictImage(a, s.print) && strictImage(b, s.print))) return false;
    // La même image dans une autre place ne constitue pas une ancre, même si sa quantité ou son nom diffère.
    if (prev.some((s, k) => k !== i && (similarImage(a, s.print) || similarImage(b, s.print)))
      || curr.some((s, k) => k !== j && (similarImage(a, s.print) || similarImage(b, s.print)))) return false;
    // Plusieurs apprentissages du même objet ne sont pas plusieurs objets ; toute autre image voisine est un rival.
    return !known.some((s) => s.id !== left && (similarImage(a, s.print) || similarImage(b, s.print)));
  };
  const possible: { pairs: Map<number, number>; anchors: number; anchorRows: Set<number> }[] = [];
  for (let offset = 1 - aRows; offset < bRows; offset += 1) {
    const first = Math.max(0, -offset), last = Math.min(aRows, bRows - offset);
    if (last - first < 2) continue;
    const pairs = new Map<number, number>(), anchorRows = new Set<number>();
    let anchors = 0, invalid = false;
    for (let r = first; r < last && !invalid; r += 1) for (let c = 0; c < cols; c += 1) {
      const i = before.get(r * cols + c), j = after.get((r + offset) * cols + c);
      if (i === undefined || j === undefined || old.keys[i] === undefined) { invalid = true; break; }
      const a = prev[i], b = curr[j];
      const remembered = byKey.get(old.keys[i]);
      const lastRead = remembered?.read === undefined ? remembered?.qty : remembered.read;
      const ar = recognize(a.print).id, br = recognize(b.print).id;
      // Sans mouvement de rangée, trois objets inchangés ne prouvent pas que les voisins n'ont pas été remplacés (tri/filtre).
      const imageAgrees = offset === 0 ? a.print.length === PRINT_SIZE && b.print.length === PRINT_SIZE
        && a.print.every((v, k) => v === b.print[k]) : similarImage(a.print, b.print, ar === null ? MOVED_UNSURE : MOVED);
      if (!remembered || (lastRead != null && b.qty !== null && lastRead !== b.qty) || !compatibleCounts(a, b) || ar !== br || !imageAgrees) { invalid = true; break; }
      pairs.set(j, old.keys[i]);
      if (anchor(i, j)) { anchors += 1; anchorRows.add(r); }
    }
    if (!invalid && new Set(pairs.values()).size === pairs.size) possible.push({ pairs, anchors, anchorRows });
  }
  // Même un autre alignement seulement plausible suffit à rendre le déplacement incertain.
  return possible.length === 1 && possible[0].anchors >= 3 && possible[0].anchorRows.size >= 2 ? possible[0].pairs : new Map();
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
    const matched = new Map<number, number>(), unresolved = new Map<number, number[]>();
    const slots: CaptureSlot[] = [];
    for (const grid of grids) {
      const start = slots.length;
      const same = state.views.filter((v) => ranked(v.grid) && ranked(grid) && sameGrid(v.grid, grid));
      const pairs = same.length === 1 && grids.filter((g) => ranked(g) && sameGrid(same[0].grid, g)).length === 1
        ? rowMatches(same[0], grid, recognize, known, twins, byKey) : new Map<number, number>();
      // Une paire absente ou déjà utilisée invalide la preuve pour la grille entière.
      if ([...pairs.values()].every((key) => index.has(key) && ![...matched.values()].includes(index.get(key)!))) {
        for (const [j, key] of pairs) matched.set(start + j, index.get(key)!);
      }
      slots.push(...grid.slots);
    }
    // Les piles prouvées présentes dans cette capture sont distinctes des autres cases vues en même temps.
    const present = new Set(matched.values());
    slots.forEach((s, j) => {
      if (matched.has(j)) return;
      const rivals = state.stacks.filter((old, i) => !present.has(i) && similarImage(old.print, s.print)).map((old) => old.key);
      if (rivals.length) unresolved.set(j, rivals);
    });
    const next = applySlotMatches(state.stacks, slots, recognize, matched, unresolved);
    let start = 0;
    const views = grids.map((grid) => {
      const keys = next.keys.slice(start, start + grid.slots.length);
      start += grid.slots.length;
      return { grid, keys };
    });
    return { stacks: next.stacks, views };
  };
}

/** Applique la preuve déjà calculée ; chaque pile ne sert qu'une fois. Exposé pour tester les corrections manuelles. */
export function applySlotMatches(stacks: IconStack[], slots: CaptureSlot[], recognize: (print: number[]) => Recognition,
  matched: Map<number, number>, unresolved = new Map<number, number[]>()): { stacks: IconStack[]; keys: number[] } {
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
      next.push({ key, print: slot.print, icon: slot.icon, qty: slot.qty, read: slot.qty, shots: [shot], at: { [shot]: i }, itemId: unproven ? null : id, ...(unproven ? { unproven } : {}), ...(proposed.length ? { guesses: proposed } : {}) });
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
    if (s.key === into) return { ...s, shots: [...new Set([...s.shots, ...gone.shots])], ...(s.edited ? {} : bestOf(s, gone)) };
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
    const atLeast = doubtful || unsure.has(id) || group.some((s) => s.atLeast || s.qty === null || uncertainKeys.has(s.key));
    return { id, name, qty: total, ...(atLeast ? { atLeast: true } : {}) };
  });
}
