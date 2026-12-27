/**
 * « Que faire maintenant ? » : un modèle propre à chaque joueur, entraîné sur ses réponses, sans quitter le PC.
 * Les faits du jeu (niveau exigé, quêtes préalables, classe) écartent l'impossible ; les goûts, eux, sont appris.
 */
/** Ordre des colonnes écrit par scripts/build-quest-activities.cjs. */
export type ActivityRow = [
  id: number, name: string, zoneId: number, level: number, criterion: string,
  minutes: number, minutesFromGuide: 0 | 1,
  talk: number, bring: number, fight: number, explore: number, objectives: number,
  dungeon: 0 | 1, group: 0 | 1, xp: number, kamas: number,
  start: [number, number] | null, items: [id: number, qty: number][], unlocks: number,
];
export interface ActivityData {
  zones: Record<string, string>;
  items: Record<string, string>;
  quests: ActivityRow[];
}

export type Mood = 'dofus' | 'xp' | 'kamas' | 'calme';
/** `go` : j'y vais ; `later` : pas maintenant ; `hard` : trop dur ; `done` : faite. */
export type AnswerKind = 'go' | 'later' | 'hard' | 'done';
export interface Answer {
  id: number;
  at: number;
  answer: AnswerKind;
  /** Situation au moment de la réponse : elle permet de réentraîner le modèle à l'identique. */
  level: number;
  /** 0 : pas de limite de temps. */
  minutes: number;
  mood: Mood;
  near: boolean;
  unsure: boolean;
}

export interface Player {
  level: number;
  classId: number;
  completedQuestIds: number[];
  ownedItems?: { id: number; qty?: number; atLeast?: boolean }[];
}
export interface Situation {
  minutes: number;
  mood: Mood;
}

export const MOODS: readonly Mood[] = ['dofus', 'xp', 'kamas', 'calme'];
export const TIME_CHOICES: readonly number[] = [15, 30, 60, 0];
export const ANSWER_KINDS: readonly AnswerKind[] = ['go', 'later', 'hard', 'done'];
/** Au-delà, les plus anciennes réponses sont oubliées : les goûts d'il y a un an ne pèsent plus. */
export const MAX_ANSWERS = 400;
export const companionKey = (profileId: string) => `dodex_companion_${profileId}`;

// --- Conditions du jeu -----------------------------------------------------------------------

/** Vrai, faux, ou `null` quand DODEX n'a pas l'information (alignement, objet équipé…). */
type Verdict = boolean | null;
const every = (list: Verdict[]): Verdict => (list.includes(false) ? false : list.includes(null) ? null : true);
const some = (list: Verdict[]): Verdict => (list.includes(true) ? true : list.includes(null) ? null : false);

function splitTop(text: string, separator: string): string[] {
  const parts = [''];
  let depth = 0;
  for (const char of text) {
    depth += char === '(' ? 1 : char === ')' ? -1 : 0;
    if (char === separator && depth === 0) parts.push('');
    else parts[parts.length - 1] += char;
  }
  return parts;
}

const compare: Record<string, (a: number, b: number) => boolean> = {
  '=': (a, b) => a === b, '!': (a, b) => a !== b, '>': (a, b) => a > b, '<': (a, b) => a < b,
};

/** Lit une condition de DofusDB, par exemple `PL>89&(Qf=1462|Qf=1463)`. */
export function meets(criterion: string, player: { level: number; classId: number; done: ReadonlySet<number> }): Verdict {
  const text = criterion.trim();
  if (!text) return true;
  for (const [separator, combine] of [['|', some], ['&', every]] as const) {
    const parts = splitTop(text, separator);
    if (parts.length > 1) return combine(parts.map((part) => meets(part, player)));
  }
  if (text.startsWith('(') && text.endsWith(')')) return meets(text.slice(1, -1), player);
  const [, subject, operator, value] = /^([A-Za-z]{2})([=!<>])(\d+)$/.exec(text) ?? [];
  if (subject === 'PL') return compare[operator](player.level, Number(value));
  // La carte où se trouve le donneur de quête : il suffit d'y aller
  if (subject === 'Pm') return true;
  if (subject === 'PG') return compare[operator](player.classId, Number(value));
  if (subject === 'Qf' && operator === '=') return player.done.has(Number(value));
  if (subject === 'Qf' && operator === '!') return !player.done.has(Number(value));
  return null;
}

