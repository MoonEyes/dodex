import { DplnQuestGuide } from '../types/dofus';

const memoryCache = new Map<string, DplnQuestGuide | null>();
const inflight = new Map<string, Promise<DplnQuestGuide | null>>();

function cacheKey(questName: string, dplnSlug?: string): string {
  return `${questName.trim().toLowerCase()}|${(dplnSlug || '').trim().toLowerCase()}`;
}

export function getCachedDplnGuide(questName: string, dplnSlug?: string): DplnQuestGuide | null | undefined {
  const key = cacheKey(questName, dplnSlug);
  return memoryCache.has(key) ? memoryCache.get(key) : undefined;
}

/**
 * Fetches & parses the full step-by-step DofusPourLesNoobs guide (exact coordinates,
 * sub-map positions, dialogue choices, combat tips, and in-game screenshots) for ANY Dofus quest.
 * Works natively in both Electron Desktop (IPC) and local Vite dev preview (/api/dpln-guide).
 */
export async function fetchDplnGuide(
  questName: string,
  dplnSlug?: string
): Promise<DplnQuestGuide | null> {
  const cleanName = questName.trim();
  const cleanSlug = (dplnSlug || '').trim();
  if (!cleanName && !cleanSlug) return null;

  const key = cacheKey(cleanName, cleanSlug);
  if (memoryCache.has(key)) {
    return memoryCache.get(key) ?? null;
  }

  const pending = inflight.get(key);
  if (pending) return pending;

  const task = (async (): Promise<DplnQuestGuide | null> => {
    try {
      // 1. Electron Native IPC (zero CORS, persistent userData disk cache)
      if (window.krosmoAPI?.fetchDplnGuide) {
        const result = await window.krosmoAPI.fetchDplnGuide({
          questName: cleanName,
          dplnSlug: cleanSlug || undefined,
        });
        memoryCache.set(key, result || null);
        return result || null;
      }

      // 2. Vite Dev Server local proxy (same shared parser & disk cache)
      const params = new URLSearchParams();
      if (cleanName) params.set('name', cleanName);
      if (cleanSlug) params.set('slug', cleanSlug);
      const res = await fetch(`/api/dpln-guide?${params.toString()}`);
      if (!res.ok) {
        memoryCache.set(key, null);
        return null;
      }
      const json = (await res.json()) as { ok?: boolean; data?: DplnQuestGuide | null };
      const data = json?.data || null;
      memoryCache.set(key, data);
      return data;
    } catch {
      memoryCache.set(key, null);
      return null;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, task);
  return task;
}
