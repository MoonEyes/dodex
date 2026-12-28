import { getClassById } from '../data/classes';
import { cachedLoad } from './offlineCache';

const TOUGLI_API_ORIGIN = 'https://api.tougli.barbofus.com';
const TOUGLI_WEB_ORIGIN = 'https://tougli.barbofus.com';

export interface TougliGuideSummary {
  id: string;
  title: string;
  url: string; // slug
  optimalLevel: number;
  kamasGainQuest: number;
  kamasGainAch: number;
  imageUrl: string;
  sortOrder: number;
  categoryFr: string;
  allQuestIds: number[];
  colors: string[];
}

export interface TougliQuestMeta {
  id: number;
  nameFr: string;
  dplnUrl?: string;
  dplnSlug?: string;
  kamasGain: number;
  optimalLevel: number;
  hasCombat: boolean;
  dungeonNames: string[];
}

export type TougliFlowNode =
  | { kind: 'section'; key: string; title: string }
  | { kind: 'note'; key: string; text: string }
  | { kind: 'tip'; key: string; text: string; ocre: boolean }
  | { kind: 'achievement'; key: string; id: string; name: string; dungeons: string[]; kamas: number }
  | { kind: 'guide'; key: string; text: string; slug: string }
  | { kind: 'quest'; key: string; questId: number; parallelGroup?: boolean };

/** Choix que DODEX ne peut pas deviner. Réponse par personnage, valable pour tous les guides. */
export type TougliPicks = Record<string, string>;
export interface TougliQuestion {
  id: string;
  label: string;
  options: { value: string; label: string }[];
}

const QUESTION_LABELS: Record<string, string> = { ali: 'Alignement', job: 'Métier', ordre: 'Ordre' };
const ANSWER_LABELS: Record<string, string> = {
  brak: 'Brâkmar', bonta: 'Bonta', neutre: 'Neutre', paysan: 'Paysan', alchi: 'Alchimiste',
  cv: 'Cœur Vaillant', oa: 'Œil Attentif', es: 'Esprit Salvateur',
  cs: 'Cœur Saignant', op: 'Œil Putride', em: 'Esprit Malsain',
};

/** « Ali=Brak » → { id: 'ali', value: 'brak' }. Tougli écrit aussi « Alch » pour « Alchi ». */
function readCondition(condition: unknown) {
  const [name, answer = ''] = String(condition || '').split('=');
  const value = normalizeClassToken(answer);
  return { id: normalizeClassToken(name), value: value === 'alch' ? 'alchi' : value, raw: answer.trim() };
}

/** Questions à poser pour ce guide : alignement, métier, ordre. La classe vient du personnage. */
export function tougliQuestions(detail: TougliGuideDetail): TougliQuestion[] {
  const found = new Map<string, TougliQuestion>();
  const visit = (nodes: any[]) => {
    for (const node of nodes || []) {
      if (!Array.isArray(node?.payload)) continue;
      if (node.type === 'group') visit(node.payload);
      if (node.type !== 'choice') continue;
      for (const branch of node.payload) {
        const { id, value, raw } = readCondition(branch?.condition);
        if (id && value && id !== 'classe') {
          const question = found.get(id) ?? { id, label: QUESTION_LABELS[id] ?? id, options: [] };
          if (!question.options.some((o) => o.value === value)) question.options.push({ value, label: ANSWER_LABELS[value] ?? raw });
          found.set(id, question);
        }
        visit(branch?.objectives);
      }
    }
  };
  visit(detail.rawObjectives);
  return [...found.values()];
}

const picksKey = (profileId: string) => `dodex_tougli_choix_${profileId}`;
export function loadTougliPicks(profileId: string): TougliPicks {
  try {
    const picks = JSON.parse(localStorage.getItem(picksKey(profileId)) || '{}');
    return picks && typeof picks === 'object' ? picks : {};
  } catch {
    return {};
  }
}
export function saveTougliPick(profileId: string, id: string, value: string): TougliPicks {
  const picks = { ...loadTougliPicks(profileId), [id]: value };
  localStorage.setItem(picksKey(profileId), JSON.stringify(picks));
  return picks;
}

export interface TougliAchievement {
  name: string;
  kamas: number;
  dungeonIds: number[];
}