// --- Description chiffrée d'une activité dans une situation -------------------------------------

interface Moment extends Situation {
  level: number;
  near: boolean;
  unsure: boolean;
}
const upTo1 = (v: number) => Math.min(1, Math.max(0, v));

/** Chaque goût possible : son nom, l'attente de départ (avant toute réponse), et comment il se mesure. */
const TASTE: [name: string, start: number, measure: (q: ActivityRow, m: Moment) => number][] = [
  ['base', -0.6, () => 1],
  ['near', 0.5, (_, m) => +m.near],
  ['moodDofus', 2, (_, m) => +(m.mood === 'dofus' && m.near)],
  ['moodXp', 1.6, (q, m) => +(m.mood === 'xp') * upTo1(q[14] / 3)],
  ['moodKamas', 1.6, (q, m) => +(m.mood === 'kamas') * upTo1(q[15] / 3)],
  ['moodCalmFight', -1.4, (q, m) => +(m.mood === 'calme') * upTo1(q[9] / 2)],
  ['moodCalmTalk', 0.8, (q, m) => +(m.mood === 'calme') * (q[7] / q[11])],
  ['level', 1.4, (q, m) => 1 - upTo1(Math.abs(q[3] - m.level) / 60)],
  ['fight', 0, (q) => upTo1(q[9] / 3)],
  ['talk', 0, (q) => q[7] / q[11]],
  ['explore', 0, (q) => upTo1(q[10] / 3)],
  ['bring', 0, (q) => upTo1(q[8] / 4)],
  ['dungeon', 0, (q) => q[12]],
  ['group', -0.2, (q) => q[13]],
  ['long', 0, (q) => upTo1(q[5] / 60)],
  ['fits', 0.4, (q, m) => (m.minutes ? upTo1(q[5] / m.minutes) : 0)],
  ['unlocks', 0.5, (q) => upTo1(Math.log1p(q[18]) / 2)],
  ['shopping', -0.5, (q) => upTo1(q[17].length / 4)],
  ['unsure', -0.8, (_, m) => +m.unsure],
];
/** Même principe pour la difficulté ressentie, apprise à part : « trop dur » n'est pas « pas envie ». */
const HARD: typeof TASTE = [
  ['base', -2.4, () => 1],
  ['above', 2.5, (q, m) => upTo1((q[3] - m.level) / 30)],
  ['below', -1.5, (q, m) => upTo1((m.level - q[3]) / 60)],
  ['fight', 0.6, (q) => upTo1(q[9] / 3)],
  ['dungeon', 0.8, (q) => q[12]],
  ['group', 0.8, (q) => q[13]],
  ['long', 0.2, (q) => upTo1(q[5] / 60)],
];
export type TasteName = 'near' | 'xp' | 'kamas' | 'calm' | 'level' | 'fight' | 'talk' | 'explore' | 'bring' | 'dungeon' | 'group' | 'long' | 'fits' | 'unlocks';

const measureAll = (spec: typeof TASTE, q: ActivityRow, m: Moment) => spec.map(([, , measure]) => measure(q, m));

// --- Modèle : régression logistique bayésienne, mise à jour à chaque réponse ------------------------

const dot = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + v * b[i], 0);
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));

interface Belief {
  mean: number[];
  /** Incertitude : grande au début, elle diminue là où le joueur a répondu. */
  cov: number[][];
}
const newBelief = (spec: typeof TASTE): Belief => ({
  mean: spec.map(([, start]) => start),
  cov: spec.map((_, i) => spec.map((__, j) => (i === j ? 1 : 0))),
});

function learn({ mean, cov }: Belief, x: number[], outcome: 0 | 1): Belief {
  const expected = sigmoid(dot(mean, x));
  const spread = expected * (1 - expected);
  const covX = cov.map((row) => dot(row, x));
  const gain = 1 + spread * dot(x, covX);
  return {
    mean: mean.map((v, i) => v + (covX[i] / gain) * (outcome - expected)),
    cov: cov.map((row, i) => row.map((v, j) => v - (spread * covX[i] * covX[j]) / gain)),
  };
}
const doubt = ({ cov }: Belief, x: number[]) => Math.sqrt(Math.max(0, dot(x, cov.map((row) => dot(row, x)))));

