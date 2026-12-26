import type { CaptureSlot, OwnedItem } from '../types/dofus';
import type { CaptureCatalog } from './captureImport';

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
  /** Place de la case la dernière fois qu'elle a été vue, pour suivre le défilement. */
  at?: number;
  /** Piles que le joueur dit différentes de celle-ci. */
  apart?: number[];
  /** Le joueur dit que c'est une pile déjà comptée : sa clé. */
  sameAs?: number;
  /** Quantité saisie par le joueur : les lectures suivantes ne la changent plus. */
  edited?: boolean;
  /** Retirée par le joueur : gardée pour ne pas réapparaître à la lecture suivante. */
  removed?: boolean;
}

export interface Recognition {
  /** Objet certain, ou `null` : c'est au joueur de répondre. */
  id: number | null;
  guesses: number[];
}

export const ICON_MEMORY_KEY = 'dodex_icon_prints_v1';
// Une empreinte lue a deux parties (voir `fingerprint`, electron/slots.cjs) : l'ancienne, puis la fine. La mémoire
// garde la fine ; une réponse d'avant, qui n'a que l'ancienne, reste lue avec l'ancienne comparaison.
const OLD_SIZE = 400;
const FINE_SIZE = 256;
const MAX_ICONS = 1500;
const PRINTS_PER_ITEM = 4;
// Des icônes différentes peuvent être très proches (mesuré sur les icônes publiques de DofusDB). Les seuils
// restent sous l'écart entre deux icônes différentes, hors celles de la liste `LOOKALIKES`, qui sont toujours demandées.
/** Seuils de chaque comparaison : objet nommé sans demander, objet proposé, avance exigée sur le deuxième. */
const FINE = { sure: 5.5, like: 30, clear: 4 };
const OLD = { sure: 1.5, like: 45, clear: 8 };
/** Case relue : deux images plus éloignées (sur l'ancienne ou la nouvelle partie) restent deux piles, sauf si les cases voisines ont bougé avec elle. */
const SAME = 1.5;
const SAME_MOVED = 8;
/** Cases consécutives qui doivent se retrouver au même décalage pour suivre un défilement. */
const RUN = 3;
const MAX_GUESSES = 3;

/**
 * Images du catalogue qui ressemblent de très près à une autre image (écart fin de 9 au plus, mesuré de 48 à 100
 * points, à plusieurs positions et sur des fonds colorés) : numéros d'images triés, chacun écrit en base 36 comme l'écart au précédent.
 * Une image ajoutée au jeu après cette mesure n'y est pas.
 */