export interface TougliGuideDetail extends TougliGuideSummary {
  descriptionFr: string;
  questsById: Record<number, TougliQuestMeta>;
  achievementsById: Record<number, TougliAchievement>;
  dungeonNames: Record<number, string>;
  rawObjectives: any[];
}

let catalogMem: TougliGuideSummary[] | null = null;
const detailMem = new Map<string, TougliGuideDetail>();

function toAbsImage(imagePath?: string): string {
  if (!imagePath) return '';
  if (imagePath.startsWith('http://') || imagePath.startsWith('https://')) return imagePath;
  return `${TOUGLI_API_ORIGIN}${imagePath.startsWith('/') ? '' : '/'}${imagePath}`;
}

function extractDplnSlug(url?: string): string | undefined {
  if (!url) return undefined;
  const m = url.match(/dofuspourlesnoobs\.com\/([a-z0-9-]+)\.html/i);
  return m ? m[1] : undefined;
}

function normalizeClassToken(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const CLASS_ALIASES: Record<number, string[]> = {
  1: ['feca'],
  2: ['osamodas', 'osa'],
  3: ['enutrof', 'enu'],
  4: ['sram'],
  5: ['xelor', 'xel'],
  6: ['ecaflip', 'eca'],
  7: ['eniripsa', 'eni'],
  8: ['iop'],
  9: ['cra'],
  10: ['sadida', 'sadi'],
  11: ['sacrieur', 'sacri'],
  12: ['pandawa', 'panda'],
  13: ['roublard', 'roub'],
  14: ['zobal', 'zob'],
  15: ['steamer', 'steam'],
  16: ['eliotrope', 'elio'],
  17: ['huppermage', 'hupper'],
  18: ['ouginak', 'ougi'],
  20: ['forgelance', 'forge'],
  21: ['bellaphone', 'bella'],
};

function matchesCharacterClass(condition: string, classId: number): boolean {
  const m = String(condition || '').match(/classe\s*=\s*([^\s,;&]+)/i);
  if (!m) return false;
  const token = normalizeClassToken(m[1]);
  const cls = getClassById(classId);
  const aliases = [
    ...(CLASS_ALIASES[classId] || []),
    normalizeClassToken(cls.name),
  ];
  return aliases.some((a) => a === token || a.startsWith(token) || token.startsWith(a));
}

/** Copie rangée avec celles de DofusDB : elle s'affiche tout de suite, se met à jour seule et se vide dans Paramètres. */
function loadTougli(path: string, field: 'guides' | 'guide', viaApp: () => Promise<unknown> | undefined): Promise<any> {
  return cachedLoad<any>(`${TOUGLI_API_ORIGIN}/api/${path}`, async () => {
    const usable = (payload: any) => payload?.data?.[field] && payload;
    if (window.krosmoAPI?.fetchTougliList) {
      const payload = usable(await viaApp());
      if (payload) return payload;
    } else {
      for (const url of [`/api/tougli/${path}`, `${TOUGLI_API_ORIGIN}/api/${path}`]) {
        const payload = usable(await fetch(url).then((res) => (res.ok ? res.json() : null)).catch(() => null));
        if (payload) return payload;
      }
    }
    throw new Error('Tougli injoignable');
  });
}

/** La 2.14.0 gardait ces copies dans le localStorage, relu en entier à chaque démarrage. */
export function dropOldTougliCopies() {
  for (const key of Object.keys(localStorage)) if (key.startsWith('cache_tougli_')) localStorage.removeItem(key);
}

export async function fetchTougliCatalog(): Promise<TougliGuideSummary[]> {
  if (catalogMem) return catalogMem;

  const payload = await loadTougli('guide/list', 'guides', () => window.krosmoAPI?.fetchTougliList?.());
  const rawGuides: any[] = Array.isArray(payload?.data?.guides) ? payload.data.guides : [];
  const parsed: TougliGuideSummary[] = rawGuides
    .filter((g) => g && !g.isDraft && g.url)
    .map((g) => ({
      id: String(g.id),
      title: String(g.title || g.url),
      url: String(g.url),
      optimalLevel: Number(g.optimalLevel || 1),
      kamasGainQuest: Number(g.kamasGainQuest || 0),
      kamasGainAch: Number(g.kamasGainAch || 0),
      imageUrl: toAbsImage(g.imagePath),
      sortOrder: Number(g.sortOrder || 999),
      categoryFr: String(g.category?.fr || g.category?.en || 'Guides'),
      allQuestIds: Array.isArray(g.allQuestIds) ? g.allQuestIds.map(Number).filter((n: number) => n > 0) : [],
      colors: Array.isArray(g.colors) ? g.colors : [],
    }))
    .sort((a, b) => a.sortOrder - b.sortOrder);

  if (parsed.length > 0) catalogMem = parsed;
  return parsed;
}

export async function fetchTougliGuide(slug: string): Promise<TougliGuideDetail> {
  if (detailMem.has(slug)) return detailMem.get(slug)!;

  const path = `guide/details/${encodeURIComponent(slug)}`;
  const payload = await loadTougli(path, 'guide', () => window.krosmoAPI?.fetchTougliGuide?.(slug));
  const g = payload.data.guide;

  const rawQuests = payload?.data?.quests || {};
  const questsById: Record<number, TougliQuestMeta> = {};
  for (const q of Object.values<any>(rawQuests)) {
    if (!q || !q.id) continue;
    const objs: any[] = Array.isArray(q.objectives) ? q.objectives : [];
    const hasCombat = objs.some((o) => o?.type === 'combat' || o?.type === 'bashMobs');
    const dungeonNames = objs
      .filter((o) => o?.type === 'dungeon' && o?.payload?.name?.fr)
      .map((o) => String(o.payload.name.fr));
    questsById[Number(q.id)] = {
      id: Number(q.id),
      nameFr: String(q.name?.fr || q.name?.en || `Quête #${q.id}`),
      dplnUrl: typeof q.dplnUrl === 'string' ? q.dplnUrl : undefined,
      dplnSlug: extractDplnSlug(q.dplnUrl),
      kamasGain: Number(q.kamasGain || 0),
      optimalLevel: Number(q.optimalLevel || 1),
      hasCombat,
      dungeonNames,
    };
  }

  const achievementsById: Record<number, TougliAchievement> = {};
  for (const a of Object.values<any>(payload.data.achievements || {})) {
    if (!a?.id) continue;
    achievementsById[Number(a.id)] = {
      name: String(a.name?.fr || a.name?.en || `Succès #${a.id}`),
      kamas: Number(a.kamasGain || 0),
      dungeonIds: Array.isArray(a.dungeonIds) ? a.dungeonIds.map(Number) : [],
    };
  }
  const dungeonNames: Record<number, string> = {};
  for (const d of Object.values<any>(payload.data.dungeons || {})) {
    if (d?.id) dungeonNames[Number(d.id)] = String(d.name?.fr || d.name?.en || '');
  }

  const detail: TougliGuideDetail = {
    id: String(g.id),
    title: String(g.title || slug),
    url: String(g.url || slug),
    optimalLevel: Number(g.optimalLevel || 1),
    kamasGainQuest: Number(g.kamasGainQuest || 0),
    kamasGainAch: Number(g.kamasGainAch || 0),
    imageUrl: toAbsImage(g.imagePath),
    sortOrder: Number(g.sortOrder || 999),
    categoryFr: String(g.category?.fr || g.category?.en || 'Guides'),
    allQuestIds: Array.isArray(g.allQuestIds) ? g.allQuestIds.map(Number).filter((n: number) => n > 0) : [],
    colors: Array.isArray(g.colors) ? g.colors : [],
    descriptionFr: String(g.description?.fr || g.description?.en || ''),
    questsById,
    achievementsById,
    dungeonNames,
    rawObjectives: Array.isArray(g.objectives) ? g.objectives : [],
  };

  detailMem.set(slug, detail);
  return detail;
}

/** Conseil de Tougli : « &1 » est la première quête citée, « $27 » un donjon, « :ocre: » un donjon à capturer. */
function readTip(payload: any, detail: TougliGuideDetail) {
  const quests: number[] = Array.isArray(payload?.quests) ? payload.quests.map(Number).filter((n: number) => n > 0) : [];
  const questName = (id: number) => detail.questsById[id]?.nameFr || `#${id}`;
  const raw = String(payload?.text?.fr || payload?.text?.en || '').trim();
  const text = raw
    .replace(/&(\d+)/g, (_, n) => (quests[n - 1] ? `« ${questName(quests[n - 1])} »` : '(quête non précisée)'))
    .replace(/\$(\d+)/g, (_, n) => detail.dungeonNames[n] || `donjon #${n}`)
    .replace(/:[a-z_]+:/gi, '')
    .replace(/\s+,/g, ',')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return {
    text: text || (quests.length ? `Prendre en avance : ${quests.map(questName).join(', ')}` : ''),
    ocre: /:ocre:/i.test(raw),
  };
}

/**
 * Aplatit la structure d'objectifs Tougli (title, note, take_quests, group, choice)
 * en suivant la classe du personnage et ses réponses (alignement, métier, ordre).
 * Sans réponse, le premier choix s'affiche et l'écran pose la question.
 * Si aucun choix ne correspond, une note le dit au lieu de montrer les quêtes d'un autre.
 */
export function buildTougliFlow(detail: TougliGuideDetail, classId: number, picks: TougliPicks = {}): TougliFlowNode[] {
  const out: TougliFlowNode[] = [];
  let seq = 0;

  const visit = (nodes: any[], parallelGroup = false) => {
    for (const node of nodes || []) {
      if (!node || typeof node !== 'object') continue;
      const key = `tg-${node.id ?? seq++}-${seq++}`;
      if (node.type === 'title') {
        const title = String(node.payload?.fr || node.payload?.en || '').trim();
        if (title) out.push({ kind: 'section', key, title });
      } else if (node.type === 'note') {
        const text = String(node.payload?.fr || node.payload?.en || '').trim();
        if (text) out.push({ kind: 'note', key, text });
      } else if (node.type === 'take_quests') {
        const tip = readTip(node.payload, detail);
        if (tip.text) out.push({ kind: 'tip', key, ...tip });
      } else if (node.type === 'achievement') {
        const known = detail.achievementsById[Number(node.payload)];
        if (known) {
          out.push({
            kind: 'achievement',
            key,
            // Même identifiant que la page Donjons : un succès coché l'est partout.
            id: `live-ach-${node.payload}`,
            name: known.name,
            kamas: known.kamas,
            dungeons: known.dungeonIds.map((id) => detail.dungeonNames[id]).filter((name) => name && name !== known.name),
          });
        }
      } else if (node.type === 'button') {
        const slug = String(node.payload?.url || '').match(/^https:\/\/tougli\.barbofus\.com\/guide\/([a-z0-9-]+)\/?$/i)?.[1];
        const text = String(node.payload?.text?.fr || '').trim();
        if (slug && text) out.push({ kind: 'guide', key, slug, text });
      } else if (node.type === 'quest') {
        const qid = Number(node.payload);
        if (qid > 0) out.push({ kind: 'quest', key, questId: qid, parallelGroup });
      } else if (node.type === 'group' && Array.isArray(node.payload)) {
        visit(node.payload, true);
      } else if (node.type === 'choice' && Array.isArray(node.payload)) {
        const branches: any[] = node.payload;
        const byClass = branches.some((b) => readCondition(b?.condition).id === 'classe');
        const answers = branches.map((b) => readCondition(b?.condition));
        const answered = byClass || answers.some((a) => picks[a.id]);
        const matched = byClass
          ? branches.find((b) => matchesCharacterClass(b?.condition || '', classId))
          : branches.find((_, i) => picks[answers[i].id] === answers[i].value) ?? (answered ? undefined : branches[0]);
        if (matched && Array.isArray(matched.objectives)) {
          visit(matched.objectives, parallelGroup);
        } else if (byClass) {
          out.push({ kind: 'note', key, text: `Quête de classe : Tougli n'indique rien pour ${getClassById(classId).name}.` });
        } else {
          out.push({ kind: 'note', key, text: `Passage réservé à : ${answers.map((a) => ANSWER_LABELS[a.value] ?? a.raw).join(' ou ')}.` });
        }
      }
    }
  };

  visit(detail.rawObjectives, false);
  return out;
}

export function tougliWebUrl(slug: string): string {
  return `${TOUGLI_WEB_ORIGIN}/guide/${encodeURIComponent(slug)}`;
}