export interface Model {
  taste: Belief;
  hard: Belief;
}

/** Rejoue toutes les réponses : le modèle n'est jamais enregistré, seules les réponses le sont. */
export function trainModel(answers: readonly Answer[], quests: ReadonlyMap<number, ActivityRow>): Model {
  const model: Model = { taste: newBelief(TASTE), hard: newBelief(HARD) };
  const chosen = new Set<number>();
  for (const a of answers) {
    const q = quests.get(a.id);
    if (!q) continue;
    if (a.answer === 'go' || a.answer === 'later') model.taste = learn(model.taste, measureAll(TASTE, q, a), a.answer === 'go' ? 1 : 0);
    // « Faite » n'apprend la difficulté que si la quête avait été choisie ici : sinon elle peut dater d'il y a des mois
    if (a.answer === 'hard' || (a.answer === 'done' && chosen.has(a.id))) model.hard = learn(model.hard, measureAll(HARD, q, a), a.answer === 'hard' ? 1 : 0);
    if (a.answer === 'go') chosen.add(a.id);
  }
  return model;
}

// --- Propositions ----------------------------------------------------------------------------------

export interface Suggestion {
  quest: ActivityRow;
  near: boolean;
  /** Une condition du jeu que DODEX ne peut pas vérifier. */
  unsure: boolean;
  /** Ce qui a le plus compté, du plus fort au moins fort. */
  why: { name: TasteName; learned: boolean }[];
  /** Risque estimé que ce soit trop dur, de 0 à 1. */
  risk: number;
  score: number;
}

/** Part de découverte : mesurée sur des joueurs simulés, au-delà les propositions deviennent moins bonnes. */
const CURIOSITY = 0.3;
const DAY = 86_400_000;
const PAUSE = DAY / 2;
/** Après « trop dur », la quête revient quand le joueur a pris quelques niveaux. */
const LEVELS_BEFORE_RETRY = 5;
/** Au-delà de cet écart de niveau, une quête n'est pas proposée du tout. */
const MAX_LEVELS_ABOVE = 20;

const REASONS: Record<string, TasteName> = {
  near: 'near', moodDofus: 'near', moodXp: 'xp', moodKamas: 'kamas', moodCalmFight: 'calm', moodCalmTalk: 'calm', level: 'level', fight: 'fight',
  talk: 'talk', explore: 'explore', bring: 'bring', dungeon: 'dungeon', group: 'group', long: 'long', fits: 'fits', unlocks: 'unlocks',
};

/** Tirage normal reproductible : les propositions ne sautent pas d'un affichage à l'autre. */
function normalDraw(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const uniform = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9;
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  return Math.sqrt(-2 * Math.log(1 - uniform())) * Math.cos(2 * Math.PI * uniform());
}

export interface CompanionInput {
  data: ActivityData;
  player: Player;
  /** Quêtes du guide suivi : elles et leurs préalables sont « utiles à l'objectif ». */
  goalQuestIds: number[];
  answers: readonly Answer[];
  situation: Situation;
  now?: number;
  count?: number;
}

/** L'activité choisie par « J'y vais », tant qu'elle n'est ni faite ni abandonnée. */
export function currentActivity(answers: readonly Answer[], completed: readonly number[]): Answer | null {
  const last = [...answers].reverse().find((a) => a.answer === 'go');
  if (!last || completed.includes(last.id)) return null;
  return answers.slice(answers.lastIndexOf(last) + 1).some((a) => a.id === last.id) ? null : last;
}

