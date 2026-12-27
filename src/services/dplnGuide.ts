import { DplnQuestGuide } from '../types/dofus';

const memoryCache = new Map<string, DplnQuestGuide>();
const inflight = new Map<string, Promise<DplnQuestGuide | null>>();

function cacheKey(questName: string, dplnSlug?: string): string {
  // Deux parties normalisées, sans collision si un nom contient le séparateur.
  return JSON.stringify([questName.trim().toLowerCase(), (dplnSlug || '').trim().toLowerCase()]);
}

export function getCachedDplnGuide(questName: string, dplnSlug?: string): DplnQuestGuide | null | undefined {
  return memoryCache.get(cacheKey(questName, dplnSlug));
}

/** Le scraper ne retourne un guide utilisable que s'il a des étapes.
 * Ne pas mettre en cache une réponse vide ou manifestement incomplète. */
function usableGuide(value: unknown): DplnQuestGuide | null {
  if (!value || typeof value !== 'object') return null;
  const guide = value as Partial<DplnQuestGuide>;
  if (typeof guide.url !== 'string' || !guide.url.trim()
      || typeof guide.slug !== 'string' || !guide.slug.trim()
      || typeof guide.title !== 'string' || !guide.title.trim()
      || !Array.isArray(guide.prepLines) || !Array.isArray(guide.steps) || guide.steps.length === 0
      || typeof guide.totalImages !== 'number' || !Number.isSafeInteger(guide.totalImages) || guide.totalImages < 0
      || guide.steps.some(step => !step || typeof step !== 'object' || typeof step.title !== 'string'
          || typeof step.detail !== 'string' || !Array.isArray(step.coords)
          || !Array.isArray(step.dialogs) || !Array.isArray(step.combatNotes) || !Array.isArray(step.images))) return null;
  return guide as DplnQuestGuide;
}

/**
 * Fetches & parses the full step-by-step DofusPourLesNoobs guide (exact coordinates,
 * sub-map positions, dialogue choices, combat tips, and in-game screenshots) for ANY Dofus quest.
 * Works natively in both Electron Desktop (IPC) and local Vite dev preview (/api/dpln-guide).
 *
 * Les deux transports rendent null aussi bien pour une absence que pour une panne.
 * Rien n'atteste une absence définitive : seul un succès utilisable est mémorisé.
 * La demande suivante peut retenter ; aucune relance automatique.
 */
export async function fetchDplnGuide(
  questName: string,
  dplnSlug?: string
): Promise<DplnQuestGuide | null> {
  const cleanName = questName.trim();
  const cleanSlug = (dplnSlug || '').trim();
  if (!cleanName && !cleanSlug) return null;

  const key = cacheKey(cleanName, cleanSlug);
  const cached = memoryCache.get(key);
  if (cached) return cached;

  const pending = inflight.get(key);
  if (pending) return pending;

  // Différer le transport d'une micro-tâche garantit que la promesse est
  // enregistrée AVANT même une exception synchrone de l'IPC ou de fetch.
  const task: Promise<DplnQuestGuide | null> = Promise.resolve().then(async () => {
    try {
      let data: DplnQuestGuide | null;
      const api = typeof window !== 'undefined' ? window.krosmoAPI : undefined;
      if (api?.fetchDplnGuide) {
        // Electron Native IPC (zero CORS, persistent userData disk cache).
        const result = await api.fetchDplnGuide({
          questName: cleanName,
          dplnSlug: cleanSlug || undefined,
        });
        data = usableGuide(result);
      } else {
        // Vite Dev Server local proxy (same parser & disk cache).
        const params = new URLSearchParams();
        if (cleanName) params.set('name', cleanName);
        if (cleanSlug) params.set('slug', cleanSlug);
        const res = await fetch(`/api/dpln-guide?${params.toString()}`);
        if (!res.ok) return null;
        const json = (await res.json()) as { ok?: boolean; data?: unknown } | null;
        if (!json || json.ok === false) return null;
        data = usableGuide(json.data);
      }
      if (data) memoryCache.set(key, data);
      return data;
    } catch {
      return null;
    }
  }).finally(() => {
    // Nettoyer aussi après un rejet ou une exception synchrone ; ne pas
    // supprimer une autre demande qui aurait remplacé cette promesse.
    if (inflight.get(key) === task) inflight.delete(key);
  });

  inflight.set(key, task);
  return task;
}
