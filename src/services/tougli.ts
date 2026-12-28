import { getClassById } from '../data/classes';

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
  | { kind: 'take_quests'; key: string; questIds: number[] }
  | { kind: 'quest'; key: string; questId: number; parallelGroup?: boolean };

export interface TougliGuideDetail extends TougliGuideSummary {
  descriptionFr: string;
  questsById: Record<number, TougliQuestMeta>;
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
  19: ['forgelance', 'forge'],
  20: ['bellaphone', 'bella'],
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

export async function fetchTougliCatalog(): Promise<TougliGuideSummary[]> {
  if (catalogMem) return catalogMem;

  const cacheKey = 'cache_tougli_catalog_v1';
  let payload: any = null;

  if (window.krosmoAPI?.fetchTougliList) {
    payload = await window.krosmoAPI.fetchTougliList();
  } else {
    for (const url of ['/api/tougli/guide/list', `${TOUGLI_API_ORIGIN}/api/guide/list`]) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          payload = await res.json();
          if (payload?.data?.guides) break;
        }
      } catch {
        payload = null;
      }
    }
  }

  if (!payload) {
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) payload = JSON.parse(cached);
    } catch {}
  } else {
    try {
      localStorage.setItem(cacheKey, JSON.stringify(payload));
    } catch {}
  }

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

  const cacheKey = `cache_tougli_detail_${slug}`;
  let payload: any = null;

  if (window.krosmoAPI?.fetchTougliGuide) {
    payload = await window.krosmoAPI.fetchTougliGuide(slug);
  } else {
    const enc = encodeURIComponent(slug);
    for (const url of [`/api/tougli/guide/details/${enc}`, `${TOUGLI_API_ORIGIN}/api/guide/details/${enc}`]) {
      try {
        const res = await fetch(url);
        if (res.ok) {
          payload = await res.json();
          if (payload?.data?.guide) break;
        }
      } catch {
        payload = null;
      }
    }
  }

  if (!payload) {
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) payload = JSON.parse(cached);
    } catch {}
  } else {
    try {
      localStorage.setItem(cacheKey, JSON.stringify(payload));
    } catch {}
  }

  const g = payload?.data?.guide;
  if (!g) throw new Error('Guide Tougli introuvable');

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
    rawObjectives: Array.isArray(g.objectives) ? g.objectives : [],
  };

  detailMem.set(slug, detail);
  return detail;
}

/**
 * Aplatit la structure d'objectifs Tougli (title, note, take_quests, group, choice)
 * en résolvant automatiquement les choix de classe selon le personnage actif !
 */
export function buildTougliFlow(detail: TougliGuideDetail, classId: number): TougliFlowNode[] {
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
        const qids = Array.isArray(node.payload?.quests)
          ? node.payload.quests.map(Number).filter((n: number) => n > 0)
          : [];
        if (qids.length > 0) out.push({ kind: 'take_quests', key, questIds: qids });
      } else if (node.type === 'quest') {
        const qid = Number(node.payload);
        if (qid > 0) out.push({ kind: 'quest', key, questId: qid, parallelGroup });
      } else if (node.type === 'group' && Array.isArray(node.payload)) {
        visit(node.payload, true);
      } else if (node.type === 'choice' && Array.isArray(node.payload)) {
        const matched =
          node.payload.find((branch: any) => matchesCharacterClass(branch?.condition || '', classId)) ||
          node.payload[0];
        if (matched && Array.isArray(matched.objectives)) {
          visit(matched.objectives, parallelGroup);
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
