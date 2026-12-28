import { cachedJson } from './offlineCache';

const GANYMEDE_API = 'https://ganymede-app.com/api/v2';

export type GanymedeCatalogFilter = 'gp' | 'certified' | 'public';

export interface GanymedeGuideSummary {
  id: number;
  name: string;
  description: string;
  status: string;
  lang: string;
  order: number;
  game_type: string;
  likes?: number;
  dislikes?: number;
  updated_at?: string;
  node_image?: string | null;
  user?: { id: number; name: string } | null;
}

export interface GanymedeStep {
  id: number;
  name: string | null;
  map: string | null;
  pos_x: number;
  pos_y: number;
  web_text: string;
}

export interface GanymedeGuideDetail extends GanymedeGuideSummary {
  steps: GanymedeStep[];
}

export interface GanymedeGuideProgressEntry {
  currentStepIndex: number;
  doneStepIds: number[];
  checkedTasks: string[]; // `${stepId}:${taskIndex}`
  updatedAt: number;
}

export type GanymedeProgressMap = Record<string, GanymedeGuideProgressEntry>;

const catalogMemory = new Map<GanymedeCatalogFilter, GanymedeGuideSummary[]>();
const detailMemory = new Map<number, GanymedeGuideDetail>();

function parseGpSortKey(g: GanymedeGuideSummary): [number, number, string] {
  const m = g.name.match(/\[GP(\d+)(bis)?\]/i);
  if (m) {
    return [0, Number(m[1]) * 10 + (m[2] ? 5 : 0), g.name.toLowerCase()];
  }
  if (/^\[GP\]/i.test(g.name)) {
    return [1, g.order || 999, g.name.toLowerCase()];
  }
  return [2, g.order || 999, g.name.toLowerCase()];
}

export async function fetchGanymedeCatalog(
  filter: GanymedeCatalogFilter = 'gp'
): Promise<GanymedeGuideSummary[]> {
  if (catalogMemory.has(filter)) return catalogMemory.get(filter)!;
  const raw = await cachedJson<GanymedeGuideSummary[]>(`${GANYMEDE_API}/guides?status=${filter}`);
  // Une réponse inattendue ne doit pas passer pour « aucun guide » ni « guide vide » jusqu'au redémarrage.
  if (!Array.isArray(raw)) throw new Error('Catalogue Ganymède illisible');
  const list = raw
        .filter((g) => g && g.lang === 'fr' && (!g.game_type || g.game_type === 'dofus'))
        .sort((a, b) => {
          const ka = parseGpSortKey(a);
          const kb = parseGpSortKey(b);
          if (ka[0] !== kb[0]) return ka[0] - kb[0];
          if (ka[1] !== kb[1]) return ka[1] - kb[1];
          return ka[2].localeCompare(kb[2], 'fr');
        });
  catalogMemory.set(filter, list);
  return list;
}

export async function fetchGanymedeGuide(guideId: number): Promise<GanymedeGuideDetail> {
  if (detailMemory.has(guideId)) return detailMemory.get(guideId)!;
  const data = await cachedJson<GanymedeGuideDetail>(`${GANYMEDE_API}/guides/${guideId}`);
  if (!Array.isArray(data?.steps)) throw new Error('Guide Ganymède illisible');
  detailMemory.set(guideId, data);
  return data;
}

/** Clé localStorage par profil (préfixe dodex_ => incluse automatiquement dans les backups JSON & Cloud) */
export function ganymedeProgressKey(profileId: string): string {
  return `dodex_gany_progress_${profileId}`;
}

export function loadGanymedeProgress(profileId: string): GanymedeProgressMap {
  try {
    const raw = localStorage.getItem(ganymedeProgressKey(profileId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as GanymedeProgressMap) : {};
  } catch {
    return {};
  }
}

export function getGanymedeGuideProgress(
  profileId: string,
  guideId: number
): GanymedeGuideProgressEntry {
  const all = loadGanymedeProgress(profileId);
  return (
    all[String(guideId)] || {
      currentStepIndex: 0,
      doneStepIds: [],
      checkedTasks: [],
      updatedAt: 0,
    }
  );
}

export function saveGanymedeGuideProgress(
  profileId: string,
  guideId: number,
  updater: (prev: GanymedeGuideProgressEntry) => GanymedeGuideProgressEntry
): GanymedeGuideProgressEntry {
  const all = loadGanymedeProgress(profileId);
  const key = String(guideId);
  const prev = all[key] || {
    currentStepIndex: 0,
    doneStepIds: [],
    checkedTasks: [],
    updatedAt: 0,
  };
  const next: GanymedeGuideProgressEntry = {
    ...updater(prev),
    updatedAt: Date.now(),
  };
  all[key] = next;
  try {
    localStorage.setItem(ganymedeProgressKey(profileId), JSON.stringify(all));
    window.dispatchEvent(new CustomEvent('dodex:gany-progress', { detail: { profileId, guideId, entry: next } }));
  } catch {}
  return next;
}

/** Résumé texte propre d'une étape HTML Ganymède (pour la liste de gauche et la recherche). */
export function summarizeGanymedeStep(step: GanymedeStep, index: number): string {
  if (step.name && step.name.trim()) return step.name.trim();
  const raw = (step.web_text || '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|div|li|h\d)>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();
  if (!raw) return `Étape ${index + 1}`;
  return raw.length > 78 ? `${raw.slice(0, 77).trimEnd()}…` : raw;
}

export function ganymedeWebUrl(guideId: number): string {
  return `https://ganymede-app.com/guides/${guideId}`;
}