const LOOKALIKES = [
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

export const lookalikeIcons: ReadonlySet<number> = (() => {
  let at = 0;
  return new Set(LOOKALIKES.split(' ').map((step) => (at += parseInt(step, 36))));
})();

const fineOf = (p: readonly number[]): readonly number[] | null => (p.length === FINE_SIZE ? p : p.length === OLD_SIZE + FINE_SIZE ? p.slice(OLD_SIZE) : null);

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

const encode = (print: readonly number[]) => btoa(String.fromCharCode(...print));
const decode = (text: string) => Array.from(atob(text), (c) => c.charCodeAt(0));

export function isLearned(e: unknown): e is IconMemory[number] {
  if (!Array.isArray(e) || !Number.isInteger(e[0]) || typeof e[1] !== 'string') return false;
  try {
    const size = decode(e[1]).length;
    return size === OLD_SIZE || size === FINE_SIZE;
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
 * Ajoute les icônes nommées. Seule la même image (renommée) ou une image presque identique du même objet
 * est remplacée : nommer un objet n'efface jamais un objet qui lui ressemble.
 */
export function learnIcons(memory: IconMemory, stacks: IconStack[]): IconMemory {
  const named = stacks.filter((s) => s.itemId !== null && !s.removed)
    .map((s) => ({ id: s.itemId!, print: s.print, encoded: encode(fineOf(s.print) ?? s.print), before: encode(s.print.slice(0, OLD_SIZE)) }));
  const kept = memory.filter(([id, print]) => {
    const old = decode(print);
    return !named.some((s) => s.encoded === print || s.before === print || (s.id === id && distance(s.print, old) <= SAME));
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

/** Objets que l'image seule ne désigne pas : même image, ou presque la même, qu'un autre objet. */
export function twinItems(catalog: Pick<CaptureCatalog, 'items'>): Set<number> {
  const count = new Map<number, number>();
  for (const [, , iconId] of catalog.items) count.set(iconId, (count.get(iconId) ?? 0) + 1);
  return new Set(catalog.items.filter((i) => count.get(i[2])! > 1 || lookalikeIcons.has(i[2])).map((i) => i[0]));
}

/** Certain seulement pour une image très proche, sans rival proche ni objet à l'image presque identique. */
export function createRecognizer(memory: IconMemory, twins: ReadonlySet<number> = new Set()): (print: number[]) => Recognition {
  const known = memory.map(([id, print]) => ({ id, print: decode(print) }));
  return (print) => {
    const near = known.map(({ id, print: p }) => {
      const { d, fine } = compare(print, p);
      return { id, d, limits: fine ? FINE : OLD };
    }).filter((n) => n.d <= n.limits.like)
      // Les deux comparaisons n'ont pas la même échelle
      .sort((a, b) => a.d / a.limits.sure - b.d / b.limits.sure);
    const best = near[0];
    if (!best) return { id: null, guesses: [] };
    const rival = near.some((n) => n.id !== best.id && n.d - (n.limits === best.limits ? best.d : n.limits.sure) < n.limits.clear);
    const sure = best.d <= best.limits.sure && !twins.has(best.id) && !rival;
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

/** Même quantité lue, ou quantité qu'on ne peut pas comparer. */
const sameCount = (stack: IconStack, slot: CaptureSlot) => stack.edited || stack.qty === null || slot.qty === null || stack.qty === slot.qty;

/**
 * Cases de la capture retrouvées parmi les piles. Le sac qui défile déplace des rangées entières : une suite de cases
 * voisines, retrouvées au même décalage avec les mêmes quantités, est tenue pour déjà vue. Une case isolée ne l'est
 * que si son image est presque identique.
 */
function findSeen(stacks: IconStack[], slots: CaptureSlot[]) {
  const offsets = new Map<number, Map<number, { j: number; d: number }>>();
  slots.forEach((slot, i) => stacks.forEach((stack, j) => {
    if (stack.at === undefined || !sameCount(stack, slot)) return;
    const d = distance(stack.print, slot.print);
    if (d > SAME_MOVED) return;
    const run = offsets.get(stack.at - i) ?? new Map<number, { j: number; d: number }>();
    if (!run.has(i) || d < run.get(i)!.d) run.set(i, { j, d });
    offsets.set(stack.at - i, run);
  }));
  const runs: { offset: number; cells: [number, { j: number; d: number }][]; mean: number }[] = [];
  for (const [offset, found] of offsets) {
    let cells: [number, { j: number; d: number }][] = [];
    for (let i = 0; i <= slots.length; i += 1) {
      const hit = found.get(i);
      if (hit) { cells.push([i, hit]); continue; }
      if (cells.length >= RUN) runs.push({ offset, cells, mean: cells.reduce((sum, c) => sum + c[1].d, 0) / cells.length });
      cells = [];
    }
  }
  // La plus longue suite d'abord, puis la plus ressemblante
  runs.sort((a, b) => b.cells.length - a.cells.length || a.mean - b.mean);
  const matched = new Map<number, number>();
  const used = new Set<number>();
  const match = (i: number, j: number) => {
    if (matched.has(i) || used.has(j)) return;
    matched.set(i, j);
    used.add(j);
  };
  for (const run of runs) for (const [i, { j }] of run.cells) match(i, j);
  // Défilement suivi : une case arrivée à une place nouvelle n'est pas une pile vue ailleurs, même à l'image identique
  const offsetsSeen = new Set(runs.map((r) => r.offset));
  const placed = (i: number, at?: number) => !runs.length || at === undefined || offsetsSeen.has(at - i);
  slots.flatMap((slot, i) => stacks.map((stack, j) => ({ i, j, d: distance(stack.print, slot.print), other: stack.qty === slot.qty ? 0 : 1 })))
    .filter((p) => p.d <= SAME && placed(p.i, stacks[p.j].at) && almostSame(stacks[p.j].print, slots[p.i].print))
    // À image égale, la pile de même quantité d'abord
    .sort((a, b) => a.other - b.other || a.d - b.d)
    .forEach((p) => match(p.i, p.j));
  return { matched, offset: runs[0]?.offset };
}

/** Ajoute les cases d'une capture à celles déjà vues. Chaque pile ne sert qu'une fois : deux cases d'une même capture restent deux piles. */
export function addSlots(stacks: IconStack[], slots: CaptureSlot[], recognize: (print: number[]) => Recognition): IconStack[] {
  const shot = stacks.reduce((max, s) => Math.max(max, ...s.shots), 0) + 1;
  const next = [...stacks];
  const { matched, offset } = findSeen(stacks, slots);
  // Sans suite retrouvée, la capture montre un autre endroit : ses places ne touchent aucune des précédentes
  const start = offset ?? stacks.reduce((max, s) => Math.max(max, s.at ?? 0), 0) + 1000;
  let key = stacks.reduce((max, s) => Math.max(max, s.key), 0);
  slots.forEach((slot, i) => {
    const j = matched.get(i);
    if (j === undefined) {
      const { id, guesses } = recognize(slot.print);
      key += 1;
      next.push({ key, print: slot.print, icon: slot.icon, qty: slot.qty, shots: [shot], at: start + i, itemId: id, ...(guesses.length ? { guesses } : {}) });
      return;
    }
    next[j] = { ...next[j], shots: [...next[j].shots, shot], at: start + i };
    // Une pile que le joueur a réunie à une autre compte pour elle
    const at = next[j].sameAs === undefined ? j : next.findIndex((s) => s.key === next[j].sameAs);
    if (at < 0) return;
    if (at !== j) next[at] = { ...next[at], shots: [...next[at].shots, shot] };
    if (!next[at].edited) next[at] = { ...next[at], ...bestOf(next[at], slot) };
  });
  return next;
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
    if (s.key === key) return { ...s, removed: true, sameAs: into };
    return s.sameAs === key ? { ...s, sameAs: into } : s;
  });
}

/** « C'est une pile en plus » : les deux s'additionnent. */
export function otherPile(stacks: IconStack[], key: number, from: number): IconStack[] {
  return stacks.map((s) => (s.key === key ? { ...s, apart: [...(s.apart ?? []), from] } : s));
}

/**
 * Objets certains ou confirmés, dont la quantité est connue ou saisie. Tant qu'une question reste ouverte sur un objet,
 * seul ce qui a été vu à la fois est compté, comme un minimum.
 */
export function stacksToItems(stacks: IconStack[], catalog: Pick<CaptureCatalog, 'items'>): OwnedItem[] {
  const byId = new Map(catalog.items.map((i) => [i[0], i]));
  const live = stacks.filter((s) => !s.removed);
  const doubts = doubleDoubts(stacks);
  const unsure = new Set(live.filter((s) => s.itemId === null).map((s) => s.guesses?.[0]));
  const groups = new Map<number, IconStack[]>();
  for (const s of live) if (s.itemId !== null && byId.has(s.itemId)) groups.set(s.itemId, [...(groups.get(s.itemId) ?? []), s]);
  return [...groups].map(([id, group]) => {
    const sum = (list: IconStack[]) => list.reduce((total, s) => total + (s.qty ?? 0), 0);
    const doubtful = group.some((s) => doubts.has(s.key));
    const total = !doubtful ? sum(group)
      : Math.max(...[...new Set(group.flatMap((s) => s.shots))].map((shot) => sum(group.filter((s) => s.shots.includes(shot)))));
    const name = byId.get(id)![1];
    if (group.every((s) => s.qty === null)) return { id, name };
    const atLeast = doubtful || unsure.has(id) || group.some((s) => s.atLeast || s.qty === null);
    return { id, name, qty: total, ...(atLeast ? { atLeast: true } : {}) };
  });
}