export function suggest({ data, player, goalQuestIds, answers, situation, now = Date.now(), count = 3 }: CompanionInput): Suggestion[] {
  const model = trainModel(answers, new Map(data.quests.map((q) => [q[0], q])));
  const done = new Set(player.completedQuestIds);
  const goal = pathTo(goalQuestIds, data, player.classId);
  const latest = new Map(answers.map((a) => [a.id, a]));
  const set = aside(latest, player.level, now);

  const possible = data.quests.flatMap((quest) => {
    if (done.has(quest[0]) || set.has(quest[0]) || quest[3] > player.level + MAX_LEVELS_ABOVE || (situation.minutes && quest[5] > situation.minutes)) return [];
    const verdict = meets(quest[4], { level: player.level, classId: player.classId, done });
    if (verdict === false) return [];
    const moment: Moment = { ...situation, level: player.level, near: goal.has(quest[0]), unsure: verdict === null };
    return [{ quest, moment, x: measureAll(TASTE, quest, moment), risk: sigmoid(dot(model.hard.mean, measureAll(HARD, quest, moment))) }];
  });
  if (!possible.length) return [];
  const average = TASTE.map((_, i) => possible.reduce((sum, p) => sum + p.x[i], 0) / possible.length);

  const picks: Suggestion[] = [];
  const zones = new Set<number>();
  for (let place = 0; place < count; place += 1) {
    // La première place va à la valeur sûre ; les suivantes laissent leur chance à ce que le modèle connaît mal
    const ranked = possible
      .filter((p) => !zones.has(p.quest[2]))
      .map((p) => {
        const curiosity = place === 0 ? 0 : CURIOSITY * doubt(model.taste, p.x) * normalDraw(`${Math.floor(now / DAY)}|${answers.length}|${place}|${p.quest[0]}`);
        return { p, score: sigmoid(dot(model.taste.mean, p.x) + curiosity) * (1 - p.risk) };
      });
    if (!ranked.length) break;
    const { p, score } = ranked.reduce((best, r) => (r.score > best.score ? r : best));
    zones.add(p.quest[2]);
    picks.push({ quest: p.quest, near: p.moment.near, unsure: p.moment.unsure, risk: p.risk, score, why: explain(model.taste, p.x, average) });
  }
  return picks;
}

/** Quêtes à ne pas reproposer tout de suite. */
function aside(latest: ReadonlyMap<number, Answer>, level: number, now: number): Set<number> {
  return new Set([...latest.values()]
    .filter((a) => (a.answer === 'hard' ? level < a.level + LEVELS_BEFORE_RETRY : now - a.at < PAUSE))
    .map((a) => a.id));
}

/** Les quêtes encore écartées parce que jugées trop dures. */
export function setAsideAsHard(answers: readonly Answer[], level: number): number[] {
  const latest = new Map(answers.map((a) => [a.id, a]));
  return [...latest.values()].filter((a) => a.answer === 'hard' && level < a.level + LEVELS_BEFORE_RETRY).map((a) => a.id);
}

/**
 * « Reproposer » une quête dont la dernière réponse est « trop dur ». Les réponses données sur elle depuis
 * la dernière « Faite » partent ensemble : sinon un « J'y vais » la remettrait « En cours », ou un
 * « Pas maintenant » la garderait écartée.
 */
export function forgetHard(answers: readonly Answer[], id: number): Answer[] {
  const own = answers.filter((a) => a.id === id);
  if (own.at(-1)?.answer !== 'hard') return [...answers];
  const dropped = new Set(own.slice(own.map((a) => a.answer).lastIndexOf('done') + 1));
  return answers.filter((a) => !dropped.has(a));
}

/** Quêtes exigées par une condition. Entre plusieurs voies, seule celle de la classe du joueur compte. */
function requiredBy(criterion: string, classId: number): number[] {
  const text = criterion.trim();
  const ways = splitTop(text, '|');
  if (ways.length > 1) {
    const open = ways.filter((way) => [...way.matchAll(/PG=(\d+)/g)].every((m) => Number(m[1]) === classId));
    return open.length === 1 ? requiredBy(open[0], classId) : [];
  }
  const parts = splitTop(text, '&');
  if (parts.length > 1) return parts.flatMap((part) => requiredBy(part, classId));
  if (text.startsWith('(') && text.endsWith(')')) return requiredBy(text.slice(1, -1), classId);
  const quest = /^Qf=(\d+)$/.exec(text);
  return quest ? [Number(quest[1])] : [];
}

/** Les quêtes visées et toutes celles qui y mènent. */
export function pathTo(goalQuestIds: readonly number[], data: ActivityData, classId: number): Set<number> {
  const criteria = new Map(data.quests.map((q) => [q[0], q[4]]));
  const path = new Set(goalQuestIds);
  // Un Set parcouru voit aussi les éléments ajoutés pendant le parcours
  for (const id of path) for (const before of requiredBy(criteria.get(id) ?? '', classId)) path.add(before);
  return path;
}

/** Ce qui distingue cette proposition des autres possibles, d'après les poids du modèle. */
function explain(taste: Belief, x: number[], average: number[]): Suggestion['why'] {
  const seen = new Set<TasteName>();
  return TASTE
    .map(([name, start], i) => ({ name: REASONS[name], present: x[i] > 0, push: taste.mean[i] * (x[i] - average[i]), learned: taste.mean[i] - start > 0.3 }))
    .filter((r) => r.name && r.present && r.push > 0.08)
    .sort((a, b) => b.push - a.push)
    .filter((r) => !seen.has(r.name) && seen.add(r.name))
    .slice(0, 2)
    .map(({ name, learned }) => ({ name, learned }));
}

// --- Prêt ou pas ? -----------------------------------------------------------------------------------

export interface ItemNeed {
  id: number;
  name: string;
  qty: number;
  /** `null` : l'inventaire n'a jamais été lu pour cet objet, ou sa quantité est inconnue. */
  owned: number | null;
  /** Objet possédé, mais pas en quantité sûrement suffisante : à vérifier en jeu. */
  check: boolean;
}
export function itemsFor(quest: ActivityRow, data: ActivityData, owned: Player['ownedItems'] = []): ItemNeed[] {
  const stock = new Map(owned.map((o) => [o.id, o]));
  return quest[17].map(([id, qty]) => {
    const seen = stock.get(id);
    const check = !!seen && (seen.qty === undefined || (!!seen.atLeast && seen.qty < qty));
    return { id, name: data.items[id], qty, owned: seen?.qty ?? null, check };
  });
}

/** Ce qui est à prévoir (et combien), à part de ce qui est seulement à vérifier. */
export function readiness(items: ItemNeed[]): { missing: (ItemNeed & { need: number })[]; check: ItemNeed[] } {
  return {
    missing: items.filter((i) => !i.check && (i.owned ?? 0) < i.qty).map((i) => ({ ...i, need: i.qty - (i.owned ?? 0) })),
    check: items.filter((i) => i.check),
  };
}

// --- Enregistrement ------------------------------------------------------------------------------------

const isAnswer = (v: unknown): v is Answer => {
  const a = v as Answer;
  return !!a && typeof a === 'object' && Number.isSafeInteger(a.id) && Number.isFinite(a.at) && ANSWER_KINDS.includes(a.answer)
    && Number.isInteger(a.level) && a.level >= 1 && a.level <= 200 && TIME_CHOICES.includes(a.minutes) && MOODS.includes(a.mood)
    && typeof a.near === 'boolean' && typeof a.unsure === 'boolean';
};
export interface CompanionMemory extends Situation {
  answers: Answer[];
}
export const isCompanionMemory = (v: unknown): v is CompanionMemory => {
  const m = v as CompanionMemory;
  return !!m && typeof m === 'object' && TIME_CHOICES.includes(m.minutes) && MOODS.includes(m.mood)
    && Array.isArray(m.answers) && m.answers.length <= MAX_ANSWERS && m.answers.every(isAnswer);
};

export function loadMemory(profileId: string): CompanionMemory {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(companionKey(profileId)) ?? 'null');
    if (isCompanionMemory(saved)) return saved;
  } catch {
    // Mémoire illisible : on repart de zéro
  }
  return { minutes: 30, mood: 'dofus', answers: [] };
}
export function saveMemory(profileId: string, memory: CompanionMemory): void {
  try {
    localStorage.setItem(companionKey(profileId), JSON.stringify({ ...memory, answers: memory.answers.slice(-MAX_ANSWERS) }));
  } catch {
    // Stockage plein : la réponse vaut pour cette session
  }
}
